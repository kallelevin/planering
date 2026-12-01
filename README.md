# Planering

Planeringsverktyg för kunder på `kallelevin.se/planering/<kund>/`. Första kund: ICA Kronan.

- Tavla (Idé → Planerad → Inspelad → Redigeras → Klar att publicera → Publicerad) och kalender
- Både Kalle och kunden kan lägga till, ändra, flytta, kommentera och ta bort kort
- Lösenord per kund, inget användarnamn
- Varje ändring sparas som en commit i `kunder/<kund>.json` i det här repot, så all historik finns kvar
- noindex, ingen meny, `/planering/` ger 404

## Så hänger det ihop

```
Webbläsare → /planering/api.php (kollar inloggning) → GitHub API → commit i kunder/<kund>.json
```

GitHub-token och lösenordshashar ligger i `planering-config.php` utanför webbroten och aldrig i repot.

## Filer

| Fil | Vad |
|---|---|
| `public_html/planering/` | Laddas upp till webbroten på kallelevin.se |
| `public_html/planering/<kund>/index.php` | En mapp per kund, en rad kod |
| `server/planering-config.example.php` | Mall för konfigurationen |
| `kunder/*.json` | Planeringsdatan, skrivs av verktyget |

## Installation

1. **Token:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   Repository access: *Only select repositories* → `planering`. Permissions: *Contents: Read and write*.
   Sätt en giltighetstid (t.ex. 1 år) och notera när den går ut.
2. **Kod:** I CyberPanel, File Manager för kallelevin.se: ladda upp mappen `public_html/planering` till `public_html/`.
3. **Konfiguration:** Ladda upp `planering-config.php` till `/home/kallelevin.se/` (bredvid `public_html`, inte i den) och klistra in token.
4. Öppna `https://kallelevin.se/planering/ica-kronan/` och logga in.

## Ny kund

1. Kopiera mappen `public_html/planering/ica-kronan` till t.ex. `public_html/planering/neab` och ändra `$slug` i `index.php`.
2. Lägg till kunden under `kunder` i `planering-config.php` med namn och lösenordshash:
   `php -r "echo password_hash('nyttlösenord', PASSWORD_DEFAULT), PHP_EOL;"`

## Byta lösenord

Skapa en ny hash enligt ovan och byt `losenord_hash` i konfigurationen. Inloggade sessioner gäller tills de loggar ut eller sessionen går ut (30 dagar).

## Felsökning

- *"Kunde inte nå lagringen"*: token fel, utgången eller saknar behörighet. Se PHP:s error-logg (rader som börjar med `[planering]`).
- *"Planeringen saknar konfiguration"*: `planering-config.php` ligger på fel ställe.
- Lokal test utan GitHub: sätt `'lagring' => 'fil'` i konfigurationen och kör `php -S 127.0.0.1:8099` i `public_html`.
