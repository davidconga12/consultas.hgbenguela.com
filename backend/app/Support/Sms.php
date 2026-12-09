<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * SMS pela MaisSMS (a mesma conta do app.hgbenguela.com). Sem chave, num
 * computador de desenvolvimento, nada é enviado: o texto fica só no log.
 */
class Sms
{
    /** Telemóvel angolano em 9 algarismos ("+244 923 000 000" → "923000000"), ou null. */
    public static function phone(?string $raw): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $raw);
        $digits = preg_replace('/^(00)?244(?=9\d{8}$)/', '', $digits);

        return preg_match('/^9\d{8}$/', $digits) ? $digits : null;
    }

    public static function simulated(): bool
    {
        return ! config('services.maissms.key') && app()->environment('local', 'testing');
    }

    public static function available(): bool
    {
        return (bool) config('services.maissms.key') || self::simulated();
    }

    /** Devolve false se não foi possível enviar (falha, sem chave ou limite do dia). */
    public static function send(string $phone, string $text, string $kind): bool
    {
        if (self::simulated()) {
            Log::info("SMS simulado para {$phone}: {$text}");

            return self::record($phone, $kind, 'simulado');
        }
        if (! self::available()) {
            return self::record($phone, $kind, 'falhou', 'Sem chave MAISSMS_API_KEY');
        }
        // Travão de custos: ninguém gasta o saldo do hospital num dia
        if (DB::table('sms_messages')->where('status', 'enviado')->where('created_at', '>=', today())->count() >= config('services.maissms.daily_limit')) {
            return self::record($phone, $kind, 'falhou', 'Limite diário de SMS');
        }

        try {
            $response = Http::withToken(config('services.maissms.key'))->acceptJson()->timeout(15)
                ->post(config('services.maissms.url'), ['to' => "+244{$phone}", 'message' => $text, 'sender' => config('services.maissms.sender')]);
        } catch (\Throwable $e) {
            return self::record($phone, $kind, 'falhou', $e->getMessage());
        }

        return $response->successful()
            ? self::record($phone, $kind, 'enviado')
            : self::record($phone, $kind, 'falhou', "HTTP {$response->status()} " . $response->json('message'));
    }

    private static function record(string $phone, string $kind, string $status, ?string $error = null): bool
    {
        DB::table('sms_messages')->insert([
            'phone' => $phone, 'kind' => $kind, 'status' => $status,
            'error' => $error ? mb_substr($error, 0, 255) : null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        if ($error) {
            Log::warning("SMS ({$kind}) não enviado: {$error}");
        }

        return $status !== 'falhou';
    }
}
