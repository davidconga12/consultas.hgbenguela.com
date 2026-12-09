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
            $table->unsignedSmallInteger('daily_places')->default(30);   // consultas por dia; a parte online é uma percentagem
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->string('token', 24)->nullable()->unique();            // endereço da página da senha: /senha/{token}
            $table->string('phone', 9)->nullable()->index();              // telemóvel confirmado por SMS (senhas online)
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
        Schema::table('tickets', function (Blueprint $table) {
            $table->dropUnique(['token']);
            $table->dropIndex(['phone']);
            $table->dropColumn(['token', 'phone']);
        });
        Schema::table('specialties', fn(Blueprint $table) => $table->dropColumn(['online', 'daily_places']));
    }
};
