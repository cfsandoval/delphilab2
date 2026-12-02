import React, { useState } from 'react';
import { X, Eye, CheckSquare, Circle, AlignLeft, Sliders } from 'lucide-react';
import type { StudyDetail } from '../types';

interface Props {
  study: StudyDetail;
  onClose: () => void;
}

export const QuestionnairePreviewModal: React.FC<Props> = ({ study, onClose }) => {
  const [roundFilter, setRoundFilter] = useState<'all' | number>('all');
  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;
  const scaleValues = Array.from({ length: scaleMax }, (_, i) => i + 1);

  const visibleItems =
    roundFilter === 'all'
      ? study.items
      : study.items.filter((i) => i.round_introduced === roundFilter);

  const rounds = Array.from(new Set(study.items.map((i) => i.round_introduced))).sort((a, b) => a - b);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-50 rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider">
              <Eye className="w-4 h-4" /> Vista Previa Completa del Cuestionario
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{study.title}</h2>
          </div>

          <div className="flex items-center gap-2">
            {study.modality === 'traditional' && rounds.length > 1 && (
              <select
                value={roundFilter}
                onChange={(e) =>
                  setRoundFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium bg-white"
              >
                <option value="all">Todas las preguntas ({study.items.length})</option>
                {rounds.map((r) => (
                  <option key={r} value={r}>
                    Introducidas en Ronda {r}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {study.research_question && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 text-sm text-slate-700">
              <strong className="text-slate-900">Pregunta central de investigación:</strong>{' '}
              {study.research_question}
            </div>
          )}

          {visibleItems.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No hay preguntas registradas en esta selección.
            </div>
          ) : (
            visibleItems.map((item, idx) => (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                      P{idx + 1}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {item.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                      {item.item_type === 'rating' && <><Sliders className="w-3 h-3" /> Escala Likert 1–{scaleMax}</>}
                      {item.item_type === 'open_ended' && <><AlignLeft className="w-3 h-3" /> Pregunta Abierta</>}
                      {item.item_type === 'multiple_choice' && (
                        <>
                          {item.allow_multiple ? <CheckSquare className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                          Alternativas ({item.allow_multiple ? 'Selección múltiple' : 'Selección única'})
                        </>
                      )}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">Ronda {item.round_introduced}</span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{item.prompt}</h3>
                  {item.description && <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>}
                </div>

                {(item.pro_args || item.contra_args) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {item.pro_args && (
                      <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-950">
                        <strong>A favor:</strong> {item.pro_args}
                      </div>
                    )}
                    {item.contra_args && (
                      <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-rose-950">
                        <strong>En contra:</strong> {item.contra_args}
                      </div>
                    )}
                  </div>
                )}

                {/* Preview of input control */}
                {item.item_type === 'rating' && (
                  <div className="space-y-2 pt-1">
                    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${scaleMax}, minmax(0, 1fr))` }}>
                      {scaleValues.map((v) => (
                        <div
                          key={v}
                          className="py-2 px-1.5 rounded-xl border border-slate-200 bg-slate-50 text-center"
                        >
                          <div className="text-sm font-bold text-slate-700">{v}</div>
                          <div className="text-[10px] text-slate-500 leading-tight">
                            {study.scale_labels[String(v)]?.split('/')[0]?.trim() ?? ''}
                          </div>
                        </div>
                      ))}
                    </div>
                    {study.enable_multidim === 1 && (
                      <div className="text-[11px] text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg">
                        + Evaluación multidimensional habilitada: Deseabilidad (1–5), Impacto (1–5) y Confianza (1–5)
                      </div>
                    )}
                  </div>
                )}

                {item.item_type === 'open_ended' && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-400">
                    Campo de respuesta abierta cualitativa para el experto...
                  </div>
                )}

                {item.item_type === 'multiple_choice' && (
                  <div className="space-y-1.5 pt-1">
                    {(item.options ?? []).map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
                      >
                        {item.allow_multiple ? (
                          <span className="w-4 h-4 rounded border border-slate-400 bg-white shrink-0" />
                        ) : (
                          <span className="w-4 h-4 rounded-full border border-slate-400 bg-white shrink-0" />
                        )}
                        <span>{opt}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-3 bg-white border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Cerrar Vista Previa
          </button>
        </div>
      </div>
    </div>
  );
};
