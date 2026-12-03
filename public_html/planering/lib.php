<?php
/**
 * Planering: gemensamma funktioner (konfiguration, session, lagring).
 * Ska bara inkluderas; direktanrop ger 404.
 */
declare(strict_types=1);

if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    http_response_code(404);
    exit('Sidan finns inte.');
}

final class PlaneringKonflikt extends RuntimeException {}

function planering_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }
    // Konfigurationen ligger UTANFÖR webbroten, t.ex. /home/kallelevin.se/planering-config.php
    $kandidater = array_filter([
        getenv('PLANERING_CONFIG') ?: null,
        dirname(__DIR__, 2) . '/planering-config.php',
    ]);
    foreach ($kandidater as $fil) {
        if (is_file($fil)) {
            $config = require $fil;
            return $config;
        }
    }
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Planeringen saknar konfiguration (planering-config.php).');
}

function planering_kund(string $slug): ?array
{
    if (!preg_match('/^[a-z0-9-]{1,64}$/', $slug)) {
        return null;
    }
    $kunder = planering_config()['kunder'] ?? [];
    return $kunder[$slug] ?? null;
}

function planering_sakerhetsheaders(): void
{
    header('X-Robots-Tag: noindex, nofollow');
    header('Referrer-Policy: same-origin');
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
}

function planering_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $trettioDagar = 60 * 60 * 24 * 30;
    // Egen sessionsmapp utanför webbroten, så att serverns gemensamma städning inte loggar ut någon i förtid.
    $mapp = planering_privat_mapp('sessioner');
    if ($mapp !== null) {
        session_save_path($mapp);
        ini_set('session.gc_probability', '1');
        ini_set('session.gc_divisor', '100');
    }
    ini_set('session.gc_maxlifetime', (string) $trettioDagar);
    ini_set('session.use_strict_mode', '1');
    session_name('planering_sess');
    session_set_cookie_params([
        'lifetime' => $trettioDagar,
        'path' => '/planering/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/** Mapp för privata filer (sessioner, spärrar) bredvid public_html. Null om den inte går att skapa. */
function planering_privat_mapp(string $namn): ?string
{
    $bas = planering_config()['privat_mapp'] ?? (dirname(__DIR__, 2) . '/planering-privat');
    $mapp = rtrim($bas, '/') . '/' . $namn;
    if (!is_dir($mapp) && !@mkdir($mapp, 0700, true)) {
        return null;
    }
    return is_writable($mapp) ? $mapp : null;
}

/* ---------- spärr mot gissning av lösenord ---------- */

const PLANERING_MAX_FORSOK = 5;
const PLANERING_SPARRTID = 15 * 60;

function planering_sparr_fil(): ?string
{
    $mapp = planering_privat_mapp('sparrar');
    if ($mapp === null) {
        return null;
    }
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'okand');
    return $mapp . '/' . hash('sha256', $ip) . '.json';
}

/** Sekunder kvar av spärren, 0 om ingen spärr. */
function planering_sparrad(): int
{
    $fil = planering_sparr_fil();
    if ($fil === null || !is_file($fil)) {
        return 0;
    }
    $d = json_decode((string) @file_get_contents($fil), true) ?: [];
    return max(0, (int) ($d['sparrTill'] ?? 0) - time());
}

function planering_misslyckat_forsok(): void
{
    $fil = planering_sparr_fil();
    if ($fil === null) {
        return;
    }
    $fp = @fopen($fil, 'c+');
    if (!$fp) {
        return;
    }
    flock($fp, LOCK_EX);
    $d = json_decode((string) stream_get_contents($fp), true) ?: [];
    $nu = time();
    if (($d['forst'] ?? 0) < $nu - PLANERING_SPARRTID) {
        $d = ['forst' => $nu, 'antal' => 0];
    }
    $d['antal'] = (int) ($d['antal'] ?? 0) + 1;
    if ($d['antal'] >= PLANERING_MAX_FORSOK) {
        $d['sparrTill'] = $nu + PLANERING_SPARRTID;
        $d['antal'] = 0;
        $d['forst'] = $nu;
    }
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, (string) json_encode($d));
    flock($fp, LOCK_UN);
    fclose($fp);
}

function planering_lyckat_forsok(): void
{
    $fil = planering_sparr_fil();
    if ($fil !== null && is_file($fil)) {
        @unlink($fil);
    }
}

function planering_inloggad(string $slug): bool
{
    return !empty($_SESSION['kunder'][$slug]);
}

function planering_tomt_dokument(array $kund): array
{
    return ['kund' => $kund['namn'] ?? '', 'kort' => []];
}

/* ------------------------------------------------------------------ */
/* Lagring: 'github' (standard) eller 'fil' (för lokal test)            */
/* ------------------------------------------------------------------ */

