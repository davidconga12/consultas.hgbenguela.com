<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/** Aviso sem dados (o canal é público): cada ecrã vai buscar o que pode ver. */
class QueueChanged implements ShouldBroadcastNow
{
    use Dispatchable;

    public function broadcastOn(): array { return [new Channel('vez.fila')]; }

    public function broadcastAs(): string { return 'queue.changed'; }

    public function broadcastWith(): array { return ['at' => now()->toISOString()]; }
}
