<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Call;
use App\Models\Office;
use App\Models\Patient;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use App\Support\Painel;
use App\Support\Vagas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TicketController extends Controller
{
    /** Senhas de hoje, pela ordem da fila. O médico só vê as do seu consultório. */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'status'       => 'nullable|string|max:100',     // "espera,chamado"
            'specialty_id' => 'nullable|integer',
            'office'       => 'nullable|in:mine',           // só o que diz respeito ao meu consultório
        ]);

        $query = Ticket::today()->with(['patient', 'specialty', 'office', 'doctor'])->inQueueOrder()
            ->when($data['status'] ?? null, fn($q, $s) => $q->whereIn('status', explode(',', $s)))
            ->when($data['specialty_id'] ?? null, fn($q, $id) => $q->where('specialty_id', $id));

        if ($user->isDoctor() || isset($data['office'])) {
            $query->where(fn($q) => $q
                ->where('doctor_id', $user->id)
                ->when($user->office_id, fn($q) => $q->orWhere('office_id', $user->office_id))
                ->orWhere(fn($q) => $q->where('status', 'espera')
                    ->whereIn('specialty_id', $user->callableSpecialtyIds())));
        }

        return response()->json($query->get()->map(fn(Ticket $t) => $t->present($user)));
    }

    /** Balcão: senha para hoje, ou consulta marcada para outro dia ("day"), de um paciente já registado ou novo. */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'specialty_id'    => ['required', Rule::exists('specialties', 'id')->where('active', true)],
            'day'             => ['sometimes', ...Ticket::dayRules()],
            'priority_reason' => ['nullable', Rule::in(array_keys(Ticket::PRIORITY_REASONS))],
            'patient_id'      => 'required_without:patient|nullable|exists:patients,id',
            'patient'         => 'required_without:patient_id|array',
        ]);
        $new = empty($data['patient_id'])
            ? PatientController::allowed($request, validator((array) $request->input('patient'), PatientController::rules())->validate())
            : null;
        $specialty = Specialty::findOrFail($data['specialty_id']);
        $day = Carbon::parse($data['day'] ?? today());
        if ($new) {
            PatientController::ensureNotDuplicate($request, $new);
        }

        $extra = false;
        $ticket = DB::transaction(function () use ($request, $data, $new, $specialty, $day, &$extra) {
            Specialty::whereKey($specialty->id)->lockForUpdate()->first();
            // Sem vagas, a recepção ainda pode dar uma senha extra, mas decide-o de propósito
            $extra = Vagas::ensure($specialty, $day, $request->boolean('extra'));
            $patient = $new ? Patient::create($new) : Patient::whereKey($data['patient_id'])->lockForUpdate()->firstOrFail();
            Ticket::ensureNone($patient->id, $specialty, $day);

            return Ticket::issue($specialty, $patient, ['priority_reason' => $data['priority_reason'] ?? null], $day);
        });
        $ticket->log(($day->isToday() ? 'Senha tirada no balcão' : "Consulta marcada no balcão para {$day->format('d/m/Y')}")
            . ($extra ? ' (extra, sem vagas)' : ''), $request->user());
        Painel::changed();

        return response()->json($ticket->fresh()->present($request->user()), 201);
    }

    /** Triagem: prioridade e sinais vitais. Entra (ou continua) na fila de espera. */
    public function triage(Request $request, Ticket $ticket): JsonResponse
    {
        $data = $request->validate([
            'triage_priority' => ['required', Rule::in(Ticket::TRIAGE_PRIORITIES)],
            'priority_reason' => ['nullable', Rule::in(array_keys(Ticket::PRIORITY_REASONS))],
            'complaint'       => 'nullable|string|max:1000',
            'blood_pressure'  => ['nullable', 'string', 'max:15', 'regex:/^\d{2,3}\s*\/\s*\d{2,3}$/'],
            'temperature'     => 'nullable|numeric|between:25,45',
            'heart_rate'      => 'nullable|integer|between:20,300',
            'spo2'            => 'nullable|integer|between:30,100',
            'weight'          => 'nullable|numeric|between:0.3,400',
        ], ['blood_pressure.regex' => 'Escreva a pressão arterial como máxima/mínima, por exemplo 120/80.']);

        $ticket = $this->change($ticket, ['triagem', 'espera'], function (Ticket $t) use ($data, $request) {
            $again = $t->status === 'espera' && $t->triaged_at;
            $t->update($data + ['status' => 'espera', 'triaged_by' => $request->user()->id, 'triaged_at' => now()]);
            $t->log(($again ? 'Triagem corrigida: ' : 'Triagem: ') . $data['triage_priority'], $request->user());
        });

        return response()->json($ticket->present($request->user()));
    }

    /** Chamar no painel para a sala de triagem (não muda a fila). */
    public function callToTriage(Request $request, Ticket $ticket): JsonResponse
    {
        $this->ensureToday($ticket);
        abort_unless($ticket->status === 'triagem', 409, 'Esta senha já passou pela triagem.');

        return response()->json($this->announce($ticket, 'Triagem', $request->user())->toBroadcast(), 201);
    }

    /** Recepção: chegou quem tirou a senha pela internet. */
    public function arrive(Request $request, Ticket $ticket): JsonResponse
    {
        $this->ensureToday($ticket);
        abort_unless($ticket->arrive('Chegada confirmada na recepção', $request->user()), 409, 'A chegada desta senha já estava confirmada.');
        Painel::changed();

        return response()->json($ticket->fresh()->present($request->user()));
    }

    public function cancel(Request $request, Ticket $ticket): JsonResponse
    {
        $ticket = $this->change($ticket, ['marcado', 'reservado', 'triagem', 'espera'], function (Ticket $t) use ($request) {
            $t->update(['status' => 'anulado', 'finished_at' => now()]);
            $t->log($t->number ? 'Senha anulada' : 'Marcação anulada', $request->user());
        }, future: true);

        return response()->json($ticket->present($request->user()));
    }

    /**
     * "Chamar seguinte": a próxima das especialidades do consultório. Decidido
     * no servidor, com bloqueio, para dois consultórios nunca chamarem a mesma.
     */
    public function next(Request $request): JsonResponse
    {
        $user = $request->user();
        $office = $user->office;
        abort_unless($office && $office->active, 422, 'Escolha primeiro o consultório onde está a trabalhar.');
        abort_if(! $office->specialties()->exists(), 422, "{$office->name} ainda não tem especialidades. Peça ao administrador para as escolher nas Configurações.");
        $specialties = $user->callableSpecialtyIds();
        abort_if($specialties->isEmpty(), 422, "O {$office->name} não atende nenhuma das suas especialidades ("
            . $user->specialties()->orderBy('name')->pluck('name')->implode(', ') . '). Escolha outro consultório.');

        $ticket = DB::transaction(function () use ($user, $office, $specialties) {
            // Um toque duplo não pode chamar dois pacientes para o mesmo consultório
            Office::whereKey($office->id)->lockForUpdate()->first();
            $open = Ticket::today()->where('office_id', $office->id)->whereIn('status', ['chamado', 'consulta'])->first();
            abort_if((bool) $open, 409, "Conclua primeiro a senha {$open?->number}, ou marque que o paciente faltou.");

            $t = Ticket::today()->where('status', 'espera')->whereIn('specialty_id', $specialties)
                ->inQueueOrder()->lockForUpdate()->first();
            if ($t) {
                $t->update(['status' => 'chamado', 'office_id' => $office->id, 'doctor_id' => $user->id, 'called_at' => now()]);
                $t->log("Chamado para {$office->name}", $user);
            }

            return $t;
        });
        abort_unless((bool) $ticket, 404, 'Não há pacientes em espera.');
        $this->announce($ticket, $office->name, $user);

        return response()->json($ticket->present($user), 201);
    }

    public function recall(Request $request, Ticket $ticket): JsonResponse
    {
        $this->ensureMine($request->user(), $ticket);
        $this->ensureToday($ticket);
        abort_unless($ticket->status === 'chamado', 409, 'Esta senha já não está a ser chamada.');
        $this->announce($ticket, $ticket->office->name, $request->user());
        $ticket->log('Chamado de novo', $request->user());

        return response()->json($ticket->present($request->user()), 201);
    }

    public function start(Request $request, Ticket $ticket): JsonResponse
    {
        $this->ensureMine($request->user(), $ticket);
        $ticket = $this->change($ticket, ['chamado'], function (Ticket $t) use ($request) {
            $t->update(['status' => 'consulta', 'started_at' => now()]);
            $t->log('Consulta iniciada', $request->user());
        });

        return response()->json($ticket->present($request->user()));
    }

    /** Chamado e não apareceu: à 1.ª vez vai para o fim da sua prioridade, à 2.ª sai da fila. */
    public function absent(Request $request, Ticket $ticket): JsonResponse
    {
        $this->ensureMine($request->user(), $ticket);
        $ticket = $this->change($ticket, ['chamado'], function (Ticket $t) use ($request) {
            $absences = $t->absences + 1;
            if ($absences >= Ticket::MAX_ABSENCES) {
                $t->update(['absences' => $absences, 'status' => 'faltou', 'finished_at' => now()]);
                $t->log('Faltou à chamada pela 2.ª vez: saiu da fila', $request->user());
            } else {
                $t->update(['absences' => $absences, 'status' => 'espera', 'queued_at' => now(),
                    'office_id' => null, 'doctor_id' => null, 'called_at' => null]);
                $t->log('Faltou à chamada: voltou à fila', $request->user());
            }
        });

        return response()->json($ticket->present($request->user()));
    }

    /** Recepção: quem saiu da fila por faltar apareceu afinal. */
    public function requeue(Request $request, Ticket $ticket): JsonResponse
    {
        $ticket = $this->change($ticket, ['faltou'], function (Ticket $t) use ($request) {
            Ticket::ensureNone($t->patient_id, $t->specialty, today());
            $t->update(['status' => 'espera', 'absences' => 1, 'queued_at' => now(), 'finished_at' => null,
                'office_id' => null, 'doctor_id' => null, 'called_at' => null]);
            $t->log('Apareceu: voltou à fila', $request->user());
        });

        return response()->json($ticket->present($request->user()));
    }

    public function finish(Request $request, Ticket $ticket): JsonResponse
    {
        $user = $request->user();
        $this->ensureMine($user, $ticket);
        $data = $request->validate([
            'outcome'            => ['required', Rule::in(array_keys(Ticket::OUTCOMES))],
            'clinical_notes'     => 'nullable|string|max:10000',
            // O médico marca logo a próxima consulta
            'return_day'         => ['exclude_unless:outcome,retorno', 'nullable', 'after:today', ...array_slice(Ticket::dayRules(), 1)],
            'refer_specialty_id' => ['nullable', 'required_if:outcome,encaminhado',
                Rule::exists('specialties', 'id')->where('active', true), Rule::notIn([$ticket->specialty_id])],
        ], [
            'refer_specialty_id.required_if' => 'Escolha a especialidade para onde encaminha.',
            'refer_specialty_id.not_in'      => 'Escolha uma especialidade diferente desta.',
        ]);

        $referred = $return = null;
        $ticket = $this->change($ticket, ['chamado', 'consulta'], function (Ticket $t) use ($data, $user, &$referred, &$return) {
            $t->update([
                'status' => 'concluido', 'outcome' => $data['outcome'], 'clinical_notes' => $data['clinical_notes'] ?? null,
                'doctor_id' => $user->isDoctor() ? $user->id : ($t->doctor_id ?? $user->id),
                'started_at' => $t->started_at ?? $t->called_at, 'finished_at' => now(),
            ]);
            $t->log('Consulta concluída: ' . Ticket::OUTCOMES[$data['outcome']], $user);

            if ($data['return_day'] ?? null) {
                $day = Carbon::parse($data['return_day']);
                $specialty = Specialty::whereKey($t->specialty_id)->lockForUpdate()->firstOrFail();
                Vagas::ensure($specialty, $day, false);
                Ticket::ensureNone($t->patient_id, $specialty, $day);
                $return = Ticket::issue($specialty, $t->patient, ['priority_reason' => $t->priority_reason], $day);
                $return->log("Nova consulta marcada pelo médico para {$day->format('d/m/Y')}", $user);
            }
            if ($data['outcome'] === 'encaminhado') {
                $to = Specialty::findOrFail($data['refer_specialty_id']);
                Ticket::ensureNone($t->patient_id, $to, today());
                // Já foi triado: entra directamente na fila da outra especialidade
                $referred = Ticket::issue($to, $t->patient, [
                    'status' => 'espera', 'source' => 'encaminhado', 'referred_from_id' => $t->id,
                ] + $t->only(['priority_reason', 'triage_priority', 'complaint', 'blood_pressure',
                    'temperature', 'heart_rate', 'spo2', 'weight', 'triaged_by', 'triaged_at']));
                $referred->log("Encaminhado de {$t->specialty->name} ({$t->number})", $user);
            }
        });

        return response()->json($ticket->present($user) + [
            'referred' => $referred?->fresh()->present($user), 'return' => $return?->fresh()->present($user),
        ]);
    }

    // ── Regras comuns ──

    /** Muda a senha só se ainda estiver num dos estados esperados (dois ecrãs ao mesmo tempo). */
    private function change(Ticket $ticket, array $from, callable $apply, bool $future = false): Ticket
    {
        if (! $future || ! $ticket->day->isFuture()) {
            $this->ensureToday($ticket);
        }
        $ticket = DB::transaction(function () use ($ticket, $from, $apply) {
            $fresh = Ticket::whereKey($ticket->id)->lockForUpdate()->firstOrFail();
            abort_unless(in_array($fresh->status, $from, true), 409,
                ($fresh->number ? "A senha {$fresh->number}" : 'A marcação') . " já mudou de estado: " . mb_strtolower(Ticket::STATUSES[$fresh->status]) . '.');
            $apply($fresh);

            return $fresh->fresh();
        });
        Painel::changed();

        return $ticket;
    }

    private function ensureToday(Ticket $ticket): void
    {
        abort_unless($ticket->day->isSameDay(today()), 409, 'Esta senha é de outro dia.');
    }

    private function ensureMine(User $user, Ticket $ticket): void
    {
        abort_unless($user->isAdmin() || ($ticket->office_id && (int) $ticket->office_id === (int) $user->office_id), 403,
            'Esta senha não está no seu consultório.');
    }

    private function announce(Ticket $ticket, string $destination, User $user): Call
    {
        $call = Call::create(['ticket_id' => $ticket->id, 'destination' => $destination, 'called_by' => $user->name]);
        Painel::called($call);

        return $call;
    }
}
