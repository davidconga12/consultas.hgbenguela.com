<?php

namespace App\Support;

/** Bilhete de Identidade angolano: 9 algarismos, 2 letras, 3 algarismos (000000000BA000). */
class Bi
{
    /** "00123 4567 ba-012" → "001234567BA012"; null se não tiver o formato de um BI. */
    public static function parse(?string $raw): ?string
    {
        $bi = preg_replace('/[^A-Z0-9]/', '', mb_strtoupper((string) $raw));

        return preg_match('/^\d{9}[A-Z]{2}\d{3}$/', $bi) ? $bi : null;
    }

    /** Para gravar na ficha: um BI fica sempre escrito igual; outro documento (passaporte, cédula) fica como está. */
    public static function clean(?string $raw): ?string
    {
        return self::parse($raw) ?? (mb_strtoupper(trim((string) $raw)) ?: null);
    }
}
