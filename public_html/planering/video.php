<?php
/**
 * ICA Content Planner: videofiler till korten (färdiga Reels).
 *
 * Filerna ligger utanför webbroten: <privat_mapp>/video/<kund>/<videoId>.<ext>
 * Uppgifter om videon (namn, version, godkännande) sparas på kortet i planeringen.
 *
 *   POST ?kund=..&atgard=start     {namn, storlek, typ}        -> {uppladdning, bit}
 *   POST ?kund=..&atgard=bit&uppladdning=..&fran=N  (rå bytes) -> {mottaget}
 *   POST ?kund=..&atgard=klar&uppladdning=..                   -> {id, ext, storlek}
 *   POST ?kund=..&atgard=radera&id=..                          -> {ok}
 *   GET  ?kund=..&atgard=visa&id=..        (strömning, Range)
 *   GET  ?kund=..&atgard=ladda&id=..&namn=..  (nedladdning)
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

planering_sakerhetsheaders();

const VIDEO_MAX_STORLEK = 700 * 1024 * 1024;   // 700 MB
const VIDEO_BIT = 4 * 1024 * 1024;              // 4 MB per bit
const VIDEO_TYPER = ['mp4' => 'video/mp4', 'mov' => 'video/quicktime', 'm4v' => 'video/x-m4v', 'webm' => 'video/webm'];
const VIDEO_RENSA_DAGAR = 60;

function vsvara(int $status, array $kropp): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($kropp, JSON_UNESCAPED_UNICODE);
    exit;
}

$slug = (string) ($_GET['kund'] ?? '');
$kund = planering_kund($slug);
if ($kund === null) {
    vsvara(404, ['fel' => 'Okänd kund']);
}
planering_session_start();
$inloggad = planering_inloggad($slug);
session_write_close();
if (!$inloggad) {
    vsvara(401, ['fel' => 'Inte inloggad']);
}

$atgard = (string) ($_GET['atgard'] ?? '');
$metod = $_SERVER['REQUEST_METHOD'];
// POST-anrop kräver egen header (skydd mot förfalskade anrop från andra sajter)
if ($metod === 'POST' && ($_SERVER['HTTP_X_PLANERING'] ?? '') !== '1') {
    vsvara(403, ['fel' => 'Ogiltigt anrop']);
}

$videoMapp = planering_privat_mapp('video/' . $slug);
$tmpMapp = planering_privat_mapp('uppladdning');
if ($videoMapp === null || $tmpMapp === null) {
    vsvara(500, ['fel' => 'Videomappen saknas på servern']);
}

$idOk = static fn(string $id): bool => (bool) preg_match('/^[a-z0-9]{8,40}$/', $id);
$hittaFil = static function (string $id) use ($videoMapp): ?string {
    foreach (array_keys(VIDEO_TYPER) as $ext) {
        $f = $videoMapp . '/' . $id . '.' . $ext;
        if (is_file($f)) {
            return $f;
        }
    }
    return null;
};

/** Rensa gamla videor och övergivna uppladdningar, högst en gång per dygn. */
function video_rensa(string $slug, string $videoMapp, string $tmpMapp): void
{
    $markor = $videoMapp . '/.rensad';
    if (is_file($markor) && filemtime($markor) > time() - 86400) {
        return;
    }
    @touch($markor);
    foreach (glob($tmpMapp . '/*.part') ?: [] as $f) {
        if (filemtime($f) < time() - 86400) {
            @unlink($f);
            @unlink(substr($f, 0, -5) . '.json');
        }
    }
    try {
        $data = planering_las($slug)['data'];
    } catch (Throwable $e) {
        return;
    }
    if (!$data) {
        return;
    }
    $grans = (new DateTimeImmutable('today', new DateTimeZone('Europe/Stockholm')))->modify('-' . VIDEO_RENSA_DAGAR . ' days')->format('Y-m-d');
    $kvar = [];
    foreach ($data['kort'] ?? [] as $k) {
        foreach ($k['videor'] ?? [] as $v) {
            $id = (string) ($v['id'] ?? '');
            $datum = (string) ($k['publicering'] ?? '') ?: (string) ($k['handelse'] ?? '') ?: substr((string) ($v['uppladdad'] ?? ''), 0, 10);
            if ($datum !== '' && $datum < $grans) {
                continue; // för gammal: tas bort nedan
            }
            $kvar[$id] = true;
        }
    }
    foreach (glob($videoMapp . '/*.*') ?: [] as $f) {
        $id = pathinfo($f, PATHINFO_FILENAME);
        // filer som inte hör till något kort sparas en vecka (t.ex. om kortet inte hann sparas)
        if (!isset($kvar[$id]) && filemtime($f) < time() - 7 * 86400) {
            @unlink($f);
        }
    }
}

