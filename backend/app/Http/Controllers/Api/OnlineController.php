<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OnlineRequest;
use App\Models\Patient;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Support\Bi;
use App\Support\BiRegistry;
use App\Support\Estimate;
use App\Support\Online;
use App\Support\Painel;
use App\Support\Sms;
use App\Support\Vagas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Senhas e marcações pela internet, e página da senha (público). Quem tem o endereço da
 * página vê a senha: nunca sai daqui nada clínico nem o nome completo.
 */
class OnlineController extends Controller
{
    private const CODE_MINUTES = 10;
    private const CODES_PER_HOUR = 3;
    private const TICKETS_PER_DAY = 3;
    private const BOOKINGS_PER_PHONE = 3;   // uma família pode ter um só telemóvel

    public function index(): JsonResponse
    {
        $specialties = Specialty::where('active', true)->where('online', true)->orderBy('name')->get();
        $days = Vagas::between($specialties, today(), today()->addDays(Online::settings()['online_days']));
        $waiting = Ticket::today()->whereIn('status', ['triagem', 'espera'])->selectRaw('specialty_id, count(*) as n')->groupBy('specialty_id')->pluck('n', 'specialty_id');

        return response()->json([
            'closed'       => Online::offReason(),
            'today_closed' => Online::closedReason(),
            'specialties'  => $specialties->map(function (Specialty $s) use ($days, $waiting) {
                $day = $days[$s->id][today()->toDateString()];

                return ['id' => $s->id, 'name' => $s->name, 'places' => $day['online_left'], 'waiting' => (int) ($waiting[$s->id] ?? 0),
                    'no_clinic' => $day['places'] === 0, 'note' => $day['note'],
                    // Dias com consultas, a partir de amanhã
                    'days' => collect($days[$s->id])->skip(1)->filter(fn($d) => $d['places'] > 0)
                        ->map(fn($d) => ['day' => $d['day'], 'places' => $d['online_left'], 'note' => $d['note']])->values()];
            }),
        ]);
    }

    /** 1.º passo: guarda o pedido e manda um código para o telemóvel. */
    public function request(Request $request): JsonResponse
    {
        $last = Online::settings()['online_days'];
        $data = $request->validate([
            'specialty_id'    => ['required', Rule::exists('specialties', 'id')->where('active', true)->where('online', true)],
            'day'             => ['nullable', 'date_format:Y-m-d', 'after_or_equal:today', "before_or_equal:today +{$last} days"],
            // Com BI o nome vem da AGT; só se escreve quando ela não o dá
            'name'            => ['nullable', 'string', 'max:120', 'regex:/\pL{2,}\s+\pL{2,}/u'],
            'birth_date'      => 'required|date|after:1900-01-01|before_or_equal:today',
            'sex'             => 'nullable|in:F,M',
            'bi'              => 'nullable|string|max:20',
            'no_bi'           => 'boolean',
            'phone'           => 'required|string|max:20',
            'priority_reason' => ['nullable', Rule::in(array_keys(Ticket::PRIORITY_REASONS))],
        ], ['name.regex' => 'Escreva o nome e o apelido do paciente.', 'birth_date.*' => 'Verifique a data de nascimento.', 'day.*' => 'Não se pode marcar para esse dia. Escolha outro.']);
        $day = Carbon::parse($data['day'] ?? today());
        $this->ensureOpen($day);
        $phone = Sms::phone($data['phone']);
        abort_unless((bool) $phone, 422, 'Escreva um número de telemóvel angolano, por exemplo 923 000 000.');
        // Crianças podem ainda não ter BI; um adulto sem BI é atendido na recepção
        $bi = Bi::parse($data['bi'] ?? null);
        $birth = Carbon::parse($data['birth_date']);
        abort_if(! $bi && ! ($data['no_bi'] ?? false), 422, 'O número do BI tem 9 números, 2 letras e 3 números, por exemplo 001234567BA012.');
        abort_if(! $bi && $birth->age >= 18, 422, 'Para adultos é preciso o BI. Sem BI, tire a senha na recepção.');
        $this->ensurePlaces(Specialty::findOrFail($data['specialty_id']), $day);
        abort_if(OnlineRequest::where('phone', $phone)->where('created_at', '>', now()->subHour())->count() >= self::CODES_PER_HOUR, 429,
            'Já pediu vários códigos. Espere uma hora ou dirija-se à recepção.');

        $typed = Str::squish($data['name'] ?? '') ?: null;
        $name = $bi ? $this->nameFromBi($bi, $typed, $phone, $birth->age < 18) : $typed;
        if (! $name) {
            return response()->json(['need_name' => true, 'message' => $bi
                ? 'Não foi possível obter o nome pelo BI. Escreva-o como está no documento.'
                : 'Escreva o nome e o apelido do paciente.'], 422);
        }

        OnlineRequest::where('created_at', '<', now()->subDay())->delete();
        $code = (string) random_int(100000, 999999);
        $pending = OnlineRequest::create([
            'token' => Str::random(40), 'phone' => $phone, 'code_hash' => Hash::make($code),
            'data' => ['name' => $name, 'phone' => $phone, 'bi' => $bi, 'birth_date' => $birth->toDateString(), 'day' => $day->toDateString()] + $data, 'expires_at' => now()->addMinutes(self::CODE_MINUTES),
        ]);
        // Sem acentos: com eles o SMS passa a metade do tamanho. A última linha (@site #codigo) é o formato
        // que faz o iPhone e o Android sugerirem o código na página, sem o copiar à mão.
        $host = parse_url((string) config('app.url'), PHP_URL_HOST);
        $sent = Sms::send($phone, "HGB Consultas: o seu codigo e {$code}. Vale " . self::CODE_MINUTES . " minutos. Nao o diga a ninguem.\n\n@{$host} #{$code}", 'codigo');
        abort_unless($sent, 503, 'Não foi possível enviar o SMS. Tente mais tarde ou dirija-se à recepção.');

        return response()->json(['request' => $pending->token, 'phone' => $phone, 'patient' => self::shortName($name)]
            + (Sms::simulated() ? ['demo_code' => $code] : []), 201);
    }

