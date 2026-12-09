<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Vagas de um dia diferente do normal (médico ausente, dia extra…). O normal está em Specialty::week. */
class Vacancy extends Model
{
    protected $fillable = ['specialty_id', 'day', 'places', 'note'];

    protected $casts = ['day' => 'date:Y-m-d', 'places' => 'integer'];
}
