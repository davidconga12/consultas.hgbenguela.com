<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

// Ligar uma TV por código QR: a TV (/tv) mostra um código, o administrador
// lê-o com o telemóvel e escolhe o painel; a TV vê a escolha e abre-o.
class TvPairingController extends Controller
{
    private const TTL_MINUTES = 15;
    private const ALPHABET    = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    private const SCREENS     = ['/painel'];

    // TV: pede um código novo
    public function create(): JsonResponse
    {
        do {
            $code = collect(range(1, 6))->map(fn() => self::ALPHABET[random_int(0, 31)])->implode('');
        } while (Cache::has($this->key($code)));

        $token = Str::random(40);
        Cache::put($this->key($code), ['token' => hash('sha256', $token), 'path' => null], now()->addMinutes(self::TTL_MINUTES));

        return response()->json(['code' => $code, 'token' => $token, 'expires_in' => self::TTL_MINUTES * 60], 201);
    }

    // TV: verifica se já foi escolhido o painel
    public function status(Request $request, string $code): JsonResponse
    {
        $pairing = Cache::get($this->key($code));
        if (! $pairing) {
            return response()->json(['message' => 'Código expirado'], 404);
        }
        if (! hash_equals($pairing['token'], hash('sha256', (string) $request->query('token')))) {
            return response()->json(['message' => 'Token inválido'], 403);
        }
        if ($pairing['path']) {
            Cache::forget($this->key($code));
        }

        return response()->json(['path' => $pairing['path']]);
    }

    // Administrador: liga a TV a um painel
    public function connect(Request $request, string $code): JsonResponse
    {
        $data = $request->validate(['path' => 'required|string|max:500']);

        $pairing = Cache::get($this->key($code));
        if (! $pairing) {
            return response()->json(['message' => 'Código expirado — a TV vai mostrar um código novo, leia-o outra vez.'], 404);
        }

        $path = self::screenPath($data['path']);
        if (! $path) {
            return response()->json(['message' => 'Painel inválido'], 422);
        }

        $pairing['path'] = $path;
        Cache::put($this->key($code), $pairing, now()->addMinutes(self::TTL_MINUTES));

        return response()->json(['path' => $path]);
    }

    /** Só caminhos locais de ecrãs de quiosque (ex. /painel?especialidades=1,2). */
    public static function screenPath(string $value): ?string
    {
        if (! str_starts_with($value, '/') || str_contains($value, '//') || str_contains($value, '\\')) {
            return null;
        }
        $path = parse_url($value, PHP_URL_PATH) ?: '';
        foreach (self::SCREENS as $screen) {
            if ($path === $screen || str_starts_with($path, $screen . '/')) {
                return $value;
            }
        }
        return null;
    }

    private function key(string $code): string
    {
        return 'tv-pair:' . strtoupper($code);
    }
}
