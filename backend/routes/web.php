<?php

use Illuminate\Support\Facades\Route;

// Em produção o nginx serve o frontend; aqui só há a API.
Route::get('/', fn() => response()->json(['app' => config('app.name')]));
