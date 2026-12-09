<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('specialties', function (Blueprint $table) {
            $table->boolean('online')->default(true);
            $table->json('week')->nullable();                               // vagas normais, de segunda a domingo
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->string('token', 24)->nullable()->unique();            // endereço da página da senha: /senha/{token}
            $table->string('phone', 9)->nullable()->index();              // telemóvel confirmado por SMS (senhas online)
        });

        // confirmado (AGT) | nao_encontrado (AGT) | documento (visto na recepção) | null = por confirmar
        Schema::table('patients', fn(Blueprint $table) => $table->string('bi_status', 20)->nullable());

        // Dias com vagas diferentes do normal
        Schema::create('vacancies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('specialty_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->unsignedSmallInteger('places');                       // 0 = não há consultas
            $table->string('note', 120)->nullable();                      // aparece aos pacientes
            $table->timestamps();
            $table->unique(['specialty_id', 'day']);
        });

        // Pedido de senha online à espera do código recebido por SMS
        Schema::create('online_requests', function (Blueprint $table) {
            $table->id();
            $table->string('token', 40)->unique();
            $table->string('phone', 9)->index();
            $table->string('code_hash');
            $table->json('data');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at');
            $table->timestamps();
        });

        // Registo dos envios (sem o texto: pode levar o código)
        Schema::create('sms_messages', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 9)->index();
            $table->string('kind', 20);
            $table->string('status', 12);                                 // enviado | simulado | falhou
            $table->string('error')->nullable();
            $table->timestamps();
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sms_messages');
        Schema::dropIfExists('online_requests');
        Schema::dropIfExists('vacancies');
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropUnique(['token']);
            $table->dropIndex(['phone']);
            $table->dropColumn(['token', 'phone']);
        });
        Schema::table('patients', fn(Blueprint $table) => $table->dropColumn('bi_status'));
        Schema::table('specialties', fn(Blueprint $table) => $table->dropColumn(['online', 'week']));
    }
};
