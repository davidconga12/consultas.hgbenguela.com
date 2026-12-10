<?php

namespace App\Console\Commands;

use App\Models\Setting;
use Illuminate\Console\Command;

/** Emergência: se o administrador perder o aparelho autorizado, volta a abrir o site a todos. */
class OpenDevices extends Command
{
    protected $signature = 'aparelhos:abrir';
    protected $description = 'Desliga "só aparelhos autorizados"';

    public function handle(): int
    {
        Setting::set('devices_only', '0');
        $this->info('O site voltou a abrir em todos os aparelhos.');

        return self::SUCCESS;
    }
}
