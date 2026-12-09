<?php
declare(strict_types=1);
/*
 * Breather · estadísticas de la beta (v0_6).
 *
 * La app solo envía datos después de que la persona acepte el aviso de la beta.
 * Se guarda: un número al azar de cada aparato, el día, la versión, el tipo de aparato,
 * el tema, y cuántas veces se abre cada pantalla o se hace cada acción (empezar o terminar
 * una técnica). Nunca el nombre, la IP ni lo que se escribe en el historial.
 * Los comentarios guardan solo el texto que la persona escribe.
 * Todo se borra como máximo a los 6 meses.
 *
 * Los datos y la contraseña del panel viven FUERA de la parte pública de la web, en
 * la carpeta «breather-datos» (al lado de la carpeta lab.eslow.es en DreamHost), para que
 * subir una versión nueva no los borre y nadie pueda descargarlos.
 *
 * Acciones (?a=…):
 *   estado      GET   comprueba que el servidor está listo (no da ningún dato)
 *   uso         POST  {aparato, dia, version, tipo, tema, pantallas, acciones}
 *   comentario  POST  {texto, pantalla, version}
 *   panel       POST  {clave}               resumen de 30 días + comentarios
 *   borra       POST  {clave, comentario}   borra un comentario
 */

const USO_MESES = 6;
const DIAS_PANEL = 30;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

function responde(int $codigo, array $datos): never {
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}
function error_(int $codigo, string $msg): never {
    responde($codigo, ['ok' => false, 'error' => $msg]);
}

function carpeta_datos(): string {
    $env = getenv('BREATHER_DATOS');
    return $env !== false && $env !== '' ? rtrim($env, '/') : dirname(__DIR__, 3) . '/breather-datos';
}

