<?php

namespace App\Http\Middleware;

use App\Models\Device;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Com "só aparelhos autorizados" ligado, só os aparelhos aprovados em Configurações usam o sistema. */
class EnsureDeviceAllowed
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! Device::locked()) {
            return $next($request);
        }
        $device = Device::current($request);
        if (! $device?->approved_at) {
            return response()->json(['code' => 'device_blocked', 'message' => 'Este aparelho ainda não está autorizado.'], 403);
        }
        if (! $device->last_seen_at || $device->last_seen_at->lt(now()->subMinutes(5))) {
            $device->forceFill(['last_seen_at' => now(), 'ip' => $request->ip()])->save();
        }

        return $next($request);
    }
}
