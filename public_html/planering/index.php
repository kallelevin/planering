<?php
// Ingen översikt över kunder: /planering/ visar bara 404.
header('X-Robots-Tag: noindex, nofollow');
http_response_code(404);
exit('Sidan finns inte.');
