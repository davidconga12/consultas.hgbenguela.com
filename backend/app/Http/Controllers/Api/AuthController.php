<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QuickLogin;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email'    => 'required|email',
            'password' => 'required|string',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Credenciais inválidas.'],
            ]);
        }

        if (!$user->active) {
            throw ValidationException::withMessages([
                'email' => ['Conta desactivada. Contacte o administrador.'],
            ]);
        }

        $token = $user->createToken('api-token', ['*'], now()->addHours(12))->plainTextToken;

        return response()->json([
            'token' => $token,
            'user'  => $this->userPayload($user->load('office')),
        ]);
    }

    // ── Entrada rápida com PIN neste dispositivo ──

    /** Depois de entrar com a senha: criar o PIN para este dispositivo. */
    public function createQuickLogin(Request $request): JsonResponse
    {
        $data = $request->validate([
            'pin'          => ['required', 'string', 'regex:/^\d{4,6}$/'],
            'device_label' => 'nullable|string|max:100',
        ], ['pin.regex' => 'O PIN tem de ter 4 a 6 números.']);

        $user = $request->user();
        // Só os mais recentes ficam (ex. tablets trocados)
        $user->quickLogins()->latest('id')->skip(QuickLogin::MAX_PER_USER - 1)->take(100)->get()->each->delete();

        $secret = Str::random(64);
        $quick = $user->quickLogins()->create([
            'secret_hash'  => hash('sha256', $secret),
            'pin_hash'     => Hash::make($data['pin']),
            'device_label' => $data['device_label'] ?? null,
        ]);

        return response()->json(['id' => $quick->id, 'secret' => $secret], 201);
    }

    /** Entrar com o PIN (o dispositivo manda o id e o segredo que guardou). */
    public function pinLogin(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id'     => 'required|integer',
            'secret' => 'required|string|max:100',
            'pin'    => 'required|string|max:10',
        ]);

        return DB::transaction(function () use ($data) {
            $quick = QuickLogin::with('user')->lockForUpdate()->find($data['id']);

            if (! $quick || ! hash_equals($quick->secret_hash, hash('sha256', $data['secret']))) {
                return response()->json(['message' => 'Este acesso rápido já não é válido. Entre com a senha.', 'forget' => true], 404);
            }
            if (! $quick->user || $quick->user->active === false) {
                $quick->delete();
                return response()->json(['message' => 'Conta desactivada. Contacte o administrador.', 'forget' => true], 403);
            }

            if (! Hash::check($data['pin'], $quick->pin_hash)) {
                $quick->increment('failed_attempts');
                $left = QuickLogin::MAX_ATTEMPTS - $quick->failed_attempts;
                if ($left <= 0) {
                    $quick->delete();
                    return response()->json(['message' => 'PIN errado demasiadas vezes. Entre com a senha e crie um PIN novo.', 'forget' => true], 423);
                }
                return response()->json(['message' => "PIN errado. Restam {$left} tentativa" . ($left > 1 ? 's' : '') . '.', 'attempts_left' => $left], 422);
            }

            $quick->update(['failed_attempts' => 0, 'last_used_at' => now()]);
            $user = $quick->user;
            $token = $user->createToken('api-token-pin', ['*'], now()->addHours(12))->plainTextToken;

            return response()->json(['token' => $token, 'user' => $this->userPayload($user->load('office'))]);
        });
    }

    /** "Esquecer-me neste dispositivo" (não precisa de sessão: basta o segredo). */
    public function forgetQuickLogin(Request $request): JsonResponse
    {
        $data = $request->validate(['id' => 'required|integer', 'secret' => 'required|string|max:100']);
        $quick = QuickLogin::find($data['id']);
        if ($quick && hash_equals($quick->secret_hash, hash('sha256', $data['secret']))) {
            $quick->delete();
        }
        return response()->json(null, 204);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json($this->userPayload($request->user()->load('office')));
    }

    // Consultório onde vai trabalhar nesta sessão (null = nenhum)
    public function setOffice(Request $request): JsonResponse
    {
        $validated = $request->validate(['office_id' => ['nullable', Rule::exists('offices', 'id')->where('active', true)]]);
        $user = $request->user();
        $office = $validated['office_id'] ?? null;

        // Não deixar um paciente chamado sem médico ao trocar de consultório
        if ($user->office_id && (int) $user->office_id !== (int) $office) {
            $open = Ticket::today()->where('doctor_id', $user->id)->where('office_id', $user->office_id)
                ->whereIn('status', ['chamado', 'consulta'])->first();
            abort_if((bool) $open, 409, "Conclua primeiro a senha {$open?->number}, que está em {$user->office?->name}.");
        }
        $user->update(['office_id' => $office]);

        return response()->json($this->userPayload($user->fresh('office')));
    }

    public static function userPayload(User $user): array
    {
        return [
            'id'         => $user->id,
            'name'       => $user->name,
            'email'      => $user->email,
            'role'       => $user->role,
            'role_label' => $user->role_label,
            'office'     => $user->office?->only(['id', 'name']),
        ];
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => 'Sessão terminada.']);
    }
}
