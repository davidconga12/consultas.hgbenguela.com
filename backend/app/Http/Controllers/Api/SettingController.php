<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Call;
use App\Models\Device;
use App\Models\Setting;
use App\Models\Ticket;
use App\Support\Online;
use App\Support\Painel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class SettingController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'hospital_name'        => Setting::get('hospital_name', 'Hospital Geral de Benguela'),
            'hospital_subtitle'    => Setting::get('hospital_subtitle', 'Consultas Externas'),
            'logo_url'             => Setting::get('logo_url') ?: null,
            'call_announce_times'  => Call::announceTimes(),
            'session_idle_minutes' => (int) Setting::get('session_idle_minutes', 60),
            'panel_name_mode'      => Setting::get('panel_name_mode', 'short'),
            'panel_notice'         => Setting::get('panel_notice', ''),
            'triage_required'      => Ticket::triageRequired(),
            'devices_only'         => Device::locked(),
        ] + Online::settings());
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'hospital_name'        => 'sometimes|string|max:100',
            'hospital_subtitle'    => 'sometimes|nullable|string|max:150',
            'call_announce_times'  => 'sometimes|integer|between:1,5',
            'session_idle_minutes' => 'sometimes|integer|between:0,720',   // 0 = nunca
            'panel_name_mode'      => 'sometimes|in:short,full,none',
            'panel_notice'         => 'sometimes|nullable|string|max:300',
            'triage_required'      => 'sometimes|boolean',
            'online_enabled'       => 'sometimes|boolean',
            'online_percent'       => 'sometimes|integer|between:0,100',
            'online_from'          => 'sometimes|date_format:H:i',
            'online_days'          => 'sometimes|integer|between:0,' . Ticket::BOOKING_DAYS,
            'sms_reminder'         => 'sometimes|boolean',
            'online_until'         => 'sometimes|date_format:H:i|after:online_from',
            'devices_only'         => 'sometimes|boolean',
        ], ['online_until.after' => 'A hora de fecho das senhas online tem de ser depois da abertura.']);
        if (! empty($data['devices_only']) && ! Device::locked()) {
            // Quem liga fica logo autorizado, para não se fechar fora
            $device = Device::findOrRequest($request);
            abort_unless($device, 422, 'Não foi possível reconhecer este navegador. Actualize a página e tente de novo.');
            $device->update(['approved_at' => $device->approved_at ?? now(), 'name' => $device->name ?? 'Computador do administrador', 'last_seen_at' => now()]);
        }
        foreach (['triage_required', 'online_enabled', 'sms_reminder', 'devices_only'] as $key) {
            if (array_key_exists($key, $data)) {
                $data[$key] = $data[$key] ? '1' : '0';
            }
        }
        foreach ($data as $key => $value) {
            Setting::set($key, (string) $value);
        }
        Painel::changed();

        return $this->index();
    }

    /** Código de hoje para o QR da entrada. */
    public function arrivalCode(): JsonResponse
    {
        return response()->json(['code' => Online::arrivalCode(), 'day' => today()->toDateString()]);
    }

    public function uploadLogo(Request $request): JsonResponse
    {
        $request->validate(['logo' => 'required|image|mimes:png,jpg,jpeg,webp|max:2048']);
        $this->deleteStoredLogo();

        $file = $request->file('logo');
        $filename = Str::random(40) . '.' . $file->extension();
        $file->move(public_path('uploads/logos'), $filename);
        Setting::set('logo_url', '/uploads/logos/' . $filename);

        return $this->index();
    }

    public function removeLogo(): JsonResponse
    {
        $this->deleteStoredLogo();
        Setting::set('logo_url', '');

        return $this->index();
    }

    private function deleteStoredLogo(): void
    {
        $old = (string) Setting::get('logo_url', '');
        if (str_starts_with($old, '/uploads/logos/') && is_file($path = public_path('uploads/logos/' . basename($old)))) {
            @unlink($path);
        }
    }
}
