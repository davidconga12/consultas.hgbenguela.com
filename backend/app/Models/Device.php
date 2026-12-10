<?php

namespace App\Models;

use App\Models\Setting;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class Device extends Model
{
    public const HEADER = 'X-Device';
    private const PENDING_MAX = 30;

    protected $fillable = ['token_hash', 'code', 'name', 'agent', 'ip', 'approved_at', 'last_seen_at'];
    protected $casts = ['approved_at' => 'datetime', 'last_seen_at' => 'datetime'];
    protected $hidden = ['token_hash'];

    /** "Só aparelhos autorizados" está ligado? */
    public static function locked(): bool
    {
        return Setting::get('devices_only', '0') === '1';
    }

    public static function tokenOf(Request $request): ?string
    {
        $token = (string) $request->header(self::HEADER);

        return preg_match('/^[A-Za-z0-9_-]{20,80}$/', $token) ? $token : null;
    }

    public static function current(Request $request): ?self
    {
        $token = self::tokenOf($request);

        return $token ? self::where('token_hash', hash('sha256', $token))->first() : null;
    }

    /** O aparelho deste pedido, criado como pedido de autorização se ainda não existir. */
    public static function findOrRequest(Request $request): ?self
    {
        $token = self::tokenOf($request);
        if (! $token) {
            return null;
        }
        if ($device = self::current($request)) {
            return $device;
        }
        self::whereNull('approved_at')->where('created_at', '<', now()->subDays(2))->delete();
        if (self::whereNull('approved_at')->count() >= self::PENDING_MAX) {
            return null;
        }

        return self::create([
            'token_hash' => hash('sha256', $token),
            'code'       => self::newCode(),
            'agent'      => Str::limit((string) $request->userAgent(), 195, ''),
            'ip'         => $request->ip(),
        ]);
    }

    private static function newCode(): string
    {
        do {
            $code = collect(range(1, 6))->map(fn() => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[random_int(0, 31)])->join('');
        } while (self::where('code', $code)->exists());

        return $code;
    }

    /** "Windows · Edge", "Android · Chrome"... para reconhecer o aparelho. */
    public function kind(): string
    {
        $a = (string) $this->agent;
        $os = match (true) {
            str_contains($a, 'Android') => 'Android', str_contains($a, 'iPhone') => 'iPhone', str_contains($a, 'iPad') => 'iPad',
            str_contains($a, 'Windows') => 'Windows', str_contains($a, 'Mac OS') => 'Mac', str_contains($a, 'Linux') => 'Linux', default => 'Aparelho',
        };
        $browser = match (true) {
            str_contains($a, 'Edg/') => 'Edge', str_contains($a, 'SamsungBrowser') => 'Samsung', str_contains($a, 'OPR/') => 'Opera',
            str_contains($a, 'Firefox') => 'Firefox', str_contains($a, 'Chrome') => 'Chrome', str_contains($a, 'Safari') => 'Safari', default => null,
        };

        return $browser ? "{$os} · {$browser}" : $os;
    }
}
