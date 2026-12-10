import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal browser stand-ins for node.
const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};
(globalThis as Record<string, unknown>).__APP_VERSION__ = 'v0_test';

const { usageService, nombreLimpio } = await import('../src/services/UsageService');

const datos = () => JSON.parse(store.get('breather_uso_v1') || 'null');

test('nothing is counted before the beta notice is accepted', () => {
  store.clear();
  assert.equal(usageService.decision(), null);
  usageService.pantalla('inicio');
  usageService.accion('empieza-box-breathing');
  assert.equal(store.get('breather_uso_v1'), undefined);
  assert.equal(store.get('breather_aparato_v1'), undefined);
});

test('after «Entendido» it counts screens and actions with a random device number', () => {
  usageService.decide(true);
  usageService.pantalla('inicio');
  usageService.pantalla('inicio');
  usageService.accion('empieza-box-breathing');
  const d = datos();
  assert.equal(d.hoy.pantallas.inicio, 2);
  assert.equal(d.hoy.acciones['empieza-box-breathing'], 1);
  assert.equal(d.hoy.acciones['beta-acepta'], 1);
  assert.match(store.get('breather_aparato_v1')!, /^[a-f0-9]{32}$/);
});

test('names are cleaned: no personal text can slip into a counter', () => {
  assert.equal(nombreLimpio('Empieza-Box Breathing <script>'), 'empieza-boxbreathingscript');
  assert.equal(nombreLimpio('Juan García 600123456').length <= 40, true);
});

test('«Prefiero que no» stops counting and deletes what was pending and the device number', () => {
  usageService.decide(false);
  assert.equal(usageService.aceptado(), false);
  assert.equal(store.get('breather_uso_v1'), undefined);
  assert.equal(store.get('breather_aparato_v1'), undefined);
  usageService.pantalla('ajustes');
  assert.equal(store.get('breather_uso_v1'), undefined);
});