    /**
     * Ver as minhas marcações noutro telemóvel ou navegador: código por SMS para o número usado.
     * A resposta é sempre a mesma, para ninguém saber se um número tem consultas no hospital.
     */
    public function findMine(Request $request): JsonResponse
    {
        abort_if((bool) ($off = Online::offReason()), 422, (string) $off);
        $data = $request->validate(['phone' => 'required|string|max:20']);
        $phone = Sms::phone($data['phone']);
        abort_unless((bool) $phone, 422, 'Escreva um número de telemóvel angolano, por exemplo 923 000 000.');
        abort_if(OnlineRequest::where('phone', $phone)->where('created_at', '>', now()->subHour())->count() >= self::CODES_PER_HOUR, 429,
            'Já pediu vários códigos. Espere uma hora ou dirija-se à recepção.');

        $code = (string) random_int(100000, 999999);
        $pending = OnlineRequest::create([
            'token' => Str::random(40), 'phone' => $phone, 'code_hash' => Hash::make($code),
            'data' => ['find' => true], 'expires_at' => now()->addMinutes(self::CODE_MINUTES),
        ]);
        $any = $this->mine($phone)->isNotEmpty();
        if ($any) {
            $host = parse_url((string) config('app.url'), PHP_URL_HOST);
            abort_unless(Sms::send($phone, "HGB Consultas: o seu codigo e {$code}. Vale " . self::CODE_MINUTES . " minutos. Nao o diga a ninguem.\n\n@{$host} #{$code}", 'consulta'),
                503, 'Não foi possível enviar o SMS. Tente mais tarde ou dirija-se à recepção.');
        }

        return response()->json(['request' => $pending->token, 'phone' => $phone] + (Sms::simulated() && $any ? ['demo_code' => $code] : []), 201);
    }

    public function showMine(Request $request): JsonResponse
    {
        $input = $request->validate(['request' => 'required|string|size:40', 'code' => 'required|string|max:10']);
        $pending = $this->checkCode($input);
        abort_unless(! empty($pending->data['find']), 410, 'O código já passou do prazo. Peça outro.');
        // Só serve uma vez
        abort_unless((bool) OnlineRequest::whereKey($pending->id)->where('expires_at', '>', now())->update(['expires_at' => now()]), 410, 'Este código já foi usado.');

        return response()->json($this->mine($pending->phone)->map(fn(Ticket $t) => [
            'token' => $t->token, 'number' => $t->number, 'day' => $t->day->toDateString(),
            'specialty' => $t->specialty->name, 'status' => $t->status, 'name' => self::shortName($t->patient->name),
        ])->values());
    }

