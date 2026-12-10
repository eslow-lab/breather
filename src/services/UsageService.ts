/*
 * Breather · uso de la app durante la beta (como el de Sofrito).
 *
 * Solo cuenta después de «Entendido» en el aviso de la beta, y se puede apagar en Ajustes.
 * Cuenta qué pantallas se abren y algunas acciones (empezar, terminar o dejar una técnica),
 * cuántas veces al día, con un número al azar de este aparato. Sin nombre, sin IP, sin el
 * historial ni las notas. Se envía a nuestro servidor como mucho cada 5 minutos y al salir,
 * y allí se borra como máximo a los 6 meses.
 */

const API = 'api/index.php';
const K_DECISION = 'breather_beta_v1'; // 'si' | 'no'
const K_APARATO = 'breather_aparato_v1';
const K_DATOS = 'breather_uso_v1';

type Contadores = Record<string, number>;
interface Dia {
  dia: string;
  pantallas: Contadores;
  acciones: Contadores;
  cambiado?: boolean;
}
interface Estado {
  hoy: Dia;
  pendientes: Dia[];
}

const lee = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const pon = (k: string, v: string | null): void => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin almacén: no se cuenta */ }
};
const hoyTexto = (): string => {
  const f = new Date();
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
};
const nuevoDia = (): Dia => ({ dia: hoyTexto(), pantallas: {}, acciones: {} });
const vacio = (d: Dia) => !Object.keys(d.pantallas).length && !Object.keys(d.acciones).length;

/** Nombres cortos y sin datos personales: solo a-z, 0-9, - y _. */
export function nombreLimpio(n: string): string {
  return String(n).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
}

class UsageServiceImpl {
  private est: Estado | null = null;
  private espera: ReturnType<typeof setTimeout> | null = null;
  private enviando = false;
  private ultimo = 0;
  private escucha = new Set<() => void>();

  /** null = todavía no ha contestado al aviso. */
  decision(): 'si' | 'no' | null {
    const d = lee(K_DECISION);
    return d === 'si' || d === 'no' ? d : null;
  }
  aceptado(): boolean { return this.decision() === 'si'; }

  decide(si: boolean): void {
    pon(K_DECISION, si ? 'si' : 'no');
    if (si) {
      this.aparato();
      this.accion('beta-acepta');
    } else {
      // Si deja de compartir, se borra lo que quedaba por enviar y el número del aparato.
      pon(K_DATOS, null);
      pon(K_APARATO, null);
      this.est = null;
    }
    this.escucha.forEach((f) => f());
  }
  onCambio(f: () => void): () => void {
    this.escucha.add(f);
    return () => this.escucha.delete(f);
  }

  pantalla(n: string): void { this.suma('pantallas', n); }
  accion(n: string): void { this.suma('acciones', n); }

  private aparato(): string {
    let a = lee(K_APARATO);
    if (!a || !/^[a-f0-9]{32}$/.test(a)) {
      const b = new Uint8Array(16);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
      else b.forEach((_, i) => { b[i] = Math.floor(Math.random() * 256); });
      a = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      pon(K_APARATO, a);
    }
    return a;
  }

  private carga(): Estado {
    if (this.est) return this.est;
    let e: Estado | null = null;
    try { e = JSON.parse(lee(K_DATOS) || 'null'); } catch { e = null; }
    if (!e || typeof e !== 'object' || !e.hoy || !Array.isArray(e.pendientes)) e = { hoy: nuevoDia(), pendientes: [] };
    this.est = e;
    return e;
  }
  private guarda(): void { if (this.est) pon(K_DATOS, JSON.stringify(this.est)); }

  /** Cambio de día: lo de ayer pasa a «pendiente» (como mucho una semana). */
  private rota(): Estado {
    const e = this.carga();
    if (e.hoy.dia !== hoyTexto()) {
      if (!vacio(e.hoy)) e.pendientes.push(e.hoy);
      e.pendientes = e.pendientes.slice(-7);
      e.hoy = nuevoDia();
    }
    return e;
  }

  private suma(cual: 'pantallas' | 'acciones', nombre: string): void {
    if (!this.aceptado()) return;
    const k = nombreLimpio(nombre);
    if (!k) return;
    const e = this.rota();
    e.hoy[cual][k] = (e.hoy[cual][k] || 0) + 1;
    e.hoy.cambiado = true;
    this.guarda();
    this.programa();
  }

  private tipo(): string {
    const tactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (!tactil) return 'ordenador';
    return Math.min(screen.width, screen.height) >= 600 ? 'tableta' : 'movil';
  }

  private async manda(d: Dia, keepalive: boolean): Promise<boolean> {
    const cuerpo = {
      aparato: this.aparato(),
      dia: d.dia,
      version: __APP_VERSION__,
      tipo: this.tipo(),
      tema: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      pantallas: d.pantallas,
      acciones: d.acciones,
    };
    const r = await fetch(`${API}?a=uso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
      cache: 'no-store',
      keepalive,
    });
    return r.ok || r.status === 422; // 422: día fuera de plazo, no se reintenta
  }

  async envia(keepalive = false): Promise<void> {
    if (!this.aceptado() || this.enviando || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    this.enviando = true;
    try {
      const e = this.rota();
      while (e.pendientes.length) {
        if (!(await this.manda(e.pendientes[0], keepalive))) break;
        e.pendientes.shift();
        this.guarda();
      }
      if (e.hoy.cambiado && !vacio(e.hoy)) {
        if (await this.manda(e.hoy, keepalive)) { e.hoy.cambiado = false; this.guarda(); }
      }
      this.ultimo = Date.now();
    } catch {
      // Sin conexión o sin servidor (por ejemplo, en el ordenador al programar): se envía la próxima vez.
    } finally {
      this.enviando = false;
    }
  }

  /** Como mucho cada 5 minutos. */
  private programa(): void {
    if (this.espera) return;
    this.espera = setTimeout(() => { this.espera = null; void this.envia(); }, Math.max(5000, 300000 - (Date.now() - this.ultimo)));
  }

  arranca(): void {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.envia(true);
    });
    setTimeout(() => void this.envia(), 3000);
  }

  /** «Envía un comentario». Lanza un error con un texto para la persona si no se puede. */
  async comentario(texto: string, pantalla: string): Promise<void> {
    let r: Response;
    try {
      r = await fetch(`${API}?a=comentario`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, pantalla: nombreLimpio(pantalla), version: __APP_VERSION__ }),
        cache: 'no-store',
      });
    } catch {
      throw new Error('No hay conexión. Prueba otra vez en un momento.');
    }
    if (!r.ok) {
      let msg = 'No se ha podido enviar. Prueba más tarde.';
      try { const d = await r.json(); if (d?.error) msg = d.error; } catch { /* nada */ }
      throw new Error(msg);
    }
    this.accion('comentario');
  }
}

export const usageService = new UsageServiceImpl();
