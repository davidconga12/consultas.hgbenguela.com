<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Patient;
use App\Models\Ticket;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PatientController extends Controller
{
    private const CLINICAL = ['blood_type', 'allergies', 'notes'];

    public const MESSAGES = ['bi.unique' => 'Já existe um paciente com este BI. Procure-o pelo número do BI.'];

    public static function rules(?Patient $patient = null): array
    {
        return [
            'name'            => [...($patient ? ['sometimes'] : []), 'required', 'string', 'max:255'],
            'bi'              => ['nullable', 'string', 'max:20', Rule::unique('patients', 'bi')->ignore($patient?->id)],
            'birth_date'      => 'nullable|date|before_or_equal:today|after:1900-01-01',
            'sex'             => 'nullable|in:F,M',
            'phone'           => 'nullable|string|max:20',
            'address'         => 'nullable|string|max:500',
            'companion_name'  => 'nullable|string|max:255',
            'companion_phone' => 'nullable|string|max:20',
            'blood_type'      => 'nullable|in:A+,A-,B+,B-,AB+,AB-,O+,O-',
            'allergies'       => 'nullable|string|max:1000',
            'notes'           => 'nullable|string|max:2000',
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search'));
        $patients = Patient::query()
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $search) . '%';
                $q->where(fn($q) => $q
                    ->whereRaw("name LIKE ? ESCAPE '!'", [$like])
                    ->orWhereRaw("phone LIKE ? ESCAPE '!'", [$like])
                    ->orWhere('bi', $search)
                    ->orWhere('code', strtoupper($search)));
            })
            ->orderByDesc('updated_at')->orderByDesc('id')
            ->paginate(30);

        $patients->through(fn($p) => $this->present($p, $request));

        return response()->json($patients);
    }

    public function store(Request $request): JsonResponse
    {
        $patient = Patient::create(self::allowed($request, $request->validate(self::rules(), self::MESSAGES)));

        return response()->json($this->present($patient, $request), 201);
    }

    public function show(Request $request, Patient $patient): JsonResponse
    {
        $user = $request->user();
        abort_unless($patient->isVisibleTo($user), 403, 'Este paciente não está no seu consultório.');

        $tickets = $patient->tickets()->with(['patient', 'specialty', 'office', 'doctor', 'logs'])
            ->orderByDesc('id')->limit(50)->get()
            ->map(fn(Ticket $t) => $t->present($user) + ['logs' => $t->logs->map->only(['action', 'user_name', 'created_at'])]);

        return response()->json($this->present($patient, $request) + ['tickets' => $tickets]);
    }

    public function update(Request $request, Patient $patient): JsonResponse
    {
        $patient->update(self::allowed($request, $request->validate(self::rules($patient), self::MESSAGES)));

        return response()->json($this->present($patient, $request));
    }

    public function destroy(Patient $patient): JsonResponse
    {
        abort_if($patient->tickets()->exists(), 422, 'Este paciente já tem atendimentos registados e não pode ser eliminado.');
        $patient->delete();

        return response()->json(null, 204);
    }

    /** A recepção grava a identificação, não os dados clínicos. */
    public static function allowed(Request $request, array $data): array
    {
        return $request->user()->isReception() ? array_diff_key($data, array_flip(self::CLINICAL)) : $data;
    }

    private function present(Patient $patient, Request $request): array
    {
        return self::allowed($request, $patient->withoutRelations()->toArray());
    }
}
