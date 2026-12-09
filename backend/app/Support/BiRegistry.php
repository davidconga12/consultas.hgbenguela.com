<?php

namespace App\Support;

use App\Models\Patient;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Confirma que um BI existe e de quem é, na consulta pública de NIF da AGT
 * (Portal do Contribuinte): para uma pessoa, o NIF é o número do BI.
 *
 * A AGT não oferece uma API: preenche-se o formulário público, e se a página
 * mudar a resposta passa a "indisponivel". Por isso nada aqui pode impedir o
 * atendimento: sem resposta, a ficha fica por confirmar e vê-se o documento.
 */
class BiRegistry
{
    public const FOUND = 'confirmado';
    public const MISSING = 'nao_encontrado';
    public const DOWN = 'indisponivel';

    /** ['status' => ..., 'name' => ?string] */
    public static function lookup(string $bi): array
    {
        if (! config('services.agt.enabled')) {
            return ['status' => self::DOWN, 'name' => null];
        }
        if ($known = self::known($bi)) {
            return $known;
        }
        // Depois de uma falha espera-se um pouco, para as pessoas não ficarem presas num portal parado
        if (Cache::get('agt-em-baixo')) {
            return ['status' => self::DOWN, 'name' => null];
        }

        try {
            $result = config('services.agt.api_key') ? self::askApi($bi) : self::ask($bi);
        } catch (\Throwable $e) {
            Log::warning('Consulta de BI falhou: ' . $e->getMessage());
            Cache::put('agt-em-baixo', true, now()->addMinutes(2));

            return ['status' => self::DOWN, 'name' => null];
        }
        Cache::put(self::key($bi), $result, $result['status'] === self::FOUND ? now()->addDays(30) : now()->addHour());

        return $result;
    }

    /** O que já se sabe deste BI, sem perguntar à AGT. */
    public static function known(?string $bi): ?array
    {
        return $bi ? Cache::get(self::key($bi)) : null;
    }

    /** "João Matos" é o titular "JOÃO PEDRO MATOS"? Primeiro nome igual e os outros todos no BI. */
    public static function sameName(string $written, string $official): bool
    {
        $words = fn(string $n) => array_values(array_diff(explode(' ', preg_replace('/[^a-z ]/', '', Patient::plainName($n))), ['de', 'da', 'do', 'dos', 'das', 'e', '']));
        $a = $words($written);
        $b = $words($official);

        return count($a) > 1 && $b && $a[0] === $b[0] && ! array_diff($a, $b);
    }

    /** "JOÃO PEDRO DE MATOS" → "João Pedro de Matos", como se escreve numa ficha. */
    private static function tidy(string $name): string
    {
        $name = mb_convert_case(preg_replace('/\s+/u', ' ', trim($name)), MB_CASE_TITLE, 'UTF-8');

        return preg_replace_callback('/ (De|Da|Do|Dos|Das|E)(?= )/u', fn($m) => mb_strtolower($m[0]), $name);
    }

    private static function key(string $bi): string
    {
        return 'bi|' . hash_hmac('sha256', $bi, config('app.key'));   // o número não fica à vista na cache
    }

    /** A nossa API do BI, partilhada com os outros sistemas. */
    private static function askApi(string $bi): array
    {
        $answer = Http::withToken(config('services.agt.api_key'))->acceptJson()->timeout(20)->connectTimeout(4)
            ->post(config('services.agt.api_url'), ['bi' => $bi])->throw()->json();
        if (! in_array($answer['status'] ?? null, [self::FOUND, self::MISSING], true) || ($answer['status'] === self::FOUND && blank($answer['name'] ?? null))) {
            throw new \RuntimeException('a API do BI respondeu ' . ($answer['status'] ?? 'sem estado'));
        }

        return ['status' => $answer['status'], 'name' => $answer['name'] ?? null];
    }

    private static function ask(string $bi): array
    {
        $url = config('services.agt.url');
        $page = self::http()->get($url)->throw();
        // Os nomes dos campos são gerados pelo portal: lêem-se da página em vez de os fixar
        $doc = new \DOMDocument();
        @$doc->loadHTML('<?xml encoding="UTF-8">' . $page->body());
        $xpath = new \DOMXPath($doc);
        $input = $xpath->query('//input[contains(@name, "txtNIFNumber")]')->item(0) ?? throw new \RuntimeException('formulário não encontrado');
        $form = $xpath->query('ancestor::form', $input)->item(0);
        $button = $xpath->query('.//button[@type="submit"]', $form)->item(0) ?? throw new \RuntimeException('botão não encontrado');
        $fields = [$input->getAttribute('name') => $bi];
        foreach ($xpath->query('.//input[@type="hidden"]', $form) as $hidden) {
            $fields[$hidden->getAttribute('name')] = $hidden->getAttribute('value');
        }
        $id = $button->getAttribute('name');
        $cookies = collect($page->cookies()->toArray())->pluck('Value', 'Name')->all();
        $body = self::http()->withCookies($cookies, parse_url($url, PHP_URL_HOST))
            ->withHeaders(['Faces-Request' => 'partial/ajax', 'X-Requested-With' => 'XMLHttpRequest'])->asForm()
            ->post('https://' . parse_url($url, PHP_URL_HOST) . $form->getAttribute('action'), $fields + [
                'javax.faces.partial.ajax' => 'true', 'javax.faces.source' => $id, $id => $id,
                'javax.faces.partial.execute' => $form->getAttribute('id'), 'javax.faces.partial.render' => 'showpanelNIF',
            ])->throw()->body();

        // A resposta tem de ser sobre este BI
        if (preg_match('/id="taxPayerNidId"[^>]*>\s*([^<]+?)\s*</', $body, $m) && Bi::parse($m[1]) === $bi
            && preg_match('/Nome:\s*<\/label>.*?<label[^>]*>\s*([^<]+?)\s*<\/label>/s', $body, $name)) {
            return ['status' => self::FOUND, 'name' => self::tidy(html_entity_decode($name[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'))];
        }
        if (preg_match('/NIF n(ã|&atilde;|\\\\u00e3)o encontrado/iu', $body)) {
            return ['status' => self::MISSING, 'name' => null];
        }
        throw new \RuntimeException('resposta desconhecida');
    }

    private static function http(): PendingRequest
    {
        // O portal envia um certificado intermédio que não é o dele. O certo (DigiCert, público)
        // vai com o projecto; se um dia mudarem de entidade certificadora, troca-se este ficheiro.
        return Http::withOptions(['verify' => resource_path('certs/minfin.pem')])->timeout(8)->connectTimeout(4)->withHeaders(['Accept-Language' => 'pt']);
    }
}
