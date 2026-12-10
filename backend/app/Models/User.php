<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasFactory, Notifiable, HasApiTokens;

    public const ROLES = ['admin', 'medico', 'enfermagem', 'recepcao'];

    protected $fillable = ['name', 'email', 'password', 'role', 'office_id', 'active', 'license', 'phone'];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password'          => 'hashed',
            'active'            => 'boolean',
        ];
    }

    public function quickLogins()
    {
        return $this->hasMany(QuickLogin::class);
    }

    /** Consultório onde está a trabalhar nesta sessão. */
    public function office()
    {
        return $this->belongsTo(Office::class);
    }

    /** Especialidades que este médico atende (vazio = todas as do consultório). */
    public function specialties()
    {
        return $this->belongsToMany(Specialty::class)->withPivot('week');
    }

    /** De que filas chama no consultório onde está: as do consultório que também são suas. */
    public function callableSpecialtyIds(): \Illuminate\Support\Collection
    {
        $office = $this->office?->specialties()->pluck('specialties.id') ?? collect();
        $own = $this->specialties()->pluck('specialties.id');

        return $own->isEmpty() ? $office : $office->intersect($own)->values();
    }

    /** Termina as sessões e as entradas rápidas com PIN de todos os dispositivos. */
    public function revokeAllAccess(): int
    {
        $this->quickLogins()->delete();
        return $this->tokens()->delete();
    }

    public function isAdmin(): bool     { return $this->role === 'admin'; }
    public function isDoctor(): bool    { return $this->role === 'medico'; }
    public function isReception(): bool { return $this->role === 'recepcao'; }

    public function getRoleLabelAttribute(): string
    {
        return match ($this->role) {
            'admin'      => 'Administrador',
            'medico'     => 'Médico',
            'enfermagem' => 'Enfermagem',
            'recepcao'   => 'Recepção',
            default      => (string) $this->role,
        };
    }
}
