<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Ficha do médico: n.º da Ordem, telefone, as especialidades que atende e quantos doentes vê em cada dia
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('license', 30)->nullable();   // n.º da Ordem dos Médicos
            $table->string('phone', 20)->nullable();
        });

        Schema::create('specialty_user', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('specialty_id')->constrained()->cascadeOnDelete();
            $table->json('week')->nullable();             // doentes por dia, de segunda a domingo; null = sem horário
            $table->primary(['user_id', 'specialty_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('specialty_user');
        Schema::table('users', fn(Blueprint $table) => $table->dropColumn(['license', 'phone']));
    }
};
