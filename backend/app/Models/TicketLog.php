<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TicketLog extends Model
{
    public $timestamps = false;

    protected $fillable = ['ticket_id', 'action', 'user_name', 'created_at'];

    protected $casts = ['created_at' => 'datetime'];
}
