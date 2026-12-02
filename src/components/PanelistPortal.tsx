import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Zap,
  Layers,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Send,
  Lock,
  MessageSquare,
} from 'lucide-react';
import type { PortalData, PortalItem } from '../types';
import { DistributionChart } from './DistributionChart';

interface Props {
  token: string;
  onExit: () => void;
}

export const PanelistPortal: React.FC<Props> = ({ token, onExit }) => {
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        score: number | null;
        desirability: number | null;
        impact: number | null;
        confidence: number | null;
        text: string;
        text_contra: string;
        selected_options: string[];
      }
    >
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    const res = await fetch(`/api/join/${token}`);
    if (!res.ok) {
      setError('Token de acceso inválido o estudio no disponible.');
      return;
    }
    const json: PortalData = await res.json();
    if (json.study.randomize_items) {
      // Deterministic per-panelist shuffle so order stays consistent across reloads
      json.items = [...json.items].sort((a, b) =>
        (a.id + json.panelist.id).localeCompare(b.id + json.panelist.id)
      );
    }
    setData(json);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const it of json.items) {
        if (!next[it.id]) {
          next[it.id] = {
            score: it.myCurrent?.score ?? it.myPrevious?.score ?? null,
            desirability: it.myCurrent?.desirability ?? null,
            impact: it.myCurrent?.impact ?? null,
            confidence: it.myCurrent?.confidence ?? null,
            text: it.myCurrent?.text_response ?? '',
            text_contra: it.myCurrent?.text_contra ?? '',
            selected_options: it.myCurrent?.selected_options ?? it.myPrevious?.selected_options ?? [],
          };
        }
      }
      return next;
    });
  }, [token]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  useEffect(() => {
    if (!data || data.study.modality !== 'realtime') return;
    const es = new EventSource(`/api/studies/${data.study.id}/events`);
    es.addEventListener('response_updated', () => loadPortal());
    es.addEventListener('study_updated', () => loadPortal());
    return () => es.close();
  }, [data?.study.id, data?.study.modality, loadPortal]);

  const handleSaveItem = async (item: PortalItem) => {
    if (!data) return;
    const draft = drafts[item.id];
    if (item.item_type === 'rating' && (draft?.score === null || draft?.score === undefined)) return;

    setSavingId(item.id);
    try {
      const res = await fetch(`/api/join/${token}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: item.id,
          score: item.item_type === 'rating' ? draft.score : null,
          desirability: study.enable_multidim ? draft.desirability : null,
          impact: study.enable_multidim ? draft.impact : null,
          confidence: study.enable_multidim ? draft.confidence : null,
          text_response: draft?.text ?? '',
          text_contra: study.enable_multidim ? draft?.text_contra ?? '' : '',
          selected_options: item.item_type === 'multiple_choice' ? draft.selected_options : [],
        }),
      });
      if (res.ok) {
        setSavedToast(item.id);
        setTimeout(() => setSavedToast(null), 2200);
        await loadPortal();
      }
    } finally {
      setSavingId(null);
    }
  };

  if (error) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">{error}</h2>
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold"
        >
          Volver al Inicio
        </button>
      </div>
    );
  }

  if (!data) {
    return <div className="p-12 text-center text-slate-500">Cargando portal anónimo del experto...</div>;
  }

  const { study, panelist, items } = data;
  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;
  const scaleValues = Array.from({ length: scaleMax }, (_, i) => i + 1);
  const isOpen = study.round_status === 'open';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" /> Salir del Portal Experto
          </button>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Identidad Anónima: {panelist.anonymous_code}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {study.modality === 'realtime' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                <Zap className="w-3 h-3" /> Real-Time Delphi (Sin Rondas · Feedback Instantáneo)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                <Layers className="w-3 h-3" /> Delphi Tradicional · Ronda {study.current_round} de {study.max_rounds}
              </span>
            )}
            {!isOpen && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                <Lock className="w-3 h-3" /> Ventana cerrada (solo lectura)
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900">{study.title}</h1>
          {study.research_question && (
            <p className="text-sm text-slate-700 mt-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <strong>Pregunta central:</strong> {study.research_question}
            </p>
          )}
          <p className="text-xs text-slate-500 mt-2">
            {study.modality === 'realtime'
              ? 'Instrucciones: Emite tu valoración inicial de forma independiente. Al enviar, verás al instante las estadísticas y argumentos anónimos del panel y podrás ajustar tu postura en cualquier momento.'
              : study.current_round === 1
              ? 'Instrucciones (Ronda 1): Responde de manera independiente. Tus respuestas son anónimas para el resto del panel.'
              : `Instrucciones (Ronda ${study.current_round}): Revisa la retroalimentación estadística y los argumentos anónimos de la Ronda ${study.current_round - 1} antes de ratificar o ajustar tu juicio.`}
          </p>

          {/* Progress Bar (Beiderbeck et al., 2021) */}
          {items.length > 0 && (() => {
            const answeredCount = items.filter((i) => i.myCurrent !== null).length;
            const pct = Math.round((answeredCount / items.length) * 100);
            return (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">
                    Progreso de participación: {answeredCount} de {items.length} ítems ({pct}%)
                  </span>
                  {pct >= 50 && pct < 100 && (
                    <span className="text-indigo-700 font-semibold">¡Mitad del cuestionario superada!</span>
                  )}
                  {pct === 100 && (
                    <span className="text-emerald-700 font-semibold">✓ Panel completado</span>
                  )}
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Items */}
      <div className="space-y-5">
        {items.map((item, idx) => {
          const draft = drafts[item.id] ?? {
            score: null,
            desirability: null,
            impact: null,
            confidence: null,
            text: '',
            text_contra: '',
            selected_options: [],
          };
          const fb = item.feedback;
          const isOutlier =
            fb?.stats.median !== null &&
            fb?.stats.median !== undefined &&
            draft.score !== null &&
            (Math.abs(draft.score - fb.stats.median) >= 1.5 ||
              (fb.stats.q1 !== null && fb.stats.q3 !== null && (draft.score < fb.stats.q1 || draft.score > fb.stats.q3)));

          return (
            <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    Ítem {idx + 1} · {item.category}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-1.5">{item.prompt}</h3>
                  {item.description && <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>}
                  {(item.pro_args || item.contra_args) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5 text-xs">
                      {item.pro_args && (
                        <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-950">
                          <span className="font-bold">Argumento a favor: </span>
                          {item.pro_args}
                        </div>
                      )}
                      {item.contra_args && (
                        <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-rose-950">
                          <span className="font-bold">Argumento en contra: </span>
                          {item.contra_args}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {item.myCurrent && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Enviado
                  </span>
                )}
              </div>

              {/* Controlled Feedback Box */}
              {fb && item.item_type === 'rating' && (
                <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-950">
                      {study.modality === 'realtime'
                        ? 'Retroalimentación en Tiempo Real del Panel'
                        : `Retroalimentación Controlada (Ronda ${fb.sourceRound})`}
                    </span>
                    <div className="flex flex-wrap gap-3 text-xs text-indigo-900">
                      <span>
                        <strong>n:</strong> {fb.stats.n}
                      </span>
                      <span>
                        <strong>Mediana:</strong> {fb.stats.median ?? '—'}
                      </span>
                      <span>
                        <strong>IQR:</strong> {fb.stats.iqr ?? '—'}
                      </span>
                      <span>
                        <strong>Acuerdo:</strong> {fb.stats.agreementPct ?? '—'}%
                      </span>
                      {item.myPrevious?.score !== null && item.myPrevious?.score !== undefined && (
                        <span className="px-2 py-0.5 rounded bg-indigo-100 font-semibold">
                          Tu voto R{fb.sourceRound}: {item.myPrevious.score}
                        </span>
                      )}
                    </div>
                  </div>

                  <DistributionChart
                    stats={fb.stats}
                    scaleMax={scaleMax}
                    myScore={item.myCurrent?.score ?? item.myPrevious?.score ?? null}
                  />

                  {fb.peerRationales.length > 0 && (
                    <div className="pt-2 border-t border-indigo-200/60">
                      <div className="text-[11px] font-semibold text-indigo-900 mb-1.5 flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" /> Argumentos anónimos de otros expertos:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                        {fb.peerRationales.map((pr, i) => (
                          <div key={i} className="bg-white/90 rounded-lg p-2 border border-indigo-100 text-xs">
                            <span className="font-bold text-slate-800">{pr.anonymous_code}</span>
                            {pr.score !== null && (
                              <span className="text-indigo-700 font-semibold"> (Nota {pr.score})</span>
                            )}
                            <span className="text-slate-600">: {pr.text_response}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {fb && item.item_type === 'multiple_choice' && fb.choiceStats && (
                <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
                    <span>
                      {study.modality === 'realtime'
                        ? 'Selecciones en Tiempo Real del Panel'
                        : `Retroalimentación Controlada (Ronda ${fb.sourceRound})`}
                    </span>
                    <span>n = {fb.choiceStats.n}</span>
                  </div>
                  <div className="space-y-1.5">
                    {(item.options ?? []).map((opt) => {
                      const pct = fb.choiceStats!.optionPcts[opt] ?? 0;
                      const cnt = fb.choiceStats!.optionCounts[opt] ?? 0;
                      return (
                        <div key={opt} className="space-y-0.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-700">{opt}</span>
                            <span className="font-semibold text-indigo-900">
                              {cnt} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-indigo-100">
                            <div className="h-full bg-indigo-600" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {study.modality === 'realtime' && !fb && (item.item_type === 'rating' || item.item_type === 'multiple_choice') && (
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3 text-xs text-slate-600 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Para prevenir sesgo de anclaje, las estadísticas en vivo del panel se desbloquearán inmediatamente después de enviar tu valoración inicial.
                  </span>
                </div>
              )}

              {/* Input Controls */}
              {item.item_type === 'rating' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-5 sm:grid-cols-5 gap-2" style={{ gridTemplateColumns: `repeat(${scaleMax}, minmax(0, 1fr))` }}>
                    {scaleValues.map((val) => {
                      const selected = draft.score === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={!isOpen}
                          onClick={() =>
                            setDrafts({ ...drafts, [item.id]: { ...draft, score: val } })
                          }
                          className={`py-2.5 px-2 rounded-xl border text-center transition ${
                            selected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs font-bold'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-400'
                          } disabled:opacity-60`}
                        >
                          <div className="text-base font-bold">{val}</div>
                          <div className={`text-[10px] leading-tight mt-0.5 ${selected ? 'text-indigo-100' : 'text-slate-500'}`}>
                            {study.scale_labels[String(val)]?.split('/')[0]?.trim() ?? ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {study.enable_multidim === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      {[
                        { key: 'desirability' as const, label: 'Deseabilidad (1–5)' },
                        { key: 'impact' as const, label: 'Impacto (1–5)' },
                        { key: 'confidence' as const, label: 'Tu Confianza (1–5)' },
                      ].map((dim) => (
                        <div key={dim.key}>
                          <div className="text-[11px] font-semibold text-slate-700 mb-1.5">{dim.label}</div>
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                disabled={!isOpen}
                                onClick={() =>
                                  setDrafts({ ...drafts, [item.id]: { ...draft, [dim.key]: n } })
                                }
                                className={`flex-1 py-1 rounded-md text-xs font-bold border transition ${
                                  draft[dim.key] === n
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {isOutlier && (
                    <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
                      Tu valoración difiere del rango central del grupo (Mediana {fb?.stats.median}). Por favor incluye una breve justificación para enriquecer la retroalimentación del panel.
                    </div>
                  )}

                  <div className={`grid grid-cols-1 ${study.enable_multidim === 1 ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                    <textarea
                      rows={2}
                      disabled={!isOpen}
                      value={draft.text}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [item.id]: { ...draft, text: e.target.value } })
                      }
                      placeholder={
                        study.enable_multidim === 1
                          ? 'Argumento a favor / justificación (anónimo)...'
                          : 'Justificación cualitativa anónima (opcional, recomendada si disientes de la mayoría)...'
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-hidden"
                    />
                    {study.enable_multidim === 1 && (
                      <textarea
                        rows={2}
                        disabled={!isOpen}
                        value={draft.text_contra}
                        onChange={(e) =>
                          setDrafts({ ...drafts, [item.id]: { ...draft, text_contra: e.target.value } })
                        }
                        placeholder="Argumento en contra / riesgo potencial (opcional)..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-hidden"
                      />
                    )}
                  </div>
                </div>
              ) : item.item_type === 'multiple_choice' ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    {(item.options ?? []).map((opt) => {
                      const checked = draft.selected_options.includes(opt);
                      const toggle = () => {
                        if (!isOpen) return;
                        if (item.allow_multiple) {
                          const next = checked
                            ? draft.selected_options.filter((o) => o !== opt)
                            : [...draft.selected_options, opt];
                          setDrafts({ ...drafts, [item.id]: { ...draft, selected_options: next } });
                        } else {
                          setDrafts({ ...drafts, [item.id]: { ...draft, selected_options: [opt] } });
                        }
                      };
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={!isOpen}
                          onClick={toggle}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2.5 transition ${
                            checked
                              ? 'bg-indigo-50 border-indigo-600 text-indigo-950 font-semibold ring-1 ring-indigo-300'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 shrink-0 border flex items-center justify-center ${
                              item.allow_multiple ? 'rounded' : 'rounded-full'
                            } ${
                              checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-400 bg-white'
                            }`}
                          >
                            {checked && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={2}
                    disabled={!isOpen}
                    value={draft.text}
                    onChange={(e) =>
                      setDrafts({ ...drafts, [item.id]: { ...draft, text: e.target.value } })
                    }
                    placeholder="Comentario o justificación sobre tu selección (opcional)..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              ) : (
                <textarea
                  rows={3}
                  disabled={!isOpen}
                  value={draft.text}
                  onChange={(e) =>
                    setDrafts({ ...drafts, [item.id]: { ...draft, text: e.target.value } })
                  }
                  placeholder="Escribe tu aporte exploratorio de forma anónima..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              )}

              {isOpen && (
                <div className="flex items-center justify-end gap-3">
                  {savedToast === item.id && (
                    <span className="text-xs font-semibold text-emerald-700">
                      ✓ Respuesta guardada {study.modality === 'realtime' ? 'y consenso actualizado' : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={
                      savingId === item.id ||
                      (item.item_type === 'rating' && draft.score === null) ||
                      (item.item_type === 'multiple_choice' && draft.selected_options.length === 0) ||
                      (item.item_type === 'open_ended' && !draft.text.trim())
                    }
                    onClick={() => handleSaveItem(item)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-600 transition disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {item.myCurrent ? 'Actualizar Respuesta' : 'Enviar Respuesta'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
