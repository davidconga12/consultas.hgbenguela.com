<?php

namespace App\Models;

use App\Support\Bi;
use App\Support\BiRegistry;
use App\Support\Sms;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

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

        // Um BI novo na ficha começa com o que a AGT disse dele, se já foi consultado
        static::saving(function (Patient $patient) {
            if ($patient->isDirty('bi')) {
                $known = BiRegistry::known(Bi::parse($patient->bi));
                $wrongName = ($known['name'] ?? null) && ! BiRegistry::sameName($patient->name, $known['name']);
                $patient->bi_status = $wrongName ? null : ($known['status'] ?? null);
            }
        });
    }

    public function setBiAttribute(?string $value): void
    {
        $this->attributes['bi'] = Bi::clean($value);
    }

    /** "Maria João  Silva" e "maria joao silva" são o mesmo nome. */
    public static function plainName(?string $name): string
    {
        return Str::of((string) $name)->ascii()->lower()->squish()->toString();
    }

    /** O mesmo nome, ou um deles abreviado: "Maria Silva" e "Maria João Silva". */
    public static function sameName(string $a, string $b): bool
    {
        return self::plainName($a) === self::plainName($b) || BiRegistry::sameName($a, $b) || BiRegistry::sameName($b, $a);
    }

    /** Fichas que podem ser a mesma pessoa: nome igual (ou abreviado) e a mesma data de nascimento ou telefone. */
    public static function similar(array $data): Collection
    {
        $phone = Sms::phone($data['phone'] ?? null);
        $birth = $data['birth_date'] ?? null;
        preg_match('/^[a-z]{1,4}/i', trim((string) ($data['name'] ?? '')), $start);   // até ao 1.º acento, para a base de dados filtrar

        if (! $birth && ! $phone) {
            return collect();
        }

        return self::query()
            ->where(fn($q) => $q->when($birth, fn($q) => $q->orWhereDate('birth_date', $birth))->when($phone, fn($q) => $q->orWhere('name', 'like', ($start[0] ?? '') . '%')))
            ->get()
            ->filter(fn(self $p) => self::sameName($p->name, (string) ($data['name'] ?? ''))
                // Dois BI diferentes são duas pessoas
                && ! (Bi::parse($p->bi) && Bi::parse($data['bi'] ?? null) && Bi::parse($p->bi) !== Bi::parse($data['bi']))
                && (($birth && $p->birth_date?->toDateString() === date('Y-m-d', strtotime($birth))) || ($phone && Sms::phone($p->phone) === $phone)))
            ->values();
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
