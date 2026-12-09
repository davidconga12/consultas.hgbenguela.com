<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // O hospital inteiro sai por um só endereço: o limite apertado é por conta
        RateLimiter::for('login', fn(Request $request) => [
            Limit::perMinute(10)->by('login|' . mb_strtolower((string) $request->input('email')) . '|' . $request->ip()),
            Limit::perMinute(100)->by('login-ip|' . $request->ip()),
        ]);
    }
}
