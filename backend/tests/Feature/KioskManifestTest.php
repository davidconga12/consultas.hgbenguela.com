<?php

namespace Tests\Feature;

use Tests\TestCase;

class KioskManifestTest extends TestCase
{
    public function test_manifest_keeps_the_exact_panel_link(): void
    {
        $this->getJson('/api/v1/kiosk-manifest?start=' . urlencode('/painel?especialidades=1,2&nome=Recepção'))
            ->assertOk()
            ->assertJsonPath('start_url', '/painel?especialidades=1,2&nome=Recepção')
            ->assertJsonPath('display', 'fullscreen')
            ->assertJsonPath('name', 'Recepção — Vez');

    }

    public function test_only_kiosk_screens_are_allowed(): void
    {
        $this->getJson('/api/v1/kiosk-manifest?start=/utilizadores')->assertJsonPath('start_url', '/painel');
        $this->getJson('/api/v1/kiosk-manifest?start=' . urlencode('//evil.example/painel'))->assertJsonPath('start_url', '/painel');
    }
}
