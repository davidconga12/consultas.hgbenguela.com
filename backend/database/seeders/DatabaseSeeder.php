<?php

namespace Database\Seeders;

use App\Models\Office;
use App\Models\Specialty;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Arranque: especialidades e consultórios de EXEMPLO (mudam-se nas
 * Configurações) e o primeiro administrador, com senha aleatória mostrada
 * uma única vez. Para dados de teste: php artisan db:seed --class=DemoSeeder
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (Specialty::doesntExist()) {
            $ids = [];
            foreach ([['Cardiologia', 'CAR', 20], ['Clínica Geral', 'CLG', 15], ['Ortopedia', 'ORT', 15], ['Pediatria', 'PED', 15]] as [$name, $code, $min]) {
                $ids[$code] = Specialty::create(['name' => $name, 'code' => $code, 'avg_minutes' => $min])->id;
            }
            foreach ([1 => ['CLG'], 2 => ['CLG'], 3 => ['CAR'], 4 => ['ORT', 'PED']] as $n => $codes) {
                Office::create(['name' => "Consultório {$n}"])->specialties()->sync(array_map(fn($c) => $ids[$c], $codes));
            }
        }

        if (User::where('role', 'admin')->doesntExist()) {
            $password = Str::password(14, symbols: false);
            User::create(['name' => 'Administrador', 'email' => 'admin@consultas.hgbenguela.com', 'password' => $password, 'role' => 'admin']);
            $this->command?->warn("Administrador: admin@consultas.hgbenguela.com   senha: {$password}   (guarde-a, não volta a aparecer)");
        }
    }
}
