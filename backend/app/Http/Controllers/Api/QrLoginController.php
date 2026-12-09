<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

// Entrar com código QR: o ecrã (ex. TV) mostra um código na página de login,
// a pessoa lê-o com o telemóvel onde já tem sessão e confirma; o ecrã recebe
// uma sessão dessa conta. Só o ecrã que pediu o código (tem o token) a recebe.
class QrLoginController extends Controller
{
    private const TTL_MINUTES = 3;

    // Ecrã: pede um código novo
    public function create(Request $request): JsonResponse
    {
        $code  = Str::random(24);
        $token = Str::random(40);
        Cache::put($this->key($code), [
            'token'      => hash('sha256', $token),
            'user_id'    => null,
            'denied'     => false,
            'agent'      => Str::limit((string) $request->userAgent(), 200, ''),
            'ip'         => $request->ip(),
            'created_at' => now()->toIso8601String(),
        ], now()->addMinutes(self::TTL_MINUTES));

        return response()->json(['code' => $code, 'token' => $token, 'expires_in' => self::TTL_MINUTES * 60], 201);
    }

    // Ecrã: espera pela confirmação; recebe a sessão uma única vez
    public function status(Request $request, string $code): JsonResponse
    {
        $login = Cache::get($this->key($code));
        if (! $login) {
            return response()->json(['message' => 'Código expirado'], 404);
        }
        if (! hash_equals($login['token'], hash('sha256', (string) $request->query('token')))) {
            return response()->json(['message' => 'Token inválido'], 403);
        }
        if ($login['denied']) {
            Cache::forget($this->key($code));
            return response()->json(['status' => 'denied']);
        }
        if (! $login['user_id']) {
            return response()->json(['status' => 'pending']);
        }

        // Usado uma vez só (dois pedidos ao mesmo tempo: só um leva a sessão)
        if (! Cache::pull($this->key($code))) {
            return response()->json(['message' => 'Código expirado'], 404);
        }
        $user = User::find($login['user_id']);
        if (! $user || ! $user->active) {
            return response()->json(['status' => 'denied']);
        }

        $token = $user->createToken('api-token-qr', ['*'], now()->addHours(12))->plainTextToken;

        return response()->json([
            'status' => 'approved',
            'token'  => $token,
            'user'   => AuthController::userPayload($user->load('office')),
        ]);
    }

    // Telemóvel: que ecrã está a pedir (para a pessoa confirmar que é o que tem à frente)
    public function show(string $code): JsonResponse
    {
        $login = Cache::get($this->key($code));
        if (! $login || $login['user_id'] || $login['denied']) {
            return response()->json(['message' => 'Código expirado ou já usado — gere um código novo no ecrã.'], 404);
        }

        return response()->json([
            'agent'      => $login['agent'],
            'ip'         => $login['ip'],
            'created_at' => $login['created_at'],
        ]);
    }

    // Telemóvel: confirmar (entra o ecrã com esta conta) ou recusar
    public function approve(Request $request, string $code): JsonResponse
    {
        $data  = $request->validate(['approve' => 'required|boolean']);
        $lock  = Cache::lock($this->key($code) . ':lock', 5);
        if (! $lock->get()) {
            return response()->json(['message' => 'Tente outra vez.'], 409);
        }
        try {
            $login = Cache::get($this->key($code));
            if (! $login || $login['user_id'] || $login['denied']) {
                return response()->json(['message' => 'Código expirado ou já usado — gere um código novo no ecrã.'], 404);
            }
            if ($data['approve']) {
                $login['user_id'] = $request->user()->id;
            } else {
                $login['denied'] = true;
            }
            Cache::put($this->key($code), $login, now()->addMinutes(self::TTL_MINUTES));
        } finally {
            $lock->release();
        }

        return response()->json(['status' => $data['approve'] ? 'approved' : 'denied']);
    }

    private function key(string $code): string
    {
        return 'qr-login:' . $code;
    }
}
