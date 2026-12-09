<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SessionSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function tokenFor(User $u): string
    {
        return $u->createToken('t', ['*'], now()->addHours(12))->plainTextToken;
    }

    public function test_deactivating_a_user_cuts_open_sessions(): void
    {
        $nurse = User::factory()->create(['role' => 'enfermagem', 'active' => true]);
        $token = $this->tokenFor($nurse);
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk();

        $this->app['auth']->forgetGuards();
        $admin = User::factory()->create(['role' => 'admin']);
        $this->withToken($this->tokenFor($admin))->putJson("/api/v1/users/{$nurse->id}", ['active' => false])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->assertSame(0, $nurse->tokens()->count());
    }

    public function test_admin_can_revoke_sessions(): void
    {
        $nurse = User::factory()->create(['role' => 'enfermagem']);
        $token = $this->tokenFor($nurse);
        $this->tokenFor($nurse);

        $admin = User::factory()->create(['role' => 'admin']);
        $this->withToken($this->tokenFor($admin))->getJson('/api/v1/users')
            ->assertJsonFragment(['email' => $nurse->email, 'active_sessions' => 2]);
        $this->postJson("/api/v1/users/{$nurse->id}/revoke-sessions")->assertJsonPath('revoked', 2);

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_only_admin_manages_users_and_settings(): void
    {
        $nurse = User::factory()->create(['role' => 'enfermagem']);
        $this->withToken($this->tokenFor($nurse));
        $this->getJson('/api/v1/users')->assertForbidden();
        $this->postJson('/api/v1/users', ['name' => 'X', 'email' => 'x@x.ao', 'password' => 'abcdef', 'role' => 'admin'])->assertForbidden();
        $this->putJson('/api/v1/settings', ['session_idle_minutes' => 0])->assertForbidden();

        $this->app['auth']->forgetGuards();
        $admin = User::factory()->create(['role' => 'admin']);
        $this->withToken($this->tokenFor($admin))
            ->putJson('/api/v1/settings', ['session_idle_minutes' => 15])->assertJsonPath('session_idle_minutes', 15);
    }

    public function test_busy_public_screens_never_lock_the_staff_out(): void
    {
        for ($i = 0; $i < 30; $i++) {
            $this->getJson('/api/v1/online')->assertOk();
            $this->getJson('/api/v1/online/tickets/xpto')->assertNotFound();
        }
        User::factory()->create(['email' => 'a@b.ao', 'password' => 'senha-certa-1']);
        $this->postJson('/api/v1/auth/login', ['email' => 'a@b.ao', 'password' => 'senha-certa-1'])->assertOk();
        for ($i = 0; $i < 9; $i++) {
            $this->postJson('/api/v1/auth/login', ['email' => 'a@b.ao', 'password' => 'errada']);
        }
        $this->postJson('/api/v1/auth/login', ['email' => 'a@b.ao', 'password' => 'senha-certa-1'])->assertStatus(429);
    }
}
