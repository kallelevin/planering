<?php
/**
 * Planering: inloggning och sidskal. Inkluderas från /planering/<kund>/index.php
 * som sätter $slug. Direktanrop ger 404.
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

planering_sakerhetsheaders();

if (!isset($slug) || !is_string($slug) || ($kund = planering_kund($slug)) === null) {
    http_response_code(404);
    exit('Sidan finns inte.');
}

planering_session_start();
$h = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
$bas = '/planering/' . $slug . '/';
$fel = '';

if (isset($_GET['logga-ut'])) {
    unset($_SESSION['kunder'][$slug]);
    header('Location: ' . $bas, true, 303);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['losenord'])) {
    $kvar = planering_sparrad();
    if ($kvar > 0) {
        $fel = 'För många felaktiga försök. Försök igen om ' . max(1, (int) ceil($kvar / 60)) . ' minuter.';
    } elseif (password_verify((string) $_POST['losenord'], (string) ($kund['losenord_hash'] ?? ''))) {
        planering_lyckat_forsok();
        session_regenerate_id(true);
        $_SESSION['kunder'][$slug] = time();
        header('Location: ' . $bas, true, 303);
        exit;
    } else {
        planering_misslyckat_forsok();
        sleep(1); // bromsar gissningsförsök
        $kvar = planering_sparrad();
        $fel = $kvar > 0
            ? 'För många felaktiga försök. Försök igen om ' . max(1, (int) ceil($kvar / 60)) . ' minuter.'
            : 'Fel lösenord, försök igen.';
    }
}

$namn = (string) ($kund['namn'] ?? $slug);
$version = '29';
$verktyg = 'ICA Content Planner';

// Valfritt kundtema: tema.css och logga.(svg|png|webp|jpg) i kundens mapp
$kundMapp = __DIR__ . '/' . $slug;
$temaCss = is_file($kundMapp . '/tema.css') ? $bas . 'tema.css?v=' . filemtime($kundMapp . '/tema.css') : '';
$manifest = is_file($kundMapp . '/manifest.json') ? $bas . 'manifest.json?v=' . filemtime($kundMapp . '/manifest.json') : '';
$logga = '';
foreach (['svg', 'png', 'webp', 'jpg'] as $ext) {
    if (is_file($kundMapp . '/logga.' . $ext)) { $logga = $bas . 'logga.' . $ext . '?v=' . filemtime($kundMapp . '/logga.' . $ext); break; }
}
?><!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title><?= $h($verktyg) ?> · <?= $h($namn) ?></title>
<link rel="stylesheet" href="/planering/assets/app.css?v=<?= $version ?>">
<?php if ($temaCss): ?><link rel="stylesheet" href="<?= $h($temaCss) ?>"><?php endif; ?>
<?php if ($manifest): ?>
<link rel="manifest" href="<?= $h($manifest) ?>">
<meta name="theme-color" content="#e3000b">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="ICA Planner">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="apple-touch-icon" href="<?= $h($bas) ?>ikon.php?s=apple">
<link rel="icon" type="image/png" sizes="32x32" href="<?= $h($bas) ?>ikon.php?s=32">
<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('<?= $h($bas) ?>sw.js', { scope: '<?= $h($bas) ?>' }).catch(function () {});</script>
<?php endif; ?>
</head>
<body class="<?= $temaCss ? 'har-tema' : '' ?>">
<?php if (!planering_inloggad($slug)): ?>
  <main class="login">
    <form method="post" class="login-kort" autocomplete="on">
      <?php if ($logga): ?><img class="login-logga" src="<?= $h($logga) ?>" alt="<?= $h($namn) ?>"><?php endif; ?>
      <p class="login-overrubrik"><?= $h($namn) ?></p>
      <h1 class="verktygsnamn"><span>ICA</span> Content Planner</h1>
      <label for="losenord">Lösenord</label>
      <input id="losenord" name="losenord" type="password" required autofocus autocomplete="current-password">
      <?php if ($fel): ?><p class="login-fel"><?= $h($fel) ?></p><?php endif; ?>
      <button type="submit">Logga in</button>
      <p class="login-fot">Kalle Levin · Dal Solutions</p>
    </form>
  </main>
<?php else: ?>
  <div id="app"
       data-api="/planering/api.php?kund=<?= $h(rawurlencode($slug)) ?>"
       data-kund="<?= $h($namn) ?>"
       data-verktyg="<?= $h($verktyg) ?>"
       data-slug="<?= $h($slug) ?>"
       data-logga="<?= $h($logga) ?>"
       data-logga-ut="<?= $h($bas) ?>?logga-ut=1"></div>
  <script src="/planering/assets/app.js?v=<?= $version ?>"></script>
<?php endif; ?>
</body>
</html>
