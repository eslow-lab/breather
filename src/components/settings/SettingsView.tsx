import React from 'react';
import { isHapticsSupported } from '../../services/HapticsService';
import { usageService } from '../../services/UsageService';
import { BetaBadge, FeedbackButton } from '../common/Beta';
import { isDiagnosticMode, setDiagnosticMode } from '../common/DiagnosticOverlay';
import { UserPreferences } from '../../types/session';
import { Moon, Sun, Monitor, Volume2, Smartphone, Eye, ShieldCheck, Trash2 } from 'lucide-react';
import { StorageService } from '../../services/StorageService';

interface SettingsViewProps {
  preferences: UserPreferences;
  onUpdatePreferences: (prefs: UserPreferences) => void;
  onRefreshStats: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  onUpdatePreferences,
  onRefreshStats,
}) => {
  const hapticsSupported = isHapticsSupported();
  const [compartir, setCompartir] = React.useState(usageService.aceptado());
  React.useEffect(() => usageService.onCambio(() => setCompartir(usageService.aceptado())), []);
  const systemReducedMotion =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const handleClear = () => {
    if (window.confirm('¿Seguro que deseas borrar todos los datos locales y preferencias?')) {
      StorageService.clearAllData();
      onRefreshStats();
      window.location.reload();
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 pt-6 pb-28 text-left">
      <div className="mb-6">
        <h2 className="text-2xl font-light tracking-tight text-[var(--text-primary)]">
          Ajustes
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Personaliza tu experiencia de bienestar y preferencias.
        </p>
      </div>

      <div className="space-y-6">
        {/* Theme Settings */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-5">
          <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-3 flex items-center gap-1.5">
            <Sun className="w-4 h-4 text-[var(--color-accent)]" /> Tema Visual
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'light', label: 'Claro', icon: Sun },
              { id: 'dark', label: 'Oscuro', icon: Moon },
              { id: 'system', label: 'Sistema', icon: Monitor },
            ].map((themeOpt) => {
              const Icon = themeOpt.icon;
              const isActive = preferences.theme === themeOpt.id;
              return (
                <button
                  key={themeOpt.id}
                  onClick={() => onUpdatePreferences({ ...preferences, theme: themeOpt.id as any })}
                  className={`py-3 px-3 rounded-2xl border text-xs font-medium flex flex-col items-center gap-1.5 transition-all ${
                    isActive
                      ? 'bg-[var(--color-accent-light)] border-[var(--color-accent)] text-[var(--color-accent)] font-semibold'
                      : 'bg-[var(--bg-app)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {themeOpt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audio & Haptics */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--bg-app)] text-[var(--text-primary)]">
                <Volume2 className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Señales de Sonido
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Tono suave sintético al cambiar de fase respiratoria.
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.soundEnabled}
              onChange={(e) => onUpdatePreferences({ ...preferences, soundEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--color-accent)] cursor-pointer"
            />
          </div>

          <div className="w-full h-px bg-[var(--border-subtle)]" />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--bg-app)] text-[var(--text-primary)]">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Vibración Háptica
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {hapticsSupported
                    ? 'Pulsos táctiles al cambiar de fase.'
                    : 'Este navegador no permite vibrar a las webs (iPhone y iPad no lo permiten). Funciona en Android.'}
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={hapticsSupported && preferences.hapticsEnabled}
              disabled={!hapticsSupported}
              aria-label="Vibración háptica"
              onChange={(e) => onUpdatePreferences({ ...preferences, hapticsEnabled: e.target.checked })}
              className="w-5 h-5 accent-[var(--color-accent)] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>
        </div>

        {/* Accessibility & Reduced Motion */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--bg-app)] text-[var(--text-primary)]">
                <Eye className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Movimiento Reducido
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  El círculo deja de crecer y marca la respiración solo con el color.
                </span>
                {systemReducedMotion && (
                  <span className="text-[11px] text-[var(--warm)] block mt-1" data-testid="system-reduced-motion">
                    Tu teléfono tiene «Reducir movimiento» activado: el círculo se mueve menos y más suave.
                  </span>
                )}
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.reducedMotion}
              onChange={(e) => onUpdatePreferences({ ...preferences, reducedMotion: e.target.checked })}
              className="w-5 h-5 accent-[var(--color-accent)] cursor-pointer"
            />
          </div>
        </div>

        {/* Privacy & beta usage data */}
        <div className="bg-[var(--color-accent-light)] border border-[var(--border-subtle)] rounded-3xl p-5" data-testid="privacidad">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--color-accent)] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--text-secondary)] leading-relaxed space-y-2">
              <strong className="text-[var(--text-primary)] block font-semibold text-sm">Privacidad</strong>
              <p>Tu historial, tus notas y tus preferencias se guardan solo en este navegador. No salen de aquí.</p>
              <p>
                Durante la beta, si lo aceptas, Breather cuenta qué pantallas se abren y qué técnicas se empiezan y se terminan, con un número al azar de este aparato: sin tu nombre, tu IP ni lo que anotas. Es solo para mejorar la app; nunca se vende ni se comparte, y se borra como máximo a los 6 meses.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 mt-4 pt-4 border-t border-[var(--border-subtle)]">
            <label htmlFor="compartir-uso" className="text-xs font-semibold text-[var(--text-primary)]">
              Compartir datos de uso anónimos
            </label>
            <input
              id="compartir-uso"
              type="checkbox"
              checked={compartir}
              onChange={(e) => usageService.decide(e.target.checked)}
              className="w-5 h-5 accent-[var(--color-accent)] cursor-pointer"
            />
          </div>
          <FeedbackButton
            desde="ajustes"
            className="mt-4 w-full min-h-[44px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 hover:border-[var(--color-accent)] transition-colors"
          />
        </div>

        {/* Danger Zone */}
        <button
          onClick={handleClear}
          className="w-full py-3.5 px-4 rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium border border-[var(--danger-line)] hover:bg-[var(--danger-soft)] transition-all flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" />
          Restablecer Datos Locales
        </button>

        {/* Version and maker: lets anyone check which build the phone is running */}
        <div className="pt-2 pb-4 text-center" data-testid="app-version">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">ESLOW Lab</p>
          <p className="font-mono text-xs text-[var(--text-muted)] mt-1 flex items-center justify-center gap-2">
            <span>Breather {__APP_VERSION__} · {__APP_COMMIT__}</span> <BetaBadge />
          </p>
          {/* Beta: diagnostic overlay switch (to remove or keep for admin once Breather is stable) */}
          <button
            type="button"
            data-testid="diagnostico-boton"
            onClick={() => setDiagnosticMode(!isDiagnosticMode())}
            className="mt-3 min-h-[44px] px-4 rounded-full border border-[var(--border-subtle)] font-mono text-xs text-[var(--text-secondary)] hover:border-[var(--color-accent)] transition-colors"
          >
            {isDiagnosticMode() ? 'Quitar diagnóstico' : 'Activar diagnóstico'}
          </button>
        </div>
      </div>
    </div>
  );
};