/** @return array{data: ?array, sha: ?string} */
function planering_las(string $slug): array
{
    $c = planering_config();
    return ($c['lagring'] ?? 'github') === 'fil'
        ? planering_fil_las($slug)
        : planering_github_las($slug);
}

/** Sparar och returnerar ny sha. Kastar PlaneringKonflikt om någon annan hunnit spara. */
function planering_skriv(string $slug, array $data, ?string $sha, string $meddelande): string
{
    $c = planering_config();
    return ($c['lagring'] ?? 'github') === 'fil'
        ? planering_fil_skriv($slug, $data, $sha)
        : planering_github_skriv($slug, $data, $sha, $meddelande);
}

function planering_json(array $data): string
{
    return json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
}

/* ---------- GitHub ---------- */

function planering_github_sokvag(string $slug): string
{
    $gh = planering_config()['github'];
    $mapp = trim($gh['mapp'] ?? 'kunder', '/');
    return '/repos/' . $gh['repo'] . '/contents/' . $mapp . '/' . rawurlencode($slug) . '.json';
}

/** @return array{0:int,1:array} */
function planering_github_anrop(string $metod, string $sokvag, ?array $kropp = null): array
{
    $gh = planering_config()['github'];
    $ch = curl_init('https://api.github.com' . $sokvag);
    $headers = [
        'Authorization: Bearer ' . $gh['token'],
        'Accept: application/vnd.github+json',
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: kallelevin-planering',
    ];
    if ($kropp !== null) {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($kropp));
    }
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $metod,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CONNECTTIMEOUT => 8,
    ]);
    $svar = curl_exec($ch);
    if ($svar === false) {
        $fel = curl_error($ch);
        curl_close($ch);
        throw new RuntimeException('GitHub nås inte: ' . $fel);
    }
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$status, json_decode($svar, true) ?: []];
}

function planering_github_las(string $slug): array
{
    $gren = planering_config()['github']['branch'] ?? 'main';
    [$status, $svar] = planering_github_anrop('GET', planering_github_sokvag($slug) . '?ref=' . rawurlencode($gren));
    if ($status === 404) {
        return ['data' => null, 'sha' => null];
    }
    if ($status !== 200) {
        throw new RuntimeException('GitHub svarade ' . $status . ': ' . ($svar['message'] ?? ''));
    }
    $data = json_decode((string) base64_decode($svar['content'] ?? ''), true);
    return ['data' => is_array($data) ? $data : null, 'sha' => $svar['sha'] ?? null];
}

function planering_github_skriv(string $slug, array $data, ?string $sha, string $meddelande): string
{
    $gh = planering_config()['github'];
    $kropp = [
        'message' => $meddelande,
        'content' => base64_encode(planering_json($data)),
        'branch' => $gh['branch'] ?? 'main',
    ];
    if ($sha) {
        $kropp['sha'] = $sha;
    }
    if (!empty($gh['committer'])) {
        $kropp['committer'] = $gh['committer'];
    }
    [$status, $svar] = planering_github_anrop('PUT', planering_github_sokvag($slug), $kropp);
    if ($status === 200 || $status === 201) {
        return (string) ($svar['content']['sha'] ?? '');
    }
    if ($status === 409 || ($status === 422 && stripos($svar['message'] ?? '', 'sha') !== false)) {
        throw new PlaneringKonflikt('Filen har ändrats av någon annan.');
    }
    throw new RuntimeException('GitHub svarade ' . $status . ': ' . ($svar['message'] ?? ''));
}

/* ---------- Fil (lokal test) ---------- */

function planering_fil_sokvag(string $slug): string
{
    $mapp = rtrim(planering_config()['fil']['mapp'] ?? sys_get_temp_dir(), '/');
    if (!is_dir($mapp)) {
        mkdir($mapp, 0775, true);
    }
    return $mapp . '/' . $slug . '.json';
}

function planering_fil_las(string $slug): array
{
    $fil = planering_fil_sokvag($slug);
    if (!is_file($fil)) {
        return ['data' => null, 'sha' => null];
    }
    $innehall = (string) file_get_contents($fil);
    return ['data' => json_decode($innehall, true), 'sha' => sha1($innehall)];
}

function planering_fil_skriv(string $slug, array $data, ?string $sha): string
{
    $fil = planering_fil_sokvag($slug);
    $fp = fopen($fil, 'c+');
    flock($fp, LOCK_EX);
    $nuvarande = stream_get_contents($fp);
    $nuvarandeSha = $nuvarande === '' ? null : sha1($nuvarande);
    if ($nuvarandeSha !== $sha) {
        flock($fp, LOCK_UN);
        fclose($fp);
        throw new PlaneringKonflikt('Filen har ändrats av någon annan.');
    }
    $nytt = planering_json($data);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, $nytt);
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return sha1($nytt);
}

