<?php

namespace Tests\Feature;

use App\Events\TicketCalled;
use App\Models\Office;
use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TicketFlowTest extends TestCase
{
    use RefreshDatabase;

    private Specialty $car;
    private Specialty $ort;
    private Office $office;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->next('Tuesday')->setTime(9, 0));   // ao fim-de-semana não há vagas
        $this->car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR']);
        $this->ort = Specialty::create(['name' => 'Ortopedia', 'code' => 'ORT']);
        $this->office = Office::create(['name' => 'Consultório 1']);
        $this->office->specialties()->sync([$this->car->id]);
    }

    private function as(string $role, ?Office $office = null): User
    {
        $u = User::factory()->create(['role' => $role, 'office_id' => $office?->id]);
        Sanctum::actingAs($u);

        return $u;
    }

    private function ticket(string $name, array $attrs = [], ?Specialty $s = null): Ticket
    {
        return Ticket::issue($s ?? $this->car, Patient::create(['name' => $name]), $attrs + ['status' => 'espera']);
    }

    public function test_full_visit_from_desk_to_discharge(): void
    {
        $this->as('recepcao');
        $t = $this->postJson('/api/v1/tickets', ['specialty_id' => $this->car->id, 'patient' => ['name' => 'Maria João Silva', 'phone' => '923000000']])
            ->assertCreated()->assertJsonPath('number', 'CAR-001')->assertJsonPath('status', 'triagem')->json();

        $this->as('enfermagem');
        $this->postJson("/api/v1/tickets/{$t['id']}/call-triage")->assertCreated()->assertJsonPath('destination', 'Triagem')->assertJsonPath('name', 'Maria S.');
        $this->putJson("/api/v1/tickets/{$t['id']}/triage", ['triage_priority' => 'verde', 'blood_pressure' => '12-8'])->assertStatus(422);
        $this->putJson("/api/v1/tickets/{$t['id']}/triage", ['triage_priority' => 'verde', 'blood_pressure' => '120/80', 'temperature' => 36.5])
            ->assertOk()->assertJsonPath('status', 'espera');

        Event::fake([TicketCalled::class]);
        $this->as('medico', $this->office);
        $this->postJson('/api/v1/tickets/next')->assertCreated()->assertJsonPath('number', 'CAR-001')->assertJsonPath('office.name', 'Consultório 1');
        Event::assertDispatched(TicketCalled::class, 1);
        $this->postJson("/api/v1/tickets/{$t['id']}/recall")->assertCreated();
        $this->postJson("/api/v1/tickets/{$t['id']}/start")->assertOk()->assertJsonPath('status', 'consulta');
        $this->postJson("/api/v1/tickets/{$t['id']}/finish", ['outcome' => 'alta', 'clinical_notes' => 'Tudo bem'])->assertOk()->assertJsonPath('status', 'concluido');
        $this->postJson("/api/v1/tickets/{$t['id']}/finish", ['outcome' => 'alta'])->assertStatus(409);
        $this->assertSame(6, Ticket::find($t['id'])->logs()->count());
    }

    public function test_numbers_are_per_specialty_and_restart_every_day(): void
    {
        $this->assertSame('CAR-001', $this->ticket('A')->number);
        $this->assertSame('CAR-002', $this->ticket('B')->number);
        $this->assertSame('ORT-001', $this->ticket('C', [], $this->ort)->number);
        $this->travel(1)->days();
        $this->assertSame('CAR-001', $this->ticket('D')->number);
    }

    public function test_queue_order_is_triage_then_priority_then_arrival(): void
    {
        $this->ticket('verde cedo', ['triage_priority' => 'verde', 'queued_at' => now()->subHours(2)]);
        $this->ticket('verde gravida', ['triage_priority' => 'verde', 'priority_reason' => 'gravida', 'queued_at' => now()->subMinutes(5)]);
        $this->ticket('laranja', ['triage_priority' => 'laranja', 'queued_at' => now()]);
        $this->ticket('sem triagem', ['priority_reason' => 'idoso', 'queued_at' => now()->subHours(3)]);

        $this->assertSame(['laranja', 'verde gravida', 'verde cedo', 'sem triagem'],
            Ticket::today()->inQueueOrder()->get()->map(fn($t) => $t->patient->name)->all());
    }

    public function test_office_calls_one_at_a_time_and_only_its_specialties(): void
    {
        $this->as('medico', $this->office);
        $this->ticket('outra', [], $this->ort);
        $this->postJson('/api/v1/tickets/next')->assertNotFound();

        $first = $this->ticket('A', ['queued_at' => now()->subMinute()]);
        $this->ticket('B');
        $this->postJson('/api/v1/tickets/next')->assertCreated()->assertJsonPath('id', $first->id);
        $this->postJson('/api/v1/tickets/next')->assertStatus(409);

        // Não pode deixar o paciente para trás ao mudar de consultório
        $other = Office::create(['name' => 'Consultório 2']);
        $this->putJson('/api/v1/auth/office', ['office_id' => $other->id])->assertStatus(409);

        // Outro consultório não mexe nesta senha
        $this->as('medico', $other);
        $this->postJson("/api/v1/tickets/{$first->id}/finish", ['outcome' => 'alta'])->assertForbidden();
        $this->postJson('/api/v1/tickets/next')->assertStatus(422);
    }

    public function test_first_absence_goes_to_the_back_and_second_leaves_the_queue(): void
    {
        $this->as('medico', $this->office);
        $late = $this->ticket('Atrasado', ['triage_priority' => 'verde', 'queued_at' => now()->subHour()]);
        $next = $this->ticket('Seguinte', ['triage_priority' => 'verde', 'queued_at' => now()->subMinutes(30)]);

        $this->postJson('/api/v1/tickets/next')->assertJsonPath('id', $late->id);
        $this->postJson("/api/v1/tickets/{$late->id}/absent")->assertOk()->assertJsonPath('status', 'espera');
        $this->postJson('/api/v1/tickets/next')->assertJsonPath('id', $next->id);
        $this->postJson("/api/v1/tickets/{$next->id}/finish", ['outcome' => 'alta'])->assertOk();
        $this->postJson('/api/v1/tickets/next')->assertJsonPath('id', $late->id);
        $this->postJson("/api/v1/tickets/{$late->id}/absent")->assertOk()->assertJsonPath('status', 'faltou');
        $this->postJson('/api/v1/tickets/next')->assertNotFound();

        $this->as('recepcao');
        $this->postJson("/api/v1/tickets/{$late->id}/requeue")->assertOk()->assertJsonPath('status', 'espera');
    }

    public function test_referral_issues_a_ticket_in_the_other_specialty(): void
    {
        $this->as('medico', $this->office);
        $t = $this->ticket('A', ['triage_priority' => 'amarelo']);
        $this->postJson('/api/v1/tickets/next')->assertCreated();
        $this->postJson("/api/v1/tickets/{$t->id}/finish", ['outcome' => 'encaminhado'])->assertStatus(422);
        $this->postJson("/api/v1/tickets/{$t->id}/finish", ['outcome' => 'encaminhado', 'refer_specialty_id' => $this->ort->id])
            ->assertOk()->assertJsonPath('referred.number', 'ORT-001')->assertJsonPath('referred.status', 'espera')
            ->assertJsonPath('referred.triage_priority', 'amarelo');
    }

    public function test_same_patient_cannot_hold_two_open_tickets_in_one_specialty(): void
    {
        $this->as('recepcao');
        $t = $this->ticket('A');
        $body = ['specialty_id' => $this->car->id, 'patient_id' => $t->patient_id];
        $this->postJson('/api/v1/tickets', $body)->assertStatus(422);
        $this->postJson("/api/v1/tickets/{$t->id}/cancel")->assertOk();
        $this->postJson('/api/v1/tickets', $body)->assertCreated()->assertJsonPath('number', 'CAR-002');
    }

    public function test_failed_ticket_does_not_leave_a_patient_behind(): void
    {
        $this->as('recepcao');
        $this->postJson('/api/v1/tickets', ['specialty_id' => $this->car->id, 'patient' => ['phone' => '9']])->assertStatus(422);
        $this->assertSame(0, Patient::count());
    }

    public function test_each_role_only_does_its_part(): void
    {
        $t = $this->ticket('A', ['status' => 'triagem']);
        $this->as('recepcao');
        $this->putJson("/api/v1/tickets/{$t->id}/triage", ['triage_priority' => 'verde'])->assertForbidden();
        $this->postJson('/api/v1/tickets/next')->assertForbidden();
        $this->getJson('/api/v1/statistics')->assertForbidden();
        $this->as('enfermagem');
        $this->postJson('/api/v1/tickets/next')->assertForbidden();
        $this->as('medico', $this->office);
        $this->getJson('/api/v1/patients')->assertForbidden();
        $this->postJson('/api/v1/tickets', [])->assertForbidden();
        $this->putJson('/api/v1/settings', ['hospital_name' => 'X'])->assertForbidden();
    }

    public function test_clinical_data_is_hidden_from_reception_and_other_doctors(): void
    {
        $t = $this->ticket('A', ['complaint' => 'dor no peito', 'clinical_notes' => 'segredo']);
        $t->patient->update(['allergies' => 'penicilina']);

        $this->as('recepcao');
        $this->getJson('/api/v1/tickets')->assertOk()->assertJsonMissingPath('0.complaint')->assertJsonMissingPath('0.patient.allergies');
        $body = $this->getJson("/api/v1/patients/{$t->patient_id}")->assertOk()->getContent();
        $this->assertStringNotContainsString('penicilina', $body);
        $this->assertStringNotContainsString('segredo', $body);
        $this->putJson("/api/v1/patients/{$t->patient_id}", ['allergies' => 'nenhuma', 'phone' => '923'])->assertOk();
        $this->assertSame('penicilina', $t->patient->fresh()->allergies);

        $this->as('medico', $this->office);
        $this->getJson("/api/v1/patients/{$t->patient_id}")->assertForbidden();   // ainda só está na fila
        $this->postJson('/api/v1/tickets/next')->assertCreated();
        $this->getJson("/api/v1/patients/{$t->patient_id}")->assertOk()->assertJsonPath('allergies', 'penicilina');
    }

    public function test_public_panel_shows_only_ticket_and_short_name(): void
    {
        $this->ticket('Maria João Silva', ['complaint' => 'dor no peito', 'triage_priority' => 'verde']);
        $body = $this->getJson('/api/v1/display')->assertOk()
            ->assertJsonPath('specialties.0.waiting.0.number', 'CAR-001')->assertJsonPath('specialties.0.waiting.0.name', 'Maria S.')->getContent();
        $this->assertStringNotContainsString('dor no peito', $body);
        $this->assertStringNotContainsString('João', $body);

        Setting::set('panel_name_mode', 'none');
        $this->getJson("/api/v1/display?especialidades={$this->car->id}")->assertJsonCount(1, 'specialties')->assertJsonPath('specialties.0.waiting.0.name', '');
        $this->getJson('/api/v1/tickets')->assertUnauthorized();
    }

    public function test_yesterdays_tickets_do_not_show_today(): void
    {
        $t = $this->ticket('A');
        $this->travel(1)->days();
        $this->as('medico', $this->office);
        $this->postJson('/api/v1/tickets/next')->assertNotFound();
        $this->as('recepcao');
        $this->postJson("/api/v1/tickets/{$t->id}/cancel")->assertStatus(409);
    }

    public function test_triage_can_be_turned_off(): void
    {
        $this->as('admin');
        $this->putJson('/api/v1/settings', ['triage_required' => false])->assertOk()->assertJsonPath('triage_required', false);
        $this->postJson('/api/v1/tickets', ['specialty_id' => $this->car->id, 'patient' => ['name' => 'A']])->assertCreated()->assertJsonPath('status', 'espera');
    }

    public function test_statistics_of_the_day(): void
    {
        $this->ticket('A', ['status' => 'concluido', 'arrived_at' => now()->subMinutes(60), 'called_at' => now()->subMinutes(30), 'started_at' => now()->subMinutes(28), 'finished_at' => now()->subMinutes(8)]);
        $this->ticket('B');
        $this->as('admin');
        $this->getJson('/api/v1/statistics')->assertOk()->assertJsonPath('total.issued', 2)->assertJsonPath('total.attended', 1)
            ->assertJsonPath('total.avg_wait', 30)->assertJsonPath('total.avg_consult', 20)->assertJsonPath('specialties.0.waiting', 1);
    }

    public function test_patient_search_by_name_phone_and_bi(): void
    {
        $this->as('recepcao');
        Patient::create(['name' => 'Ana Costa', 'phone' => '923111222', 'bi' => '00123LA']);
        Patient::create(['name' => 'Rui 100% Lima']);
        $this->getJson('/api/v1/patients?search=costa')->assertJsonPath('total', 1);
        $this->getJson('/api/v1/patients?search=111222')->assertJsonPath('total', 1);
        $this->getJson('/api/v1/patients?search=00123LA')->assertJsonPath('total', 1);
        $this->getJson('/api/v1/patients?search=' . urlencode('%'))->assertJsonPath('total', 1);
        $this->postJson('/api/v1/patients', ['name' => 'Outra', 'bi' => '00123LA'])->assertStatus(422);
    }
}
