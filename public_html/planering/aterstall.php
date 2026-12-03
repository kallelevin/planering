<?php
/**
 * ICA Content Planner: säkerhetskopior och återställning. Bara för Kalle (eget lösenord).
 * Adress: /planering/aterstall.php?kund=ica-kronan
 */
declare(strict_types=1);
require __DIR__ . '/lib.php';

planering_sakerhetsheaders();
header('Content-Type: text/html; charset=utf-8');
planering_session_start();

$h = static fn($s) => htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$slug = (string) ($_GET['kund'] ?? 'ica-kronan');
$kund = planering_kund($slug);
if ($kund === null) {
    http_response_code(404);
    exit('Sidan finns inte.');
}
$namn = (string) ($kund['namn'] ?? $slug);
$self = '/planering/aterstall.php?kund=' . rawurlencode($slug);
if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
}
$csrf = $_SESSION['csrf'];
$fel = '';
$klart = '';

$manader = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
$datumText = static function (string $fil) use ($manader): string {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:-(.*))?\.json$/', $fil, $m)) {
        return $fil;
    }
    $t = (int) $m[3] . ' ' . $manader[(int) $m[2] - 1] . ' ' . $m[1];
    $rest = $m[4] ?? '';
    if ($rest === '') {
        return $t . ', kväll';
    }
    $tid = preg_match('/(\d{2})(\d{2})(\d{2})?$/', $rest, $k) ? ' kl. ' . $k[1] . ':' . $k[2] : '';
    if (str_starts_with($rest, 'fore-aterstallning')) {
        return $t . $tid . ', före återställning';
    }
    if (str_starts_with($rest, 'manuell')) {
        return $t . $tid . ', manuell';
    }
    return $t . ' (' . $rest . ')';
};
$sammanfatta = static function (?array $d): string {
    if (!$d) {
        return 'kunde inte läsas';
    }
    $kort = count($d['kort'] ?? []);
    $forslag = count($d['forslag'] ?? []);
    $senast = '';
    try {
        if (!empty($d['uppdaterad'])) {
            $senast = (new DateTimeImmutable((string) $d['uppdaterad']))->setTimezone(new DateTimeZone('Europe/Stockholm'))->format('Y-m-d H:i');
        }
    } catch (Throwable $e) {
    }
    return $kort . ' kort, ' . $forslag . ' idéförslag' . ($senast ? ', senast ändrad ' . $senast : '');
};

/* ---------- inloggning ---------- */
if (($_POST['atgard'] ?? '') === 'logga-in') {
    $hash = planering_admin_hash();
    $vanta = planering_sparrad();
    if ($vanta > 0) {
        $fel = 'För många försök. Vänta ' . (int) ceil($vanta / 60) . ' minuter.';
    } elseif ($hash === null) {
        $fel = 'Inget administratörslösenord är inställt på servern.';
    } elseif (password_verify((string) ($_POST['losenord'] ?? ''), $hash)) {
        planering_lyckat_forsok();
        session_regenerate_id(true);
        $_SESSION['admin'] = time();
        header('Location: ' . $self, true, 303);
        exit;
    } else {
        planering_misslyckat_forsok();
        $fel = 'Fel lösenord.';
    }
}
if (isset($_GET['logga-ut'])) {
    unset($_SESSION['admin']);
    header('Location: ' . $self, true, 303);
    exit;
}

$admin = planering_admin_inloggad();

