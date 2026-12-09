<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Specialty extends Model
{
    protected $fillable = ['name', 'code', 'avg_minutes', 'active', 'online', 'daily_places'];

    protected $casts = ['active' => 'boolean', 'avg_minutes' => 'integer', 'online' => 'boolean', 'daily_places' => 'integer'];

    public function offices()
    {
        return $this->belongsToMany(Office::class);
    }

    public function tickets()
    {
        return $this->hasMany(Ticket::class);
    }
}
