<?php

namespace Database\Seeders;

use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Contas e pacientes inventados, só para experimentar neste computador. */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(app()->environment('local', 'testing'), 403, 'Dados de demonstração: só em ambiente local.');
        $this->call(DatabaseSeeder::class);

        foreach (['admin' => 'Demo Administrador', 'recepcao' => 'Demo Recepção', 'enfermagem' => 'Demo Enfermagem', 'medico' => 'Demo Médico'] as $role => $name) {
            User::firstOrCreate(['email' => "{$role}@demo.local"], ['name' => $name, 'password' => 'demo1234', 'role' => $role]);
        }

        foreach (['online_enabled' => '1', 'online_from' => '00:00', 'online_until' => '23:59'] as $key => $value) {
            Setting::set($key, $value);
        }

        Specialty::query()->get()->each->update(['week' => array_fill(0, 7, 30)]);   // para experimentar também ao fim-de-semana

        $cores = ['verde', 'amarelo', 'verde', 'laranja', null, 'azul', 'verde', null];
        foreach (['Ana Exemplo Um', 'Bento Exemplo Dois', 'Carla Exemplo Três', 'Dário Exemplo Quatro', 'Elsa Exemplo Cinco', 'Filipe Exemplo Seis', 'Graça Exemplo Sete', 'Hélder Exemplo Oito'] as $i => $name) {
            $patient = Patient::create(['name' => $name, 'sex' => $i % 2 ? 'M' : 'F', 'birth_date' => now()->subYears(20 + $i * 7)]);
            $t = Ticket::issue(Specialty::find(1 + $i % 4), $patient, ['priority_reason' => $i === 2 ? 'gravida' : null]);
            $minutes = 80 - $i * 8;
            $t->update(['arrived_at' => now()->subMinutes($minutes), 'queued_at' => now()->subMinutes($minutes)]
                + ($cores[$i] ? ['triage_priority' => $cores[$i], 'status' => 'espera', 'triaged_at' => now()] : []));
        }
    }
}
