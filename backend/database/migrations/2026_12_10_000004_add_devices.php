<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Aparelhos autorizados: com "só aparelhos autorizados" ligado, o site só responde a estes
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            $table->string('token_hash', 64)->unique();   // sha256 do identificador guardado no navegador
            $table->string('code', 8)->unique();          // o que o aparelho mostra para ser autorizado
            $table->string('name', 60)->nullable();
            $table->string('agent', 200)->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('devices');
    }
};
