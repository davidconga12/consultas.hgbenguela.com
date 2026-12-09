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
            User::orderBy('name')->get()->map(fn($u) => $this->fmt($u))
        );
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'     => 'required|string|max:255',
            'email'    => 'required|email|unique:users',
            'password' => 'required|string|min:8',
            'role'     => ['required', Rule::in(User::ROLES)],
            'active'   => 'boolean',
        ]);

        $user = User::create($validated);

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
        ]);

        // Campo vazio = manter a senha actual
        if (empty($validated['password'])) {
            unset($validated['password']);
        }

        $user->update($validated);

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
            'active_sessions' => $u->tokens()
                ->where(fn($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->count(),
            'last_used_at' => $u->tokens()->max('last_used_at'),
            'created_at' => $u->created_at->toISOString(),
        ];
    }
}
