<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Uma senha = uma ida do paciente a uma especialidade, num dia.
 *
 *   (reservado →) triagem → espera → chamado → consulta → concluido
 *                             ↑        │ (1.ª falta volta à fila; à 2.ª fica "faltou")
 *                             └────────┘
 * "reservado": tirada pela internet, o paciente ainda não chegou ao hospital.
 */
class Ticket extends Model
{
    public const STATUSES = [
        'reservado' => 'Online, por chegar',
        'triagem'   => 'Aguarda triagem',
        'espera'    => 'Em espera',
        'chamado'   => 'Chamado',
        'consulta'  => 'Em consulta',
        'concluido' => 'Concluído',
        'faltou'    => 'Faltou',
        'anulado'   => 'Anulado',
    ];

    // Ainda não terminou
    public const OPEN = ['reservado', 'triagem', 'espera', 'chamado', 'consulta'];

    // Triagem de Manchester, da mais urgente para a menos urgente
    public const TRIAGE_PRIORITIES = ['vermelho', 'laranja', 'amarelo', 'verde', 'azul'];

    public const PRIORITY_REASONS = [
        'gravida'     => 'Grávida',
        'idoso'       => 'Idoso',
        'deficiencia' => 'Pessoa com deficiência',
        'crianca'     => 'Com criança de colo',
    ];

    public const OUTCOMES = [
        'alta'         => 'Alta',
        'retorno'      => 'Nova consulta',
        'encaminhado'  => 'Encaminhado para outra especialidade',
    ];

    public const MAX_ABSENCES = 2;

    protected $guarded = ['id'];

    protected $casts = [
        'day'         => 'date:Y-m-d',
        'arrived_at'  => 'datetime',
        'queued_at'   => 'datetime',
        'triaged_at'  => 'datetime',
        'called_at'   => 'datetime',
        'started_at'  => 'datetime',
        'finished_at' => 'datetime',
        'temperature' => 'float',
        'weight'      => 'float',
    ];

    public function patient()      { return $this->belongsTo(Patient::class); }
    public function specialty()    { return $this->belongsTo(Specialty::class); }
    public function office()       { return $this->belongsTo(Office::class); }
    public function doctor()       { return $this->belongsTo(User::class, 'doctor_id'); }
    public function calls()        { return $this->hasMany(Call::class); }
    public function logs()         { return $this->hasMany(TicketLog::class)->orderBy('id'); }

    public function scopeToday($query)
    {
        return $query->whereDate('day', today());
    }

    /** Ordem da fila: cor da triagem, depois prioritários, depois a hora. */
    public function scopeInQueueOrder($query)
    {
        $cases = collect(self::TRIAGE_PRIORITIES)->map(fn($p, $i) => "WHEN '{$p}' THEN {$i}")->implode(' ');

        return $query
            ->orderByRaw("CASE triage_priority {$cases} ELSE 9 END")
            ->orderByRaw('CASE WHEN priority_reason IS NULL THEN 1 ELSE 0 END')
            ->orderBy('queued_at')
            ->orderBy('id');
    }

    public static function triageRequired(): bool
    {
        return Setting::get('triage_required', '1') === '1';
    }

    /** Tira a senha seguinte da especialidade (numeração recomeça todos os dias). */
    public static function issue(Specialty $specialty, Patient $patient, array $attributes = []): self
    {
        return DB::transaction(function () use ($specialty, $patient, $attributes) {
            // Bloqueia a especialidade: dois balcões nunca dão o mesmo número
            Specialty::whereKey($specialty->id)->lockForUpdate()->first();
            $seq = 1 + (int) self::today()->where('specialty_id', $specialty->id)->max('seq');

            return self::create($attributes + [
                'day'          => today()->toDateString(),
                'specialty_id' => $specialty->id,
                'patient_id'   => $patient->id,
                'seq'          => $seq,
                'number'       => sprintf('%s-%03d', $specialty->code, $seq),
                'status'       => self::triageRequired() ? 'triagem' : 'espera',
                'arrived_at'   => now(),
                'queued_at'    => now(),
                'token'        => Str::lower(Str::random(24)),
            ]);
        });
    }

    /** O paciente com senha online chegou: entra na triagem (ou na fila) com a hora a que tirou a senha. */
    public function arrive(string $action, ?User $user): bool
    {
        return DB::transaction(function () use ($action, $user) {
            $fresh = self::whereKey($this->id)->lockForUpdate()->firstOrFail();
            if ($fresh->status !== 'reservado') {
                return false;
            }
            $fresh->update(['status' => self::triageRequired() ? 'triagem' : 'espera', 'arrived_at' => now()]);
            $fresh->log($action, $user);

            return true;
        });
    }

    public function log(string $action, ?User $user): void
    {
        $this->logs()->create(['action' => $action, 'user_name' => $user?->name, 'created_at' => now()]);
    }

    /** Dados para os ecrãs da equipa. A recepção não vê os dados clínicos. */
    public function present(?User $user): array
    {
        $this->loadMissing(['patient', 'specialty', 'office', 'doctor']);
        $data = [
            'id'              => $this->id,
            'number'          => $this->number,
            'day'             => $this->day->toDateString(),
            'status'          => $this->status,
            'status_label'    => self::STATUSES[$this->status] ?? $this->status,
            'source'          => $this->source,
            'token'           => $this->token,   // endereço da página da senha, para o QR do talão
            'specialty'       => $this->specialty->only(['id', 'name', 'code']),
            'office'          => $this->office?->only(['id', 'name']),
            'doctor'          => $this->doctor?->name,
            'priority_reason' => $this->priority_reason,
            'priority_label'  => self::PRIORITY_REASONS[$this->priority_reason] ?? null,
            'triage_priority' => $this->triage_priority,
            'absences'        => $this->absences,
            'arrived_at'      => $this->arrived_at?->toISOString(),
            'queued_at'       => $this->queued_at?->toISOString(),
            'triaged_at'      => $this->triaged_at?->toISOString(),
            'called_at'       => $this->called_at?->toISOString(),
            'started_at'      => $this->started_at?->toISOString(),
            'finished_at'     => $this->finished_at?->toISOString(),
            'patient'         => [
                'id'    => $this->patient->id,
                'code'  => $this->patient->code,
                'name'  => $this->patient->name,
                'age'   => $this->patient->age,
                'sex'   => $this->patient->sex,
                'phone' => $this->patient->phone,
                // Veio pela internet e falta ver o documento
                'check_bi' => $this->source === 'online' && $this->patient->bi && ! in_array($this->patient->bi_status, ['confirmado', 'documento'], true),
            ],
        ];

        if ($user && ! $user->isReception()) {
            $data['patient']['allergies'] = $this->patient->allergies;
            $data += [
                'complaint'      => $this->complaint,
                'blood_pressure' => $this->blood_pressure,
                'temperature'    => $this->temperature,
                'heart_rate'     => $this->heart_rate,
                'spo2'           => $this->spo2,
                'weight'         => $this->weight,
                'outcome'        => $this->outcome,
                'outcome_label'  => self::OUTCOMES[$this->outcome] ?? null,
                'clinical_notes' => $this->clinical_notes,
            ];
        }

        return $data;
    }
}
