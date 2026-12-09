<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    // Consulta pública de NIF da AGT, para confirmar que o BI existe
    'agt' => [
        'enabled' => (bool) env('AGT_BI_CHECK', true),
        'url'     => env('AGT_BI_URL', 'https://portaldocontribuinte.minfin.gov.ao/consultar-nif-do-contribuinte'),
        // Com chave, pergunta-se à API do BI (consultas.okulandisa.com) em vez de ir directamente ao portal
        'api_url' => env('BI_API_URL', 'https://consultas.okulandisa.com/v1/bi/verify'),
        'api_key' => env('BI_API_KEY'),
    ],

    // SMS (conta do hospital na MaisSMS). A chave só existe no servidor.
    'maissms' => [
        'url'         => env('MAISSMS_API_URL', 'https://app.maissms.com/api/v1/messages'),
        'key'         => env('MAISSMS_API_KEY'),
        'sender'      => env('MAISSMS_SENDER', 'HGBenguela'),
        'daily_limit' => (int) env('MAISSMS_DAILY_LIMIT', 500),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
