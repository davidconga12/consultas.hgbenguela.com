<?php

namespace App\Support;

use App\Models\Setting;
use App\Models\Specialty;
use Illuminate\Support\Carbon;

/** Regras das senhas tiradas pela internet. */
class Online
{
    public static function settings(): array
    {
        return [
            'online_enabled'  => Setting::get('online_enabled', '0') === '1',
            'online_percent'  => (int) Setting::get('online_percent', 50),
            'online_from'     => Setting::get('online_from', '06:00'),
            'online_until'    => Setting::get('online_until', '12:00'),
            'online_days'     => (int) Setting::get('online_days', 30),        // marcar até quantos dias antes; 0 = só para hoje
            'sms_reminder'    => Setting::get('sms_reminder', '1') === '1',    // SMS na véspera da consulta marcada
        ];
    }

    /** Porque a página não funciona de todo, nem para marcar (null = funciona). */
    public static function offReason(): ?string
    {
        return self::settings()['online_enabled'] && Sms::available() ? null
            : 'As senhas online não estão a funcionar. Dirija-se à recepção das Consultas Externas.';
    }

    /** Porque não se pode tirar senha para hoje (null = está aberto). As marcações não têm horário. */
    public static function closedReason(): ?string
    {
        if ($off = self::offReason()) {
            return $off;
        }
        $s = self::settings();
        $time = now()->format('H:i');
        if ($time < $s['online_from']) {
            return "As senhas de hoje abrem às {$s['online_from']}.";
        }
        if ($time >= $s['online_until']) {
            return "As senhas online de hoje fecharam às {$s['online_until']}. Há senhas na recepção do hospital.";
        }

        return null;
    }

    /** Lugares online que ainda há nesse dia nesta especialidade. */
    public static function placesLeft(Specialty $specialty, Carbon $day): int
    {
        if (! $specialty->active || ! $specialty->online) {
            return 0;
        }

        return Vagas::day($specialty, $day)['online_left'];
    }

    /** Vai no QR da entrada. Muda todos os dias: uma fotografia antiga não serve para confirmar de casa. */
    public static function arrivalCode(): string
    {
        return substr(hash_hmac('sha256', 'chegada|' . today()->toDateString(), config('app.key')), 0, 12);
    }
}
