<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Office extends Model
{
    protected $fillable = ['name', 'active'];

    protected $casts = ['active' => 'boolean'];

    public function specialties()
    {
        return $this->belongsToMany(Specialty::class)->orderBy('name');
    }
}
