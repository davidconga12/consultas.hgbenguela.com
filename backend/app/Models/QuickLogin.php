<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Entrada rápida num dispositivo: o dispositivo guarda o id + um segredo
 * aleatório; para entrar manda-os com o PIN. 5 PINs errados apagam o registo
 * (volta a ser preciso a senha).
 */
class QuickLogin extends Model
{
    public const MAX_ATTEMPTS = 5;
    public const MAX_PER_USER = 10;

    protected $fillable = ['user_id', 'secret_hash', 'pin_hash', 'device_label', 'failed_attempts', 'last_used_at'];

    protected $hidden = ['secret_hash', 'pin_hash'];

    protected $casts = ['last_used_at' => 'datetime'];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
