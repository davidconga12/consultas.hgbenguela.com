<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Número da mensagem na MaisSMS: "enviado" só quer dizer que ela a aceitou, e com este número pergunta-se se foi entregue
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sms_messages', fn(Blueprint $table) => $table->string('reference', 60)->nullable());
    }

    public function down(): void
    {
        Schema::table('sms_messages', fn(Blueprint $table) => $table->dropColumn('reference'));
    }
};
