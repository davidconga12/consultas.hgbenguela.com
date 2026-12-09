<?php

namespace App\Support;

use App\Models\Ticket;

/** Quantas pessoas estão à frente e quanto falta, mais ou menos. */
class Estimate
{
    /** ['ahead' => int, 'minutes' => int] ou null se a senha já não está à espera. */
    public static function for(Ticket $ticket): ?array
    {
        if (! in_array($ticket->status, ['reservado', 'triagem', 'espera'], true)) {
            return null;
        }
        $same = fn() => Ticket::today()->where('specialty_id', $ticket->specialty_id);

        if ($ticket->status === 'espera') {
            $ahead = (int) $same()->where('status', 'espera')->inQueueOrder()->pluck('id')->search($ticket->id);
        } else {
            // Ainda sem cor de triagem: conta quem tirou senha antes, mais os casos urgentes
            $present = $ticket->status === 'reservado' ? ['reservado', 'triagem', 'espera'] : ['triagem', 'espera'];
            $ahead = $same()->whereIn('status', $present)->whereKeyNot($ticket->id)
                ->where(fn($q) => $q->where('queued_at', '<', $ticket->queued_at)
                    ->orWhere(fn($q) => $q->where('queued_at', $ticket->queued_at)->where('id', '<', $ticket->id))
                    ->orWhereIn('triage_priority', ['vermelho', 'laranja', 'amarelo']))
                ->count();
        }

        $done = $same()->where('status', 'concluido')->whereNotNull('started_at')->whereNotNull('finished_at')->get(['started_at', 'finished_at']);
        $average = $done->count() >= 3
            ? max(1, $done->avg(fn($t) => $t->started_at->diffInMinutes($t->finished_at)))
            : $ticket->specialty->avg_minutes;
        // Consultórios que já chamaram hoje esta especialidade
        $offices = max(1, $same()->whereNotNull('office_id')->distinct()->count('office_id'));
        $busy = $same()->whereIn('status', ['chamado', 'consulta'])->count() >= $offices ? 0.5 : 0;

        return ['ahead' => $ahead, 'minutes' => (int) round(($ahead / $offices + $busy) * $average)];
    }
}
