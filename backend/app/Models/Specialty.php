<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Specialty extends Model
{
    protected $fillable = ['name', 'code', 'avg_minutes', 'active', 'online', 'week'];

    protected $casts = ['active' => 'boolean', 'avg_minutes' => 'integer', 'online' => 'boolean', 'week' => 'array'];

    // Segunda a sexta 30 consultas; fim-de-semana fechado
    protected $attributes = ['week' => '[30,30,30,30,30,0,0]'];

    public function offices()
    {
        return $this->belongsToMany(Office::class);
    }

    public function tickets()
    {
        return $this->hasMany(Ticket::class);
    }
}
