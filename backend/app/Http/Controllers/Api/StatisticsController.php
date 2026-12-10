<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class StatisticsController extends Controller
{
    /** Resumo por especialidade entre duas datas (por omissão, hoje). */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => 'nullable|date',
            'to'   => 'nullable|date|after_or_equal:from',
        ]);
        $from = Carbon::parse($data['from'] ?? today())->startOfDay();
        $to   = Carbon::parse($data['to'] ?? $from)->startOfDay();
        abort_if($from->diffInDays($to) > 366, 422, 'Escolha um período até um ano.');

        $tickets = Ticket::whereDate('day', '>=', $from)->whereDate('day', '<=', $to)
            ->get(['id', 'day', 'specialty_id', 'doctor_id', 'status', 'outcome', 'arrived_at', 'called_at', 'started_at', 'finished_at']);
        $names = Specialty::pluck('name', 'id');
        $doctors = User::pluck('name', 'id');

        return response()->json([
            'from'        => $from->toDateString(),
            'to'          => $to->toDateString(),
            'total'       => $this->summary($tickets),
            'specialties' => $tickets->groupBy('specialty_id')
                ->map(fn($g, $id) => ['id' => $id, 'name' => $names[$id] ?? '—'] + $this->summary($g))
                ->sortBy('name')->values(),
            // Quem chamou: atendidos, faltas às suas chamadas e como acabaram as consultas
            'doctors'     => $tickets->whereNotNull('doctor_id')->groupBy('doctor_id')
                ->map(fn($g, $id) => ['id' => $id, 'name' => $doctors[$id] ?? '—'] + $this->summary($g) + [
                    'returns'  => $g->where('outcome', 'retorno')->count(),
                    'referred' => $g->where('outcome', 'encaminhado')->count(),
                    'per_day'  => round($g->where('status', 'concluido')->count() / max(1, $g->pluck('day')->map->toDateString()->unique()->count()), 1),
                ])->sortBy('name')->values(),
            'days'        => $tickets->groupBy(fn($t) => $t->day->toDateString())
                ->map(fn($g, $day) => ['day' => $day] + $this->summary($g))->sortBy('day')->values(),
        ]);
    }

    private function summary(Collection $t): array
    {
        $done = $t->where('status', 'concluido');
        $avg = fn(Collection $minutes) => $minutes->isEmpty() ? null : (int) round($minutes->avg());

        return [
            'issued'      => $t->whereNotIn('status', ['anulado', 'marcado', 'reservado'])->count(),
            'reserved'    => $t->whereIn('status', ['marcado', 'reservado'])->count(),   // marcou ou tirou online e (ainda) não veio
            'triage'      => $t->where('status', 'triagem')->count(),
            'waiting'     => $t->where('status', 'espera')->count(),
            'in_office'   => $t->whereIn('status', ['chamado', 'consulta'])->count(),
            'attended'    => $done->count(),
            'missed'      => $t->where('status', 'faltou')->count(),
            // Da chegada até ser chamado; e da entrada no consultório até concluir
            'avg_wait'    => $avg($done->filter(fn($x) => $x->called_at)->map(fn($x) => $x->arrived_at->diffInMinutes($x->called_at))),
            'avg_consult' => $avg($done->filter(fn($x) => $x->started_at && $x->finished_at)->map(fn($x) => $x->started_at->diffInMinutes($x->finished_at))),
        ];
    }
}
