<?php

namespace Tests\Feature;

use App\Models\Office;
use App\Models\Patient;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DoctorTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_keeps_the_doctor_file_and_specialties(): void
    {
        $car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR']);
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $id = $this->postJson('/api/v1/users', [
            'name' => 'Dra. Ana', 'email' => 'ana@hgb.ao', 'password' => 'segredo123', 'role' => 'medico',
            'license' => 'OMA 1234', 'phone' => '923 000 111', 'specialty_ids' => [$car->id],
        ])->assertCreated()->assertJsonPath('license', 'OMA 1234')->assertJsonPath('specialties.0.name', 'Cardiologia')->json('id');

        $this->putJson("/api/v1/users/{$id}", ['specialty_ids' => []])->assertOk()->assertJsonCount(0, 'specialties');
        $this->postJson('/api/v1/users', ['name' => 'X', 'email' => 'x@hgb.ao', 'password' => 'segredo123', 'role' => 'medico', 'specialty_ids' => [999]])
            ->assertStatus(422);
        // Outros perfis não ficam com especialidades
        $this->putJson("/api/v1/users/{$id}", ['role' => 'recepcao', 'specialty_ids' => [$car->id]])->assertOk()->assertJsonCount(0, 'specialties');
    }

    public function test_places_come_from_the_doctors_schedules(): void
    {
        $this->travelTo(now()->next('Monday')->setTime(8, 0));
        $car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR', 'week' => [30, 30, 30, 30, 30, 0, 0]]);
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $doctor = fn(string $mail, array $week) => $this->postJson('/api/v1/users', ['name' => $mail, 'email' => "{$mail}@hgb.ao", 'password' => 'segredo123', 'role' => 'medico',
            'specialty_ids' => [$car->id], 'schedule' => [$car->id => $week]])->assertCreated()->json('id');
        $places = fn() => collect($this->getJson('/api/v1/vacancies')->json('specialties.0.days'))->pluck('places')->all();

        $this->assertSame([30, 30, 30, 30, 30, 0, 0], $places());       // sem horários: as da especialidade
        $ana = $doctor('ana', [10, 0, 10, 0, 0, 0, 0]);
        $doctor('rui', [8, 8, 0, 0, 0, 0, 0]);
        $this->assertSame([18, 8, 10, 0, 0, 0, 0], $places());
        $this->getJson('/api/v1/specialties')->assertJsonPath('0.doctor_week', [18, 8, 10, 0, 0, 0, 0]);
        $this->putJson("/api/v1/users/{$ana}", ["active" => false])->assertOk();   // desactivado não conta
        $this->assertSame([8, 8, 0, 0, 0, 0, 0], $places());
        $this->assertSame([8, 8, 0, 0, 0, 0, 0], collect($this->getJson('/api/v1/users')->json())->firstWhere('name', 'rui')['specialties'][0]['week']);
    }

    public function test_statistics_per_doctor(): void
    {
        $this->travelTo(now()->next('Tuesday')->setTime(9, 0));
        $car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR']);
        $doc = User::factory()->create(['role' => 'medico', 'name' => 'Dr. Rui']);
        $t = fn(array $a) => Ticket::issue($car, Patient::create(['name' => 'P']), $a + ['doctor_id' => $doc->id]);
        $t(['status' => 'concluido', 'outcome' => 'alta', 'called_at' => now(), 'started_at' => now(), 'finished_at' => now()->addMinutes(20)]);
        $t(['status' => 'concluido', 'outcome' => 'retorno', 'called_at' => now(), 'started_at' => now(), 'finished_at' => now()->addMinutes(10)]);
        $t(['status' => 'faltou']);
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $this->getJson('/api/v1/statistics')->assertOk()->assertJsonPath('doctors.0.name', 'Dr. Rui')
            ->assertJsonPath('doctors.0.attended', 2)->assertJsonPath('doctors.0.missed', 1)->assertJsonPath('doctors.0.returns', 1)
            ->assertJsonPath('doctors.0.avg_consult', 15)->assertJsonPath('doctors.0.per_day', 2);
    }

    public function test_doctor_only_calls_patients_of_own_specialties(): void
    {
        $this->travelTo(now()->next('Tuesday')->setTime(9, 0));
        [$car, $ort] = [Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR']), Specialty::create(['name' => 'Ortopedia', 'code' => 'ORT'])];
        $office = Office::create(['name' => 'Consultório 1']);
        $office->specialties()->sync([$car->id, $ort->id]);
        $add = fn(Specialty $s, string $name) => Ticket::issue($s, Patient::create(['name' => $name]), ['status' => 'espera', 'triage_priority' => 'verde']);
        $add($car, 'Primeiro Cardio');
        $this->travel(1)->minutes();
        $add($ort, 'Segundo Orto');

        $doctor = User::factory()->create(['role' => 'medico', 'office_id' => $office->id]);
        $doctor->specialties()->sync([$ort->id]);
        Sanctum::actingAs($doctor);
        $this->getJson('/api/v1/tickets?office=mine')->assertJsonCount(1)->assertJsonPath('0.specialty.code', 'ORT');
        $this->postJson('/api/v1/tickets/next')->assertCreated()->assertJsonPath('specialty.code', 'ORT');

        // Consultório sem nenhuma das suas especialidades: diz porquê
        $other = Office::create(['name' => 'Consultório 2']);
        $other->specialties()->sync([$car->id]);
        $doctor->specialties()->sync([Specialty::create(['name' => 'Pediatria', 'code' => 'PED'])->id]);
        $doctor->update(['office_id' => $other->id]);
        $doctor->unsetRelation('office');
        $this->postJson('/api/v1/tickets/next')->assertStatus(422)->assertJsonFragment(['message' => 'O Consultório 2 não atende nenhuma das suas especialidades (Pediatria). Escolha outro consultório.']);

        // Sem especialidades na ficha: chama tudo o que o consultório atende, como antes
        $doctor->specialties()->sync([]);
        $this->postJson('/api/v1/tickets/next')->assertCreated()->assertJsonPath('specialty.code', 'CAR');
    }
}