    /** Marcações e senhas ainda por acontecer deste telemóvel (da internet, ou da ficha na recepção). */
    private function mine(string $phone)
    {
        return Ticket::with(['specialty', 'patient'])->whereIn('status', Ticket::OPEN)->whereDate('day', '>=', today())
            ->orderBy('day')->get()
            ->filter(fn(Ticket $t) => $t->phone === $phone || Sms::phone($t->patient->phone) === $phone);
    }

    /** Código certo (conta a tentativa antes de verificar) e gasta-o. */
    private function checkCode(array $input): OnlineRequest
    {
        $pending = OnlineRequest::where('token', $input['request'])->where('expires_at', '>', now())->first();
        abort_unless((bool) $pending, 410, 'O código já passou do prazo. Peça outro.');
        $counted = OnlineRequest::whereKey($pending->id)->where('attempts', '<', OnlineRequest::MAX_ATTEMPTS)->increment('attempts');
        abort_unless((bool) $counted, 410, 'Código errado demasiadas vezes. Peça outro.');
        abort_unless(Hash::check(trim($input['code']), $pending->code_hash), 422, 'O código não está certo. Veja o SMS e tente de novo.');

        return $pending;
    }

    /** 2.º passo: com o código certo, a senha é tirada. */
    public function confirm(Request $request): JsonResponse
    {
        $input = $request->validate(['request' => 'required|string|size:40', 'code' => 'required|string|max:10']);
        $pending = $this->checkCode($input);
        abort_if(! empty($pending->data['find']), 410, 'Este código serve só para ver as marcações.');

        [$ticket, $existing] = DB::transaction(function () use ($pending) {
            // Uma de cada vez: o último lugar nunca sai duas vezes, nem o mesmo telemóvel tira duas senhas
            Specialty::orderBy('id')->lockForUpdate()->get(['id']);
            $specialty = Specialty::findOrFail($pending->data['specialty_id']);
            abort_unless((bool) OnlineRequest::whereKey($pending->id)->where('expires_at', '>', now())->update(['expires_at' => now()]),
                410, 'Este código já foi usado.');

            $day = Carbon::parse($pending->data['day'] ?? today());
            abort_if($day->lt(today()), 410, 'O código já passou do prazo. Peça outro.');
            $mine = fn() => Ticket::where('source', 'online')->where('phone', $pending->phone);
            if ($day->isToday() && ($open = $mine()->today()->whereIn('status', Ticket::OPEN)->first())) {
                return [$open, true];
            }

            $patient = $this->patient($pending->data);
            // Mesmo que use outro telemóvel: uma senha activa por dia, e na mesma especialidade só quando a anterior acabar
            $has = Ticket::where('patient_id', $patient->id)->where('status', '!=', 'anulado')->whereDate('day', '>=', today())
                ->where(fn($q) => $q
                    ->where(fn($q) => $q->whereDate('day', $day)->whereIn('status', Ticket::OPEN))
                    ->orWhere(fn($q) => $q->whereDate('day', $day)->where('specialty_id', $specialty->id))
                    ->orWhere(fn($q) => $q->whereIn('status', Ticket::OPEN)->where('specialty_id', $specialty->id)))
                ->orderBy('day')->first();
            if ($has && $has->source === 'online' && $has->phone === $pending->phone && in_array($has->status, Ticket::OPEN, true)) {
                return [$has, true];   // é a deste telemóvel: mostra-a, e ali pode desmarcá-la
            }
            abort_if((bool) $has, 422, 'Este paciente já tem uma consulta para ' . ($has?->day->isToday() ? 'hoje' : $has?->day->format('d/m/Y'))
                . '. Se precisar de outra, fale com a recepção.');

            $this->ensureOpen($day);
            $this->ensurePlaces($specialty, $day);
            abort_if($mine()->where('created_at', '>=', today())->count() >= self::TICKETS_PER_DAY, 422, 'Já tirou várias senhas hoje com este telemóvel. Dirija-se à recepção.');
            abort_if(! $day->isToday() && $mine()->whereDate('day', '>', today())->where('status', 'marcado')->count() >= self::BOOKINGS_PER_PHONE, 422,
                'Este telemóvel já tem ' . self::BOOKINGS_PER_PHONE . ' consultas marcadas. Para mais, fale com a recepção.');

            $ticket = Ticket::issue($specialty, $patient, ($day->isToday() ? ['status' => 'reservado'] : []) + [
                'source' => 'online', 'phone' => $pending->phone,
                'priority_reason' => $pending->data['priority_reason'] ?? null,
            ], $day);
            $ticket->log($day->isToday() ? 'Senha tirada pela internet' : "Consulta marcada pela internet para {$day->format('d/m/Y')}", null);

            return [$ticket, false];
        });
        Painel::changed();

        return response()->json(['token' => $ticket->token, 'number' => $ticket->number, 'day' => $ticket->day->toDateString(), 'existing' => $existing], 201);
    }

