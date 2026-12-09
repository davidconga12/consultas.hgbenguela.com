<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Patient;
use App\Support\Bi;
use App\Support\BiRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BiController extends Controller
{
    /** Recepção: este BI existe? De quem é? Já tem ficha? */
    public function check(Request $request): JsonResponse
    {
        $bi = Bi::parse($request->validate(['bi' => 'required|string|max:20'])['bi']);
        abort_unless((bool) $bi, 422, 'O BI tem 9 números, 2 letras e 3 números, por exemplo 001234567BA012.');

        return response()->json(BiRegistry::lookup($bi) + [
            'bi' => $bi, 'patient' => Patient::where('bi', $bi)->first()?->only(['id', 'code', 'name', 'age', 'phone', 'bi']),
        ]);
    }

    /** A recepção viu o documento. */
    public function seen(Patient $patient): JsonResponse
    {
        abort_unless((bool) $patient->bi, 422, 'A ficha ainda não tem BI.');
        $patient->forceFill(['bi_status' => 'documento'])->save();

        return response()->json(['bi_status' => 'documento']);
    }
}
