<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Call extends Model
{
    protected $fillable = ['ticket_id', 'destination', 'called_by'];

    public function ticket()
    {
        return $this->belongsTo(Ticket::class);
    }

    // Quantas vezes o painel repete o anúncio de cada chamada
    public static function announceTimes(): int
    {
        return max(1, min(5, (int) Setting::get('call_announce_times', 2)));
    }

    /** Vai para ecrãs públicos: só a senha e o nome abreviado, nunca dados clínicos. */
    public function toBroadcast(): array
    {
        $this->loadMissing('ticket.patient');

        return [
            'id'             => $this->id,
            'number'         => $this->ticket->number,
            'name'           => $this->ticket->patient->publicName(),
            'specialty_id'   => $this->ticket->specialty_id,
            'destination'    => $this->destination,
            'announce_times' => self::announceTimes(),
            'created_at'     => $this->created_at->toISOString(),
        ];
    }
}
