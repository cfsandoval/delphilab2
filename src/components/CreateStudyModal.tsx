import React, { useState } from 'react';
import { X, Plus, Trash2, Layers, Zap } from 'lucide-react';
import type { ConsensusRuleType, Modality, ScaleType, Variant } from '../types';

interface Props {
  onClose: () => void;
  onCreated: (studyId: string) => void;
}

export const CreateStudyModal: React.FC<Props> = ({ onClose, onCreated }) => {
  const [title, setTitle] = useState('');
  const [researchQuestion, setResearchQuestion] = useState('');
  const [description, setDescription] = useState('');
  const [modality, setModality] = useState<Modality>('traditional');
  const [variant, setVariant] = useState<Variant>('modified');
  const [expertCriteria, setExpertCriteria] = useState(
    'Mínimo 5 años de experiencia comprobada o publicaciones recientes en el área del estudio.'
  );
  const [targetPanelSize, setTargetPanelSize] = useState(12);
  const [maxRounds, setMaxRounds] = useState(3);
  const [scaleType, setScaleType] = useState<ScaleType>('likert5');
  const [consensusRuleType, setConsensusRuleType] = useState<ConsensusRuleType>('combined');
  const [consensusThresholdPct, setConsensusThresholdPct] = useState(75);
  const [consensusMaxIqr, setConsensusMaxIqr] = useState(1.0);
  const [stoppingRule, setStoppingRule] = useState(
    'Alcanzar ≥75% de acuerdo en categorías superiores con IQR ≤ 1.0, estabilidad ≥80% o completar el máximo de rondas/fecha.'
  );
  const [deadline, setDeadline] = useState('2026-12-31');
  const [enableMultidim, setEnableMultidim] = useState(false);
  const [randomizeItems, setRandomizeItems] = useState(false);
  const [frameworkName, setFrameworkName] = useState('');

  const [items, setItems] = useState<
    Array<{
      item_type: 'rating' | 'open_ended' | 'multiple_choice';
      category: string;
      prompt: string;
      optionsText?: string;
      allow_multiple?: boolean;
    }>
  >([{ item_type: 'rating', category: 'Dimensión 1', prompt: '', optionsText: '', allow_multiple: false }]);
  const [panelists, setPanelists] = useState<Array<{ name: string; email: string; expertise_profile: string; stakeholder_group: string }>>([
    { name: '', email: '', expertise_profile: '', stakeholder_group: 'Academia' },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const handleVariantChange = (v: Variant) => {
    setVariant(v);
    if (v === 'classical' && items.length === 1 && !items[0].prompt) {
      setItems([{ item_type: 'open_ended', category: 'Exploración Ronda 1', prompt: '' }]);
    } else if (v === 'modified' && items.length === 1 && !items[0].prompt) {
      setItems([{ item_type: 'rating', category: 'Dimensión 1', prompt: '' }]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/studies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          research_question: researchQuestion,
          description,
          modality,
          variant,
          expert_criteria: expertCriteria,
          target_panel_size: targetPanelSize,
          max_rounds: modality === 'realtime' ? 1 : maxRounds,
          scale_type: scaleType,
          consensus_rule_type: consensusRuleType,
          consensus_threshold_pct: consensusThresholdPct,
          consensus_max_iqr: consensusMaxIqr,
          stopping_rule: stoppingRule,
          deadline,
          enable_multidim: enableMultidim,
          randomize_items: randomizeItems,
          framework_name: frameworkName,
          items: items
            .filter((i) => i.prompt.trim())
            .map((i) => ({
              ...i,
              options:
                i.item_type === 'multiple_choice'
                  ? (i.optionsText ?? '')
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
            })),
          panelists: panelists.filter((p) => p.name.trim()),
        }),
      });
      const data = await res.json();
      onCreated(data.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Diseñar Nuevo Estudio Delphi</h2>
            <p className="text-xs text-slate-500">Configuración basada en el Marco de Decisiones de Diseño de Dudovskiy</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 text-sm">
          {/* Modalidad */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              1. Modalidad de Ejecución
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setModality('traditional')}
                className={`p-3.5 rounded-xl border text-left transition ${
                  modality === 'traditional'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-200'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Layers className="w-4 h-4 text-indigo-600" /> Delphi Tradicional
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Rondas secuenciales discretas (Ronda 1 → Análisis → Ronda 2...). Control de cierre y feedback entre rondas.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setModality('realtime');
                  setVariant('modified');
                }}
                className={`p-3.5 rounded-xl border text-left transition ${
                  modality === 'realtime'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-200'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Zap className="w-4 h-4 text-emerald-600" /> Real-Time Delphi (Sin Rondas)
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Ventana continua en tiempo real. El experto vota, ve el consenso al instante y puede ajustar su postura.
                </p>
              </button>
            </div>
          </div>

          {/* Información General */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Definición del Problema de Investigación
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título del estudio (ej. Prospectiva de Regulación de IA en Educación Superior)"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-hidden"
            />
            <input
              value={researchQuestion}
              onChange={(e) => setResearchQuestion(e.target.value)}
              placeholder="Pregunta central de investigación"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-hidden"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contexto breve y propósito del estudio para los panelistas..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-hidden"
            />
          </div>

          {/* Diseño Metodológico */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Variante Delphi</label>
              <select
                value={variant}
                onChange={(e) => handleVariantChange(e.target.value as Variant)}
                disabled={modality === 'realtime'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="modified">Modificado (Ítems estructurados desde inicio)</option>
                <option value="classical">Clásico (Ronda 1 exploratoria abierta → Ronda 2)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Escala de Valoración</label>
              <select
                value={scaleType}
                onChange={(e) => setScaleType(e.target.value as ScaleType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="likert5">Escala Likert 1–5</option>
                <option value="likert7">Escala Likert 1–7</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tamaño Objetivo del Panel</label>
              <input
                type="number"
                min={3}
                max={200}
                value={targetPanelSize}
                onChange={(e) => setTargetPanelSize(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            {modality === 'traditional' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Máximo de Rondas</label>
                <input
                  type="number"
                  min={2}
                  max={6}
                  value={maxRounds}
                  onChange={(e) => setMaxRounds(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha Límite de Ventana</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Criterios de Selección de Expertos</label>
              <input
                value={expertCriteria}
                onChange={(e) => setExpertCriteria(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Regla de Consenso</label>
              <select
                value={consensusRuleType}
                onChange={(e) => setConsensusRuleType(e.target.value as ConsensusRuleType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="combined">Combinada (% Acuerdo + IQR)</option>
                <option value="percentage_top2">Solo % Acuerdo (Top-2)</option>
                <option value="iqr">Solo Rango Intercuartílico (IQR)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">% Acuerdo Mín.</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={consensusThresholdPct}
                  onChange={(e) => setConsensusThresholdPct(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IQR Máximo</label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={4}
                  value={consensusMaxIqr}
                  onChange={(e) => setConsensusMaxIqr(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Justificación de Regla de Parada</label>
              <input
                value={stoppingRule}
                onChange={(e) => setStoppingRule(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Marco Teórico / Estructural (Beiderbeck et al., 2021 — opcional)
              </label>
              <input
                value={frameworkName}
                onChange={(e) => setFrameworkName(e.target.value)}
                placeholder="Ej. REEST (Regulatorio, Económico, Social, Tecnológico) o PEST"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableMultidim}
                  onChange={(e) => setEnableMultidim(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Evaluación Multidimensional (Deseabilidad, Impacto y Confianza)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={randomizeItems}
                  onChange={(e) => setRandomizeItems(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Aleatorizar orden de ítems para panelistas
              </label>
            </div>
          </div>

          {/* Ítems Iniciales */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                3. Ítems o Preguntas de Ronda 1
              </label>
              <button
                type="button"
                onClick={() =>
                  setItems([...items, { item_type: 'rating', category: 'General', prompt: '', optionsText: '', allow_multiple: false }])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="w-3.5 h-3.5" /> Añadir ítem
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex gap-2 items-start">
                  <select
                    value={it.item_type}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].item_type = e.target.value as 'rating' | 'open_ended' | 'multiple_choice';
                      setItems(copy);
                    }}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white shrink-0"
                  >
                    <option value="rating">Escala Likert</option>
                    <option value="multiple_choice">Alternativas</option>
                    <option value="open_ended">Abierta (R1)</option>
                  </select>
                  <input
                    value={it.category}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].category = e.target.value;
                      setItems(copy);
                    }}
                    placeholder="Categoría"
                    className="w-32 px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white shrink-0"
                  />
                  <input
                    value={it.prompt}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].prompt = e.target.value;
                      setItems(copy);
                    }}
                    placeholder="Enunciado o pregunta..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {it.item_type === 'multiple_choice' && (
                  <div className="pl-2 space-y-1.5">
                    <textarea
                      rows={3}
                      value={it.optionsText ?? ''}
                      onChange={(e) => {
                        const copy = [...items];
                        copy[idx].optionsText = e.target.value;
                        setItems(copy);
                      }}
                      placeholder="Escribe una alternativa por línea..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(it.allow_multiple)}
                        onChange={(e) => {
                          const copy = [...items];
                          copy[idx].allow_multiple = e.target.checked;
                          setItems(copy);
                        }}
                      />
                      Permitir selección múltiple
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Panelistas Iniciales */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                4. Panelistas Iniciales (Opcional — también puedes invitar después)
              </label>
              <button
                type="button"
                onClick={() =>
                  setPanelists([...panelists, { name: '', email: '', expertise_profile: '', stakeholder_group: 'Industria' }])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="w-3.5 h-3.5" /> Añadir experto
              </button>
            </div>
            {panelists.map((p, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={p.name}
                  onChange={(e) => {
                    const copy = [...panelists];
                    copy[idx].name = e.target.value;
                    setPanelists(copy);
                  }}
                  placeholder="Nombre (oculto a pares)"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  value={p.stakeholder_group}
                  onChange={(e) => {
                    const copy = [...panelists];
                    copy[idx].stakeholder_group = e.target.value;
                    setPanelists(copy);
                  }}
                  placeholder="Grupo (Academia, Industria...)"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  value={p.email}
                  onChange={(e) => {
                    const copy = [...panelists];
                    copy[idx].email = e.target.value;
                    setPanelists(copy);
                  }}
                  placeholder="Correo electrónico"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  value={p.expertise_profile}
                  onChange={(e) => {
                    const copy = [...panelists];
                    copy[idx].expertise_profile = e.target.value;
                    setPanelists(copy);
                  }}
                  placeholder="Perfil / Años de experiencia"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Creando...' : 'Crear Estudio Delphi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
