<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

// ->middleware('role:medico,enfermagem') — o administrador passa sempre
class EnsureUserHasRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        abort_unless($user && ($user->isAdmin() || in_array($user->role, $roles, true)), 403, 'O seu perfil não pode fazer isto.');

        return $next($request);
    }
}