    public function show(string $token): JsonResponse
    {
        return response()->json($this->present($this->find($token)));
    }

    /** No dia da consulta marcada: tirar a senha, a partir da hora a que abrem. */
    public function take(string $token): JsonResponse
    {
        $ticket = $this->find($token);
        abort_unless($ticket->day->isToday(), 409, 'A senha só se tira no dia da consulta.');
        $from = Online::settings()['online_from'];
        abort_if(now()->format('H:i') < $from, 422, "As senhas de hoje abrem às {$from}.");
        if ($ticket->take()) {
            Painel::changed();
        }

        return response()->json($this->present($ticket->fresh()));
    }

    /** Leu o QR da entrada do hospital com o telemóvel onde tem a senha. */
    public function arrive(Request $request, string $token): JsonResponse
    {
        $data = $request->validate(['code' => 'required|string|max:40']);
        abort_unless(hash_equals(Online::arrivalCode(), $data['code']), 422, 'Este código já não serve. Leia o que está hoje na entrada, ou fale com a recepção.');
        $ticket = $this->find($token);
        abort_unless($ticket->day->isSameDay(today()), 409, 'Esta senha é de outro dia.');
        if ($ticket->arrive('Chegada confirmada no telemóvel', null)) {
            Painel::changed();
        }

        return response()->json($this->present($ticket->fresh()));
    }

    /** Desistir, para o lugar ficar livre para outra pessoa. */
    public function cancel(string $token): JsonResponse
    {
        $ticket = $this->find($token);
        $done = DB::transaction(function () use ($ticket) {
            $fresh = Ticket::whereKey($ticket->id)->lockForUpdate()->firstOrFail();
            if (! $this->canCancel($fresh)) {
                return false;
            }
            $fresh->update(['status' => 'anulado', 'finished_at' => now()]);
            $fresh->log($fresh->day->isToday() ? 'O paciente desistiu da senha' : 'O paciente desmarcou a consulta', null);

            return true;
        });
        abort_unless($done, 409, 'Esta senha já não pode ser anulada aqui. Fale com a recepção.');
        Painel::changed();

        return response()->json($this->present($ticket->fresh()));
    }

    /** O nome do titular do BI, ou o que foi escrito se a AGT não o der (null: é preciso escrevê-lo). */
    private function nameFromBi(string $bi, ?string $typed, string $phone, bool $minor): ?string
    {
        // Ninguém anda a experimentar números e nomes até acertar
        abort_unless(RateLimiter::attempt("bi-online|{$phone}", 8, fn() => true, 3600), 429, 'Demasiadas tentativas. Espere uma hora ou dirija-se à recepção.');
        $found = BiRegistry::lookup($bi);
        // Muitas crianças ainda não estão no registo da AGT
        abort_if($found['status'] === BiRegistry::MISSING && ! $minor, 422, 'Este BI não foi encontrado. Verifique o número. Se estiver certo, tire a senha na recepção.');
        abort_if($typed && $found['name'] && ! BiRegistry::sameName($typed, $found['name']), 422,
            'O nome não corresponde a este BI. Escreva-o como está no documento.');

        return $found['name'] ?? $typed;
    }

    /** "João Pedro Matos" → "João P. M.": chega para a pessoa ver que é ela, sem dizer a outros de quem é o BI. */
    private static function shortName(string $name): string
    {
        $words = explode(' ', $name);

        return implode(' ', [array_shift($words), ...array_map(fn($w) => mb_substr($w, 0, 1) . '.', array_filter($words, fn($w) => mb_strlen($w) > 3 || $w !== mb_strtolower($w)))]);
    }

