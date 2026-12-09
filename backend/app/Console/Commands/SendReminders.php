<?php

namespace App\Console\Commands;

use App\Models\Ticket;
use App\Support\Online;
use App\Support\Sms;
use App\Support\Vagas;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class SendReminders extends Command
{
    protected $signature = 'lembretes';
    protected $description = 'SMS na véspera a quem tem consulta marcada';

    public function handle(): void
    {
        if (! Online::settings()['sms_reminder'] || ! Sms::available()) {
            return;
        }
        $sent = 0;
        $tickets = Ticket::with(['patient', 'specialty'])->whereDate('day', today()->addDay())->where('status', 'marcado')
            ->whereNull('reminded_at')->where('created_at', '<', today())->get();   // quem marcou hoje ainda se lembra
        foreach ($tickets as $t) {
            $phone = $t->phone ?? Sms::phone($t->patient->phone);
            // Dia entretanto fechado: é a recepção que muda a marcação
            if (! $phone || Vagas::day($t->specialty, $t->day)['places'] === 0) {
                continue;
            }
            // Marca antes de enviar: se correr duas vezes ao mesmo tempo, ninguém recebe dois
            $mine = Ticket::whereKey($t->id)->whereNull('reminded_at')->where('status', 'marcado')->update(['reminded_at' => now()]);
            if (! $mine) {
                continue;
            }
            $ok = Sms::send($phone, $this->text($t), 'lembrete');
            $ok ? $sent++ : Ticket::whereKey($t->id)->update(['reminded_at' => null]);
        }
        $this->info("{$sent} lembretes enviados.");
    }

    /** Sem acentos e até 160 letras, para ser um só SMS. */
    private function text(Ticket $t): string
    {
        $name = Str::limit(Str::ascii($t->specialty->name), 20, '');
        $site = preg_replace('#^https?://#', '', rtrim((string) config('app.url'), '/'));

        return "HGB: consulta de {$name} amanha, {$t->day->format('d/m')}. Tire a senha nesse dia, ou desmarque, em {$site}/senha/{$t->token}";
    }
}