/* ------------------------------------------------------------------ */
/* Säkerhetskopior: backup/<slug>/<YYYY-MM-DD>.json i samma lagring     */
/* ------------------------------------------------------------------ */

function planering_backup_namn_ok(string $namn): bool
{
    return (bool) preg_match('/^\d{4}-\d{2}-\d{2}[a-z0-9-]*\.json$/', $namn);
}

/** Lista säkerhetskopior, nyast först. @return list<string> */
function planering_backup_lista(string $slug): array
{
    $c = planering_config();
    if (($c['lagring'] ?? 'github') === 'fil') {
        $mapp = dirname(planering_fil_sokvag($slug)) . '/backup/' . $slug;
        $namn = is_dir($mapp) ? array_map('basename', glob($mapp . '/*.json') ?: []) : [];
    } else {
        $gh = $c['github'];
        $sokvag = '/repos/' . $gh['repo'] . '/contents/backup/' . rawurlencode($slug) . '?ref=' . rawurlencode($gh['branch'] ?? 'main');
        [$status, $svar] = planering_github_anrop('GET', $sokvag);
        if ($status === 404) {
            return [];
        }
        if ($status !== 200) {
            throw new RuntimeException('GitHub svarade ' . $status . ': ' . ($svar['message'] ?? ''));
        }
        $namn = array_column(array_filter($svar, fn($f) => ($f['type'] ?? '') === 'file'), 'name');
    }
    $namn = array_values(array_filter($namn, 'planering_backup_namn_ok'));
    rsort($namn);
    return $namn;
}

function planering_backup_las(string $slug, string $namn): ?array
{
    if (!planering_backup_namn_ok($namn)) {
        return null;
    }
    $c = planering_config();
    if (($c['lagring'] ?? 'github') === 'fil') {
        $fil = dirname(planering_fil_sokvag($slug)) . '/backup/' . $slug . '/' . $namn;
        $data = is_file($fil) ? json_decode((string) file_get_contents($fil), true) : null;
        return is_array($data) ? $data : null;
    }
    $gh = $c['github'];
    $sokvag = '/repos/' . $gh['repo'] . '/contents/backup/' . rawurlencode($slug) . '/' . rawurlencode($namn) . '?ref=' . rawurlencode($gh['branch'] ?? 'main');
    [$status, $svar] = planering_github_anrop('GET', $sokvag);
    if ($status !== 200) {
        return null;
    }
    $innehall = $svar['content'] ?? '';
    if ($innehall === '' && !empty($svar['download_url'])) {
        return null; // större än 1 MB: stöds inte här
    }
    $data = json_decode((string) base64_decode($innehall), true);
    return is_array($data) ? $data : null;
}

function planering_backup_skriv(string $slug, string $namn, array $data, string $meddelande): void
{
    if (!planering_backup_namn_ok($namn)) {
        throw new InvalidArgumentException('Ogiltigt namn på säkerhetskopia.');
    }
    $c = planering_config();
    if (($c['lagring'] ?? 'github') === 'fil') {
        $mapp = dirname(planering_fil_sokvag($slug)) . '/backup/' . $slug;
        if (!is_dir($mapp)) {
            mkdir($mapp, 0775, true);
        }
        file_put_contents($mapp . '/' . $namn, planering_json($data));
        return;
    }
    $gh = $c['github'];
    $kropp = ['message' => $meddelande, 'content' => base64_encode(planering_json($data)), 'branch' => $gh['branch'] ?? 'main'];
    [$status, $svar] = planering_github_anrop('PUT', '/repos/' . $gh['repo'] . '/contents/backup/' . rawurlencode($slug) . '/' . rawurlencode($namn), $kropp);
    if ($status !== 200 && $status !== 201) {
        throw new RuntimeException('GitHub svarade ' . $status . ': ' . ($svar['message'] ?? ''));
    }
}

/* ---------- administratör (Kalle) ---------- */

/** Lösenordshash för återställningssidan: i config ('admin_losenord_hash') eller i planering-privat/admin-hash.txt */
function planering_admin_hash(): ?string
{
    $c = planering_config();
    if (!empty($c['admin_losenord_hash'])) {
        return (string) $c['admin_losenord_hash'];
    }
    $bas = $c['privat_mapp'] ?? (dirname(__DIR__, 2) . '/planering-privat');
    $fil = rtrim($bas, '/') . '/admin-hash.txt';
    $hash = is_file($fil) ? trim((string) file_get_contents($fil)) : '';
    return $hash !== '' ? $hash : null;
}

function planering_admin_inloggad(): bool
{
    return !empty($_SESSION['admin']) && (int) $_SESSION['admin'] > time() - 60 * 60 * 8;
}
