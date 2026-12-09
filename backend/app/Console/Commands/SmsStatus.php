<?php

namespace App\Console\Commands;

use App\Support\Sms;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SmsStatus extends Command
{
    protected $signature = 'sms:estado {quantos=5}';
    protected $description = 'Últimos SMS e o que a MaisSMS diz da entrega de cada um';

    public function handle(): void
    {
        foreach (DB::table('sms_messages')->latest('id')->limit((int) $this->argument('quantos'))->get() as $m) {
            $this->line("{$m->created_at}  {$m->phone}  {$m->kind}  {$m->status}" . ($m->error ? "  ({$m->error})" : ''));
            $this->line('    MaisSMS: ' . ($m->reference ? json_encode(Sms::status($m->reference), JSON_UNESCAPED_UNICODE) : 'sem número da mensagem'));
        }
    }
}
