import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { usageService } from '../../services/UsageService';

/** Small «Beta» label, next to the name or the version. */
export const BetaBadge: React.FC = () => (
  <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[var(--color-accent)] text-[var(--color-accent)] font-mono text-[10px] font-bold uppercase tracking-[0.08em] leading-none align-middle">
    Beta
  </span>
);

/** Same rules as Sofrito: shown once, first time the app opens. Nothing is counted until «Entendido». */
export const BetaNotice: React.FC = () => {
  const [abierto, setAbierto] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (usageService.decision() !== null) return;
    const t = setTimeout(() => setAbierto(true), 600);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (abierto) okRef.current?.focus(); }, [abierto]);

  if (!abierto) return null;
  const decide = (si: boolean) => {
    usageService.decide(si);
    setAbierto(false);
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-4 bg-[rgba(13,18,20,0.45)] dark:bg-[rgba(0,0,0,0.6)]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="beta-titulo"
        aria-describedby="beta-texto"
        className="w-full max-w-md rounded-3xl bg-[var(--bg-app)] border border-[var(--border-subtle)] shadow-2xl p-6"
        onKeyDown={(e) => {
          // El foco no sale del aviso
          if (e.key === 'Tab') {
            const b = e.currentTarget.querySelectorAll<HTMLButtonElement>('button');
            const i = Array.from(b).indexOf(document.activeElement as HTMLButtonElement);
            e.preventDefault();
            b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length]?.focus();
          }
        }}
      >
        <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)] mb-2">
          ESLOW Lab · {__APP_VERSION__} <BetaBadge />
        </p>
        <h2 id="beta-titulo" className="text-2xl text-[var(--text-primary)] mb-3">Breather está en pruebas</h2>
        <div id="beta-texto" className="space-y-3">
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            Esta es una versión de prueba. Para mejorarla, recogemos datos de uso anónimos: qué pantallas se abren y qué técnicas se empiezan y se terminan.
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Sin tu nombre, tu IP ni lo que anotas en el historial. Solo para mejorar la app, nunca se venden, y se borran como máximo a los 6 meses. Puedes cambiarlo cuando quieras en Ajustes.
          </p>
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end mt-6">
          <button
            type="button"
            onClick={() => decide(false)}
            className="min-h-[44px] px-5 rounded-full border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            Prefiero que no
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={() => decide(true)}
            className="min-h-[44px] px-6 rounded-full bg-[var(--color-accent)] text-[var(--on-accent)] text-sm font-semibold active:scale-[0.98] transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};

interface FeedbackDialogProps {
  desde: string;
  onClose: () => void;
}

/** «Envía un comentario»: llega al panel de estadísticas de ESLOW. */
export const FeedbackDialog: React.FC<FeedbackDialogProps> = ({ desde, onClose }) => {
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<'escribiendo' | 'enviando' | 'enviado'>('escribiendo');
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    areaRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const envia = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (t.length < 2) { setError('Escribe tu comentario'); areaRef.current?.focus(); return; }
    setError(null);
    setEstado('enviando');
    try {
      await usageService.comentario(t, desde);
      setEstado('enviado');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido enviar');
      setEstado('escribiendo');
    }
  };

  return (
    <div className="fixed inset-0 z-[310] flex items-end sm:items-center justify-center p-4 bg-[rgba(13,18,20,0.45)] dark:bg-[rgba(0,0,0,0.6)]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="com-titulo"
        className="w-full max-w-md rounded-3xl bg-[var(--bg-app)] border border-[var(--border-subtle)] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">Beta</p>
            <h2 id="com-titulo" className="text-2xl text-[var(--text-primary)]">Envía un comentario</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2.5 rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {estado === 'enviado' ? (
          <div role="status">
            <p className="text-sm text-[var(--text-primary)] leading-relaxed mb-5">Gracias. Comentario enviado.</p>
            <button type="button" onClick={onClose} className="min-h-[44px] w-full rounded-full bg-[var(--color-accent)] text-[var(--on-accent)] text-sm font-semibold">
              Cerrar
            </button>
          </div>
        ) : (
          <form onSubmit={envia} noValidate>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-3">
              Breather está en pruebas: cuéntanos qué falla o qué mejorarías. Solo se guarda lo que escribes, sin tu nombre. No pongas datos personales.
            </p>
            <label htmlFor="com-texto" className="block text-sm font-semibold text-[var(--text-primary)] mb-1">Tu comentario</label>
            <textarea
              id="com-texto"
              ref={areaRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={6}
              maxLength={2000}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? 'com-error' : undefined}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-3 text-base leading-relaxed"
            />
            <p className="text-[11px] text-[var(--text-muted)] text-right font-mono">{texto.length} / 2000</p>
            {error && <p id="com-error" role="alert" className="text-sm text-[var(--danger)] mt-1">{error}</p>}
            <button
              type="submit"
              disabled={estado === 'enviando'}
              className="mt-4 min-h-[44px] w-full rounded-full bg-[var(--color-accent)] text-[var(--on-accent)] text-sm font-semibold disabled:opacity-70"
            >
              {estado === 'enviando' ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

/** Button that opens the comment dialog. */
export const FeedbackButton: React.FC<{ desde: string; className?: string; children?: React.ReactNode }> = ({ desde, className, children }) => {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={className}>
        {children ?? (
          <>
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            Envía un comentario
          </>
        )}
      </button>
      {abierto && <FeedbackDialog desde={desde} onClose={() => setAbierto(false)} />}
    </>
  );
};
