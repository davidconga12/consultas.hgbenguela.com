<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class QuickLoginTest extends TestCase
{
    use RefreshDatabase;

    private function deviceFor(User $user, string $pin = '1234'): array
    {
        // O guard do teste guarda o último utilizador: limpa antes de trocar de conta
        $this->app['auth']->forgetGuards();
        $token = $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'segredo123'])->json('token');
        $device = $this->withToken($token)->postJson('/api/v1/auth/quick-logins', ['pin' => $pin])->assertCreated()->json();
        $this->app['auth']->forgetGuards();
        $this->flushHeaders();
        return $device;
    }

    private function user(array $attrs = []): User
    {
        return User::factory()->create(array_merge(['password' => Hash::make('segredo123'), 'role' => 'enfermagem', 'active' => true], $attrs));
    }

    public function test_user_enters_with_pin_on_a_remembered_device(): void
    {
        $user = $this->user();
        $d = $this->deviceFor($user);

        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '1234'])
            ->assertOk()->assertJsonPath('user.id', $user->id)->assertJsonStructure(['token']);

        // Sem o segredo do dispositivo o PIN não serve
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => 'outro', 'pin' => '1234'])->assertNotFound();
    }

    public function test_pin_must_be_4_to_6_digits(): void
    {
        $user = $this->user();
        $token = $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'segredo123'])->json('token');
        $this->withToken($token)->postJson('/api/v1/auth/quick-logins', ['pin' => '12'])->assertStatus(422);
        $this->withToken($token)->postJson('/api/v1/auth/quick-logins', ['pin' => 'abcd'])->assertStatus(422);
    }

    public function test_five_wrong_pins_remove_the_quick_login(): void
    {
        $user = $this->user();
        $d = $this->deviceFor($user);

        for ($i = 4; $i >= 1; $i--) {
            $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '0000'])
                ->assertStatus(422)->assertJsonPath('attempts_left', $i);
        }
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '0000'])->assertStatus(423);
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '1234'])->assertNotFound();
    }

    public function test_revoking_sessions_or_deactivating_removes_pins(): void
    {
        $admin = $this->user(['role' => 'admin']);
        $user = $this->user();
        $d = $this->deviceFor($user);

        $adminToken = $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'segredo123'])->json('token');
        $this->withToken($adminToken)->postJson("/api/v1/users/{$user->id}/revoke-sessions")->assertOk();
        $this->flushHeaders();
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '1234'])->assertNotFound();

        $d2 = $this->deviceFor($user);
        $user->update(['active' => false]);
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d2['id'], 'secret' => $d2['secret'], 'pin' => '1234'])->assertForbidden();
    }

    public function test_device_can_forget_itself(): void
    {
        $d = $this->deviceFor($this->user());
        $this->postJson('/api/v1/auth/quick-login/forget', ['id' => $d['id'], 'secret' => $d['secret']])->assertNoContent();
        $this->postJson('/api/v1/auth/pin-login', ['id' => $d['id'], 'secret' => $d['secret'], 'pin' => '1234'])->assertNotFound();
    }
}
