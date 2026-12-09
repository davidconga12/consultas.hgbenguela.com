<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

// Conta desactivada pelo admin deixa de funcionar de imediato, mesmo com
// sessões (tokens) ainda abertas — ex. tablet roubado.
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        // Só bloqueia contas explicitamente desactivadas (active = false)
        if ($user && $user->active === false) {
            $user->revokeAllAccess();

            return response()->json(['message' => 'Conta desactivada. Contacte o administrador.'], 401);
        }

        return $next($request);
    }
}