/* ---------- åtgärder ---------- */
if ($admin && $_SERVER['REQUEST_METHOD'] === 'POST' && in_array($_POST['atgard'] ?? '', ['aterstall', 'kopiera'], true)) {
    if (!hash_equals($csrf, (string) ($_POST['csrf'] ?? ''))) {
        $fel = 'Sidan var för gammal. Ladda om och försök igen.';
    } else {
        try {
            $nu = new DateTimeImmutable('now', new DateTimeZone('Europe/Stockholm'));
            $aktuellt = planering_las($slug);
            if ($_POST['atgard'] === 'kopiera') {
                if (!$aktuellt['data']) {
                    throw new RuntimeException('Det finns ingen planering att kopiera.');
                }
                $fil = $nu->format('Y-m-d') . '-manuell-' . $nu->format('His') . '.json';
                planering_backup_skriv($slug, $fil, $aktuellt['data'], $namn . ': Säkerhetskopia ' . $nu->format('Y-m-d H:i') . ' (Kalle)');
                $klart = 'Säkerhetskopian är sparad (' . $datumText($fil) . ').';
            } else {
                $fil = (string) ($_POST['fil'] ?? '');
                if (empty($_POST['bekrafta'])) {
                    throw new RuntimeException('Kryssa i rutan för att bekräfta återställningen.');
                }
                $kopia = planering_backup_las($slug, $fil);
                if (!$kopia || !isset($kopia['kort']) || !is_array($kopia['kort'])) {
                    throw new RuntimeException('Säkerhetskopian kunde inte läsas.');
                }
                if ($aktuellt['data']) {
                    $fore = $nu->format('Y-m-d') . '-fore-aterstallning-' . $nu->format('His') . '.json';
                    planering_backup_skriv($slug, $fore, $aktuellt['data'], $namn . ': Kopia före återställning (Kalle)');
                }
                $kopia['uppdaterad'] = gmdate('Y-m-d\TH:i:s.000\Z');
                planering_skriv($slug, $kopia, $aktuellt['sha'], $namn . ': Återställde till säkerhetskopian ' . $datumText($fil) . ' (Kalle)');
                $klart = 'Klart! Planeringen är återställd till ' . $datumText($fil) . '. Läget precis innan sparades också som en egen säkerhetskopia, så det går att ångra.';
            }
        } catch (PlaneringKonflikt $e) {
            $fel = 'Någon ändrade planeringen precis nu. Försök igen.';
        } catch (Throwable $e) {
            $fel = $e->getMessage();
        }
    }
}

