<?php

namespace Tests\Feature;

use App\Models\Office;
use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use App\Models\Vacancy;
use App\Support\Online;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BookingTest extends TestCase
{
    use RefreshDatabase;

    private Specialty $car;
    private string $thursday;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config(['services.maissms.key' => null]);
        $this->travelTo(now()->next('Tuesday')->setTime(8, 0));
        $this->thursday = today()->addDays(2)->toDateString();
        Setting::set('online_enabled', '1');
        $this->car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR', 'week' => [4, 4, 4, 4, 4, 0, 0]]);
    }

    private function as(string $role, array $more = []): User
    {
        return Sanctum::actingAs(User::factory()->create(['role' => $role] + $more));
    }

    private function desk(string $name, string $day, array $more = [])
    {
        return $this->postJson('/api/v1/tickets', $more + ['specialty_id' => $this->car->id, 'day' => $day, 'patient' => ['name' => $name]]);
    }

    private function book(int $n = 1, array $over = [])
    {
        $r = $this->postJson('/api/v1/online/request', $over + [
            'specialty_id' => $this->car->id, 'day' => $this->thursday, 'name' => 'Maria João Silva', 'birth_date' => '1990-05-01',
            'phone' => "92300000{$n}", 'bi' => "00123456{$n}BA012",
        ]);

        return $r->status() === 201 ? $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']]) : $r;
    }

    public function test_patient_books_a_day_and_takes_the_place_when_arriving(): void
    {
        $online = $this->getJson('/api/v1/online')->assertOk()->json('specialties.0.days');
        $this->assertSame(today()->addDay()->toDateString(), $online[0]['day']);
        $this->assertSame(2, $online[1]['places']);
        $this->assertNotContains(now()->next('Saturday')->toDateString(), array_column($online, 'day'));

        $t = $this->book()->assertCreated()->assertJsonPath('number', null)->assertJsonPath('day', $this->thursday)->json();
        $url = "/api/v1/online/tickets/{$t['token']}";
        $this->getJson($url)->assertJsonPath('is_future', true)->assertJsonPath('can_cancel', true)->assertJsonPath('ahead', null);
        $this->postJson("$url/arrive", ['code' => Online::arrivalCode()])->assertStatus(409);
        $this->postJson("$url/take")->assertStatus(409);
        $this->as('recepcao');
        $this->getJson('/api/v1/tickets')->assertJsonCount(0);        // hoje não aparece
        $this->postJson('/api/v1/tickets/' . Ticket::first()->id . '/arrive')->assertStatus(409);

        // No dia, a senha sai pela ordem em que se tira
        $this->travelTo(today()->addDays(2)->setTime(5, 30));
        $this->getJson($url)->assertJsonPath('is_today', true)->assertJsonPath('status', 'marcado')->assertJsonPath('take_from', '06:00');
        $this->postJson("$url/take")->assertStatus(422);
        $this->travelTo(today()->setTime(8, 0));
        $this->desk('Rui Balcão', today()->toDateString())->assertCreated()->assertJsonPath('number', 'CAR-001');
        $this->travel(1)->minutes();
        $this->postJson("$url/take")->assertOk()->assertJsonPath('number', 'CAR-002')->assertJsonPath('status', 'reservado')->assertJsonPath('ahead', 1);
        $this->postJson("$url/take")->assertOk()->assertJsonPath('number', 'CAR-002');
        $this->postJson("$url/arrive", ['code' => Online::arrivalCode()])->assertOk()->assertJsonPath('status', 'triagem');
    }

    public function test_booking_works_outside_the_hours_of_todays_tickets(): void
    {
        $this->travelTo(now()->setTime(22, 0));
        $this->assertNull($this->getJson('/api/v1/online')->json('closed'));
        $this->assertNotNull($this->getJson('/api/v1/online')->json('today_closed'));
        $this->book(1, ['day' => today()->toDateString()])->assertStatus(422);
        $this->book()->assertCreated();
        Setting::set('online_enabled', '0');
        $this->book(2)->assertStatus(422);
    }

    public function test_places_of_the_day_are_shared_and_limits_hold(): void
    {
        $this->book(1)->assertCreated();
        $again = $this->book(1, ['day' => today()->addDays(3)->toDateString()])->assertCreated();   // mesma especialidade: a que já tem
        $again->assertJsonPath('existing', true)->assertJsonPath('day', $this->thursday);
        $this->book(5, ['bi' => '001234561BA012'])->assertStatus(422);   // o mesmo paciente com outro telemóvel
        $this->book(2)->assertCreated();
        $this->book(3)->assertStatus(422);                              // metade das vagas já saiu
        $this->book(3, ['day' => now()->next('Saturday')->toDateString()])->assertStatus(422);
        $this->book(3, ['day' => today()->addDays(31)->toDateString()])->assertStatus(422);
        $this->book(3, ['day' => today()->subDay()->toDateString()])->assertStatus(422);

        $this->as('recepcao');
        $this->desk('Ana Um', $this->thursday)->assertCreated()->assertJsonPath('status_label', 'Consulta marcada');
        $this->desk('Rui Dois', $this->thursday)->assertCreated();
        $this->desk('Eva Três', $this->thursday)->assertStatus(409)->assertJsonPath('no_places', true);
        $this->desk('Eva Três', $this->thursday, ['extra' => true])->assertCreated();
        $this->assertSame(0, collect($this->getJson("/api/v1/specialties/{$this->car->id}/days")->json())->firstWhere('day', $this->thursday)['places']);
        $this->desk('Zé Longe', today()->addDays(91)->toDateString())->assertStatus(422);
    }

    public function test_one_phone_books_for_three_people_at_most(): void
    {
        $this->car->update(['week' => array_fill(0, 7, 40)]);
        foreach ([1, 2, 3] as $n) {
            $this->book($n, ['phone' => '923000001', 'name' => ['Ana Costa', 'Rui Costa', 'Eva Costa'][$n - 1]])->assertCreated()->assertJsonPath('existing', false);
        }
        $this->travel(1)->days();
        $this->book(4, ['phone' => '923000001'])->assertStatus(422);
        $this->assertSame(3, Ticket::count());
    }

    public function test_desk_lists_moves_and_cancels(): void
    {
        $this->as('recepcao');
        $id = $this->desk('Ana Um', $this->thursday)->json('id');
        $this->desk('Rui Dois', today()->addDays(3)->toDateString());
        $this->getJson('/api/v1/bookings')->assertOk()->assertJsonPath('day', $this->thursday)->assertJsonCount(2, 'days')->assertJsonCount(1, 'tickets');

        // O dia fechou: avisa a equipa e o paciente
        Vacancy::create(['specialty_id' => $this->car->id, 'day' => $this->thursday, 'places' => 0, 'note' => 'Médico ausente']);
        $this->getJson('/api/v1/bookings')->assertJsonPath('days.0.closed', [$this->car->id])->assertJsonPath('days.1.closed', []);
        $url = '/api/v1/online/tickets/' . Ticket::find($id)->token;
        $this->getJson($url)->assertJsonPath('no_clinic', true)->assertJsonPath('note', 'Médico ausente');

        $friday = today()->addDays(3)->toDateString();
        $this->postJson("/api/v1/tickets/{$id}/move", ['day' => $this->thursday])->assertStatus(422);
        $this->postJson("/api/v1/tickets/{$id}/move", ['day' => $friday])->assertOk()->assertJsonPath('day', $friday)->assertJsonPath('number', null);
        $this->getJson($url)->assertJsonPath('no_clinic', false)->assertJsonPath('day', $friday);
        $this->postJson("/api/v1/tickets/{$id}/cancel")->assertOk()->assertJsonPath('status', 'anulado');
        $this->postJson("/api/v1/tickets/{$id}/move", ['day' => today()->addDay()->toDateString()])->assertStatus(409);
        $this->as('medico');
        $this->getJson('/api/v1/bookings')->assertForbidden();
    }

    public function test_desk_gives_the_number_when_the_booked_patient_arrives(): void
    {
        $this->as('recepcao');
        $id = $this->desk('Ana Um', $this->thursday)->assertJsonPath('number', null)->json('id');
        $this->travel(2)->days();
        $this->getJson('/api/v1/tickets?status=marcado')->assertJsonCount(1);
        $this->postJson("/api/v1/tickets/{$id}/arrive")->assertOk()->assertJsonPath('number', 'CAR-001')->assertJsonPath('status', 'triagem');
        $this->postJson("/api/v1/tickets/{$id}/arrive")->assertStatus(409);
    }

    public function test_doctor_books_the_next_visit_when_finishing(): void
    {
        $office = Office::create(['name' => 'Consultório 1']);
        $office->specialties()->attach($this->car);
        $this->as('medico', ['office_id' => $office->id]);
        $t = Ticket::issue($this->car, Patient::create(['name' => 'Ana Um']), ['status' => 'consulta', 'office_id' => $office->id, 'started_at' => now()]);
        $finish = fn(string $day) => $this->postJson("/api/v1/tickets/{$t->id}/finish", ['outcome' => 'retorno', 'return_day' => $day]);
        $finish(now()->next('Sunday')->toDateString())->assertStatus(409);
        $this->assertSame('consulta', $t->fresh()->status);              // não fica a meio
        $finish($this->thursday)->assertOk()->assertJsonPath('return.day', $this->thursday)->assertJsonPath('return.status', 'marcado');
    }

    public function test_patient_finds_the_bookings_of_the_phone_elsewhere(): void
    {
        $mine = $this->book()->assertCreated()->json('token');
        $this->as('recepcao');
        $this->postJson('/api/v1/tickets', ['specialty_id' => $this->car->id, 'day' => $this->thursday, 'patient' => ['name' => 'Rui Costa', 'phone' => '+244 923 000 001']])->assertCreated();

        $ask = fn(string $phone) => $this->postJson('/api/v1/online/find', ['phone' => $phone]);
        $none = $ask('924999999')->assertCreated();
        $this->assertNull($none->json('demo_code'));                   // nenhum SMS, mas a mesma resposta
        $r = $ask('923 000 001')->assertCreated()->json();
        $see = fn($code) => $this->postJson('/api/v1/online/find/confirm', ['request' => $r['request'], 'code' => $code]);
        $list = $see($r['demo_code'])->assertOk()->assertJsonCount(2)->json();
        $this->assertSame($mine, $list[0]['token']);
        $this->assertStringNotContainsString('Silva', json_encode($list));
        $see($r['demo_code'])->assertStatus(410);                      // o código só serve uma vez

        // Um código de "ver" nunca tira senha
        $r = $ask('923000001')->json();
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertStatus(410);
        $ask('923000001')->assertStatus(429);
    }

    public function test_reminder_goes_once_the_day_before(): void
    {
        $this->book()->assertCreated();
        $this->as('recepcao');
        $this->desk('Sem Telefone', $this->thursday)->assertCreated();
        $this->artisan('lembretes');
        $count = fn() => DB::table('sms_messages')->where('kind', 'lembrete')->count();
        $this->assertSame(0, $count());
        $this->travel(1)->days();
        config(['services.maissms.key' => 'chave', 'app.url' => 'https://consultas.hgbenguela.com']);
        $this->car->update(['name' => 'Otorrinolaringologia pediátrica']);
        Http::fake(['app.maissms.com/*' => Http::sequence()->push([], 500)->push(['ok' => true], 200)]);
        $this->artisan('lembretes');   // falha: tenta outra vez à tarde
        $this->artisan('lembretes');
        $this->artisan('lembretes');
        Http::assertSentCount(2);
        Http::assertSent(fn($r) => strlen($r['message']) <= 160 && str_contains($r['message'], 'consultas.hgbenguela.com/senha/'));
    }
}
