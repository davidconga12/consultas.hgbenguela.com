<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OnlineRequest extends Model
{
    public const MAX_ATTEMPTS = 5;

    protected $guarded = ['id'];

    protected $hidden = ['code_hash'];

    protected $casts = ['data' => 'array', 'expires_at' => 'datetime'];
}
