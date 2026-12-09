<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Patient extends Model
{
    protected $fillable = [
        'name', 'bi', 'birth_date', 'sex', 'phone', 'address',
        'companion_name', 'companion_phone', 'blood_type', 'allergies', 'notes',
    ];

    protected $casts = ['birth_date' => 'date:Y-m-d'];

    protected $appends = ['age'];

    protected static function booted(): void
    {
        static::creating(function (Patient $patient) {
            $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            do {
                $code = 'P-' . implode('', array_map(fn() => $chars[random_int(0, 31)], range(1, 6)));
            } while (static::where('code', $code)->exists());
            $patient->code = $code;
        });
    }

    public function tickets()
    {
        return $this->hasMany(Ticket::class);
    }

    public function getAgeAttribute(): ?int
    {
        return $this->birth_date?->age;
    }

    /** "Maria João Silva" → "Maria S." (ecrãs públicos) */
    public function publicName(): string
    {
        $parts = preg_split('/\s+/', trim($this->name), -1, PREG_SPLIT_NO_EMPTY);

        return match (Setting::get('panel_name_mode', 'short')) {
            'full'  => $this->name,
            'none'  => '',
            default => count($parts) > 1 ? $parts[0] . ' ' . mb_strtoupper(mb_substr(end($parts), 0, 1)) . '.' : ($parts[0] ?? ''),
        };
    }

    /** O médico só abre fichas de quem está (hoje) no seu consultório ou que já atendeu. */
    public function isVisibleTo(User $user): bool
    {
        if (! $user->isDoctor()) {
            return true;
        }

        return $this->tickets()->where(fn($q) => $q
            ->where('doctor_id', $user->id)
            ->when($user->office_id, fn($q) => $q->orWhere(fn($q) => $q
                ->where('office_id', $user->office_id)->whereDate('day', today()))))
            ->exists();
    }
}
