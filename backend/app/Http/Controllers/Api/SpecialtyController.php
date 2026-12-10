<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Specialty;
use App\Support\Painel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SpecialtyController extends Controller
{
    public function index(): JsonResponse
    {
        $specialties = Specialty::orderBy('name')->get();
        $doctors = \App\Support\Vagas::doctorWeeks($specialties->pluck('id'));

        // doctor_week: as vagas normais vêm dos horários dos médicos (null = das da especialidade)
        return response()->json($specialties->map(fn(Specialty $s) => $s->toArray() + ['doctor_week' => $doctors[$s->id] ?? null]));
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(Specialty::create($this->validated($request))->fresh(), 201);
    }

    public function update(Request $request, Specialty $specialty): JsonResponse
    {
        $specialty->update($this->validated($request, $specialty));
        Painel::changed();

        return response()->json($specialty);
    }

    public function destroy(Specialty $specialty): JsonResponse
    {
        abort_if($specialty->tickets()->exists(), 422, 'Esta especialidade já tem senhas registadas. Desactive-a em vez de a eliminar.');
        $specialty->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request, ?Specialty $specialty = null): array
    {
        if ($request->has('code')) {
            $request->merge(['code' => mb_strtoupper(trim((string) $request->input('code')))]);
        }
        $need = $specialty ? 'sometimes' : 'required';

        return $request->validate([
            'name'        => [$need, 'string', 'max:100'],
            'code'        => [$need, 'regex:/^[A-Z]{2,5}$/', Rule::unique('specialties')->ignore($specialty?->id)],
            'avg_minutes' => 'sometimes|integer|between:1,240',
            'active'      => 'sometimes|boolean',
            'online'      => 'sometimes|boolean',
            'week'        => 'sometimes|array|size:7',
            'week.*'      => 'integer|between:0,1000',
        ], ['code.regex' => 'A sigla tem de ter 2 a 5 letras sem acentos, por exemplo CAR.', 'code.unique' => 'Essa sigla já está em uso.']);
    }
}
