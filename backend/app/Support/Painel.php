<?php

namespace App\Support;

use App\Events\QueueChanged;
use App\Events\TicketCalled;
use App\Models\Call;

/**
 * Avisos em tempo real. Se o servidor de tempo real estiver em baixo a acção
 * já ficou gravada: regista-se o erro e o atendimento continua (os ecrãs
 * actualizam-se sozinhos de tempos a tempos).
 */
class Painel
{
    public static function changed(): void
    {
        rescue(fn() => event(new QueueChanged()));
    }

    public static function called(Call $call): void
    {
        rescue(fn() => event(new TicketCalled($call)));
        self::changed();
    }
}
