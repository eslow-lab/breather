import React, { useEffect, useState } from 'react';
import { audioService } from '../../services/AudioService';

/**
 * Diagnostic overlay, only with ?diagnostico in the address.
 * Shows what the app sees on this device (frames per second, engine phase, orb size,
 * colour fill, sound, reduced motion…) so a screenshot is enough to find a problem.
 * Nothing is sent anywhere.
 */

const K_DIAG = 'breather_diagnostico';

/** On with ?diagnostico in the address, or with the switch in Ajustes (kept on this device). */
export const isDiagnosticMode = (): boolean => {
  if (typeof location !== 'undefined' && /(^|[?&])diagnostico\b/.test(location.search)) return true;
  try { return localStorage.getItem(K_DIAG) === '1'; } catch { return false; }
};

/** Beta only: switch from Ajustes. Reloads so the overlay starts clean. */
export const setDiagnosticMode = (on: boolean): void => {
  try { if (on) localStorage.setItem(K_DIAG, '1'); else localStorage.removeItem(K_DIAG); } catch { /* sin almacén */ }
  if (!on && typeof location !== 'undefined' && /(^|[?&])diagnostico\b/.test(location.search)) {
    location.replace(location.pathname);
    return;
  }
  location.reload();
};

const errores: string[] = [];
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && isDiagnosticMode()) {
  window.addEventListener('error', (e) => { errores.push(String(e.message).slice(0, 120)); });
  window.addEventListener('unhandledrejection', (e) => { errores.push(String((e as PromiseRejectionEvent).reason).slice(0, 120)); });
}

function navegador(): string {
  const ua = navigator.userAgent;
  const so = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'otro';
  const nav = /Brave/.test(ua) || (navigator as unknown as { brave?: unknown }).brave ? 'Brave'
    : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'otro';
  const v = /OS (\d+[_\d]*)/.exec(ua)?.[1]?.replace(/_/g, '.') || /Version\/([\d.]+)/.exec(ua)?.[1] || '';
  return `${nav} · ${so} ${v}`.trim();
}

async function pitido(): Promise<string> {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return 'sin audio web';
    const c = new Ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = 528;
    g.gain.setValueAtTime(0.2, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.6);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.65);
    const antes = c.state;
    await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 800))]);
    return `al tocar ${antes} → ahora ${c.state}`;
  } catch (e) {
    return `error: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export const DiagnosticOverlay: React.FC = () => {
  const [fps, setFps] = useState(0);
  const [, setTick] = useState(0);
  const [prueba, setPrueba] = useState('');

  useEffect(() => {
    let frames = 0;
    let id = 0;
    const loop = () => { frames++; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    const cada = setInterval(() => { setFps(frames); frames = 0; }, 1000);
    const refresco = setInterval(() => setTick((t) => t + 1), 250);
    return () => { cancelAnimationFrame(id); clearInterval(cada); clearInterval(refresco); };
  }, []);

  const orb = document.querySelector<HTMLElement>('[data-testid=breathing-orb]');
  const cuerpo = orb?.querySelector<HTMLElement>('.orb-body');
  const relleno = orb?.querySelector<HTMLElement>('[data-testid=orb-fill]');
  const cuenta = orb?.querySelector('.text-5xl')?.textContent;
  const ancho = cuerpo ? Math.round(cuerpo.getBoundingClientRect().width) : null;
  const a = audioService.diagnostics();
  let pref = '';
  try { pref = JSON.parse(localStorage.getItem('breather_preferences_v1') || '{}').reducedMotion ? 'sí' : 'no'; } catch { pref = '?'; }
  const sistema = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'SÍ' : 'no';

  const filas: [string, string][] = [
    ['Versión', `${__APP_VERSION__} · ${__APP_COMMIT__}`],
    ['Navegador', navegador()],
    ['Fotogramas/s', String(fps)],
    ['Visible', `${document.visibilityState}${document.hasFocus() ? ' · con foco' : ''}`],
    ['Reducir mov.', `teléfono ${sistema} · app ${pref}`],
    ['color-mix', CSS?.supports?.('color', 'color-mix(in srgb, red 50%, blue)') ? 'sí' : 'NO'],
    ['Fase', orb ? `${orb.dataset.phase} · ${cuenta ?? ''}` : 'sin sesión'],
    ['Círculo', cuerpo ? `${cuerpo.style.transform || '—'} · ${ancho}px` : '—'],
    ['Relleno', relleno ? `${relleno.style.opacity || '0'} · ${getComputedStyle(relleno).backgroundColor}` : '—'],
    ['Audio', `${a.context}${a.muted ? ' · silenciado en la app' : ''}`],
    ['Último tono', a.lastCueAgoMs == null ? 'ninguno' : `hace ${(a.lastCueAgoMs / 1000).toFixed(1)} s`],
    ['Vibración', typeof navigator.vibrate === 'function' ? 'el navegador la permite' : 'NO existe en este navegador'],
  ];
  if (a.error) filas.push(['Error audio', a.error]);
  if (errores.length) filas.push(['Errores', errores.slice(-3).join(' | ')]);
  if (prueba) filas.push(['Prueba', prueba]);

  return (
    <div
      data-testid="diagnostico"
      className="pointer-events-none fixed top-2 left-2 right-2 z-[400] mx-auto max-w-md rounded-xl bg-[rgba(13,18,20,0.88)] text-[#f2e9d8] p-3 font-mono text-[11px] leading-snug shadow-2xl"
    >
      <div className="flex items-center justify-between mb-1">
        <b className="uppercase tracking-[0.08em]">Diagnóstico · Breather</b>
        <span className="opacity-70">haz una captura</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3">
        {filas.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="opacity-70">{k}</dt>
            <dd className="break-all">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      <div className="flex gap-2 mt-2 pointer-events-auto">
        <button type="button" className="px-3 py-1.5 rounded-full border border-[#f2e9d8]/40" onClick={() => { void pitido().then((r) => setPrueba(`pitido: ${r}`)); }}>
          Probar sonido
        </button>
        <button
          type="button"
          className="px-3 py-1.5 rounded-full border border-[#f2e9d8]/40"
          onClick={() => setPrueba(typeof navigator.vibrate === 'function' ? `vibrar: ${navigator.vibrate(300) ? 'aceptado' : 'rechazado'}` : 'vibrar: no existe')}
        >
          Probar vibración
        </button>
      </div>
    </div>
  );
};
