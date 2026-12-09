<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Support\Painel;
use App\Support\Vagas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** Consultas marcadas para outros dias (a marcação em si faz-se em TicketController::store). */
class BookingController extends Controller
{
    /** Quantas há em cada dia e a lista do dia escolhido (por omissão, o primeiro com marcações). */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['day' => 'nullable|date_format:Y-m-d', 'specialty_id' => 'nullable|integer']);
        $query = fn() => Ticket::where('status', 'marcado')->whereDate('day', '>', today())
            ->when($data['specialty_id'] ?? null, fn($q, $id) => $q->where('specialty_id', $id));

        $booked = $query()->get(['day', 'specialty_id']);
        $places = Vagas::between(Specialty::whereIn('id', $booked->pluck('specialty_id')->unique())->get(), today(), $booked->max('day') ?? today());
        $days = $booked->groupBy(fn(Ticket $t) => $t->day->toDateString())->sortKeys()->map(fn($list, $day) => [
            'day'   => $day,
            'count' => $list->count(),
            // O dia fechou depois de haver marcações: é preciso mudá-las
            'closed' => $list->pluck('specialty_id')->unique()->filter(fn($id) => $places[$id][$day]['places'] === 0)->values(),
        ])->values();

        $day = $data['day'] ?? $days->first()['day'] ?? null;
        $tickets = $day
            ? $query()->whereDate('day', $day)->with(['patient', 'specialty', 'office', 'doctor'])->orderBy('specialty_id')->orderBy('id')->get()
            : collect();

        return response()->json(['day' => $day, 'days' => $days, 'tickets' => $tickets->map(fn(Ticket $t) => $t->present($request->user()))]);
    }

    /** Dias em que esta especialidade tem consultas, para escolher a data. */
    public function days(Specialty $specialty): JsonResponse
    {
        $days = Vagas::between(collect([$specialty]), today()->addDay(), today()->addDays(Ticket::BOOKING_DAYS))[$specialty->id];

        return response()->json(collect($days)->filter(fn($d) => $d['places'] > 0)
            ->map(fn($d) => ['day' => $d['day'], 'places' => max(0, $d['places'] - $d['taken']), 'note' => $d['note']])->values());
    }

    /** Mudar a marcação de dia. O endereço da página do paciente continua o mesmo. */
    public function move(Request $request, Ticket $ticket): JsonResponse
    {
        $data = $request->validate(['day' => Ticket::dayRules()]);
        DB::transaction(function () use ($request, $ticket, $data) {
            $specialty = Specialty::whereKey($ticket->specialty_id)->lockForUpdate()->firstOrFail();
            $fresh = Ticket::whereKey($ticket->id)->lockForUpdate()->firstOrFail();
            abort_unless($fresh->status === 'marcado' && $fresh->day->gte(today()), 409, 'Esta marcação já não pode ser mudada.');
            $day = Carbon::parse($data['day']);
            abort_if($fresh->day->isSameDay($day), 422, 'A marcação já é para esse dia.');
            $extra = Vagas::ensure($specialty, $day, $request->boolean('extra'));
            Ticket::ensureNone($fresh->patient_id, $specialty, $day, $fresh->id);
            $before = $fresh->day->format('d/m/Y');
            $fresh->update(['day' => $day->toDateString(), 'reminded_at' => null]);
            $fresh->log("Marcação mudada de {$before} para {$day->format('d/m/Y')}" . ($extra ? ' (extra, sem vagas)' : ''), $request->user());
        });
        Painel::changed();

        return response()->json($ticket->fresh()->present($request->user()));
    }
}