    private function find(string $token): Ticket
    {
        $ticket = Ticket::with(['specialty', 'patient', 'office'])->where('token', $token)->first();
        abort_unless((bool) $ticket, 404, 'Esta senha não existe.');

        return $ticket;
    }

    private function canCancel(Ticket $t): bool
    {
        if ($t->status === 'marcado') {
            return $t->day->gte(today());   // também as marcadas no balcão ou pelo médico
        }

        return $t->day->isToday() && $t->source === 'online' && in_array($t->status, ['reservado', 'triagem', 'espera'], true);
    }

    private function present(Ticket $t): array
    {
        $today = $t->day->isSameDay(today());
        $call = $today && in_array($t->status, ['triagem', 'chamado'], true) ? $t->calls()->latest('id')->first() : null;
        // A chamada para a triagem só interessa nos minutos a seguir
        if ($t->status === 'triagem' && $call?->created_at->lt(now()->subMinutes(5))) {
            $call = null;
        }
        $estimate = $today ? Estimate::for($t) : null;
        // O dia pode ter fechado depois de a consulta estar marcada
        $day = $t->status === 'marcado' && $t->day->gte(today()) ? Vagas::day($t->specialty, $t->day) : null;
        $closed = $day && $day['places'] === 0;
        $next = Ticket::with('specialty')->where('referred_from_id', $t->id)->first();

        return [
            'number'      => $t->number,
            'day'         => $t->day->toDateString(),
            'is_today'    => $today,
            'is_future'   => $t->day->isFuture(),
            'take_from'   => $t->status === 'marcado' && $today && now()->format('H:i') < ($from = Online::settings()['online_from']) ? $from : null,
            'no_clinic'   => $closed,
            'note'        => $closed ? $day['note'] : null,
            'specialty'   => $t->specialty->name,
            'name'        => Str::of($t->patient->name)->trim()->explode(' ')->first(),
            'status'      => $t->status,
            'absences'    => $t->absences,
            'destination' => $call?->destination,
            'call_id'     => $call?->id,
            'ahead'       => $estimate['ahead'] ?? null,
            'minutes'     => $estimate['minutes'] ?? null,
            'can_cancel'  => $this->canCancel($t),
            'next'        => $next ? ['number' => $next->number, 'specialty' => $next->specialty->name, 'token' => $next->token] : null,
        ];
    }

    /**
     * A ficha do paciente. O BI manda: um BI, uma ficha. Quando os dados não batem
     * certo com a ficha, é a recepção que esclarece, com o documento à frente.
     */
    private function patient(array $data): Patient
    {
        $ask = 'Os dados não coincidem com a ficha que temos. Confirme na recepção, com o BI do paciente.';
        $same = fn(Patient $p) => Patient::sameName($p->name, $data['name']);

        if ($data['bi'] && ($file = Patient::where('bi', $data['bi'])->first())) {
            $ok = $file->birth_date ? $file->birth_date->toDateString() === $data['birth_date'] : $same($file);
            abort_unless($ok, 422, $ask);

            return $file;
        }
        // Sem BI na ficha: só é a mesma pessoa se coincidirem nome, data de nascimento e telemóvel
        $file = Patient::whereDate('birth_date', $data['birth_date'])->get()
            ->first(fn(Patient $p) => $same($p) && Sms::phone($p->phone) === $data['phone']);
        if ($file) {
            abort_if($data['bi'] && Bi::parse($file->bi), 422, $ask);   // a ficha tem outro BI
            if ($data['bi'] && ! $file->bi) {
                $file->update(['bi' => $data['bi']]);
            }

            return $file;
        }

        return Patient::create(['name' => Str::squish($data['name'])] + Arr::only($data, ['bi', 'birth_date', 'sex', 'phone']));
    }

    private function ensureOpen(Carbon $day): void
    {
        $reason = $day->isToday() ? Online::closedReason() : Online::offReason();
        abort_if((bool) $reason, 422, (string) $reason);
    }

    private function ensurePlaces(Specialty $specialty, Carbon $day): void
    {
        abort_if(Online::placesLeft($specialty, $day) < 1, 422, $day->isToday()
            ? "Já não há senhas online para {$specialty->name} hoje. Há senhas na recepção do hospital."
            : "Já não há lugares em {$specialty->name} nesse dia. Escolha outro.");
    }
}
