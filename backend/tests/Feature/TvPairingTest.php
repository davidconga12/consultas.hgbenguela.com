<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TvPairingTest extends TestCase
{
    use RefreshDatabase;

    public function test_tv_is_connected_by_admin_scanning_the_code(): void
    {
        $tv = $this->postJson('/api/v1/tv-pairing')->assertCreated()->json();

        $this->getJson("/api/v1/tv-pairing/{$tv['code']}?token={$tv['token']}")->assertOk()->assertJson(['path' => null]);
        $this->getJson("/api/v1/tv-pairing/{$tv['code']}?token=errado")->assertForbidden();

        Sanctum::actingAs(User::factory()->create(['role' => 'admin', 'active' => true]));
        $this->postJson("/api/v1/tv-pairing/{$tv['code']}", ['path' => '/painel?especialidades=1,2'])->assertOk();

        $this->getJson("/api/v1/tv-pairing/{$tv['code']}?token={$tv['token']}")->assertOk()->assertJson(['path' => '/painel?especialidades=1,2']);
        // usado uma vez só
        $this->getJson("/api/v1/tv-pairing/{$tv['code']}?token={$tv['token']}")->assertNotFound();
    }

    public function test_only_admins_connect_and_only_to_panel_paths(): void
    {
        $tv = $this->postJson('/api/v1/tv-pairing')->json();

        Sanctum::actingAs(User::factory()->create(['role' => 'recepcao', 'active' => true]));
        $this->postJson("/api/v1/tv-pairing/{$tv['code']}", ['path' => '/painel'])->assertForbidden();

        Sanctum::actingAs(User::factory()->create(['role' => 'admin', 'active' => true]));
        foreach (['https://evil.example/painel', '//evil.example/painel', '/login', '/painelx'] as $bad) {
            $this->postJson("/api/v1/tv-pairing/{$tv['code']}", ['path' => $bad])->assertStatus(422);
        }
        $this->postJson('/api/v1/tv-pairing/ZZZZZZ', ['path' => '/painel'])->assertNotFound();
    }
}
