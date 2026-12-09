<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Manifest PWA dos ecrãs de quiosque (painel TV) com o link
// exacto do ecrã — "Instalar app" no tablet abre sempre com a mesma
// configuração (especialidades, nome) em ecrã inteiro.
class KioskManifestController extends Controller
{
    private const SCREENS = [
        '/painel'   => ['Painel TV',  'landscape', '#0a0d14'],
    ];

    public function show(Request $request): JsonResponse
    {
        $start = (string) $request->query('start', '/painel');
        $path  = parse_url($start, PHP_URL_PATH) ?: '/painel';

        $base = collect(array_keys(self::SCREENS))->first(fn($p) => $path === $p || str_starts_with($path, $p . '/'));
        if (! $base || str_contains($start, '//')) {
            $start = $base = '/painel';
        }
        [$label, $orientation, $color] = self::SCREENS[$base];

        parse_str((string) parse_url($start, PHP_URL_QUERY), $query);
        $name = trim(($query['nome'] ?? '') ?: $label);

        return response()->json([
            'name'             => "{$name} — Vez",
            'short_name'       => mb_substr($name, 0, 12),
            'id'               => $start,
            'start_url'        => $start,
            'scope'            => '/',
            'display'          => 'fullscreen',
            'orientation'      => $orientation,
            'background_color' => $color,
            'theme_color'      => $color,
            'icons'            => [
                ['src' => '/icon-192.png', 'sizes' => '192x192', 'type' => 'image/png'],
                ['src' => '/icon-512.png', 'sizes' => '512x512', 'type' => 'image/png'],
            ],
        ], 200, ['Content-Type' => 'application/manifest+json'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
}
