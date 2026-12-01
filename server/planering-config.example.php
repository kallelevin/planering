<?php
/**
 * Kopiera till /home/kallelevin.se/planering-config.php (alltså BREDVID public_html, inte i den).
 * Filen innehåller din GitHub-token och får aldrig läggas i repot eller i webbroten.
 */
return [
    'lagring' => 'github', // 'github' eller 'fil' (fil = bara för test)

    'github' => [
        // Fine-grained token: bara repot kallelevin/planering, behörighet Contents: Read and write
        'token' => 'github_pat_KLISTRA_IN_HAR',
        'repo' => 'kallelevin/planering',
        'branch' => 'main',
        'mapp' => 'kunder', // ändringarna sparas i kunder/<slug>.json
    ],

    'fil' => [
        'mapp' => __DIR__ . '/planering-data',
    ],

    'kunder' => [
        'ica-kronan' => [
            'namn' => 'ICA Kronan',
            // Skapa nytt lösenord: php -r "echo password_hash('dittlösenord', PASSWORD_DEFAULT), PHP_EOL;"
            'losenord_hash' => 'KLISTRA_IN_HASH',
        ],
        // Nästa kund: lägg till här och skapa mappen public_html/planering/<slug>/index.php
    ],
];
