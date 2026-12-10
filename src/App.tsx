import { useState, useEffect, useRef } from 'react';
import { Header } from './components/layout/Header';
import { NavigationBar, NavTab } from './components/layout/NavigationBar';
import { HomeView } from './components/home/HomeView';
import { ExploreView } from './components/explore/ExploreView';
import { SessionHistoryView } from './components/history/SessionHistoryView';
import { SettingsView } from './components/settings/SettingsView';
import { BreathingSession } from './components/session/BreathingSession';
import { SafetyBanner } from './components/common/SafetyBanner';
import { ExerciseDefinition, Goal, Protocol } from './types/exercise';
import { UserPreferences, UserStats, SessionRecord } from './types/session';
import { StorageService } from './services/StorageService';
import { requiresSafetyConfirmation } from './engine/recommendations';
import { EXERCISES } from './data/exercises';
import { usageService } from './services/UsageService';
import { BetaNotice } from './components/common/Beta';
import { DiagnosticOverlay, isDiagnosticMode } from './components/common/DiagnosticOverlay';

const PANTALLA: Record<NavTab, string> = { home: 'inicio', explore: 'explorar', history: 'historial', settings: 'ajustes' };

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [unavailableGoal, setUnavailableGoal] = useState<Goal | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(() => StorageService.getPreferences());
  const [stats, setStats] = useState<UserStats>(() => StorageService.getStats());
  const [activeSession, setActiveSession] = useState<{ exercise: ExerciseDefinition; protocol: Protocol } | null>(null);
  const [pendingSafetySession, setPendingSafetySession] = useState<{ exercise: ExerciseDefinition; protocol: Protocol } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') root.classList.add('dark');
    else if (preferences.theme === 'light') root.classList.remove('dark');
    else if (window.matchMedia('(prefers-color-scheme: dark)').matches) root.classList.add('dark');
    else root.classList.remove('dark');
    StorageService.savePreferences(preferences);
  }, [preferences]);

  // Beta: uso anónimo (solo si la persona ha dicho «Entendido»)
  useEffect(() => { usageService.arranca(); }, []);
  useEffect(() => {
    usageService.pantalla(activeSession ? 'sesion' : PANTALLA[activeTab]);
  }, [activeTab, activeSession]);
  useEffect(() => {
    if (activeSession) usageService.accion(`empieza-${activeSession.exercise.id}`);
  }, [activeSession]);
  const temaAnterior = useRef(preferences.theme);
  useEffect(() => {
    if (temaAnterior.current !== preferences.theme) {
      usageService.accion(preferences.theme === 'dark' ? 'tema-oscuro' : 'tema-claro');
      temaAnterior.current = preferences.theme;
    }
  }, [preferences.theme]);

  const refreshStats = () => setStats(StorageService.getStats());

  // Only show the 'no automatic recommendation' notice after an actual failed intent.
  // Explicit navigation (including returning to Explore) clears that transient context.
  const handleTabChange = (tab: NavTab) => {
    setUnavailableGoal(null);
    setActiveTab(tab);
  };

  const handleSelectExercise = (exercise: ExerciseDefinition, protocol?: Protocol) => {
    const proto = protocol || exercise.protocols[0];
    if (requiresSafetyConfirmation(exercise, proto)) {
      setPendingSafetySession({ exercise, protocol: proto });
      return;
    }
    setActiveSession({ exercise, protocol: proto });
  };

  const handleCompleteSession = (record: SessionRecord) => {
    usageService.accion(`completa-${record.exerciseId}`);
    StorageService.saveSession(record);
    refreshStats();
  };

  const handleAbortSession = (record: SessionRecord) => {
    usageService.accion(`sale-${record.exerciseId}`);
    StorageService.saveSession(record);
    refreshStats();
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors duration-300">
      {!activeSession && (
        <Header preferences={preferences} onUpdatePreferences={setPreferences} showBack={activeTab !== 'home'} onBack={() => handleTabChange('home')} />
      )}

      {!activeSession && (
        <main className="animate-fade-in">
          {activeTab === 'home' && <HomeView stats={stats} exercises={EXERCISES} onSelectExercise={handleSelectExercise} onNavigateTab={(tab, goal) => {
              setUnavailableGoal(goal ?? null);
              setActiveTab(tab);
            }} />}
          {activeTab === 'explore' && <ExploreView onSelectExercise={handleSelectExercise} unavailableGoal={unavailableGoal} />}
          {activeTab === 'history' && <SessionHistoryView stats={stats} onRefreshStats={refreshStats} />}
          {activeTab === 'settings' && <SettingsView preferences={preferences} onUpdatePreferences={setPreferences} onRefreshStats={refreshStats} />}
        </main>
      )}

      <NavigationBar activeTab={activeTab} onTabChange={handleTabChange} isSessionActive={!!activeSession} />

      {activeSession && (
        <BreathingSession
          exercise={activeSession.exercise}
          protocol={activeSession.protocol}
          preferences={preferences}
          onUpdatePreferences={setPreferences}
          onClose={() => setActiveSession(null)}
          onCompleteSession={handleCompleteSession}
          onAbortSession={handleAbortSession}
        />
      )}

      {pendingSafetySession && (
        <SafetyBanner
          exercise={pendingSafetySession.exercise}
          protocol={pendingSafetySession.protocol}
          onConfirm={() => {
            setActiveSession(pendingSafetySession);
            setPendingSafetySession(null);
          }}
          onCancel={() => setPendingSafetySession(null)}
        />
      )}

      <BetaNotice />
      {isDiagnosticMode() && <DiagnosticOverlay />}
    </div>
  );
}