/* ---------- data till sidan ---------- */
$lista = [];
$visa = null;
$visaData = null;
$nuData = null;
if ($admin) {
    try {
        $lista = planering_backup_lista($slug);
        $nuData = planering_las($slug)['data'];
        $visa = (string) ($_GET['visa'] ?? '');
        if ($visa !== '' && in_array($visa, $lista, true)) {
            $visaData = planering_backup_las($slug, $visa);
        } else {
            $visa = null;
        }
    } catch (Throwable $e) {
        $fel = $fel ?: $e->getMessage();
    }
}
?><!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Säkerhetskopior · <?= $h($namn) ?></title>
<style>
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f6f4f1; color: #1c1c1c; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 18px 60px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .dov { color: #6b6b6b; }
  .kort { background: #fff; border: 1px solid #e6e3dd; border-radius: 12px; padding: 18px; margin: 16px 0; }
  .rad { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid #efece7; }
  .rad:first-child { border-top: 0; }
  .rad .namn { flex: 1; }
  .knapp { display: inline-block; padding: 8px 14px; border-radius: 8px; border: 1px solid #d9d5ce; background: #fff; color: #1c1c1c; font: inherit; text-decoration: none; cursor: pointer; }
  .knapp-rod { background: #e3000b; border-color: #e3000b; color: #fff; font-weight: 600; }
  .fel { background: #fde8e8; color: #9b1c1c; padding: 10px 14px; border-radius: 8px; }
  .klart { background: #e7f4ec; color: #1f5f3a; padding: 10px 14px; border-radius: 8px; }
  input[type=password] { padding: 10px 12px; border: 1px solid #cfcac2; border-radius: 8px; font: inherit; width: 100%; box-sizing: border-box; margin: 6px 0 12px; }
  ul.diff { margin: 6px 0; padding-left: 20px; }
  label.check { display: flex; gap: 8px; align-items: flex-start; margin: 14px 0; }
  .topp { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
</style>
</head>
<body>
<main>
<?php if (!$admin): ?>
  <div class="kort" style="max-width:360px;margin:60px auto">
    <h1>Säkerhetskopior</h1>
    <p class="dov">ICA Content Planner · <?= $h($namn) ?>. Bara för administratör.</p>
    <?php if ($fel): ?><p class="fel"><?= $h($fel) ?></p><?php endif; ?>
    <form method="post">
      <input type="hidden" name="atgard" value="logga-in">
      <label for="losenord">Lösenord</label>
      <input type="password" id="losenord" name="losenord" autocomplete="current-password" required autofocus>
      <button class="knapp knapp-rod" type="submit">Logga in</button>
    </form>
  </div>
<?php else: ?>
  <div class="topp">
    <div>
      <h1>Säkerhetskopior</h1>
      <p class="dov" style="margin:0">ICA Content Planner · <?= $h($namn) ?> · <a href="/planering/<?= $h($slug) ?>/">Till planeringen</a></p>
    </div>
    <a href="<?= $h($self) ?>&amp;logga-ut=1">Logga ut</a>
  </div>
  <?php if ($fel): ?><p class="fel"><?= $h($fel) ?></p><?php endif; ?>
  <?php if ($klart): ?><p class="klart"><?= $h($klart) ?></p><?php endif; ?>

  <div class="kort">
    <strong>Just nu:</strong> <?= $h($sammanfatta($nuData)) ?>
    <form method="post" style="margin-top:10px">
      <input type="hidden" name="atgard" value="kopiera"><input type="hidden" name="csrf" value="<?= $h($csrf) ?>">
      <button class="knapp" type="submit">Spara en säkerhetskopia nu</button>
    </form>
    <p class="dov" style="margin:10px 0 0">En kopia sparas automatiskt varje kväll kl. 23. De senaste 60 kvällarna sparas, och därefter den första i varje månad.</p>
  </div>

  <?php if ($visa !== null): ?>
    <div class="kort">
      <h2 style="margin-top:0;font-size:18px">Återställ till <?= $h($datumText($visa)) ?></h2>
      <p><?= $h($sammanfatta($visaData)) ?></p>
      <?php
        $titlar = static fn(?array $d) => array_count_values(array_map(fn($k) => (string) ($k['titel'] ?? ''), $d['kort'] ?? []));
        $nuT = $titlar($nuData);
        $kopT = $titlar($visaData);
        $forsvinner = array_keys(array_diff_key($nuT, $kopT));
        $kommerTillbaka = array_keys(array_diff_key($kopT, $nuT));
      ?>
      <?php if ($forsvinner): ?>
        <p><strong>Kort som finns nu men inte i kopian</strong> (försvinner):</p>
        <ul class="diff"><?php foreach (array_slice($forsvinner, 0, 30) as $t): ?><li><?= $h($t) ?></li><?php endforeach; ?><?php if (count($forsvinner) > 30): ?><li>… och <?= count($forsvinner) - 30 ?> till</li><?php endif; ?></ul>
      <?php endif; ?>
      <?php if ($kommerTillbaka): ?>
        <p><strong>Kort som finns i kopian men inte nu</strong> (kommer tillbaka):</p>
        <ul class="diff"><?php foreach (array_slice($kommerTillbaka, 0, 30) as $t): ?><li><?= $h($t) ?></li><?php endforeach; ?><?php if (count($kommerTillbaka) > 30): ?><li>… och <?= count($kommerTillbaka) - 30 ?> till</li><?php endif; ?></ul>
      <?php endif; ?>
      <?php if (!$forsvinner && !$kommerTillbaka): ?><p class="dov">Samma kort finns i båda. Det som skiljer är innehållet i korten (datum, status, text, kommentarer).</p><?php endif; ?>
      <form method="post">
        <input type="hidden" name="atgard" value="aterstall"><input type="hidden" name="csrf" value="<?= $h($csrf) ?>">
        <input type="hidden" name="fil" value="<?= $h($visa) ?>">
        <label class="check"><input type="checkbox" name="bekrafta" value="1" required> Jag förstår att planeringen ersätts med kopian. Läget just nu sparas först som en egen kopia.</label>
        <button class="knapp knapp-rod" type="submit">Återställ</button>
        <a class="knapp" href="<?= $h($self) ?>">Avbryt</a>
      </form>
    </div>
  <?php endif; ?>

  <div class="kort">
    <h2 style="margin-top:0;font-size:18px">Sparade kopior</h2>
    <?php if (!$lista): ?>
      <p class="dov">Inga säkerhetskopior än. Den första sparas i kväll.</p>
    <?php else: ?>
      <?php foreach ($lista as $fil): ?>
        <div class="rad">
          <span class="namn"><?= $h($datumText($fil)) ?></span>
          <a class="knapp" href="<?= $h($self) ?>&amp;visa=<?= $h(rawurlencode($fil)) ?>">Återställ…</a>
        </div>
      <?php endforeach; ?>
    <?php endif; ?>
  </div>
<?php endif; ?>
</main>
</body>
</html>
