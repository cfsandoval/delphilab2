import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Lock,
  Play,
  CheckCircle2,
  Users,
  BarChart3,
  ListPlus,
  BookOpen,
  Copy,
  ExternalLink,
  Trash2,
  Plus,
  Zap,
  Layers,
  MessageSquare,
  AlertTriangle,
  Eye,
  Sparkles,
  Mail,
} from 'lucide-react';
import type { StudyDetail, ConceptCluster } from '../types';
import { DistributionChart } from './DistributionChart';
import { QuestionnairePreviewModal } from './QuestionnairePreviewModal';
import { EmailComposerModal } from './EmailComposerModal';

interface Props {
  studyId: string;
  onBack: () => void;
  onOpenPortal: (token: string) => void;
}

export const ModeratorView: React.FC<Props> = ({ studyId, onBack, onOpenPortal }) => {
  const [study, setStudy] = useState<StudyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'analytics' | 'items' | 'panel' | 'design'>('analytics');
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [emailModal, setEmailModal] = useState<{
    target: 'all' | string;
    tab?: 'compose' | 'smtp' | 'history';
  } | null>(null);

  // Concept systematization state
  const [systematizingId, setSystematizingId] = useState<string | null>(null);
  const [systematizedData, setSystematizedData] = useState<{
    sourcePrompt: string;
    concepts: ConceptCluster[];
  } | null>(null);

  // Add item form
  const [newCategory, setNewCategory] = useState('Emergente');
  const [newPrompt, setNewPrompt] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<'rating' | 'open_ended' | 'multiple_choice'>('rating');
  const [newOptionsText, setNewOptionsText] = useState('');
  const [newAllowMultiple, setNewAllowMultiple] = useState(false);

  // Add panelist form
  const [panName, setPanName] = useState('');
  const [panEmail, setPanEmail] = useState('');
  const [panProfile, setPanProfile] = useState('');
  const [panGroup, setPanGroup] = useState('Academia');
  const [sendInviteOnAdd, setSendInviteOnAdd] = useState(false);

  const loadStudy = useCallback(async () => {
    const res = await fetch(`/api/studies/${studyId}`);
    if (res.ok) {
      const data: StudyDetail = await res.json();
      setStudy(data);
      setSelectedRound((prev) =>
        prev > data.current_round || prev === 1 ? data.current_round : prev
      );
    }
    setLoading(false);
  }, [studyId]);

  useEffect(() => {
    loadStudy();
  }, [loadStudy]);

  useEffect(() => {
    const es = new EventSource(`/api/studies/${studyId}/events`);
    es.addEventListener('response_updated', () => loadStudy());
    es.addEventListener('study_updated', () => loadStudy());
    return () => es.close();
  }, [studyId, loadStudy]);

  const handleRoundAction = async (action: string) => {
    await fetch(`/api/studies/${studyId}/round-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    await loadStudy();
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim() || !study) return;
    const options =
      newType === 'multiple_choice'
        ? newOptionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    await fetch(`/api/studies/${studyId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_type: newType,
        category: newCategory,
        prompt: newPrompt,
        description: newDesc,
        options,
        allow_multiple: newAllowMultiple,
        round_introduced: study.modality === 'realtime' ? 1 : study.current_round,
      }),
    });
    setNewPrompt('');
    setNewDesc('');
    setNewOptionsText('');
    setNewAllowMultiple(false);
    await loadStudy();
  };

  const handleSystematize = async (itemId: string) => {
    setSystematizingId(itemId);
    try {
      const res = await fetch(`/api/studies/${studyId}/items/${itemId}/systematize`, {
        method: 'POST',
      });
      if (res.ok) {
        const json = await res.json();
        setSystematizedData({
          sourcePrompt: json.source_prompt,
          concepts: json.concepts,
        });
      }
    } finally {
      setSystematizingId(null);
    }
  };

  const handlePrefillMultipleChoice = () => {
    if (!systematizedData) return;
    setNewType('multiple_choice');
    setNewCategory('Síntesis de Conceptos');
    setNewPrompt(
      `Con base en la sistematización de respuestas previas, ¿cuáles de los siguientes conceptos considera prioritarios?`
    );
    setNewDesc(`Alternativas generadas a partir de: "${systematizedData.sourcePrompt}"`);
    setNewOptionsText(systematizedData.concepts.map((c) => c.label).join('\n'));
    setNewAllowMultiple(true);
    setSystematizedData(null);
    setTab('items');
  };

  const handleDeleteItem = async (itemId: string) => {
    await fetch(`/api/studies/${studyId}/items/${itemId}`, { method: 'DELETE' });
    await loadStudy();
  };

  const handleAddPanelist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!panName.trim() || !study) return;
    const prevIds = new Set(study.panelists.map((p) => p.id));
    const emailTrimmed = panEmail.trim();
    const res = await fetch(`/api/studies/${studyId}/panelists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: panName,
        email: emailTrimmed,
        expertise_profile: panProfile,
        stakeholder_group: panGroup,
      }),
    });
    if (res.ok && sendInviteOnAdd && emailTrimmed) {
      const updated: StudyDetail = await res.json();
      const added = updated.panelists.find((p) => !prevIds.has(p.id));
      if (added) {
        await fetch(`/api/studies/${studyId}/send-emails`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: [added.id],
            base_url: window.location.origin,
          }),
        });
      }
    }
    setPanName('');
    setPanEmail('');
    setPanProfile('');
    await loadStudy();
  };

  const handleDeletePanelist = async (panelistId: string) => {
    await fetch(`/api/studies/${studyId}/panelists/${panelistId}`, { method: 'DELETE' });
    await loadStudy();
  };

  const handleExportWord = async () => {
    try {
      const res = await fetch(`/api/studies/${studyId}/report-word`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Error al generar el informe Word');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const fileNameMatch = disposition.match(/filename="(.+)"/);
      a.download = fileNameMatch ? fileNameMatch[1] : `informe-delphi-${studyId}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error exporting Word report:', err);
      alert('Error al generar el informe Word');
    }
  };

  const copyInviteLink = (token: string) => {
    const url = `${window.location.origin}/?token=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  if (loading || !study) {
    return <div className="p-12 text-center text-slate-500">Cargando estudio...</div>;
  }

  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;
  const ratingItems = study.items.filter((i) => i.item_type === 'rating');
  const choiceItems = study.items.filter((i) => i.item_type === 'multiple_choice');
  const openItems = study.items.filter((i) => i.item_type === 'open_ended');
  const consensusCount = ratingItems.filter((i) => i.currentStats?.consensusReached).length;
  const activeRound = study.modality === 'realtime' ? 1 : selectedRound;
  const part = study.participationByRound[study.modality === 'realtime' ? 1 : study.current_round] ?? {
    responded: 0,
    total: 0,
    ratePct: 0,
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" /> Volver a Estudios
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowPreview(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Eye className="w-3.5 h-3.5" /> Vista Previa ({study.items.length})
            </button>

            <a
              href={`/api/studies/${study.id}/export?format=csv`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Exportar CSV
            </a>

            <button
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Download className="w-3.5 h-3.5" /> Informe Word
            </button>

            {study.modality === 'traditional' && study.round_status === 'open' && (
              <button
                onClick={() => handleRoundAction('close_round')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
              >
                <Lock className="w-3.5 h-3.5" /> Cerrar Ronda {study.current_round}
              </button>
            )}

            {study.modality === 'traditional' && study.round_status === 'closed' && (
              <button
                onClick={() => handleRoundAction('open_next_round')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                <Play className="w-3.5 h-3.5" /> Abrir Ronda {study.current_round + 1} (con Feedback)
              </button>
            )}

            {study.round_status !== 'completed' ? (
              <button
                onClick={() => handleRoundAction('complete_study')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Concluir Estudio
              </button>
            ) : (
              <button
                onClick={() => handleRoundAction('reopen_study')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Reabrir Estudio
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              {study.modality === 'realtime' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                  <Zap className="w-3 h-3" /> Real-Time Delphi (En vivo)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                  <Layers className="w-3 h-3" /> Tradicional · Ronda {study.current_round} de {study.max_rounds}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                {study.variant === 'classical' ? 'Variante Clásica' : 'Variante Modificada'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  study.round_status === 'open'
                    ? 'bg-green-100 text-green-800'
                    : study.round_status === 'closed'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200 text-slate-800'
                }`}
              >
                {study.round_status === 'open'
                  ? 'Abierta a respuestas'
                  : study.round_status === 'closed'
                  ? 'Ronda cerrada (en análisis)'
                  : 'Estudio concluido'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">{study.title}</h1>
            {study.research_question && (
              <p className="text-sm text-slate-600 mt-1">
                <strong>Pregunta de investigación:</strong> {study.research_question}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold text-slate-900">
                {part.responded}/{part.total}
              </div>
              <div className="text-[11px] text-slate-500">Participación ({part.ratePct}%)</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold text-emerald-700">
                {consensusCount}/{ratingItems.length}
              </div>
              <div className="text-[11px] text-slate-500">Ítems en Consenso</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold text-indigo-700">
                ≥{study.consensus_threshold_pct}% · IQR≤{study.consensus_max_iqr}
              </div>
              <div className="text-[11px] text-slate-500">Umbral Consenso</div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-t border-slate-200 pt-3">
          {[
            { id: 'analytics', label: 'Consenso y Analítica', icon: BarChart3 },
            { id: 'items', label: `Ítems y Síntesis (${study.items.length})`, icon: ListPlus },
            { id: 'panel', label: `Panel de Expertos (${study.panelists.length})`, icon: Users },
            { id: 'design', label: 'Diseño Metodológico', icon: BookOpen },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ANALYTICS */}
      {tab === 'analytics' && (
        <div className="space-y-4">
          {study.modality === 'traditional' && study.current_round > 1 && (
            <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl border border-slate-200">
              <span className="text-xs font-semibold text-slate-600">Visualizando Ronda:</span>
              {Array.from({ length: study.current_round }, (_, idx) => idx + 1).map((r) => (
                <button
                  key={r}
                  onClick={() => setSelectedRound(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                    activeRound === r
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Ronda {r} ({study.participationByRound[r]?.responded ?? 0}/{study.panelists.length})
                </button>
              ))}
            </div>
          )}

          {/* Rating Items */}
          {ratingItems.map((item) => {
            const rData = item.roundsData[activeRound];
            if (!rData) return null;
            const s = rData.stats;

            return (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                        {item.category}
                      </span>
                      {item.round_introduced > 1 && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-medium">
                          Introducido en Ronda {item.round_introduced}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{item.prompt}</h3>
                    {item.description && <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>}
                  </div>

                  <div>
                    {s.consensusReached ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Consenso Alcanzado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                        En Convergencia / Disenso
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-5 grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-slate-900">{s.n}</div>
                      <div className="text-[11px] text-slate-500">Respuestas</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-indigo-700">{s.median ?? '—'}</div>
                      <div className="text-[11px] text-slate-500">Mediana</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-slate-900">{s.mean ?? '—'}</div>
                      <div className="text-[11px] text-slate-500">Media (DE {s.sd ?? '—'})</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-slate-900">{s.iqr ?? '—'}</div>
                      <div className="text-[11px] text-slate-500">IQR (Q1:{s.q1 ?? '-'} Q3:{s.q3 ?? '-'})</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-emerald-700">
                        {s.agreementPct !== null ? `${s.agreementPct}%` : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500">Acuerdo Top-2</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-base font-bold text-slate-900">
                        {s.stabilityPct !== null ? `${s.stabilityPct}%` : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500">Estabilidad</div>
                    </div>
                  </div>

                  <div className="lg:col-span-7 bg-slate-50/70 rounded-xl p-3 border border-slate-200">
                    <DistributionChart stats={s} scaleMax={scaleMax} />
                  </div>
                </div>

                {/* Beiderbeck et al. (2021) Dissent, Bias & Stakeholder Analysis */}
                {(s.bipolarityDetected ||
                  s.outlierCount > 0 ||
                  s.desirabilityMean !== null ||
                  s.confidenceMean !== null ||
                  s.stakeholderBreakdown.length > 0) && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                      Análisis de Disenso, Sesgos y Subgrupos (Beiderbeck et al., 2021)
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {s.bipolarityDetected && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Bipolaridad detectada: {s.bipolarityDetail}</span>
                        </div>
                      )}
                      {s.outlierCount > 0 && (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                          <strong>{s.outlierCount} outlier(s)</strong> (1.5×IQR) · IQR sin atípicos:{' '}
                          <strong>{s.iqrWithoutOutliers ?? '—'}</strong>
                        </div>
                      )}
                      {s.mode !== null && (
                        <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                          Moda: <strong>{s.mode}</strong> ({s.modeFrequencyPct}%)
                        </div>
                      )}
                      {s.desirabilityMean !== null && (
                        <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                          Deseabilidad: <strong>{s.desirabilityMean}</strong> · Impacto:{' '}
                          <strong>{s.impactMean ?? '—'}</strong> · Confianza:{' '}
                          <strong>{s.confidenceMean ?? '—'}</strong>
                          {s.desirabilityBiasCorr !== null && (
                            <span className="ml-1.5 text-indigo-700">
                              (Sesgo Deseabilidad r={s.desirabilityBiasCorr})
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {s.stakeholderBreakdown.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {s.stakeholderBreakdown.map((sg) => (
                          <div
                            key={sg.group}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
                          >
                            <span className="font-semibold text-slate-900">{sg.group}</span> (n={sg.n}): Media{' '}
                            <strong>{sg.mean}</strong> · Mediana <strong>{sg.median}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Anonymized rationales */}
                {rData.rationales.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Argumentos Cualitativos Anónimos ({rData.rationales.length})
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {rData.rationales.map((rat, idx) => (
                        <div key={idx} className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-slate-800">{rat.anonymous_code}</span>
                            <div className="flex items-center gap-2">
                              {rat.revision_count > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                                  {rat.revision_count} rev.
                                </span>
                              )}
                              {rat.score !== null && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-bold">
                                  Nota: {rat.score}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-slate-600">{rat.text_response || <em className="text-slate-400">Sin comentario adicional.</em>}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Multiple Choice Items */}
          {choiceItems.map((item) => {
            const rData = item.roundsData[activeRound];
            const cs = rData?.choiceStats ?? item.currentChoiceStats;
            if (!cs) return null;
            return (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                      Alternativas · {item.category}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{item.prompt}</h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-600">{cs.n} respuesta(s)</span>
                </div>
                <div className="space-y-2">
                  {(item.options ?? []).map((opt) => {
                    const cnt = cs.optionCounts[opt] ?? 0;
                    const pct = cs.optionPcts[opt] ?? 0;
                    const isTop = cs.topOption === opt && cnt > 0;
                    return (
                      <div key={opt} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className={isTop ? 'font-bold text-indigo-900' : 'text-slate-700'}>{opt}</span>
                          <span className="font-semibold text-slate-800">
                            {cnt} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isTop ? 'bg-indigo-600' : 'bg-slate-400'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Open-ended exploratory items (Classical R1) */}
          {openItems.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Respuestas Exploratorias Abiertas (Fase Cualitativa Clásica)
              </h3>
              {openItems.map((oi) => {
                const rats = oi.roundsData[1]?.rationales ?? [];
                return (
                  <div key={oi.id} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-indigo-900">{oi.prompt}</div>
                      {rats.length > 0 && (
                        <button
                          onClick={() => handleSystematize(oi.id)}
                          disabled={systematizingId === oi.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {systematizingId === oi.id
                            ? 'Sistematizando...'
                            : 'Sistematizar Conceptos → Crear Alternativas'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {rats.map((r, i) => (
                        <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <span className="font-bold text-slate-800">{r.anonymous_code}: </span>
                          <span className="text-slate-700">{r.text_response}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              {systematizedData && (
                <div className="mt-4 p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Sistematización de Conceptos Detectados
                      </div>
                      <p className="text-xs text-indigo-800 mt-0.5">
                        Puedes editar o eliminar conceptos antes de prellenar la nueva pregunta de alternativas.
                      </p>
                    </div>
                    <button
                      onClick={handlePrefillMultipleChoice}
                      disabled={systematizedData.concepts.length === 0}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40"
                    >
                      Prellenar Pregunta de Alternativas →
                    </button>
                  </div>

                  <div className="space-y-2">
                    {systematizedData.concepts.map((c, idx) => (
                      <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-indigo-100">
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[11px] font-bold shrink-0">
                          {c.count} exp.
                        </span>
                        <input
                          value={c.label}
                          onChange={(e) => {
                            const copy = [...systematizedData.concepts];
                            copy[idx] = { ...copy[idx], label: e.target.value };
                            setSystematizedData({ ...systematizedData, concepts: copy });
                          }}
                          className="flex-1 text-xs px-2 py-1 rounded border border-slate-200"
                        />
                        <span className="text-[11px] text-slate-400 shrink-0">{c.sources.join(', ')}</span>
                        <button
                          onClick={() =>
                            setSystematizedData({
                              ...systematizedData,
                              concepts: systematizedData.concepts.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ITEMS & SYNTHESIS */}
      {tab === 'items' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            {study.items.map((it) => (
              <div key={it.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {it.category}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                      {it.item_type === 'open_ended'
                        ? 'Pregunta Abierta'
                        : it.item_type === 'multiple_choice'
                        ? `Alternativas (${it.options?.length ?? 0})`
                        : 'Escala Likert'}{' '}
                      · Ronda {it.round_introduced}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-slate-900">{it.prompt}</div>
                  {it.description && <div className="text-xs text-slate-500 mt-0.5">{it.description}</div>}
                  {it.item_type === 'multiple_choice' && it.options && it.options.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {it.options.map((o, i) => (
                        <span key={i} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                          {o}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => handleDeleteItem(it.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                  title="Eliminar ítem"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddItem} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900">Añadir Nuevo Ítem / Síntesis</h3>
            <p className="text-xs text-slate-500">
              Se incorporará en la ronda actual ({study.modality === 'realtime' ? 'Tiempo Real' : `Ronda ${study.current_round}`}).
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as 'rating' | 'open_ended' | 'multiple_choice')}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="rating">Escala Likert (Cuantitativo + Justificación)</option>
                <option value="multiple_choice">Alternativas (Selección única o múltiple)</option>
                <option value="open_ended">Pregunta Abierta (Exploratoria)</option>
              </select>
            </div>
            {newType === 'multiple_choice' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Alternativas (una por línea)
                </label>
                <textarea
                  rows={4}
                  value={newOptionsText}
                  onChange={(e) => setNewOptionsText(e.target.value)}
                  placeholder="Alternativa 1&#10;Alternativa 2&#10;Alternativa 3"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAllowMultiple}
                    onChange={(e) => setNewAllowMultiple(e.target.checked)}
                  />
                  Permitir selección múltiple
                </label>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría / Dimensión</label>
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Enunciado del Ítem</label>
              <textarea
                required
                rows={3}
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Ej. Implementación de estándares auditables de privacidad..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción / Contexto</label>
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Agregar Ítem
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: PANEL OF EXPERTS */}
      {tab === 'panel' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Expertos Invitados (Identidad visible solo para el Investigador)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setEmailModal({ target: 'all', tab: 'compose' })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Mail className="w-3.5 h-3.5" /> Configurar Plantilla / SMTP
                </button>
                <button
                  onClick={() => setEmailModal({ target: 'all', tab: 'compose' })}
                  disabled={study.panelists.filter((p) => p.email.trim()).length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40"
                >
                  <Mail className="w-3.5 h-3.5" /> Enviar Email a Todos ({study.panelists.filter((p) => p.email.trim()).length})
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-200">
              {study.panelists.map((p) => (
                <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-xs font-bold">
                        {p.anonymous_code}
                      </span>
                      <span className="font-bold text-sm text-slate-900">{p.name}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                        {p.stakeholder_group}
                      </span>
                      {p.email && <span className="text-xs text-slate-500">({p.email})</span>}
                      {Boolean(p.email_count && p.email_count > 0) && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          Invitado ({p.email_count})
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">{p.expertise_profile || 'Sin perfil especificado'}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Token: {p.access_token}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setEmailModal({ target: p.id, tab: 'compose' })}
                      disabled={!p.email.trim()}
                      title={p.email.trim() ? 'Configurar y enviar invitación por email' : 'El experto no tiene email registrado'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
                    >
                      <Mail className="w-3.5 h-3.5" /> Enviar Email
                    </button>
                    <button
                      onClick={() => copyInviteLink(p.access_token)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedToken === p.access_token ? '¡Copiado!' : 'Copiar Enlace'}
                    </button>
                    <button
                      onClick={() => onOpenPortal(p.access_token)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Simular Experto
                    </button>
                    <button
                      onClick={() => handleDeletePanelist(p.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      title="Eliminar panelista"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddPanelist} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-slate-900">Invitar Experto al Panel</h3>
            <p className="text-xs text-slate-500">
              Se asignará un código anónimo automático (EXP-XX) y un enlace único de acceso.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre completo</label>
              <input
                required
                value={panName}
                onChange={(e) => setPanName(e.target.value)}
                placeholder="Dra. Laura Gómez"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Correo electrónico</label>
              <input
                value={panEmail}
                onChange={(e) => setPanEmail(e.target.value)}
                placeholder="lgomez@institucion.org"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grupo de Interés (Stakeholder)</label>
              <input
                value={panGroup}
                onChange={(e) => setPanGroup(e.target.value)}
                placeholder="Academia, Industria, Regulador..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Perfil / Criterio de Pericia</label>
              <input
                value={panProfile}
                onChange={(e) => setPanProfile(e.target.value)}
                placeholder="Directora de Riesgos (10 años)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sendInviteOnAdd}
                onChange={(e) => setSendInviteOnAdd(e.target.checked)}
              />
              Enviar email de invitación al agregar
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" /> Añadir al Panel
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: METHODOLOGY DESIGN */}
      {tab === 'design' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm">
          <h3 className="text-base font-bold text-slate-900">Ficha de Diseño Metodológico (Marco Dudovskiy)</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Criterios de Selección de Expertos</div>
              <p className="text-slate-800">{study.expert_criteria}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Regla de Parada (Stopping Rule)</div>
              <p className="text-slate-800">{study.stopping_rule}</p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Definición Operativa de Consenso</div>
              <p className="text-slate-800">
                Regla: <strong>{study.consensus_rule_type}</strong> · Acuerdo mínimo:{' '}
                <strong>{study.consensus_threshold_pct}%</strong> · IQR máximo: <strong>{study.consensus_max_iqr}</strong>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Escala Utilizada</div>
              <p className="text-slate-800">
                {study.scale_type === 'likert7' ? 'Likert 1–7' : 'Likert 1–5'} — Tamaño objetivo del panel:{' '}
                {study.target_panel_size} expertos.
              </p>
            </div>
          </div>
        </div>
      )}

      {showPreview && (
        <QuestionnairePreviewModal study={study} onClose={() => setShowPreview(false)} />
      )}

      {emailModal && (
        <EmailComposerModal
          study={study}
          initialTarget={emailModal.target}
          initialTab={emailModal.tab}
          onClose={() => setEmailModal(null)}
          onUpdated={(updated) => setStudy(updated)}
        />
      )}
    </div>
  );
};
