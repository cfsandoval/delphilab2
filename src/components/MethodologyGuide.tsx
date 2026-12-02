import React from 'react';
import { BookOpen, Layers, Zap, ShieldCheck, AlertTriangle, CheckCircle2, X } from 'lucide-react';

interface Props {
  onClose?: () => void;
}

export const MethodologyGuide: React.FC<Props> = ({ onClose }) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold uppercase tracking-wider mb-1">
            <BookOpen className="w-4 h-4" /> Marco Metodológico de Referencia
          </div>
          <h2 className="text-xl font-bold">Metodología Delphi: Tradicional y Real-Time</h2>
          <p className="text-slate-300 text-sm mt-1">
            Basado en{' '}
            <a
              href="https://research-methodology.net/delphi-method/"
              target="_blank"
              rel="noreferrer"
              className="underline text-indigo-300 hover:text-white"
            >
              research-methodology.net/delphi-method/
            </a>{' '}
            (Marco de Dudovskiy) y{' '}
            <a
              href="https://doi.org/10.1016/j.mex.2021.101401"
              target="_blank"
              rel="noreferrer"
              className="underline text-indigo-300 hover:text-white"
            >
              Beiderbeck et al. (2021), MethodsX 8, 101401
            </a>
            .
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-6 space-y-6 text-sm text-slate-700">
        {/* 4 Core Characteristics */}
        <section>
          <h3 className="text-base font-bold text-slate-900 mb-3">
            1. Cuatro Características Distintivas del Método Delphi
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                title: 'Anonimato',
                desc: 'Los panelistas no conocen la identidad de sus pares. Las ideas se evalúan por su mérito y no por jerarquía, título o presión grupal.',
              },
              {
                title: 'Iteración',
                desc: 'El juicio experto se refina progresivamente mediante múltiples rondas (Tradicional) o revisiones continuas (Real-Time).',
              },
              {
                title: 'Retroalimentación Controlada',
                desc: 'Se devuelven resúmenes estadísticos (mediana, IQR, % acuerdo) y argumentos cualitativos anónimos para informar la reconsideración.',
              },
              {
                title: 'Respuesta Grupal Estructurada',
                desc: 'El resultado final cuantifica convergencia, estabilidad o disenso fundamentado mediante métricas explícitas.',
              },
            ].map((c) => (
              <div key={c.title} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-indigo-900 mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  {c.title}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{c.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Traditional vs Real-Time */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40">
            <div className="flex items-center gap-2 font-bold text-indigo-950 mb-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              Modalidad Tradicional (Por Rondas Secuenciales)
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
              <li>
                <strong>Rondas discretas:</strong> Ronda 1 → Cierre y análisis → Ronda 2 (con feedback) → Ronda 3.
              </li>
              <li>
                <strong>Delphi Clásico:</strong> Ronda 1 inicia con preguntas abiertas exploratorias; el investigador sintetiza temas en ítems estructurados para la Ronda 2+.
              </li>
              <li>
                <strong>Delphi Modificado:</strong> Inicia directamente con una lista estructurada de ítems derivada de literatura o entrevistas piloto.
              </li>
              <li>
                <strong>Ventaja clave:</strong> Control estricto del investigador entre rondas y medición de <em>estabilidad</em> inter-ronda.
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
            <div className="flex items-center gap-2 font-bold text-emerald-950 mb-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              Modalidad Real-Time (Sin Rondas / Tiempo Real)
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
              <li>
                <strong>Entorno continuo ("round-less"):</strong> No hay espera entre rondas; la ventana permanece abierta hasta la fecha de cierre o criterio de parada.
              </li>
              <li>
                <strong>Feedback instantáneo post-voto:</strong> El panelista emite su juicio inicial a ciegas (evitando sesgo de anclaje) y al instante desbloquea las estadísticas en vivo del grupo.
              </li>
              <li>
                <strong>Revisión dinámica:</strong> Puede modificar su puntuación y justificación en cualquier momento al observar nuevos argumentos.
              </li>
              <li>
                <strong>Ventaja clave:</strong> Reduce drásticamente la duración del estudio y la deserción (attrition) de expertos.
              </li>
            </ul>
          </div>
        </section>

        {/* Dudovskiy Design Decision Framework */}
        <section>
          <h3 className="text-base font-bold text-slate-900 mb-2">
            2. Marco de Decisiones de Diseño (Dudovskiy)
          </h3>
          <p className="text-xs text-slate-600 mb-3">
            No existe una receta universal; cada estudio debe justificar explícitamente estas decisiones en su diseño:
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold">
                <tr>
                  <th className="px-3 py-2.5">Decisión Metodológica</th>
                  <th className="px-3 py-2.5">Qué debe definir el investigador</th>
                  <th className="px-3 py-2.5">Implementación en DelphiLab</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-3 py-2 font-medium text-slate-900">Selección de Expertos</td>
                  <td className="px-3 py-2">Criterios explícitos de pericia (años, publicaciones, rol) y heterogeneidad del panel (10–30+ típico).</td>
                  <td className="px-3 py-2">Campo de criterios de selección y perfil individual por panelista (oculto a pares).</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium text-slate-900">Definición de Consenso</td>
                  <td className="px-3 py-2">Umbral a priori (ej. ≥75% en categorías 4–5 de Likert y/o Rango Intercuartílico IQR ≤ 1.0).</td>
                  <td className="px-3 py-2">Regla configurable (% Acuerdo, IQR o Combinada) calculada automáticamente por ítem.</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium text-slate-900">Regla de Parada</td>
                  <td className="px-3 py-2">Cuándo detener el estudio: consenso alcanzado, estabilidad de respuestas o máximo de rondas/fecha.</td>
                  <td className="px-3 py-2">Métrica de estabilidad inter-ronda, conteo de revisiones y cierre controlado.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Beiderbeck et al. (2021) 3-Phase & Dissent Framework */}
        <section className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">
            3. Avances Metodológicos en 3 Fases (Beiderbeck et al., 2021)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900 text-xs uppercase mb-1">Fase 1: Preparación</div>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                <li>Estructurar tesis mediante marcos teóricos (ej. <strong>REEST</strong>: Regulatorio, Económico, Social, Tecnológico).</li>
                <li>Evaluación multidimensional: Probabilidad/Relevancia, <strong>Deseabilidad (D)</strong>, <strong>Impacto (I)</strong> y <strong>Confianza (C)</strong>.</li>
                <li>Incluir argumentos iniciales <strong>a favor y en contra</strong> para mitigar sesgos de encuadre y anclaje.</li>
              </ul>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900 text-xs uppercase mb-1">Fase 2: Conducción</div>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                <li>Composición del panel según 5 criterios: tamaño, nivel de pericia, <strong>heterogeneidad de grupos de interés</strong>, interés y acceso.</li>
                <li>Aleatorización de ítems y vista enfocada con barra de progreso (hito 50%) para reducir fatiga.</li>
                <li>Criterios de terminación en cascada (acuerdo/estabilidad + límite temporal).</li>
              </ul>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900 text-xs uppercase mb-1">Fase 3: Análisis de Disenso y Sesgos</div>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                <li><strong>Bipolaridad:</strong> Detección de distribuciones bimodales (dos polos opuestos que impiden consenso).</li>
                <li><strong>Sesgo de Deseabilidad:</strong> Correlación entre Deseabilidad y Probabilidad/Relevancia.</li>
                <li><strong>Outliers y Grupos:</strong> Impacto de atípicos en el IQR y comparación entre subgrupos de interés.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Common Pitfalls */}
        <section className="p-4 rounded-xl bg-amber-50 border border-amber-200">
          <div className="flex items-center gap-2 font-bold text-amber-900 mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Errores Metodológicos Frecuentes a Evitar
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-amber-900/90">
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
              <span>Copiar tamaños de panel o porcentajes de consenso sin justificación para el problema estudiado.</span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
              <span>Confundir Delphi con una encuesta única: sin iteración ni retroalimentación controlada no es Delphi.</span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
              <span>Exponer votos ajenos antes de la respuesta inicial en Real-Time (genera efecto arrastre / bandwagon).</span>
            </div>
            <div className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
              <span>Ignorar el disenso fundamentado: las justificaciones de valores atípicos suelen aportar el mayor valor cualitativo.</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
