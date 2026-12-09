<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VacancyTest extends TestCase
{
    use RefreshDatabase;

    private Specialty $ort;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->next('Tuesday')->setTime(8, 0));
        Setting::set('online_enabled', '1');
        $this->ort = Specialty::create(['name' => 'Ortopedia', 'code' => 'ORT', 'week' => [10, 2, 0, 0, 0, 0, 0]]);
    }

    private function as(string $role): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => $role]));
    }

    private function desk(string $name, array $more = [])
    {
        return $this->postJson('/api/v1/tickets', $more + ['specialty_id' => $this->ort->id, 'patient' => ['name' => $name]]);
    }

    private function change(string $day, ?int $places, ?string $note = null)
    {
        return $this->putJson('/api/v1/vacancies', ['specialty_id' => $this->ort->id, 'day' => $day, 'places' => $places, 'note' => $note]);
    }

    public function test_desk_fills_the_day_and_then_must_choose_to_give_an_extra(): void
    {
        $this->as('recepcao');
        $this->desk('Ana Um')->assertCreated();
        $this->desk('Rui Dois')->assertCreated();
        $this->desk('Eva Três')->assertStatus(409)->assertJsonPath('no_places', true);
        $this->assertSame(2, Patient::count());   // a ficha não fica criada a meio
        $this->desk('Eva Três', ['extra' => true])->assertCreated();
        $this->assertStringContainsString('extra', Ticket::latest('id')->first()->logs()->first()->action);

        $tuesday = $this->getJson('/api/v1/vacancies')->assertOk()->json('specialties.0.days.1');
        $this->assertSame([2, 3, 0], [$tuesday['places'], $tuesday['taken'], $tuesday['online_left']]);
    }

    public function test_desk_tickets_also_use_up_online_places(): void
    {
        $left = fn() => $this->getJson('/api/v1/online')->json('specialties.0.places');
        $this->assertSame(1, $left());
        Ticket::issue($this->ort, Patient::create(['name' => 'A']));
        $this->assertSame(1, $left());
        Ticket::issue($this->ort, Patient::create(['name' => 'B']));
        $this->assertSame(0, $left());
    }

    public function test_admin_changes_one_day_and_puts_it_back(): void
    {
        $this->as('admin');
        $today = today()->toDateString();
        $this->change($today, 0, 'Médico ausente')->assertOk()->assertJsonPath('places', 0)->assertJsonPath('changed', true);
        $this->getJson('/api/v1/online')->assertJsonPath('specialties.0.no_clinic', true)->assertJsonPath('specialties.0.note', 'Médico ausente');
        $this->assertStringContainsString('Médico ausente', $this->desk('Ana Um')->assertStatus(409)->json('message'));

        $this->change($today, 8)->assertOk()->assertJsonPath('online_left', 4);   // a mesma linha, não outra
        $this->change($today, null)->assertOk()->assertJsonPath('places', 2)->assertJsonPath('changed', false);
        $this->change(today()->subDay()->toDateString(), 5)->assertStatus(422);

        $this->as('recepcao');
        $this->change($today, 99)->assertForbidden();
    }

    public function test_desk_is_warned_about_a_file_that_already_exists(): void
    {
        $this->as('recepcao');
        $old = Patient::create(['name' => 'Maria João Silva', 'birth_date' => '1990-05-01', 'phone' => '923000001', 'bi' => '001234567 ba 012']);
        $this->assertSame('001234567BA012', $old->bi);
        $this->postJson('/api/v1/patients', ['name' => 'Outra', 'bi' => '001234567-BA-012'])->assertStatus(422);

        $again = ['name' => 'maria joao  silva', 'phone' => '+244 923 000 001'];
        $this->postJson('/api/v1/patients', $again)->assertStatus(409)->assertJsonPath('duplicates.0.id', $old->id);
        $this->postJson('/api/v1/tickets', ['specialty_id' => $this->ort->id, 'patient' => $again])->assertStatus(409)->assertJsonPath('duplicates.0.id', $old->id);
        $this->postJson('/api/v1/patients', $again + ['bi' => '009999999LA001'])->assertCreated();   // BI diferente: é outra pessoa
        $this->postJson('/api/v1/patients', ['name' => 'Maria João Silva', 'phone' => '944000000'])->assertCreated();
        $this->postJson('/api/v1/patients', $again + ['duplicate_ok' => true])->assertCreated();
        $this->getJson('/api/v1/patients?search=001234567ba012')->assertJsonPath('total', 1);
    }
}
