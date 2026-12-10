/* Breather · panel de estadísticas de la beta.
 * Pide la contraseña, la manda solo a la API de esta misma carpeta y pinta el resumen.
 * La contraseña se guarda solo mientras la pestaña está abierta (sessionStorage).
 * Todo el texto que viene del servidor se pone con textContent: un comentario no puede
 * meter código en esta página. */
(function () {
  'use strict';
  const API = '../api/index.php';
  const K = 'breather.panel';
  const $ = (id) => document.getElementById(id);

  const TECNICAS = {
    'box-breathing': 'Respiración en caja',
    'alternate-nostril-breathing': 'Respiración alterna',
    'cyclic-sighing': 'Suspiro cíclico',
    'diaphragmatic-breathing': 'Respiración diafragmática',
    'lateral-costal-breathing': 'Respiración costal lateral',
    'prolonged-exhalation': 'Exhalación prolongada',
    'pursed-lip-breathing': 'Labios fruncidos',
  };
  const PANTALLAS = { inicio: 'Inicio', explorar: 'Explorar', historial: 'Historial', ajustes: 'Ajustes', sesion: 'Sesión', comentario: 'Comentario' };
  const ACCIONES = {
    comentario: 'Comentarios enviados', 'beta-acepta': 'Aceptan datos de uso', 'tema-oscuro': 'Pasan a tema oscuro', 'tema-claro': 'Pasan a tema claro',
    'sonido-off': 'Quitan el sonido', 'sonido-on': 'Ponen el sonido', 'movimiento-reducido': 'Sesiones con «Reducir movimiento»', pausa: 'Pausas en una sesión',
  };
  const TIPOS = { movil: 'Móvil', tableta: 'Tableta', ordenador: 'Ordenador' };
  const TEMAS = { light: 'Claro', dark: 'Oscuro' };

  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = String(texto); return e; };

  async function pide(accion, cuerpo) {
    const r = await fetch(`${API}?a=${accion}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), cache: 'no-store' });
    let d = null;
    try { d = await r.json(); } catch (e) { /* respuesta vacía */ }
    if (!r.ok || !d || !d.ok) throw new Error((d && d.error) || `Error ${r.status}`);
    return d;
  }

  function barras(id, obj, nombres) {
    const caja = $(id); caja.replaceChildren();
    const filas = Object.entries(obj || {});
    if (!filas.length) { caja.append(el('p', 'vacio', 'Todavía nada.')); return; }
    const max = Math.max(...filas.map(([, n]) => n));
    for (const [k, n] of filas) {
      const f = el('div', 'fila');
      f.append(el('span', '', (nombres && nombres[k]) || k));
      const b = el('div', 'barra'); b.style.width = `${Math.max(1, (n / max) * 100)}%`;
      f.append(b, el('span', 'n', n));
      caja.append(f);
    }
  }

  function pinta(d) {
    const acc = d.acciones || {};
    let completadas = 0;
    const tec = {};
    const otras = {};
    for (const [k, n] of Object.entries(acc)) {
      const m = /^(empieza|completa|sale)-(.+)$/.exec(k);
      if (m) { tec[m[2]] = tec[m[2]] || { empieza: 0, completa: 0, sale: 0 }; tec[m[2]][m[1]] += n; if (m[1] === 'completa') completadas += n; }
      else otras[k] = n;
    }
    $('c-semana').textContent = d.semana; $('c-mes').textContent = d.mes; $('c-vuelven').textContent = d.vuelven; $('c-completadas').textContent = completadas;

    const g = $('g-dias'); g.replaceChildren();
    const max = Math.max(1, ...d.dias.map((x) => x.aparatos));
    for (const x of d.dias) {
      const c = el('div', x.aparatos ? '' : 'cero');
      c.style.height = `${x.aparatos ? Math.max(4, (x.aparatos / max) * 100) : 2}%`;
      c.title = `${x.dia}: ${x.aparatos}`;
      g.append(c);
    }
    $('t-dias').textContent = `Del ${d.dias[0].dia} al ${d.dias[d.dias.length - 1].dia}. Máximo: ${max} ${max === 1 ? 'aparato' : 'aparatos'} en un día.`;

    const tb = $('t-tecnicas').tBodies[0]; tb.replaceChildren();
    const lista = Object.entries(tec).sort((a, b) => b[1].empieza - a[1].empieza);
    if (!lista.length) { const tr = el('tr'); const td = el('td', 'vacio', 'Todavía nadie ha hecho una sesión.'); td.colSpan = 4; tr.append(td); tb.append(tr); }
    for (const [id, t] of lista) {
      const tr = el('tr');
      tr.append(el('td', '', TECNICAS[id] || id), el('td', '', t.empieza), el('td', '', t.completa), el('td', '', t.sale));
      tb.append(tr);
    }

    barras('g-pantallas', d.pantallas, PANTALLAS);
    barras('g-acciones', otras, ACCIONES);
    barras('g-versiones', d.versiones);
    barras('g-tipos', d.tipos, TIPOS);
    barras('g-temas', d.temas, TEMAS);

    const ul = $('comentarios'); ul.replaceChildren();
    $('n-com').textContent = `(${d.comentarios.length})`;
    if (!d.comentarios.length) ul.append(el('li', 'vacio', 'Todavía no hay comentarios.'));
    for (const c of d.comentarios) {
      const li = el('li');
      li.append(el('p', '', c.texto));
      const meta = el('div', 'meta');
      meta.append(el('span', '', [c.creado, c.pantalla && (PANTALLAS[c.pantalla] || c.pantalla), c.version].filter(Boolean).join(' · ')));
      const b = el('button', '', 'Borrar'); b.type = 'button';
      b.addEventListener('click', async () => {
        if (!window.confirm('¿Borrar este comentario? No se puede deshacer.')) return;
        try { await pide('borra', { clave: clave(), comentario: c.id }); carga(); } catch (e) { window.alert(e.message); }
      });
      meta.append(b); li.append(meta); ul.append(li);
    }
    $('pie').textContent = `Datos desde ${d.desde || '—'}. Se borran solos a los ${d.meses} meses. Sin nombres ni IP: cada aparato es un número al azar.`;
  }

  const clave = () => { try { return sessionStorage.getItem(K) || ''; } catch (e) { return ''; } };
  const guarda = (v) => { try { v ? sessionStorage.setItem(K, v) : sessionStorage.removeItem(K); } catch (e) { /* nada */ } };

  async function carga() {
    const d = await pide('panel', { clave: clave() });
    $('entrar').hidden = true; $('datos').hidden = false;
    pinta(d);
  }

  $('entrar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = $('error'); err.hidden = true;
    const v = $('clave').value;
    if (!v) { err.textContent = 'Escribe la contraseña'; err.hidden = false; return; }
    guarda(v);
    try { await carga(); $('clave').value = ''; } catch (e) { guarda(''); err.textContent = e.message; err.hidden = false; }
  });
  $('salir').addEventListener('click', () => { guarda(''); $('datos').hidden = true; $('entrar').hidden = false; });

  if (clave()) carga().catch(() => guarda(''));
})();
