<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Setting;
use App\Models\Specialty;
use App\Models\Ticket;
use App\Models\User;
use App\Support\BiRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BiRegistryTest extends TestCase
{
    use RefreshDatabase;

    private const FORM = '<form id="f0"></form><form id="x1" action="/consultar" method="post"><input name="x1:txtNIFNumber" type="text"/>'
        . '<button name="x1:go" type="submit">Pesquisar</button><input type="hidden" name="x1_SUBMIT" value="1"/><input type="hidden" name="javax.faces.ViewState" value="abc+/="/></form>';

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config(['services.agt.enabled' => true, 'services.maissms.key' => null]);
        $this->travelTo(now()->next('Tuesday')->setTime(8, 0));
        Setting::set('online_enabled', '1');
        Specialty::create(['name' => 'Cardiologia', 'code' => 'CAR']);
    }

    private function agt(string $answer, int $status = 200): void
    {
        Http::fake(['*/consultar-nif-do-contribuinte' => Http::response(self::FORM, $status), '*/consultar' => Http::response($answer)]);
    }

    private static function person(string $bi, string $name): string
    {
        return "<label>NIF: </label><label id=\"taxPayerNidId\" class=\"c\">{$bi}</label> <label class=\"b\"> Nome: </label>\n<div><label class=\"c\">{$name}</label></div>";
    }

    private function ask(array $over = [])
    {
        return $this->postJson('/api/v1/online/request', $over + ['specialty_id' => Specialty::value('id'), 'name' => 'João Matos', 'birth_date' => '1980-01-01', 'phone' => '923000001', 'bi' => '001234567BA012']);
    }

    public function test_real_bi_with_the_right_name_is_confirmed_on_the_file(): void
    {
        $this->agt(self::person('001234567BA012', 'JO&Atilde;O PEDRO DE MATOS'));
        $r = $this->ask()->assertCreated()->assertDontSee('PEDRO')->json();
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertCreated();
        $this->assertSame('confirmado', Patient::first()->bi_status);
        $this->assertFalse(Ticket::first()->present(null)['patient']['check_bi']);
        Http::assertSent(fn($q) => $q->method() === 'POST' && $q['x1:txtNIFNumber'] === '001234567BA012' && $q['javax.faces.ViewState'] === 'abc+/=' && $q['x1:go'] === 'x1:go');
        Http::assertSentCount(2);
        BiRegistry::lookup('001234567BA012');   // já se sabe: não se pergunta outra vez
        Http::assertSentCount(2);
    }

    public function test_someone_elses_bi_is_refused_without_telling_the_name(): void
    {
        $this->agt(self::person('001234567BA012', 'MARIA COSTA'));
        $this->ask()->assertStatus(422)->assertDontSee('MARIA');
    }

    public function test_the_bi_is_enough_the_name_comes_from_the_registry(): void
    {
        $this->agt(self::person('001234567BA012', 'JO&Atilde;O PEDRO DE MATOS'));
        $r = $this->ask(['name' => null, 'sex' => 'M'])->assertCreated()->assertJsonPath('patient', 'João P. M.')->assertDontSee('Matos')->json();
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertCreated();
        $this->assertSame(['João Pedro de Matos', 'M'], [Patient::first()->name, Patient::first()->sex]);
    }

    public function test_the_name_is_asked_when_the_registry_cannot_give_it(): void
    {
        $this->agt('', 503);
        $this->ask(['name' => null])->assertStatus(422)->assertJsonPath('need_name', true);
        $this->ask(['name' => null, 'bi' => null, 'no_bi' => true, 'birth_date' => now()->subYears(6)->toDateString()])->assertStatus(422)->assertJsonPath('need_name', true);
        $this->ask()->assertCreated();
    }

    public function test_a_file_with_a_shorter_name_is_the_same_person(): void
    {
        $this->agt(self::person('001234567BA012', 'JOÃO PEDRO MATOS'));
        $file = Patient::create(['name' => 'João Matos', 'birth_date' => '1980-01-01', 'phone' => '923000001']);
        $r = $this->ask(['name' => null])->assertCreated()->json();
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertCreated();
        $this->assertSame(1, Patient::count());
        $this->assertSame('001234567BA012', $file->fresh()->bi);
    }

    public function test_invented_bi_is_refused_except_for_children(): void
    {
        $this->agt('msgs:[{summary:"",detail:"NIF não encontrado"}]');
        $this->ask()->assertStatus(422);
        $this->ask(['birth_date' => now()->subYears(6)->toDateString()])->assertCreated();
    }

    public function test_when_the_portal_is_down_patients_go_on_and_the_desk_checks_the_document(): void
    {
        $this->agt('', 503);
        $r = $this->ask()->assertCreated()->json();
        $this->ask(['phone' => '923000002'])->assertCreated();
        Http::assertSentCount(1);   // não insiste num portal parado
        $this->postJson('/api/v1/online/confirm', ['request' => $r['request'], 'code' => $r['demo_code']])->assertCreated();
        Sanctum::actingAs(User::factory()->create(['role' => 'recepcao']));
        $this->getJson('/api/v1/tickets')->assertJsonPath('0.patient.check_bi', true);
        $this->postJson('/api/v1/patients/' . Patient::first()->id . '/bi-seen')->assertOk();
        $this->getJson('/api/v1/tickets')->assertJsonPath('0.patient.check_bi', false);
    }

    public function test_an_unexpected_page_is_not_taken_as_an_answer(): void
    {
        $this->agt(self::person('009999999LA999', 'OUTRA PESSOA'));
        $this->assertSame('indisponivel', BiRegistry::lookup('001234567BA012')['status']);
    }

    public function test_desk_check_gives_the_name_and_the_existing_file(): void
    {
        $this->agt(self::person('001234567BA012', 'JOÃO PEDRO MATOS'));
        $this->postJson('/api/v1/bi-check', ['bi' => '001234567BA012'])->assertUnauthorized();
        Sanctum::actingAs(User::factory()->create(['role' => 'recepcao']));
        $this->postJson('/api/v1/bi-check', ['bi' => '001234567 ba 012'])->assertOk()->assertJson(['status' => 'confirmado', 'name' => 'João Pedro Matos', 'patient' => null]);
        $p = Patient::create(['name' => 'João Matos', 'bi' => '001234567ba012']);
        $this->assertSame('confirmado', $p->bi_status);
        $this->postJson('/api/v1/bi-check', ['bi' => '001234567BA012'])->assertJsonPath('patient.id', $p->id);
        $p->update(['bi' => '002222222BA022']);
        $this->assertNull($p->bi_status);
    }

    public function test_with_a_key_the_shared_api_is_asked_instead_of_the_portal(): void
    {
        config(['services.agt.api_key' => 'bi_x']);
        Http::fake(['consultas.okulandisa.com/*' => Http::sequence()
            ->push(['status' => 'confirmado', 'name' => 'João Pedro Matos'])->push(['status' => 'nao_encontrado', 'name' => null])->push(['message' => 'limite'], 429)]);
        $this->assertSame(['status' => 'confirmado', 'name' => 'João Pedro Matos'], BiRegistry::lookup('001234567BA012'));
        $this->assertSame('nao_encontrado', BiRegistry::lookup('002222222BA022')['status']);
        $this->assertSame('indisponivel', BiRegistry::lookup('003333333BA033')['status']);
        Http::assertSent(fn($q) => $q->hasHeader('Authorization', 'Bearer bi_x') && $q['bi'] === '001234567BA012');
    }

    public function test_names(): void
    {
        $this->assertTrue(BiRegistry::sameName('José  da Conceição', 'JOSE ANTONIO CONCEICAO'));
        $this->assertFalse(BiRegistry::sameName('José Costa', 'JOSE ANTONIO CONCEICAO'));
        $this->assertFalse(BiRegistry::sameName('Antonio Conceicao', 'JOSE ANTONIO CONCEICAO'));
        $this->assertFalse(BiRegistry::sameName('José', 'JOSE ANTONIO CONCEICAO'));
    }
}
