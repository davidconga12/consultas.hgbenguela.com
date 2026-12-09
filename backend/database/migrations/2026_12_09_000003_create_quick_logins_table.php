<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Entrada rápida com PIN: um registo por utilizador e dispositivo
    public function up(): void
    {
        Schema::create('quick_logins', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('secret_hash', 64);          // sha256 do segredo guardado no dispositivo
            $table->string('pin_hash');                 // bcrypt do PIN
            $table->string('device_label', 100)->nullable();
            $table->unsignedTinyInteger('failed_attempts')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quick_logins');
    }
};
