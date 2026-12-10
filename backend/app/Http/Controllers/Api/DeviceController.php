<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Device;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    /** Público: este aparelho pode usar o sistema? Se não, fica um pedido com um código para o administrador. */
    public function status(Request $request): JsonResponse
    {
        if (! Device::locked()) {
            return response()->json(['locked' => false, 'approved' => true]);
        }
        $device = Device::findOrRequest($request);

        return response()->json(['locked' => true, 'approved' => (bool) $device?->approved_at, 'code' => $device?->approved_at ? null : $device?->code]);
    }

    public function index(Request $request): JsonResponse
    {
        $mine = Device::current($request)?->id;

        return response()->json(Device::orderByRaw('approved_at is not null')->latest('approved_at')->latest('id')->get()
            ->map(fn(Device $d) => $this->fmt($d, $mine)));
    }

    public function approve(Request $request, Device $device): JsonResponse
    {
        $data = $request->validate(['name' => 'required|string|max:60']);
        $device->update(['name' => $data['name'], 'approved_at' => $device->approved_at ?? now()]);

        return response()->json($this->fmt($device, Device::current($request)?->id));
    }

    public function destroy(Request $request, Device $device): JsonResponse
    {
        abort_if(Device::locked() && $device->id === Device::current($request)?->id, 422, 'Não pode retirar o aparelho que está a usar: ficava sem acesso.');
        $device->delete();

        return response()->json(null, 204);
    }

    private function fmt(Device $d, ?int $mine): array
    {
        return [
            'id' => $d->id, 'name' => $d->name, 'kind' => $d->kind(), 'code' => $d->code, 'approved' => (bool) $d->approved_at,
            'current' => $d->id === $mine, 'last_seen_at' => $d->last_seen_at?->toISOString(), 'created_at' => $d->created_at?->toISOString(),
        ];
    }
}
