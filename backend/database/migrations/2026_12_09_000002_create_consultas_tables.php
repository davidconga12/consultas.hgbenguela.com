<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('specialties', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('code', 5)->unique();                 // prefixo da senha: CAR-012
            $table->unsignedSmallInteger('avg_minutes')->default(15);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('offices', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        // Especialidades que cada consultório atende (e de que filas chama)
        Schema::create('office_specialty', function (Blueprint $table) {
            $table->foreignId('office_id')->constrained()->cascadeOnDelete();
            $table->foreignId('specialty_id')->constrained()->cascadeOnDelete();
            $table->primary(['office_id', 'specialty_id']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 20)->default('recepcao')->after('email');
            $table->boolean('active')->default(true)->after('role');
            $table->foreignId('office_id')->nullable()->after('active')->constrained()->nullOnDelete();
        });

        // A pessoa: uma ficha só, para todas as consultas
        Schema::create('patients', function (Blueprint $table) {
            $table->id();
            $table->string('code', 12)->unique();
            $table->string('name');
            $table->string('bi', 20)->nullable()->unique();
            $table->date('birth_date')->nullable();
            $table->string('sex', 1)->nullable();
            $table->string('phone', 20)->nullable()->index();
            $table->string('address', 500)->nullable();
            $table->string('companion_name')->nullable();
            $table->string('companion_phone', 20)->nullable();
            $table->string('blood_type', 5)->nullable();
            $table->text('allergies')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->index('name');
        });

        // Cada ida ao hospital: uma senha numa especialidade
        Schema::create('tickets', function (Blueprint $table) {
            $table->id();
            $table->date('day');
            $table->foreignId('specialty_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('seq');
            $table->string('number', 12);
            $table->foreignId('patient_id')->constrained()->restrictOnDelete();
            $table->string('status', 20)->default('triagem');
            $table->string('source', 20)->default('balcao');
            $table->string('priority_reason', 20)->nullable();   // atendimento prioritário (lei)
            // Triagem
            $table->string('triage_priority', 10)->nullable();   // cor de Manchester
            $table->string('complaint', 1000)->nullable();
            $table->string('blood_pressure', 15)->nullable();
            $table->decimal('temperature', 4, 1)->nullable();
            $table->unsignedSmallInteger('heart_rate')->nullable();
            $table->unsignedTinyInteger('spo2')->nullable();
            $table->decimal('weight', 5, 1)->nullable();
            $table->foreignId('triaged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('triaged_at')->nullable();
            // Fila e consulta
            $table->timestamp('arrived_at');
            $table->timestamp('queued_at');                       // conta para a ordem na fila
            $table->unsignedTinyInteger('absences')->default(0);
            $table->foreignId('office_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('doctor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('called_at')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->string('outcome', 20)->nullable();
            $table->text('clinical_notes')->nullable();
            $table->foreignId('referred_from_id')->nullable()->constrained('tickets')->nullOnDelete();
            $table->timestamps();
            $table->unique(['day', 'specialty_id', 'seq']);
            $table->index(['day', 'status', 'specialty_id']);
            $table->index(['office_id', 'day', 'status']);
        });

        // Histórico: quem fez o quê e quando
        Schema::create('ticket_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->string('action', 255);
            $table->string('user_name')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('calls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->string('destination', 100);
            $table->string('called_by')->nullable();
            $table->timestamps();
            $table->index('created_at');
        });

        Schema::create('settings', function (Blueprint $table) {
            $table->string('key')->primary();
            $table->text('value')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('office_id');
            $table->dropColumn(['role', 'active']);
        });
        foreach (['settings', 'calls', 'ticket_logs', 'tickets', 'patients', 'office_specialty', 'offices', 'specialties'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
