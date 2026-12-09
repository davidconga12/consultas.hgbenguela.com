<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Call;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Painel da TV (público): só senhas, nomes abreviados e destinos. */
class DisplayController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $ids = array_filter(array_map('intval', explode(',', (string) $request->query('especialidades'))));

        $specialties = Specialty::where('active', true)->when($ids, fn($q) => $q->whereIn('id', $ids))->orderBy('name')->get();
        $tickets = Ticket::today()->with(['patient', 'office'])->whereIn('status', Ticket::OPEN)
            ->whereIn('specialty_id', $specialties->pluck('id'))->inQueueOrder()->get()->groupBy('specialty_id');
        $item = fn(Ticket $t) => [
            'id' => $t->id, 'number' => $t->number, 'name' => $t->patient->publicName(), 'office' => $t->office?->name,
        ];

        return response()->json([
            'specialties' => $specialties->map(function (Specialty $s) use ($tickets, $item) {
                $all = $tickets->get($s->id, collect());

                return [
                    'id' => $s->id, 'name' => $s->name, 'code' => $s->code,
                    'waiting'   => $all->where('status', 'espera')->values()->map($item),
                    'in_office' => $all->whereIn('status', ['chamado', 'consulta'])->values()->map($item),
                    'in_triage' => $all->where('status', 'triagem')->count(),
                ];
            }),
            'calls' => Call::with('ticket.patient')->where('created_at', '>=', today())
                ->when($ids, fn($q) => $q->whereHas('ticket', fn($q) => $q->whereIn('specialty_id', $ids)))
                ->latest('id')->limit(10)->get()->map->toBroadcast(),
        ]);
    }
}
