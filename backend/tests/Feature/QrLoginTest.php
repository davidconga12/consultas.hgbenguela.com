<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class QrLoginTest extends TestCase
{
    use RefreshDatabase;

    public function test_screen_gets_a_session_after_the_user_confirms_on_the_phone(): void
    {
        $screen = $this->withHeader('User-Agent', 'Smart TV')->postJson('/api/v1/auth/qr-login')->assertCreated()->json();

        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")->assertOk()->assertJson(['status' => 'pending']);
        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token=errado")->assertForbidden();

        $nurse = User::factory()->create(['role' => 'enfermagem', 'active' => true]);
        Sanctum::actingAs($nurse);
        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}/pedido")->assertOk()->assertJson(['agent' => 'Smart TV']);
        $this->postJson("/api/v1/auth/qr-login/{$screen['code']}/pedido", ['approve' => true])->assertOk();
        // não se confirma duas vezes
        $this->postJson("/api/v1/auth/qr-login/{$screen['code']}/pedido", ['approve' => true])->assertNotFound();

        $this->app['auth']->forgetGuards();
        $session = $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")
            ->assertOk()->assertJson(['status' => 'approved', 'user' => ['id' => $nurse->id]])->json();
        $this->assertNotEmpty($session['token']);
        $this->withToken($session['token'])->getJson('/api/v1/auth/me')->assertOk()->assertJson(['id' => $nurse->id]);

        // usado uma vez só
        $this->app['auth']->forgetGuards();
        $this->withToken('')->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")->assertNotFound();
    }

    public function test_confirming_needs_a_session_and_can_be_refused(): void
    {
        $screen = $this->postJson('/api/v1/auth/qr-login')->json();

        $this->postJson("/api/v1/auth/qr-login/{$screen['code']}/pedido", ['approve' => true])->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create(['active' => true]));
        $this->postJson("/api/v1/auth/qr-login/{$screen['code']}/pedido", ['approve' => false])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")->assertOk()->assertJson(['status' => 'denied']);
        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")->assertNotFound();
    }

    public function test_deactivated_user_does_not_get_a_session(): void
    {
        $screen = $this->postJson('/api/v1/auth/qr-login')->json();
        $user = User::factory()->create(['active' => true]);
        Sanctum::actingAs($user);
        $this->postJson("/api/v1/auth/qr-login/{$screen['code']}/pedido", ['approve' => true])->assertOk();
        $user->update(['active' => false]);

        $this->app['auth']->forgetGuards();
        $this->getJson("/api/v1/auth/qr-login/{$screen['code']}?token={$screen['token']}")->assertOk()->assertJson(['status' => 'denied']);
    }
}
