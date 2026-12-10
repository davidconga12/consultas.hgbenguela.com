<?php

namespace App\Support;

use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\Vacancy;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/** Quantas consultas há por especialidade e por dia, e quantas já estão ocupadas. */
class Vagas
{
    /** Um dia de uma especialidade. */
    public static function day(Specialty $specialty, ?Carbon $day = null): array
    {
        $day ??= today();

        return self::between(collect([$specialty]), $day, $day)->first()[$day->toDateString()];
    }

    /**
     * Balcão: pára quando não há vaga; a equipa confirma com "extra" que quer dar uma a mais.
     * Devolve true se é uma extra. Chamar com a especialidade bloqueada.
     */
    public static function ensure(Specialty $specialty, Carbon $date, bool $allowExtra): bool
    {
        $day = self::day($specialty, $date);
        if ($day['taken'] < $day['places']) {
            return false;
        }
        if (! $allowExtra) {
            $today = $date->isToday();
            throw new HttpResponseException(response()->json(['no_places' => true, 'message' => $day['places'] === 0
                ? ($today ? 'Hoje' : "Em {$date->format('d/m/Y')}") . " não há consultas de {$specialty->name}" . ($day['note'] ? ": {$day['note']}." : '.')
                : "As {$day['places']} vagas de " . ($today ? 'hoje' : $date->format('d/m/Y')) . " em {$specialty->name} estão ocupadas."], 409));
        }

        return true;
    }

    /**
     * Vagas normais que vêm dos horários dos médicos: [specialty_id => [seg..dom]], a soma dos médicos activos.
     * Só as especialidades com pelo menos um horário; as outras continuam com as vagas da especialidade.
     */
    public static function doctorWeeks(Collection $specialtyIds): array
    {
        $rows = \Illuminate\Support\Facades\DB::table('specialty_user')->join('users', 'users.id', '=', 'specialty_user.user_id')
            ->whereIn('specialty_id', $specialtyIds)->whereNotNull('week')->where('users.active', true)->where('users.role', 'medico')
            ->get(['specialty_id', 'week']);
        $weeks = [];
        foreach ($rows as $r) {
            $week = json_decode($r->week, true) ?: [];
            for ($i = 0; $i < 7; $i++) {
                $weeks[$r->specialty_id][$i] = ($weeks[$r->specialty_id][$i] ?? 0) + (int) ($week[$i] ?? 0);
            }
        }

        return $weeks;
    }

    /** [specialty_id => ['2026-12-09' => [...]]] para todos os dias do intervalo. */
    public static function between(Collection $specialties, Carbon $from, Carbon $to): Collection
    {
        $ids = $specialties->pluck('id');
        $key = fn($x) => $x->specialty_id . '|' . $x->day->toDateString();
        $special = Vacancy::whereIn('specialty_id', $ids)->whereDate('day', '>=', $from)->whereDate('day', '<=', $to)->get()->keyBy($key);
        // Um encaminhamento interno não ocupa vaga: é a continuação da mesma visita
        $taken = Ticket::whereIn('specialty_id', $ids)->whereDate('day', '>=', $from)->whereDate('day', '<=', $to)
            ->where('status', '!=', 'anulado')->where('source', '!=', 'encaminhado')->get(['day', 'specialty_id', 'source'])->groupBy($key);
        $percent = Online::settings()['online_percent'];
        $doctors = self::doctorWeeks($ids);

        return $specialties->mapWithKeys(function (Specialty $s) use ($from, $to, $special, $taken, $percent, $doctors) {
            $days = [];
            for ($d = $from->copy()->startOfDay(); $d->lte($to); $d->addDay()) {
                $change = $special->get("{$s->id}|{$d->toDateString()}");
                $used = $taken->get("{$s->id}|{$d->toDateString()}", collect());
                $places = $change ? $change->places : (int) (($doctors[$s->id] ?? $s->week)[$d->dayOfWeekIso - 1] ?? 0);
                $online = $s->online ? intdiv($places * $percent, 100) : 0;
                $usedOnline = $used->where('source', 'online')->count();
                $days[$d->toDateString()] = [
                    'day'         => $d->toDateString(),
                    'places'      => $places,
                    'taken'       => $used->count(),
                    'online'      => $online,
                    'online_left' => max(0, min($online - $usedOnline, $places - $used->count())),
                    'changed'     => (bool) $change,
                    'note'        => $change?->note,
                ];
            }

            return [$s->id => $days];
        });
    }
}
