<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Specialty;
use App\Models\Vacancy;
use App\Support\Painel;
use App\Support\Vagas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class VacancyController extends Controller
{
    /** Uma semana de vagas, a partir da segunda-feira da data pedida. */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['day' => 'nullable|date|after:2020-01-01|before:2100-01-01']);
        $from = Carbon::parse($data['day'] ?? today())->startOfWeek(Carbon::MONDAY);
        $specialties = Specialty::where('active', true)->orderBy('name')->get();
        $days = Vagas::between($specialties, $from, $from->copy()->addDays(6));

        return response()->json([
            'from' => $from->toDateString(), 'today' => today()->toDateString(),
            'specialties' => $specialties->map(fn(Specialty $s) => $s->only(['id', 'name', 'code', 'online']) + ['days' => array_values($days[$s->id])]),
        ]);
    }

    /** Mudar as vagas de um dia; com places a null, volta ao normal da semana. */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'specialty_id' => 'required|exists:specialties,id',
            'day'          => 'required|date_format:Y-m-d|after_or_equal:today|before:+1 year',
            'places'       => 'present|nullable|integer|between:0,1000',
            'note'         => 'nullable|string|max:120',
        ], ['day.after_or_equal' => 'Não se podem mudar as vagas de um dia que já passou.']);

        $row = Vacancy::where('specialty_id', $data['specialty_id'])->whereDate('day', $data['day']);
        if ($data['places'] === null) {
            $row->delete();
        } else {
            $values = ['places' => $data['places'], 'note' => $data['note'] ?? null];
            $row->first()?->update($values) ?? Vacancy::create($values + ['specialty_id' => $data['specialty_id'], 'day' => $data['day']]);
        }
        Painel::changed();

        return response()->json(Vagas::day(Specialty::find($data['specialty_id']), Carbon::parse($data['day'])));
    }
}
