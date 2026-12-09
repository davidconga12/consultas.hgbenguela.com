<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Office;
use App\Models\Ticket;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OfficeController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Office::with('specialties:id,name,code')->get()
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values());
    }

    public function store(Request $request): JsonResponse
    {
        return $this->save($request, new Office(), 201);
    }

    public function update(Request $request, Office $office): JsonResponse
    {
        return $this->save($request, $office, 200);
    }

    public function destroy(Office $office): JsonResponse
    {
        abort_if(Ticket::where('office_id', $office->id)->exists(), 422, 'Este consultório já tem atendimentos registados. Desactive-o em vez de o eliminar.');
        $office->delete();

        return response()->json(null, 204);
    }

    private function save(Request $request, Office $office, int $code): JsonResponse
    {
        $data = $request->validate([
            'name'            => [$office->exists ? 'sometimes' : 'required', 'string', 'max:100', Rule::unique('offices')->ignore($office->id)],
            'active'          => 'sometimes|boolean',
            'specialty_ids'   => 'sometimes|array',
            'specialty_ids.*' => 'integer|exists:specialties,id',
        ], ['name.unique' => 'Já existe um consultório com esse nome.']);
        $office->fill($data)->save();
        if (array_key_exists('specialty_ids', $data)) {
            $office->specialties()->sync($data['specialty_ids']);
        }

        return response()->json($office->fresh('specialties:id,name,code'), $code);
    }
}
