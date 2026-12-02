import React, { useEffect, useState, useCallback } from 'react';
import {
  Compass,
  Plus,
  BookOpen,
  Layers,
  Zap,
  Users,
  CheckCircle2,
  ArrowRight,
  KeyRound,
  Trash2,
} from 'lucide-react';
import type { StudySummary } from './types';
import { ModeratorView } from './components/ModeratorView';
import { PanelistPortal } from './components/PanelistPortal';
import { MethodologyGuide } from './components/MethodologyGuide';
import { CreateStudyModal } from './components/CreateStudyModal';

export function App() {
  const [studies, setStudies] = useState<StudySummary[]>([]);
  const [view, setView] = useState<'list' | 'guide' | 'moderator' | 'portal'>('list');
  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(null);
  const [portalToken, setPortalToken] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const loadStudies = useCallback(async () => {
    const res = await fetch('/api/studies');
    if (res.ok) {
      setStudies(await res.json());
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    if (urlToken) {
      setPortalToken(urlToken);
      setView('portal');
    }
    loadStudies();
  }, [loadStudies]);

  const openModerator = (id: string) => {
    setSelectedStudyId(id);
    setView('moderator');
  };

  const openPortal = (token: string) => {
    setPortalToken(token);
    setView('portal');
  };

  const handleTokenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tokenInput.trim()) {
      openPortal(tokenInput.trim());
      setTokenInput('');
    }
  };

  const handleDeleteStudy = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/studies/${id}`, { method: 'DELETE' });
    loadStudies();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <button
              onClick={() => {
                setView('list');
                loadStudies();
              }}
              className="flex items-center gap-2.5 text-left"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-slate-900 text-white flex items-center justify-center shadow-xs">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-base leading-none text-slate-900">DelphiLab</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Tradicional &amp; Real-Time
                </div>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              <button
                onClick={() => {
                  setView('list');
                  loadStudies();
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  view === 'list' || view === 'moderator'
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Estudios
              </button>
              <button
                onClick={() => setView('guide')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  view === 'guide'
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-4 h-4" /> Marco Metodológico
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleTokenSubmit} className="hidden sm:flex items-center gap-1.5">
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Token experto (ej. rt-exp-05)"
                  className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-hidden w-48"
                />
              </div>
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900"
              >
                Entrar
              </button>
            </form>

            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-xs"
            >
              <Plus className="w-4 h-4" /> Nuevo Estudio
            </button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {view === 'list' && (
          <div className="space-y-8">
            {/* Hero */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-sm">
              <div className="max-w-2xl space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Plataforma de Investigación y Prospectiva Experta
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold">
                  Plataforma Delphilab
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Diseña paneles anónimos, gestiona rondas secuenciales con retroalimentación controlada o ejecuta sesiones continuas sin rondas con cálculo instantáneo de mediana, IQR y consenso.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  onClick={() => setShowCreate(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold transition"
                >
                  <Plus className="w-4 h-4" /> Crear Estudio
                </button>
                <button
                  onClick={() => setView('guide')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition"
                >
                  <BookOpen className="w-4 h-4" /> Guía Metodológica
                </button>
              </div>
            </div>

            {/* Study Cards */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Estudios Activos y Demostraciones</h2>
                <span className="text-xs text-slate-500">{studies.length} estudio(s)</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {studies.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => openModerator(s.id)}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-indigo-300 transition cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {s.modality === 'realtime' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                              <Zap className="w-3 h-3" /> Real-Time
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                              <Layers className="w-3 h-3" /> Tradicional (R{s.current_round}/{s.max_rounds})
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                            {s.variant === 'classical' ? 'Clásico' : 'Modificado'}
                          </span>
                        </div>
                        <button
                          onClick={(e) => handleDeleteStudy(s.id, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Eliminar estudio"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 leading-snug">{s.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{s.description}</p>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-600">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            <strong>{s.participation.responded}</strong>/{s.panelistCount} activos
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-600">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            <strong>{s.consensusCount}</strong>/{s.ratingItemCount} consenso
                          </span>
                        </div>
                        <div className="text-right font-semibold text-indigo-600 inline-flex items-center justify-end gap-1">
                          Gestionar <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === 'guide' && <MethodologyGuide onClose={() => setView('list')} />}

        {view === 'moderator' && selectedStudyId && (
          <ModeratorView
            studyId={selectedStudyId}
            onBack={() => {
              setView('list');
              loadStudies();
            }}
            onOpenPortal={openPortal}
          />
        )}

        {view === 'portal' && portalToken && (
          <PanelistPortal
            token={portalToken}
            onExit={() => {
              window.history.replaceState({}, '', '/');
              setView('list');
              loadStudies();
            }}
          />
        )}
      </main>

      {showCreate && (
        <CreateStudyModal
          onClose={() => setShowCreate(false)}
          onCreated={(id) => {
            setShowCreate(false);
            loadStudies();
            openModerator(id);
          }}
        />
      )}
    </div>
  );
}

export default App;
