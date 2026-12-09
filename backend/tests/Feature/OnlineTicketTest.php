<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use App\Support\Online;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OnlineTicketTest extends TestCase
{
    use RefreshDatabase;

    private Specialty $car;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config(['services.maissms.key' => null]);
        $this->travelTo(now()->next('Tuesday')->setTime(8, 0));
        Setting::set('online_enabled', '1');
        $this->car = Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR', 'avg_minutes' => 20, 'week' => [4, 4, 4, 4, 4, 0, 0]]);
    }

    private function ask(array $over = [])
    {
        // Um BI por telemóvel, para cada pedido de teste ser de uma pessoa diferente
        $n = substr($over['phone'] ?? '1', -1);

        return $this->postJson('/api/v1/online/request', $over + [
            'specialty_id' => $this->car->id, 'name' => 'Maria João Silva', 'birth_date' => '1990-05-01', 'phone' => '+244 923 000 001', 'bi' => "00123456{$n} ba 012",
        ]);
    }

    private function take(array $over = []): array
    {
        $r = $this->ask($over)->assertCreated()->json();

        return $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertCreated()->json();
    }

    public function test_ticket_from_phone_to_arrival_at_the_door(): void
    {
        $t = $this->take();
        $this->assertSame('CAR-001', $t['number']);
        $url = "/api/v1/online/tickets/{$t['token']}";
        $this->getJson($url)->assertOk()->assertJsonPath('status', 'reservado')->assertJsonPath('ahead', 0)->assertJsonPath('name', 'Maria')
            ->assertJsonMissingPath('phone')->assertDontSee('Silva');

        // Por chegar: não aparece no painel nem pode ser chamado
        $this->getJson('/api/v1/display')->assertJsonCount(0, 'specialties.0.waiting')->assertJsonPath('specialties.0.in_triage', 0);

        $this->postJson("$url/arrive", ['code' => 'errado'])->assertStatus(422);
        $code = Online::arrivalCode();
        $this->travel(30)->minutes();
        $this->postJson("$url/arrive", ['code' => $code])->assertOk()->assertJsonPath('status', 'triagem');
        $this->postJson("$url/arrive", ['code' => $code])->assertOk();   // ler duas vezes não faz mal
        $saved = Ticket::first();
        $this->assertTrue($saved->arrived_at->gt($saved->queued_at));    // guarda o lugar de quando tirou a senha
        $this->assertSame(2, $saved->logs()->count());

        $this->travel(1)->days();
        $this->assertNotSame($code, Online::arrivalCode());
    }

    public function test_desk_confirms_arrival_once(): void
    {
        $this->take();
        $id = Ticket::first()->id;
        Sanctum::actingAs(User::factory()->create(['role' => 'recepcao']));
        $this->postJson("/api/v1/tickets/{$id}/arrive")->assertOk()->assertJsonPath('status', 'triagem');
        $this->postJson("/api/v1/tickets/{$id}/arrive")->assertStatus(409);
        $this->getJson('/api/v1/arrival-code')->assertOk()->assertJsonPath('code', Online::arrivalCode());
        Sanctum::actingAs(User::factory()->create(['role' => 'medico']));
        $this->getJson('/api/v1/arrival-code')->assertForbidden();
    }

    public function test_same_phone_gets_the_ticket_it_already_has(): void
    {
        $first = $this->take();
        $again = $this->take(['name' => 'Outra Pessoa']);
        $this->assertTrue($again['existing']);
        $this->assertSame($first['token'], $again['token']);
        $this->assertSame(1, Ticket::count());
    }

    public function test_only_half_of_the_places_go_online_and_giving_up_frees_one(): void
    {
        $a = $this->take(['phone' => '923000001']);
        $this->take(['phone' => '923000002', 'name' => 'Ana Costa']);
        $this->getJson('/api/v1/online')->assertJsonPath('specialties.0.places', 0);
        $this->ask(['phone' => '923000003'])->assertStatus(422);

        $this->postJson("/api/v1/online/tickets/{$a['token']}/cancel")->assertOk()->assertJsonPath('status', 'anulado');
        $this->postJson("/api/v1/online/tickets/{$a['token']}/cancel")->assertStatus(409);
        $this->assertSame('CAR-003', $this->take(['phone' => '923000003', 'name' => 'Rui Costa'])['number']);
    }

    public function test_last_place_is_checked_again_when_confirming(): void
    {
        $this->car->update(['week' => array_fill(0, 7, 2)]);
        $a = $this->ask(['phone' => '923000001'])->json();
        $b = $this->ask(['phone' => '923000002'])->json();
        $this->postJson('/api/v1/online/confirm', ['request' => $a['request'], 'code' => $a['demo_code']])->assertCreated();
        $this->postJson('/api/v1/online/confirm', ['request' => $a['request'], 'code' => $a['demo_code']])->assertStatus(410);
        $this->postJson('/api/v1/online/confirm', ['request' => $b['request'], 'code' => $b['demo_code']])->assertStatus(422);
        $this->assertSame(1, Ticket::count());
    }

    public function test_wrong_or_old_codes_are_refused(): void
    {
        $r = $this->ask()->json();
        $wrong = $r['demo_code'] === '111111' ? '222222' : '111111';
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $wrong])->assertStatus(422);
        }
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertStatus(410);

        $r = $this->ask()->json();
        $this->travel(11)->minutes();
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertStatus(410);
        $this->assertSame(0, Ticket::count());

        $this->ask()->assertCreated();
        $this->ask()->assertStatus(429);   // 4.º pedido na mesma hora
    }

    public function test_form_rules_and_opening_hours(): void
    {
        $this->ask(['name' => 'Maria'])->assertStatus(422);
        $this->ask(['phone' => '222 000 000'])->assertStatus(422);
        $this->ask(['birth_date' => now()->addDay()->toDateString()])->assertStatus(422);
        $this->travelTo(now()->setTime(5, 59));
        $this->ask()->assertStatus(422);
        $this->travelTo(now()->setTime(12, 0));
        $this->ask()->assertStatus(422);
        $this->travelTo(now()->next('Saturday')->setTime(8, 0));
        $this->ask()->assertStatus(422);
        $this->travelTo(now()->next('Monday')->setTime(8, 0));
        $this->ask()->assertCreated();
        Setting::set('online_enabled', '0');
        $this->ask()->assertStatus(422);
    }

    public function test_reuses_the_file_only_when_everything_matches(): void
    {
        $file = Patient::create(['name' => 'Maria Joao  Silva', 'birth_date' => '1990-05-01', 'phone' => '+244 923 000 001']);
        $this->take();
        $this->assertSame($file->id, Ticket::first()->patient_id);
        $this->assertSame('001234561BA012', $file->fresh()->bi);   // a ficha ganhou o BI
        $this->take(['phone' => '923000002']);
        $this->assertSame(2, Patient::count());
    }

    public function test_one_ticket_per_bi_even_with_another_phone(): void
    {
        $this->car->update(['week' => array_fill(0, 7, 40)]);
        $bi = ['bi' => '001234561BA012'];
        $first = $this->take();
        $confirm = fn(array $r) => $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']]);
        $confirm($this->ask($bi + ['phone' => '923000002'])->json())->assertStatus(422);
        // Noutra especialidade também não, enquanto a primeira estiver activa
        $ort = Specialty::create(['name' => 'Ortopedia', 'code' => 'ORT']);
        $confirm($this->ask($bi + ['phone' => '923000003', 'specialty_id' => $ort->id])->json())->assertStatus(422);
        // BI de outra pessoa com dados que não batem certo: recepção
        $confirm($this->ask($bi + ['phone' => '923000004', 'birth_date' => '1985-01-01'])->json())->assertStatus(422);
        $this->assertSame([1, 1], [Ticket::count(), Patient::count()]);

        $this->postJson("/api/v1/online/tickets/{$first['token']}/cancel")->assertOk();
        $confirm($this->ask($bi + ['phone' => '923000005'])->json())->assertCreated();
        $this->assertSame(1, Patient::count());
    }

    public function test_bi_is_required_except_for_children(): void
    {
        $this->ask(['bi' => '12345'])->assertStatus(422);
        $this->ask(['bi' => null])->assertStatus(422);
        $this->ask(['bi' => null, 'no_bi' => true])->assertStatus(422);
        $this->ask(['bi' => null, 'no_bi' => true, 'birth_date' => now()->subYears(4)->toDateString()])->assertCreated();
    }

    public function test_estimate_counts_who_is_ahead(): void
    {
        $add = fn(string $name, array $a) => Ticket::issue($this->car, Patient::create(['name' => $name]), $a);
        $add('antes', ['status' => 'espera', 'triage_priority' => 'verde']);
        $this->travel(1)->minutes();
        $mine = $this->take();
        $this->travel(1)->minutes();
        $add('depois', ['status' => 'espera', 'triage_priority' => 'verde']);
        $add('urgente', ['status' => 'espera', 'triage_priority' => 'laranja']);
        $this->getJson("/api/v1/online/tickets/{$mine['token']}")->assertJsonPath('ahead', 2)->assertJsonPath('minutes', 40);
    }

    public function test_sms_goes_through_the_provider_and_the_code_is_never_exposed(): void
    {
        config(['services.maissms.key' => 'chave']);
        Http::fake(['app.maissms.com/*' => Http::sequence()->push(['data' => ['id' => 77]], 200)->push(['message' => 'Sem saldo'], 402)]);
        $this->ask()->assertCreated()->assertJsonMissingPath('demo_code');
        Http::assertSent(fn($r) => $r['to'] === '+244923000001' && $r->hasHeader('Authorization', 'Bearer chave') && mb_strlen($r['message']) <= 160 && preg_match('/codigo e (\d{6})\..*\n\n@[\w.-]+ #\1$/s', $r['message']));
        $this->ask()->assertStatus(503);
        $this->assertSame(['enviado', 'falhou'], DB::table('sms_messages')->orderBy('id')->pluck('status')->all());

        $this->assertSame('77', DB::table('sms_messages')->orderBy('id')->value('reference'));

        config(['services.maissms.daily_limit' => 1]);
        $this->ask()->assertStatus(503);
        Http::assertSentCount(2);
    }

    public function test_without_a_key_in_production_online_is_closed(): void
    {
        $this->app['env'] = 'production';
        $this->ask()->assertStatus(422);
        $this->assertNotNull($this->getJson('/api/v1/online')->json('closed'));
    }
}