try {
    /* ---------- strömning och nedladdning ---------- */
    if ($metod === 'GET' && ($atgard === 'visa' || $atgard === 'ladda')) {
        $id = (string) ($_GET['id'] ?? '');
        $fil = $idOk($id) ? $hittaFil($id) : null;
        if ($fil === null) {
            http_response_code(404);
            header('Content-Type: text/plain; charset=utf-8');
            exit('Videon finns inte längre.');
        }
        $ext = strtolower(pathinfo($fil, PATHINFO_EXTENSION));
        $storlek = filesize($fil);
        $start = 0;
        $slut = $storlek - 1;
        header('Content-Type: ' . VIDEO_TYPER[$ext]);
        header('Accept-Ranges: bytes');
        header('Cache-Control: private, max-age=3600');
        if ($atgard === 'ladda') {
            $namn = preg_replace('/[^\pL\pN ._-]+/u', '', (string) ($_GET['namn'] ?? '')) ?: ('reel-' . $id . '.' . $ext);
            if (!str_ends_with(strtolower($namn), '.' . $ext)) {
                $namn .= '.' . $ext;
            }
            $ascii = preg_replace('/[^A-Za-z0-9 ._-]+/', '_', $namn);
            header('Content-Disposition: attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($namn));
        } else {
            header('Content-Disposition: inline');
        }
        if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
            if ($m[1] === '' && $m[2] !== '') {
                $start = max(0, $storlek - (int) $m[2]);
            } else {
                $start = (int) $m[1];
                if ($m[2] !== '') {
                    $slut = min($slut, (int) $m[2]);
                }
            }
            if ($start > $slut || $start >= $storlek) {
                http_response_code(416);
                header('Content-Range: bytes */' . $storlek);
                exit;
            }
            http_response_code(206);
            header('Content-Range: bytes ' . $start . '-' . $slut . '/' . $storlek);
        }
        header('Content-Length: ' . ($slut - $start + 1));
        @set_time_limit(0);
        while (ob_get_level()) {
            ob_end_clean();
        }
        $fp = fopen($fil, 'rb');
        fseek($fp, $start);
        $kvar = $slut - $start + 1;
        while ($kvar > 0 && !feof($fp) && !connection_aborted()) {
            $las = (int) min(1024 * 256, $kvar);
            echo fread($fp, $las);
            flush();
            $kvar -= $las;
        }
        fclose($fp);
        exit;
    }

    if ($metod !== 'POST') {
        vsvara(405, ['fel' => 'Metoden stöds inte']);
    }

    /* ---------- starta uppladdning ---------- */
    if ($atgard === 'start') {
        $in = json_decode((string) file_get_contents('php://input'), true) ?: [];
        $namn = (string) ($in['namn'] ?? '');
        $storlek = (int) ($in['storlek'] ?? 0);
        $ext = strtolower(pathinfo($namn, PATHINFO_EXTENSION));
        if (!isset(VIDEO_TYPER[$ext])) {
            vsvara(400, ['fel' => 'Filtypen stöds inte. Använd MP4, MOV, M4V eller WebM.']);
        }
        if ($storlek <= 0 || $storlek > VIDEO_MAX_STORLEK) {
            vsvara(400, ['fel' => 'Filen är för stor (max ' . (VIDEO_MAX_STORLEK / 1024 / 1024) . ' MB).']);
        }
        $ledigt = @disk_free_space($videoMapp);
        if ($ledigt !== false && $ledigt < $storlek * 2 + 1024 * 1024 * 1024) {
            vsvara(507, ['fel' => 'Det finns inte tillräckligt med plats på servern just nu.']);
        }
        video_rensa($slug, $videoMapp, $tmpMapp);
        $upp = bin2hex(random_bytes(12));
        file_put_contents($tmpMapp . '/' . $upp . '.json', json_encode(['kund' => $slug, 'ext' => $ext, 'storlek' => $storlek, 'start' => time()]));
        touch($tmpMapp . '/' . $upp . '.part');
        vsvara(200, ['uppladdning' => $upp, 'bit' => VIDEO_BIT]);
    }

    /* ---------- ta emot en bit ---------- */
    if ($atgard === 'bit' || $atgard === 'klar') {
        $upp = (string) ($_GET['uppladdning'] ?? '');
        if (!preg_match('/^[a-f0-9]{24}$/', $upp) || !is_file($tmpMapp . '/' . $upp . '.json')) {
            vsvara(404, ['fel' => 'Uppladdningen hittades inte. Försök igen.']);
        }
        $info = json_decode((string) file_get_contents($tmpMapp . '/' . $upp . '.json'), true);
        if (($info['kund'] ?? '') !== $slug) {
            vsvara(403, ['fel' => 'Fel kund']);
        }
        $part = $tmpMapp . '/' . $upp . '.part';
        clearstatcache(true, $part);
        $har = filesize($part);

        if ($atgard === 'bit') {
            $fran = (int) ($_GET['fran'] ?? -1);
            if ($fran !== $har) {
                vsvara(409, ['fel' => 'fel position', 'mottaget' => $har]); // klienten fortsätter härifrån
            }
            $in = fopen('php://input', 'rb');
            $ut = fopen($part, 'ab');
            $skrivet = stream_copy_to_stream($in, $ut, VIDEO_BIT + 1);
            fclose($in);
            fclose($ut);
            if ($skrivet > VIDEO_BIT || $har + $skrivet > (int) $info['storlek']) {
                @unlink($part);
                @unlink($tmpMapp . '/' . $upp . '.json');
                vsvara(400, ['fel' => 'För mycket data']);
            }
            vsvara(200, ['mottaget' => $har + $skrivet]);
        }

        // klar
        if ($har !== (int) $info['storlek']) {
            vsvara(400, ['fel' => 'Filen kom inte fram hel (' . $har . ' av ' . $info['storlek'] . ' byte).']);
        }
        $id = strtolower(base_convert((string) time(), 10, 36) . bin2hex(random_bytes(6)));
        $mal = $videoMapp . '/' . $id . '.' . $info['ext'];
        if (!rename($part, $mal)) {
            vsvara(500, ['fel' => 'Kunde inte spara videon']);
        }
        @chmod($mal, 0600);
        @unlink($tmpMapp . '/' . $upp . '.json');
        vsvara(200, ['id' => $id, 'ext' => $info['ext'], 'storlek' => $har]);
    }

    /* ---------- radera en version ---------- */
    if ($atgard === 'radera') {
        $id = (string) ($_GET['id'] ?? '');
        $fil = $idOk($id) ? $hittaFil($id) : null;
        if ($fil !== null) {
            @unlink($fil);
        }
        vsvara(200, ['ok' => true]);
    }

    vsvara(400, ['fel' => 'Okänd åtgärd']);
} catch (Throwable $e) {
    error_log('[planering video] ' . $e->getMessage());
    vsvara(500, ['fel' => 'Något gick fel med videon']);
}
