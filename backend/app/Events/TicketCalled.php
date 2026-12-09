<?php

namespace App\Events;

use App\Models\Call;
use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

class TicketCalled implements ShouldBroadcastNow
{
    use Dispatchable;

    public function __construct(public Call $call)
    {
    }

    public function broadcastOn(): array { return [new Channel('vez.fila')]; }

    public function broadcastAs(): string { return 'ticket.called'; }

    public function broadcastWith(): array { return ['call' => $this->call->toBroadcast()]; }
}
