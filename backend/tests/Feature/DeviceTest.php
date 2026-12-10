<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DeviceTest extends TestCase
{
    use RefreshDatabase;

    private const PC = 'computador-do-admin-0123456789';
    private const PHONE = 'telefone-do-admin-0123456789';

    public function test_only_approved_devices_use_the_site(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $pc = ['X-Device' => self::PC];
        $this->getJson('/api/v1/online')->assertOk();                                   // desligado: tudo aberto

        // Quem liga fica autorizado; os outros ficam de fora
        $this->putJson('/api/v1/settings', ['devices_only' => true], $pc)->assertOk()->assertJsonPath('devices_only', true);
        $this->getJson('/api/v1/online', $pc)->assertOk();
        $this->getJson('/api/v1/online', ['X-Device' => self::PHONE])->assertForbidden()->assertJsonPath('code', 'device_blocked');
        $this->getJson('/api/v1/online')->assertForbidden();
        $this->getJson('/api/v1/settings')->assertOk();                                 // o ecrã de bloqueio precisa disto

        // O telefone pede: aparece com um código; o administrador autoriza-o
        $code = $this->getJson('/api/v1/device', ['X-Device' => self::PHONE])->assertJsonPath('approved', false)->json('code');
        $this->assertMatchesRegularExpression('/^[2-9A-Z]{6}$/', $code);
        $this->getJson('/api/v1/device', ['X-Device' => self::PHONE])->assertJsonPath('code', $code);   // o mesmo código
        $list = $this->getJson('/api/v1/devices', $pc)->assertOk()->assertJsonCount(2)->json();
        $phone = collect($list)->firstWhere('code', $code);
        $this->assertFalse($phone['approved']);
        $this->assertTrue(collect($list)->firstWhere('approved', true)['current']);
        $this->putJson("/api/v1/devices/{$phone['id']}", ['name' => 'Telefone do David'], $pc)->assertOk()->assertJsonPath('approved', true);
        $this->getJson('/api/v1/online', ['X-Device' => self::PHONE])->assertOk();
        $this->getJson('/api/v1/device', ['X-Device' => self::PHONE])->assertJsonPath('approved', true)->assertJsonPath('code', null);

        // Não se fecha fora; retirar o telefone volta a bloqueá-lo
        $mine = collect($list)->firstWhere('current', true)['id'];
        $this->deleteJson("/api/v1/devices/{$mine}", [], $pc)->assertStatus(422);
        $this->deleteJson("/api/v1/devices/{$phone['id']}", [], $pc)->assertNoContent();
        $this->getJson('/api/v1/online', ['X-Device' => self::PHONE])->assertForbidden();

        // Emergência no servidor
        $this->artisan('aparelhos:abrir')->assertSuccessful();
        $this->getJson('/api/v1/online')->assertOk();
    }

    public function test_cannot_lock_without_identifying_the_browser(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $this->putJson('/api/v1/settings', ['devices_only' => true])->assertStatus(422);
        $this->assertFalse(Device::locked());
    }
}
