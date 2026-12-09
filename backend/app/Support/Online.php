<?php

namespace App\Support;

use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;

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
            'online_weekends' => Setting::get('online_weekends', '0') === '1',
        ];
    }

    /** Porque não se pode tirar senha agora (null = está aberto). */
    public static function closedReason(): ?string
    {
        $s = self::settings();
        if (! $s['online_enabled'] || ! Sms::available()) {
            return 'As senhas online não estão a funcionar. Dirija-se à recepção das Consultas Externas.';
        }
        if (! $s['online_weekends'] && now()->isWeekend()) {
            return "Ao fim-de-semana não há senhas. Volte na segunda-feira a partir das {$s['online_from']}.";
        }
        $time = now()->format('H:i');
        if ($time < $s['online_from']) {
            return "As senhas de hoje abrem às {$s['online_from']}.";
        }
        if ($time >= $s['online_until']) {
            return "As senhas online de hoje fecharam às {$s['online_until']}. Há senhas na recepção do hospital.";
        }

        return null;
    }

    /** Lugares online que ainda há hoje nesta especialidade. */
    public static function placesLeft(Specialty $specialty): int
    {
        if (! $specialty->active || ! $specialty->online) {
            return 0;
        }
        $places = intdiv($specialty->daily_places * self::settings()['online_percent'], 100);
        $taken = Ticket::today()->where('specialty_id', $specialty->id)->where('source', 'online')->where('status', '!=', 'anulado')->count();

        return max(0, $places - $taken);
    }

    /** Vai no QR da entrada. Muda todos os dias: uma fotografia antiga não serve para confirmar de casa. */
    public static function arrivalCode(): string
    {
        return substr(hash_hmac('sha256', 'chegada|' . today()->toDateString(), config('app.key')), 0, 12);
    }
}
