import React, { useEffect, useRef, useState } from 'react';
import { getProtocolSafety } from '../../engine/recommendations';
import { keepDialogFocus } from '../common/dialogFocus';
import { X, Play, ShieldAlert, BookOpen, Clock, Layers } from 'lucide-react';
import { ExerciseDefinition, Protocol } from '../../types/exercise';

interface TechniqueDetailModalProps {
  exercise: ExerciseDefinition | null;
  onClose: () => void;
  onStartSession: (exercise: ExerciseDefinition, protocol: Protocol) => void;
}

export const TechniqueDetailModal: React.FC<TechniqueDetailModalProps> = ({
  exercise,
  onClose,
  onStartSession,
}) => {
  const [selectedProtocolId, setSelectedProtocolId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !exercise) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [exercise]);

  if (!exercise) return null;

  // Persist a selection only while its protocol belongs to the displayed exercise.
  const selectedProtocol = exercise.protocols.find((protocol) => protocol.id === selectedProtocolId) ?? exercise.protocols[0];
  const selectedSafety = getProtocolSafety(exercise, selectedProtocol);

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby="technique-detail-title"
      aria-describedby="technique-detail-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keepDialogFocus}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-left text-[var(--text-primary)] shadow-2xl animate-slide-up backdrop:bg-black/50 backdrop:backdrop-blur-sm sm:inset-0 sm:m-auto sm:max-w-lg sm:rounded-3xl sm:p-8"
    >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)] mb-6">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-accent)] bg-[var(--color-accent-light)] px-2.5 py-1 rounded-full">
              {exercise.category}
            </span>
            <h2 id="technique-detail-title" className="text-xl font-bold tracking-tight text-[var(--text-primary)] mt-2">
              {exercise.name}
            </h2>
            {exercise.aliases && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {exercise.aliases.join(' · ')}
              </p>
            )}
          </div>
          <button
            autoFocus
            onClick={onClose}
            aria-label="Cerrar detalles"
            className="p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Description */}
        <p id="technique-detail-description" className="text-sm text-[var(--text-secondary)] leading-relaxed mb-6">
          {exercise.description}
        </p>

        {/* Protocol Selector */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-3 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[var(--color-accent)]" /> Selecciona el Protocolo
          </p>
          <div role="group" aria-label="Selecciona el protocolo" className="space-y-2.5">
            {exercise.protocols.map((proto) => {
              const isSelected = selectedProtocol.id === proto.id;
              const durationSec = proto.phases.reduce((a, b) => a + b.duration, 0) * proto.defaultCycles;
              const durationMin = Math.round(durationSec / 60);

              return (
                <button
                  key={proto.id}
                  onClick={() => setSelectedProtocolId(proto.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-[var(--color-accent-light)] border-[var(--color-accent)] text-[var(--text-primary)] shadow-sm'
                      : 'bg-[var(--bg-app)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-xs text-[var(--text-primary)]">
                      {proto.name}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {proto.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-mono text-[var(--text-muted)] ml-3 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    ~{durationMin} min
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Instructions */}
        <div className="mb-6 bg-[var(--bg-app)] p-4 rounded-2xl border border-[var(--border-subtle)]">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] mb-2.5">
            Paso a Paso
          </h4>
          <ol className="space-y-2 text-xs text-[var(--text-secondary)] list-decimal list-inside">
            {selectedProtocol.phases.map((phase, idx) => (
              <li key={`${phase.id}-${idx}`} className="leading-relaxed">
                <strong>{phase.label} ({phase.duration} s):</strong> {phase.instruction}
              </li>
            ))}
          </ol>
        </div>

        {/* Safety Warnings & Evidence Notes */}
        <div className="space-y-3 mb-8">
          <div className="flex items-start gap-2.5 text-xs text-[var(--warm)] bg-[var(--warm-soft)] p-3.5 rounded-2xl border border-[var(--warm-line)]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[var(--warm)]" />
            <div>
              <strong className="block font-semibold mb-0.5">Seguridad y Confort:</strong>
              {[
                ...(selectedSafety.warnings ?? []),
                ...(selectedSafety.contraindications ?? []).map((item) => `Contraindicación: ${item}`),
              ].join(' ')}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] bg-[var(--bg-app)] p-3.5 rounded-2xl border border-[var(--border-subtle)]">
            <BookOpen className="w-4 h-4 shrink-0 mt-0.5 text-[var(--color-accent)]" />
            <div>
              <strong className="block font-semibold text-[var(--text-primary)] mb-0.5">Evidencia y Tradición:</strong>
              {exercise.evidence.summary}
            </div>
          </div>
        </div>

        {/* Start Action */}
        <button
          onClick={() => {
            onStartSession(exercise, selectedProtocol);
          }}
          className="w-full py-4 rounded-2xl bg-[var(--color-accent)] text-[var(--on-accent)] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 transition-all shadow-md"
        >
          <Play className="w-4 h-4 fill-current" />
          Iniciar Sesión ({selectedProtocol.name})
        </button>
    </dialog>
  );
};
