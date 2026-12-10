<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BiController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\DeviceController;
use App\Http\Controllers\Api\DisplayController;
use App\Http\Controllers\Api\KioskManifestController;
use App\Http\Controllers\Api\OfficeController;
use App\Http\Controllers\Api\OnlineController;
use App\Http\Controllers\Api\PatientController;
use App\Http\Controllers\Api\QrLoginController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\SpecialtyController;
use App\Http\Controllers\Api\StatisticsController;
use App\Http\Controllers\Api\TicketController;
use App\Http\Controllers\Api\TvPairingController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VacancyController;
use Illuminate\Support\Facades\Route;

// Limites por minuto: o 3.º valor dá a cada rota o seu contador. Sem ele o Laravel soma tudo
// o que vem do mesmo endereço, e as TVs e os telemóveis na sala impediam a equipa de entrar.
// "device": com "só aparelhos autorizados" ligado, só respondem aos aparelhos aprovados (menos o que o ecrã de bloqueio precisa)
Route::prefix('v1')->middleware('device')->group(function () {
    Route::get('device', [DeviceController::class, 'status'])->withoutMiddleware('device')->middleware('throttle:60,1,device-status');

    // ── Público ──
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    // Entrada rápida com PIN num dispositivo já conhecido
    Route::post('auth/pin-login', [AuthController::class, 'pinLogin'])->middleware('throttle:60,1,auth-pinlogin');
    Route::post('auth/quick-login/forget', [AuthController::class, 'forgetQuickLogin'])->middleware('throttle:20,1,auth-forgetquicklogin');
    // Entrar com código QR (o ecrã pede o código e espera que alguém o confirme no telemóvel)
    Route::post('auth/qr-login', [QrLoginController::class, 'create'])->middleware('throttle:20,1,qrlogin-create');
    Route::get('auth/qr-login/{code}', [QrLoginController::class, 'status'])->middleware('throttle:120,1,qrlogin-status');

    Route::get('settings', [SettingController::class, 'index'])->withoutMiddleware('device');
    Route::get('specialties', [SpecialtyController::class, 'index']);
    Route::get('display', [DisplayController::class, 'index']);
    Route::get('kiosk-manifest', [KioskManifestController::class, 'show'])->withoutMiddleware('device');
    // Ligar uma TV por código QR (a TV pede o código e espera pela escolha)
    Route::post('tv-pairing', [TvPairingController::class, 'create'])->middleware('throttle:30,1,tvpairing-create');
    Route::get('tv-pairing/{code}', [TvPairingController::class, 'status'])->middleware('throttle:240,1,tvpairing-status');

    // ── Senhas online e página da senha ──
    // Limites largos por IP: nas redes móveis muita gente sai pelo mesmo endereço.
    // O que protege é o limite por telemóvel e por código (OnlineController).
    Route::get('online', [OnlineController::class, 'index'])->middleware('throttle:300,1,online-index');
    Route::post('online/request', [OnlineController::class, 'request'])->middleware('throttle:30,1,online-request');
    Route::post('online/confirm', [OnlineController::class, 'confirm'])->middleware('throttle:60,1,online-confirm');
    Route::post('online/find', [OnlineController::class, 'findMine'])->middleware('throttle:30,1,online-find');
    Route::post('online/find/confirm', [OnlineController::class, 'showMine'])->middleware('throttle:60,1,online-found');
    Route::get('online/tickets/{token}', [OnlineController::class, 'show'])->middleware('throttle:3000,1,online-show');
    Route::post('online/tickets/{token}/take', [OnlineController::class, 'take'])->middleware('throttle:60,1,online-take');
    Route::post('online/tickets/{token}/arrive', [OnlineController::class, 'arrive'])->middleware('throttle:120,1,online-arrive');
    Route::post('online/tickets/{token}/cancel', [OnlineController::class, 'cancel'])->middleware('throttle:60,1,online-cancel');

    // ── Equipa ──
    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::put('auth/office', [AuthController::class, 'setOffice']);
        Route::post('auth/quick-logins', [AuthController::class, 'createQuickLogin'])->middleware('throttle:10,1,auth-createquicklogin');
        Route::get('auth/qr-login/{code}/pedido', [QrLoginController::class, 'show'])->middleware('throttle:30,1,qrlogin-show');
        Route::post('auth/qr-login/{code}/pedido', [QrLoginController::class, 'approve'])->middleware('throttle:20,1,qrlogin-approve');

        Route::get('offices', [OfficeController::class, 'index']);
        Route::get('tickets', [TicketController::class, 'index']);
        Route::get('specialties/{specialty}/days', [BookingController::class, 'days']);
        Route::get('patients/{patient}', [PatientController::class, 'show']);   // o médico só os seus

        Route::middleware('role:recepcao,enfermagem')->group(function () {
            Route::get('patients', [PatientController::class, 'index']);
            Route::post('patients', [PatientController::class, 'store']);
            Route::put('patients/{patient}', [PatientController::class, 'update']);
            Route::post('tickets', [TicketController::class, 'store']);
            Route::post('bi-check', [BiController::class, 'check'])->middleware('throttle:30,1,bi-check');
            Route::post('patients/{patient}/bi-seen', [BiController::class, 'seen']);
            Route::get('vacancies', [VacancyController::class, 'index']);
            Route::get('arrival-code', [SettingController::class, 'arrivalCode']);
            Route::get('bookings', [BookingController::class, 'index']);
            Route::post('tickets/{ticket}/move', [BookingController::class, 'move']);
            Route::post('tickets/{ticket}/arrive', [TicketController::class, 'arrive']);
            Route::post('tickets/{ticket}/cancel', [TicketController::class, 'cancel']);
            Route::post('tickets/{ticket}/requeue', [TicketController::class, 'requeue']);
        });

        Route::middleware('role:enfermagem')->group(function () {
            Route::put('tickets/{ticket}/triage', [TicketController::class, 'triage']);
            Route::post('tickets/{ticket}/call-triage', [TicketController::class, 'callToTriage'])->middleware('throttle:30,1,ticket-calltotriage');
        });

        Route::middleware('role:medico')->group(function () {
            Route::post('tickets/next', [TicketController::class, 'next'])->middleware('throttle:30,1,ticket-next');
            Route::post('tickets/{ticket}/recall', [TicketController::class, 'recall'])->middleware('throttle:30,1,ticket-recall');
            Route::post('tickets/{ticket}/start', [TicketController::class, 'start']);
            Route::post('tickets/{ticket}/absent', [TicketController::class, 'absent']);
            Route::post('tickets/{ticket}/finish', [TicketController::class, 'finish']);
        });

        Route::middleware('admin')->group(function () {
            Route::delete('patients/{patient}', [PatientController::class, 'destroy']);
            Route::put('vacancies', [VacancyController::class, 'update']);
            Route::get('statistics', [StatisticsController::class, 'index']);
            Route::post('tv-pairing/{code}', [TvPairingController::class, 'connect'])->middleware('throttle:20,1,tvpairing-connect');
            Route::apiResource('specialties', SpecialtyController::class)->only(['store', 'update', 'destroy']);
            Route::apiResource('offices', OfficeController::class)->only(['store', 'update', 'destroy']);
            Route::put('settings', [SettingController::class, 'update']);
            Route::post('settings/logo', [SettingController::class, 'uploadLogo']);
            Route::delete('settings/logo', [SettingController::class, 'removeLogo']);
            Route::apiResource('users', UserController::class)->except(['show']);
            Route::post('users/{user}/revoke-sessions', [UserController::class, 'revokeSessions']);
            Route::get('devices', [DeviceController::class, 'index']);
            Route::put('devices/{device}', [DeviceController::class, 'approve']);
            Route::delete('devices/{device}', [DeviceController::class, 'destroy']);
        });
    });
});