function config(): array {
    static $c = null;
    if ($c !== null) return $c;
    $f = carpeta_datos() . '/config.php';
    $c = is_file($f) ? (array)(include $f) : [];
    return $c;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $cfg = config();
    try {
        if (!empty($cfg['db_host'])) {
            // Opción B: una base de datos MySQL creada en el panel de DreamHost.
            $pdo = new PDO('mysql:host=' . $cfg['db_host'] . ';dbname=' . $cfg['db_name'] . ';charset=utf8mb4',
                (string)$cfg['db_user'], (string)$cfg['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
            $texto = 'TEXT'; $id = 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY'; $motor = ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
        } else {
            // Opción A (por defecto): un archivo SQLite. No hay que crear nada.
            if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) error_(503, 'El servidor no tiene SQLite: hace falta una base de datos MySQL (ver LEEME).');
            $dir = carpeta_datos();
            if (!is_dir($dir) && !@mkdir($dir, 0700, true)) error_(503, 'No se puede crear la carpeta de datos');
            $pdo = new PDO('sqlite:' . $dir . '/breather.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
            $pdo->exec('PRAGMA journal_mode = WAL');
            $pdo->exec('PRAGMA busy_timeout = 3000');
            $texto = 'TEXT'; $id = 'INTEGER PRIMARY KEY AUTOINCREMENT'; $motor = '';
        }
    } catch (PDOException $e) {
        error_(503, 'No se puede abrir la base de datos');
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS uso (
        dia CHAR(10) NOT NULL,
        aparato CHAR(32) NOT NULL,
        version VARCHAR(20) NULL,
        tipo VARCHAR(10) NULL,
        tema VARCHAR(8) NULL,
        datos $texto NOT NULL,
        PRIMARY KEY (dia, aparato)
    )$motor");
    $pdo->exec("CREATE TABLE IF NOT EXISTS comentarios (
        id $id,
        creado CHAR(19) NOT NULL,
        texto $texto NOT NULL,
        pantalla VARCHAR(30) NULL,
        version VARCHAR(20) NULL
    )$motor");
    $pdo->exec("CREATE TABLE IF NOT EXISTS intentos (
        huella VARCHAR(40) NOT NULL,
        momento INTEGER NOT NULL
    )$motor");
    return $pdo;
}

function entrada(): array {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') error_(405, 'Usa POST');
    $raw = file_get_contents('php://input', false, null, 0, 20000);
    $d = json_decode($raw ?: '', true);
    if (!is_array($d)) error_(400, 'Datos no válidos');
    return $d;
}

// Para limitar envíos sin guardar la IP: un resumen cortado de ella, que cambia cada día.
function huella(string $pref): string {
    return $pref . substr(hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d')), 0, 16);
}
function limita(string $huella, int $max, int $minutos): void {
    $pdo = db();
    $pdo->prepare('DELETE FROM intentos WHERE momento < ?')->execute([time() - 86400]);
    $st = $pdo->prepare('SELECT COUNT(*) FROM intentos WHERE huella = ? AND momento > ?');
    $st->execute([$huella, time() - $minutos * 60]);
    if ((int)$st->fetchColumn() >= $max) error_(429, 'Demasiados intentos. Prueba más tarde.');
    $pdo->prepare('INSERT INTO intentos (huella, momento) VALUES (?, ?)')->execute([$huella, time()]);
}

// {nombre: número} con nombres cortos y sin datos personales.
function contadores($v): array {
    $r = [];
    if (!is_array($v)) return $r;
    foreach ($v as $k => $n) {
        if (count($r) >= 60) break;
        if (!is_string($k) || !preg_match('/^[a-z0-9_-]{1,40}$/', $k)) continue;
        $n = (int)$n;
        if ($n > 0) $r[$k] = min($n, 10000);
    }
    return $r;
}
function campo(array $d, string $k, string $re, int $n): ?string {
    $x = (string)($d[$k] ?? '');
    return preg_match($re, $x) ? substr($x, 0, $n) : null;
}

function purga(): void {
    $limite = (new DateTime('today'))->modify('-' . USO_MESES . ' months');
    db()->prepare('DELETE FROM uso WHERE dia < ?')->execute([$limite->format('Y-m-d')]);
    db()->prepare('DELETE FROM comentarios WHERE creado < ?')->execute([$limite->format('Y-m-d H:i:s')]);
}

function comprueba_clave(array $d): void {
    $clave = (string)(config()['clave_panel'] ?? '');
    if ($clave === '' || str_contains($clave, 'ESCRIBE')) error_(503, 'Falta la contraseña del panel en breather-datos/config.php');
    limita(huella('panel:'), 10, 15);
    $dada = (string)($d['clave'] ?? '');
    // Vale la contraseña tal cual o su resumen de password_hash().
    $ok = str_starts_with($clave, '$2y$') || str_starts_with($clave, '$argon2') ? password_verify($dada, $clave) : hash_equals($clave, $dada);
    if (!$ok) error_(401, 'Contraseña incorrecta');
}

$accion = (string)($_GET['a'] ?? '');
switch ($accion) {
    case 'estado': {
        db();
        $cfg = config();
        responde(200, ['ok' => true, 'base' => !empty($cfg['db_host']) ? 'mysql' : 'sqlite', 'panel' => !empty($cfg['clave_panel']) && !str_contains((string)$cfg['clave_panel'], 'ESCRIBE')]);
    }

    case 'uso': {
        $d = entrada();
        $aparato = (string)($d['aparato'] ?? '');
        $dia = (string)($d['dia'] ?? '');
        if (!preg_match('/^[a-f0-9]{32}$/', $aparato) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dia)) error_(422, 'Datos de uso no válidos');
        // Solo hoy (o mañana, por la hora del aparato) y los 7 días de antes (lo que quedó sin enviar sin conexión).
        $dt = DateTime::createFromFormat('!Y-m-d', $dia);
        $dif = $dt ? (int)$dt->diff(new DateTime('today'))->format('%r%a') : -99;
        if ($dif < -1 || $dif > 7) error_(422, 'Día fuera de plazo');
        limita(huella('uso:'), 60, 15);
        $datos = json_encode(['pantallas' => contadores($d['pantallas'] ?? []), 'acciones' => contadores($d['acciones'] ?? [])]);
        db()->prepare('REPLACE INTO uso (dia, aparato, version, tipo, tema, datos) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$dia, $aparato, campo($d, 'version', '/^[a-z0-9._-]{1,20}$/', 20), campo($d, 'tipo', '/^(movil|tableta|ordenador)$/', 10),
                campo($d, 'tema', '/^(light|dark)$/', 8), $datos]);
        if (random_int(1, 50) === 1) purga();
        responde(200, ['ok' => true]);
    }

    case 'comentario': {
        $d = entrada();
        $texto = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string)($d['texto'] ?? '')) ?? '');
        $largo = mb_strlen($texto);
        if ($largo < 2 || $largo > 2000) error_(422, 'Escribe un comentario de 2 a 2000 caracteres');
        limita(huella('com:'), 10, 15);
        db()->prepare('INSERT INTO comentarios (creado, texto, pantalla, version) VALUES (?, ?, ?, ?)')
            ->execute([date('Y-m-d H:i:s'), $texto, campo($d, 'pantalla', '/^[a-z0-9_-]{1,30}$/', 30), campo($d, 'version', '/^[a-z0-9._-]{1,20}$/', 20)]);
        responde(200, ['ok' => true]);
    }

    case 'panel': {
        $d = entrada();
        comprueba_clave($d);
        purga();
        $pdo = db();
        $hoy = new DateTime('today');
        $desde = (clone $hoy)->modify('-' . (DIAS_PANEL - 1) . ' days')->format('Y-m-d');
        $st = $pdo->prepare('SELECT dia, aparato, version, tipo, tema, datos FROM uso WHERE dia >= ? ORDER BY dia');
        $st->execute([$desde]);
        $dias = []; $pant = []; $acc = []; $vistos = []; $sem = []; $ult = [];
        foreach ($st->fetchAll() as $f) {
            $k = $f['dia'];
            $dias[$k] = ($dias[$k] ?? 0) + 1;
            $j = json_decode((string)$f['datos'], true) ?: [];
            foreach ($j['pantallas'] ?? [] as $p => $n) $pant[$p] = ($pant[$p] ?? 0) + (int)$n;
            foreach ($j['acciones'] ?? [] as $p => $n) $acc[$p] = ($acc[$p] ?? 0) + (int)$n;
            $vistos[$f['aparato']] = ($vistos[$f['aparato']] ?? 0) + 1;
            $dif = (int)DateTime::createFromFormat('!Y-m-d', $k)->diff($hoy)->format('%a');
            if ($dif < 7) $sem[$f['aparato']] = true;
            $ult[$f['aparato']] = $f;
        }
        $ver = []; $tip = []; $tem = [];
        foreach ($ult as $f) {
            if ($f['version']) $ver[$f['version']] = ($ver[$f['version']] ?? 0) + 1;
            if ($f['tipo']) $tip[$f['tipo']] = ($tip[$f['tipo']] ?? 0) + 1;
            if ($f['tema']) $tem[$f['tema']] = ($tem[$f['tema']] ?? 0) + 1;
        }
        // Todos los días del periodo, también los que no tuvieron uso.
        $serie = [];
        for ($i = DIAS_PANEL - 1; $i >= 0; $i--) {
            $k = (clone $hoy)->modify("-$i days")->format('Y-m-d');
            $serie[] = ['dia' => $k, 'aparatos' => $dias[$k] ?? 0];
        }
        foreach ([&$pant, &$acc, &$ver] as &$x) arsort($x);
        unset($x);
        $com = $pdo->query('SELECT id, creado, texto, pantalla, version FROM comentarios ORDER BY creado DESC LIMIT 300')->fetchAll();
        responde(200, ['ok' => true, 'dias' => $serie, 'mes' => count($vistos), 'semana' => count($sem),
            'vuelven' => count(array_filter($vistos, fn($n) => $n > 1)), 'pantallas' => $pant, 'acciones' => $acc,
            'versiones' => $ver, 'tipos' => $tip, 'temas' => $tem, 'meses' => USO_MESES,
            'desde' => $pdo->query('SELECT MIN(dia) FROM uso')->fetchColumn() ?: null, 'comentarios' => $com]);
    }

    case 'borra': {
        $d = entrada();
        comprueba_clave($d);
        db()->prepare('DELETE FROM comentarios WHERE id = ?')->execute([(int)($d['comentario'] ?? 0)]);
        responde(200, ['ok' => true]);
    }

    default:
        error_(404, 'Acción desconocida');
}
