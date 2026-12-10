<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(
            User::with('specialties')->orderBy('name')->get()->map(fn($u) => $this->fmt($u))
        );
    }

    /** Ficha do médico: n.º da Ordem, telefone e especialidades. */
    private static function doctorRules(): array
    {
        return [
            'license'         => 'sometimes|nullable|string|max:30',
            'phone'           => 'sometimes|nullable|string|max:20',
            'specialty_ids'   => 'sometimes|array',
            'specialty_ids.*' => 'integer|exists:specialties,id',
            // Horário: { especialidade: [doentes de segunda a domingo] }; sem horário, conta só a especialidade
            'schedule'        => 'sometimes|nullable|array',
            'schedule.*'      => 'nullable|array|size:7',
            'schedule.*.*'    => 'integer|between:0,200',
        ];
    }

    /** Só os médicos têm especialidades; mudar de perfil tira-as. */
    private function saveSpecialties(User $user, array $validated): void
    {
        if (! $user->isDoctor()) {
            $user->specialties()->detach();
        } elseif (array_key_exists('specialty_ids', $validated)) {
            $schedule = $validated['schedule'] ?? [];
            $user->specialties()->sync(collect($validated['specialty_ids'])->mapWithKeys(fn($id) => [
                $id => ['week' => isset($schedule[$id]) ? json_encode(array_map('intval', $schedule[$id])) : null],
            ])->all());
        }
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'     => 'required|string|max:255',
            'email'    => 'required|email|unique:users',
            'password' => 'required|string|min:8',
            'role'     => ['required', Rule::in(User::ROLES)],
            'active'   => 'boolean',
        ] + self::doctorRules(), ['specialty_ids.*.exists' => 'Uma das especialidades não existe.']);

        $user = User::create(collect($validated)->except(['specialty_ids', 'schedule'])->all());
        $this->saveSpecialties($user, $validated);

        return response()->json($this->fmt($user), 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'name'     => 'sometimes|string|max:255',
            'email'    => ['sometimes', 'email', Rule::unique('users')->ignore($user->id)],
            'password' => 'sometimes|nullable|string|min:8',
            'role'     => ['sometimes', Rule::in(User::ROLES)],
            'active'   => 'sometimes|boolean',
        ] + self::doctorRules(), ['specialty_ids.*.exists' => 'Uma das especialidades não existe.']);

        // Campo vazio = manter a senha actual
        if (empty($validated['password'])) {
            unset($validated['password']);
        }

        $user->update(collect($validated)->except(['specialty_ids', 'schedule'])->all());
        $this->saveSpecialties($user, $validated);

        // Desactivar ou mudar a senha termina as sessões abertas (ex. tablet roubado)
        if (($user->wasChanged('active') && ! $user->active) || $user->wasChanged('password')) {
            $user->revokeAllAccess();
        }

        return response()->json($this->fmt($user->fresh()));
    }

    public function destroy(User $user): JsonResponse
    {
        if ($user->id === request()->user()->id) {
            return response()->json(['message' => 'Não pode eliminar a sua própria conta.'], 422);
        }
        $user->revokeAllAccess();
        $user->delete();
        return response()->json(null, 204);
    }

    // "Terminar sessões": desliga o utilizador em todos os dispositivos
    public function revokeSessions(User $user): JsonResponse
    {
        $count = $user->revokeAllAccess();

        return response()->json(['revoked' => $count, 'user' => $this->fmt($user->fresh())]);
    }

    private function fmt(User $u): array
    {
        return [
            'id'         => $u->id,
            'name'       => $u->name,
            'email'      => $u->email,
            'role'       => $u->role,
            'role_label' => $u->role_label,
            'active'     => $u->active,
            'license'    => $u->license,
            'phone'      => $u->phone,
            'specialties' => $u->specialties()->orderBy('name')->get(['specialties.id', 'name'])
                ->map(fn($s) => ['id' => $s->id, 'name' => $s->name, 'week' => $s->pivot->week ? json_decode($s->pivot->week, true) : null])->values(),
            'active_sessions' => $u->tokens()
                ->where(fn($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->count(),
            'last_used_at' => $u->tokens()->max('last_used_at'),
            'created_at' => $u->created_at->toISOString(),
        ];
    }
}
