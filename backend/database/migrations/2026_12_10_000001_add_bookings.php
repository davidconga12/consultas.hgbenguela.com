<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Consulta marcada: reserva a vaga do dia, mas só no próprio dia é que se tira a senha (até lá não tem número)
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->unsignedSmallInteger('seq')->nullable()->change();
            $table->string('number', 12)->nullable()->change();
            $table->timestamp('reminded_at')->nullable();   // SMS da véspera
        });
    }

    public function down(): void
    {
        Schema::table('tickets', fn(Blueprint $table) => $table->dropColumn('reminded_at'));
    }
};
