<?php
/**
 * Planering: API.
 *   GET  /planering/api.php?kund=ica-kronan   -> {data, sha}
 *   POST /planering/api.php?kund=ica-kronan   {data, sha, meddelande} -> {sha}  (409 vid konflikt)
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

planering_sakerhetsheaders();
header('Content-Type: application/json; charset=utf-8');

function svara(int $status, array $kropp): never
{
    http_response_code($status);
    echo json_encode($kropp, JSON_UNESCAPED_UNICODE);
    exit;
}

$slug = (string) ($_GET['kund'] ?? '');
$kund = planering_kund($slug);
if ($kund === null) {
    svara(404, ['fel' => 'Okänd kund']);
}

planering_session_start();
$inloggad = planering_inloggad($slug);
session_write_close(); // lås inte sessionen under GitHub-anropet
if (!$inloggad) {
    svara(401, ['fel' => 'Inte inloggad']);
}

// Skydd mot förfalskade anrop från andra sajter: kräver en egen header.
if (($_SERVER['HTTP_X_PLANERING'] ?? '') !== '1') {
    svara(403, ['fel' => 'Ogiltigt anrop']);
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $las = planering_las($slug);
        svara(200, [
            'data' => $las['data'] ?? planering_tomt_dokument($kund),
            'sha' => $las['sha'],
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $ra = (string) file_get_contents('php://input', false, null, 0, 1_000_001);
        if (strlen($ra) > 1_000_000) {
            svara(413, ['fel' => 'För mycket data']);
        }
        $in = json_decode($ra, true);
        if (!is_array($in) || !is_array($in['data'] ?? null) || !array_is_list($in['data']['kort'] ?? null)) {
            svara(400, ['fel' => 'Ogiltig data']);
        }
        $sha = isset($in['sha']) && is_string($in['sha']) ? $in['sha'] : null;
        $meddelande = trim(preg_replace('/\s+/u', ' ', (string) ($in['meddelande'] ?? 'Uppdatering')));
        $meddelande = mb_substr(($kund['namn'] ?? $slug) . ': ' . $meddelande, 0, 200);

        $data = $in['data'];
        $data['kund'] = $kund['namn'] ?? $slug;
        $data['uppdaterad'] = gmdate('c');

        try {
            $nySha = planering_skriv($slug, $data, $sha, $meddelande);
        } catch (PlaneringKonflikt $e) {
            svara(409, ['fel' => 'konflikt']);
        }
        svara(200, ['sha' => $nySha]);
    }

    svara(405, ['fel' => 'Metoden stöds inte']);
} catch (Throwable $e) {
    error_log('[planering] ' . $e->getMessage());
    svara(502, ['fel' => 'Kunde inte nå lagringen just nu']);
}
