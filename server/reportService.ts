// reportService.ts - Generación de informes Word (.docx) para estudios Delphi
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  ShadingType,
  PageOrientation,
  PageSize,
} from 'docx';
import type { StudyDetail, ItemStats } from '../../src/types';

interface StatsSummary {
  n: number;
  mean: number | null;
  median: number | null;
  mode: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  sd: number | null;
  agreementPct: number | null;
  consensusReached: boolean;
  stabilityPct: number | null;
  bipolarityDetected: boolean;
  bipolarityDetail: string | null;
  outlierCount: number;
  iqrWithoutOutliers: number | null;
  desirabilityMean: number | null;
  impactMean: number | null;
  confidenceMean: number | null;
  desirabilityBiasCorr: number | null;
  stakeholderBreakdown: Array<{ group: string; n: number; mean: number; median: number }>;
}

function fmtNum(v: number | null, decimals = 2): string {
  if (v === null || v === undefined) return '—';
  return v.toFixed(decimals);
}

function fmtPct(v: number | null): string {
  if (v === null || v === undefined) return '—';
  return `${v}%`;
}

function fmtBool(v: boolean): string {
  return v ? 'SÍ' : 'NO';
}

function interpretConsensus(stats: ItemStats, thresholdPct: number, maxIqr: number): string {
  const parts: string[] = [];
  if (stats.consensusReached) {
    parts.push('Se alcanzó consenso según la regla configurada.');
  } else {
    parts.push('No se ha alcanzado consenso aún.');
  }
  if (stats.agreementPct !== null) {
    if (stats.agreementPct >= thresholdPct) {
      parts.push(`El porcentaje de acuerdo (${stats.agreementPct}%) cumple o supera el umbral del ${thresholdPct}%.`);
    } else {
      parts.push(`El porcentaje de acuerdo (${stats.agreementPct}%) está por debajo del umbral del ${thresholdPct}%.`);
    }
  }
  if (stats.iqr !== null) {
    if (stats.iqr <= maxIqr) {
      parts.push(`El IQR (${fmtNum(stats.iqr)}) está dentro del límite máximo de ${maxIqr}.`);
    } else {
      parts.push(`El IQR (${fmtNum(stats.iqr)}) excede el límite máximo de ${maxIqr}, lo que indica dispersión en las respuestas.`);
    }
  }
  if (stats.bipolarityDetected) {
    parts.push(`⚠️ Bipolaridad detectada: ${stats.bipolarityDetail}. Esto sugiere dos polos de opinión opuestos que dificultan el consenso.`);
  }
  if (stats.outlierCount > 0) {
    parts.push(`Se detectaron ${stats.outlierCount} valor(es) atípico(es) (1.5×IQR). Los atípicos pueden distorsionar la mediana y el IQR.`);
  }
  if (stats.desirabilityBiasCorr !== null) {
    const corr = stats.desirabilityBiasCorr;
    const direction = corr > 0 ? 'positiva' : corr < 0 ? 'negativa' : 'nula';
    parts.push(`Correlación de sesgo de deseabilidad: ${corr.toFixed(2)} (${direction}). Esto indica que la deseabilidad puede estar influyendo en las puntuaciones de relevancia.`);
  }
  if (stats.stabilityPct !== null) {
    if (stats.stabilityPct >= 80) {
      parts.push(`Estabilidad inter-ronda alta (${stats.stabilityPct}%): los expertos mantienen sus juicios entre rondas.`);
    } else {
      parts.push(`Estabilidad inter-ronda moderada/baja (${stats.stabilityPct}%): los expertos están ajustando sus posiciones.`);
    }
  }
  if (stats.stakeholderBreakdown.length > 1) {
    parts.push('Se observan diferencias entre grupos de interés (stakeholders):');
    for (const sg of stats.stakeholderBreakdown) {
export async function generateWordReport(study: StudyDetail): Promise<Buffer> {
  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;
  const scaleLabels = study.scale_labels ?? {};

  const doc = new Document({
    orientation: PageOrientation.PORTRAIT,
    pageSize: PageSize.A4,
    margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
    styles: {
      default: {
        font: 'Calibri',
        size: 24,
        color: '1F2937',
      },
    },
    sections: [
      {
        children: [
          new Paragraph({
            text: '',
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: 'INFORME DEL ESTUDIO DELPHI',
                bold: true,
                size: 48,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: 'Plataforma DelphiLab — Metodología Tradicional y Real-Time',
                italics: true,
                size: 28,
                color: '4B5563',
              }),
            ],
          }),
          new Paragraph({
            text: '',
            spacing: { before: 600, after: 200 },
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: study.title,
                bold: true,
                size: 40,
                color: '111827',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 400 },
            children: [
              new TextRun({
                text: study.description,
                italics: true,
                size: 24,
                color: '374151',
              }),
            ],
          new Paragraph({
            children: [
              new TextRun({
                text: 'Pregunta de Investigación',
                bold: true,
                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: [
              new TextRun({
                text: study.research_question,
                size: 24,
                color: '111827',
              }),
            ],
          }),

          new Paragraph({
            spacing: { before: 400, after: 200 },
            children: [
              new TextRun({
                text: 'Información Generada',
                bold: true,
                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Fecha del informe: ${new Date().toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })}\n`,
                bold: true,
                size: 22,
              }),
              new TextRun({
                text: `Modalidad: ${study.modality === 'realtime' ? 'Real-Time (tiempo real, sin rondas)' : 'Tradicional (rondas secuenciales)'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Variante: ${study.variant === 'classical' ? 'Clásica (Ronda 1 abierta → estructurada)' : 'Modificada (ítems estructurados desde inicio)'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Escala: ${study.scale_type === 'likert7' ? 'Likert 1–7' : 'Likert 1–5'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Ronda actual: ${study.current_round} de ${study.max_rounds}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Estado de la ronda: ${study.round_status === 'open' ? 'Abierta' : study.round_status === 'closed' ? 'Cerrada' : 'Completada'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Regla de consenso: ${study.consensus_rule_type === 'combined' ? 'Combinada (% Acuerdo + IQR)' : study.consensus_rule_type === 'percentage_top2' ? '% Acuerdo (Top-2)' : 'IQR únicamente'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Umbral de acuerdo: ≥${study.consensus_threshold_pct}% · IQR máximo: ${study.consensus_max_iqr}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Tamaño objetivo del panel: ${study.target_panel_size} expertos\n`,
                size: 22,
              }),
              new TextRun({
                text: `Regla de parada: ${study.stopping_rule}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Marco teórico/estructural: ${study.framework_name || 'No especificado'}`,
                size: 22,
              }),
            ],
          new Paragraph({
            text: '',
            spacing: { before: 400, after: 200 },
            pageBreakBefore: true,
            children: [
              new TextRun({
                text: 'Panel de Expertos',
                bold: true,
                size: 32,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Total de panelistas invitados: ${study.panelists.length}\nLos nombres de los expertos se mantienen anónimos para el resto del panel. Cada uno tiene un código anónimo (EXP-XX) y un token de acceso único.`,
                size: 22,
                color: '111827',
              }),
            ],
          }),

          new Table({
            width: {
              size: 100,
              type: WidthType.PERCENTAGE,
            },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              left: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              right: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
              insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    children: [new TextRun({ text: 'Código Anónimo', bold: true, size: 20, color: 'FFFFFF' })],
                    shading: { fill: '1E3A8A' },
                    width: { size: 2000, type: WidthType.DXA },
                  }),
                  new TableCell({
                    children: [new TextRun({ text: 'Grupo de Interés', bold: true, size: 20, color: 'FFFFFF' })],
                    shading: { fill: '1E3A8A' },
                    width: { size: 3000, type: WidthType.DXA },
                  }),
                  new TableCell({
                    children: [new TextRun({ text: 'Perfil / Años de Exp.', bold: true, size: 20, color: 'FFFFFF' })],
                    shading: { fill: '1E3A8A' },
                    width: { size: 5000, type: WidthType.DXA },
                  }),
                ],
              }),
              ...study.panelists.map((p) => {
                const years = p.years_experience ?? 0;
                return new TableRow({
                  children: [
                    new TableCell({ children: [new TextRun({ text: p.anonymous_code, size: 20 })], width: { size: 2000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: p.stakeholder_group, size: 20 })], width: { size: 3000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: `${p.expertise_profile || 'Sin especificar'} (${years} años)`, size: 20 })], width: { size: 5000, type: WidthType.DXA } }),
                  ],
                });
              }),
            ],
          new Paragraph({
            text: '',
            spacing: { before: 400, after: 200 },
            pageBreakBefore: true,
            children: [
              new TextRun({
                text: 'Diseño Metodológico y Ítems Evaluados',
                bold: true,
                size: 32,
                color: '1E3A8A',
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Criterios de selección de expertos: ${study.expert_criteria}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Regla de parada: ${study.stopping_rule}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Evaluación multidimensional (Deseabilidad, Impacto, Confianza): ${study.enable_multidim === 1 ? 'Habilitada' : 'Deshabilitada'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Aleatorización de ítems: ${study.randomize_items === 1 ? 'Habilitada' : 'Deshabilitada'}\n`,
                size: 22,
              }),
              new TextRun({
                text: `Framework teórico: ${study.framework_name || 'No especificado'}`,
                size: 22,
              }),
            ],
          }),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              left: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              right: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
              insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new TextRun({ text: '#', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 800, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Categoría', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 2200, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Pregunta / Ítem', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 5000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Tipo', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 1800, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Ronda', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 1000, type: WidthType.DXA } }),
                ],
              }),
              ...study.items.map((item, idx) => {
                const typeLabel =
                  item.item_type === 'rating'
                    ? 'Escala Likert'
                    : item.item_type === 'multiple_choice'
                      ? 'Selección Múltiple'
                      : 'Respuesta Abierta';
                return new TableRow({
                  children: [
                    new TableCell({ children: [new TextRun({ text: String(idx + 1), size: 18 })], width: { size: 800, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: item.category, size: 18 })], width: { size: 2200, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: item.prompt, size: 18 })], width: { size: 5000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: typeLabel, size: 18 })], width: { size: 1800, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: String(item.round_introduced), size: 18 })], width: { size: 1000, type: WidthType.DXA } }),
                  ],
                });
              }),
            ],
          new Paragraph({
            text: '',
            spacing: { before: 600, after: 400 },
            pageBreakBefore: true,
            children: [
              new TextRun({
                text: 'Resultados Estadísticos y Análisis de Consenso por Ítem',
                bold: true,
                size: 32,
                color: '1E3A8A',
              }),
            ],
          }),

          ...study.items.flatMap((item) => {
            const maxRound = study.modality === 'realtime' ? 1 : study.current_round;
            const roundsToShow = study.modality === 'traditional'
              ? Array.from({ length: maxRound }, (_, i) => i + 1)
              : [1];

            return roundsToShow.flatMap((r) => {
              const rData = item.roundsData[r];
              if (!rData) return [];

              const s = rData.stats as StatsSummary;
              const isRating = item.item_type === 'rating';

              const blocks: Array<ReturnType<typeof new Paragraph>> = [];

              blocks.push(
                new Paragraph({
                  spacing: { before: 300, after: 100 },
                  children: [
                    new TextRun({
                      text: `Ítem ${study.items.indexOf(item) + 1} — ${item.category}`,
                      bold: true,
                      size: 26,
                      color: '1E3A8A',
                    }),
                  ],
                })
              );

              blocks.push(
                new Paragraph({
                  spacing: { after: 100 },
                  children: [new TextRun({ text: item.prompt, bold: true, size: 22, color: '111827' })],
                })
              );

              if (item.description) {
              if (isRating) {
                blocks.push(
                  new Table({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    borders: {
                      top: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      bottom: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      left: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      right: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
                      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
                    },
                    rows: [
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Métrica', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Valor', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Interpretación', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Respuestas (n)', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: String(s.n), size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: `Panelistas que respondieron este ítem en la Ronda ${r}.`, size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Mediana', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: fmtNum(s.median), size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Valor central de las respuestas; indica la tendencia típica del panel.', size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Media (DE)', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: `${fmtNum(s.mean)} (${fmtNum(s.sd)})`, size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Promedio de las puntuaciones con su desviación estándar.', size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                    ],
                  })
                );
              }
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Q1 – Q3', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: `${fmtNum(s.q1)} – ${fmtNum(s.q3)}`, size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Rango del 25% al 75% de las respuestas (cuartiles).', size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'IQR (Rango Intercuartílico)', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: fmtNum(s.iqr), size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: `Dispersión del 50% central. Umbral máximo configurado: ${study.consensus_max_iqr}.`, size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: '% Acuerdo Top-2', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: fmtPct(s.agreementPct), size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: `Porcentaje de respuestas en los dos valores más altos (${scaleMax - 1}–${scaleMax}). Umbral: ≥${study.consensus_threshold_pct}%.`, size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                        ],
                      }),
              new TableRow({
                children: [
                  new TableCell({ children: [new TextRun({ text: 'Consenso Alcanzado', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: fmtBool(s.consensusReached), size: 18, bold: s.consensusReached })], width: { size: 4000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Indica si se cumplen los criterios de acuerdo y dispersión.', size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new TextRun({ text: 'Estabilidad', size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: fmtPct(s.stabilityPct), size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Porcentaje de expertos que mantuvieron su puntuación entre rondas (variación ≤ 0.5).', size: 18 })], width: { size: 8000, type: WidthType.DXA } }),
                ],
              }),
            ],
          });
              } else if (item.item_type === 'multiple_choice' && rData.choiceStats) {
                const cs = rData.choiceStats;
                const optionRows = (item.options ?? []).map((opt) => {
                  const cnt = cs.optionCounts[opt] ?? 0;
                  const pct = cs.optionPcts[opt] ?? 0;
                  return new TableRow({
                    children: [
                      new TableCell({ children: [new TextRun({ text: opt, size: 18 })], width: { size: 6000, type: WidthType.DXA } }),
                      new TableCell({ children: [new TextRun({ text: String(cnt), size: 18 })], width: { size: 2000, type: WidthType.DXA } }),
                      new TableCell({ children: [new TextRun({ text: `${pct}%`, size: 18 })], width: { size: 2000, type: WidthType.DXA } }),
                    ],
                  });
                });

                blocks.push(
                  new Table({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    borders: {
                      top: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      bottom: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      left: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      right: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
                      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
                      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
                    },
                    rows: [
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Alternativa', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 6000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: 'Conteo', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 2000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: '%', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 2000, type: WidthType.DXA } }),
                        ],
                      }),
                      ...optionRows,
                      new TableRow({
                        children: [
                          new TableCell({ children: [new TextRun({ text: 'Total respuestas', bold: true, size: 18 })], width: { size: 6000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: String(cs.n), bold: true, size: 18 })], width: { size: 2000, type: WidthType.DXA } }),
                          new TableCell({ children: [new TextRun({ text: '100%', bold: true, size: 18 })], width: { size: 2000, type: WidthType.DXA } }),
                        ],
                      }),
                    ],
                  })
                );
              }

              return blocks;
              blocks.push(
                new Paragraph({
                  spacing: { before: 200, after: 200 },
                  children: [
                    new TextRun({
                      text: 'Interpretación de Resultados: ',
                      bold: true,
                      size: 22,
                      color: '1E3A8A',
                    }),
                    new TextRun({
                      text: interpretConsensus(s, study.consensus_threshold_pct, study.consensus_max_iqr),
                      size: 22,
                      color: '111827',
                    }),
                  ],
                })
              );

              const hasDissent =
                s.bipolarityDetected ||
                s.outlierCount > 0 ||
                s.desirabilityMean !== null ||
                s.confidenceMean !== null;

              if (hasDissent) {
                blocks.push(
                  new Paragraph({
                    spacing: { before: 100, after: 200 },
                    children: [
                      new TextRun({
                        text: 'Análisis de Disenso, Sesgos y Subgrupos (Beiderbeck et al., 2021): ',
                        bold: true,
                        size: 22,
                        color: '1E3A8A',
                      }),
                    ],
                  })
                );

                if (s.bipolarityDetected) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: `• Bipolaridad detectada: ${s.bipolarityDetail}`,
                          size: 22,
                          color: '111827',
                        }),
                      ],
                    })
                  );
                }
                if (s.outlierCount > 0) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: `• Atípicos: ${s.outlierCount} valor(es) fuera del rango 1.5×IQR.`,
                          size: 22,
                          color: '111827',
                        }),
                      ],
                    })
                  );
                }
                if (s.mode !== null) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: `• Moda: ${s.mode} (${s.modeFrequencyPct}% de frecuencia).`,
                          size: 22,
                          color: '111827',
                        }),
                      ],
                    })
                  );
                }
                if (s.desirabilityMean !== null) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: `• Deseabilidad: ${fmtNum(s.desirabilityMean)} · Impacto: ${fmtNum(s.impactMean)} · Confianza: ${fmtNum(s.confidenceMean)}.`,
                          size: 22,
                          color: '111827',
                        }),
                      ],
                    })
                  );
                }
                if (s.desirabilityBiasCorr !== null) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        new TextRun({
                          text: `• Sesgo de deseabilidad (correlación con relevancia): ${s.desirabilityBiasCorr.toFixed(2)}.`,
                          size: 22,
                          color: '111827',
                        }),
                      ],
                    })
                  );
              if (rData.rationales.length > 0) {
                blocks.push(
                  new Paragraph({
                    spacing: { before: 200, after: 100 },
                    children: [
                      new TextRun({
                        text: 'Argumentos Cualitativos Anónimos de los Panelistas:',
                        bold: true,
                        size: 22,
                        color: '1E3A8A',
                      }),
                    ],
                  })
                );

                for (const rat of rData.rationales) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      indent: { left: 400 },
                      children: [
                        new TextRun({
                          text: `${rat.anonymous_code}`,
                          bold: true,
                          size: 20,
                          color: '1E3A8A',
                        }),
                        new TextRun({
                          text: ` (${rat.stakeholder_group}) — Nota: ${rat.score ?? 'N/A'} — Revisión #${rat.revision_count}`,
                          italics: true,
                          size: 20,
                          color: '6B7280',
                        }),
                        new TextRun({
                          text: `\n  "${rat.text_response}"`,
                          size: 20,
                          color: '111827',
                        }),
                      ],
                    })
                  )
                }
              }

              if (item.item_type === 'rating' && (item.pro_args || item.contra_args)) {
                blocks.push(
                  new Paragraph({
                    spacing: { before: 200, after: 100 },
                    children: [new TextRun({ text: 'Argumentos Estructurados del Ítem:', bold: true, size: 22, color: '1E3A8A' })],
                  })
                );
                if (item.pro_args) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 100 },
                      indent: { left: 400 },
                      children: [
                        new TextRun({ text: 'A favor: ', bold: true, size: 20, color: '065F46' }),
                        new TextRun({ text: item.pro_args, size: 20, color: '111827' }),
                      ],
                    })
                  );
                }
                if (item.contra_args) {
                  blocks.push(
                    new Paragraph({
                      spacing: { after: 200 },
                      indent: { left: 400 },
                      children: [
                        new TextRun({ text: 'En contra: ', bold: true, size: 20, color: '991B1B' }),
                        new TextRun({ text: item.contra_args, size: 20, color: '111827' }),
                      ],
                    })
                  );
                }
              }
          new Paragraph({
            text: '',
            spacing: { before: 600, after: 400 },
            pageBreakBefore: true,
            children: [
              new TextRun({
                text: 'Participación y Tasa de Respuesta por Ronda',
                bold: true,
                size: 32,
                color: '1E3A8A',
              }),
            ],
          }),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              left: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              right: { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
              insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new TextRun({ text: 'Ronda', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 2000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Respondieron', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 3000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Total Panel', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 3000, type: WidthType.DXA } }),
                  new TableCell({ children: [new TextRun({ text: 'Tasa de Respuesta', bold: true, size: 18, color: 'FFFFFF' })], shading: { fill: '1E3A8A' }, width: { size: 4000, type: WidthType.DXA } }),
                ],
              }),
              ...Object.entries(study.participationByRound).map(([roundNum, part]) => {
                return new TableRow({
                  children: [
                    new TableCell({ children: [new TextRun({ text: `Ronda ${roundNum}`, size: 18 })], width: { size: 2000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: String(part.responded), size: 18 })], width: { size: 3000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: String(part.total), size: 18 })], width: { size: 3000, type: WidthType.DXA } }),
                    new TableCell({ children: [new TextRun({ text: `${part.ratePct}%`, size: 18 })], width: { size: 4000, type: WidthType.DXA } }),
                  ],
                });
              }),
            ],
          new Paragraph({
            text: '',
            spacing: { before: 600, after: 400 },
            pageBreakBefore: true,
            children: [
              new TextRun({
                text: 'Conclusiones y Recomendaciones Metodológicas',
                bold: true,
                size: 32,
                color: '1E3A8A',
              }),
            ],
          }),

          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Resumen del Estado del Estudio',
                bold: true,
                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),

          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: [
              new TextRun({
                text: `El estudio "${study.title}" se encuentra en la ${study.round_status === 'open' ? 'ronda abierta' : study.round_status === 'closed' ? 'ronda cerrada' : 'fase completada'} (${study.modality === 'realtime' ? 'modo tiempo real' : `ronda ${study.current_round} de ${study.max_rounds}`}). `,
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: `Se contó con un panel de ${study.panelists.length} expertos invitados y se evaluaron ${study.items.length} ítems. `,
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: `La regla de consenso configurada es "${study.consensus_rule_type}" con un umbral de ≥${study.consensus_threshold_pct}% de acuerdo y un IQR máximo de ${study.consensus_max_iqr}.`,
                size: 22,
                color: '111827',
              }),
            ],
          }),

          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Hallazgos Principales',
                bold: true,
                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),

          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: [
              new TextRun({
                text: '• Ítems con consenso: ',
                bold: true,
                size: 22,
                color: '065F46',
              }),
              new TextRun({
                text: `${study.items.filter((i) => i.item_type === 'rating' && i.currentStats?.consensusReached).length} de ${study.items.filter((i) => i.item_type === 'rating').length} ítems de escala han alcanzado consenso según la regla configurada.\n`,
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '• Ítems sin consenso: ',
                bold: true,
                size: 22,
                color: '991B1B',
              }),
              new TextRun({
                text: `${study.items.filter((i) => i.item_type === 'rating' && i.currentStats && !i.currentStats.consensusReached).length} ítem(es) aún no han alcanzado consenso y requieren revisión o una ronda adicional.\n`,
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '• Participación: ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: `${study.participationByRound[study.modality === 'realtime' ? 1 : study.current_round]?.responded ?? 0} de ${study.participationByRound[study.modality === 'realtime' ? 1 : study.current_round]?.total ?? 0} panelistas han respondido (${study.participationByRound[study.modality === 'realtime' ? 1 : study.current_round]?.ratePct ?? 0}%).\n`,
                size: 22,
                color: '111827',
              }),
            ],
          }),

          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Recomendaciones para el Investigador',
                bold: true,
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: 'Recomendaciones para el Investigador',
                bold: true,
                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),

          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: [
              new TextRun({
                text: '1. ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: 'Revisar los ítems sin consenso y considerar una ronda adicional de retroalimentación controlada para los panelistas que mostraron disenso.\n',
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '2. ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: 'Analizar los argumentos cualitativos anónimos, especialmente los de valores atípicos, ya que suelen aportar el mayor valor cualitativo al estudio.\n',
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '3. ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: 'Si se detectó bipolaridad, considerar segmentar el análisis por grupos de interés para entender las diferencias de opinión.\n',
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '4. ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: 'Evaluar el sesgo de deseabilidad: si la correlación es alta, los expertos pueden estar respondiendo lo que consideran socialmente deseable en lugar de su juicio real.\n',
                size: 22,
                color: '111827',
              }),
              new TextRun({
                text: '5. ',
                bold: true,
                size: 22,
                color: '1E3A8A',
              }),
              new TextRun({
                text: 'Documentar la regla de parada utilizada y justificar por qué se considera alcanzado (o no) el consenso en cada ítem.',
                size: 22,
                color: '111827',
              }),
            ],
          }),

          new Paragraph({
            spacing: { before: 600, after: 200 },
            children: [
              new TextRun({
                text: 'Generado por DelphiLab — Plataforma de Estudios Delphi',
                italics: true,
                size: 20,
                color: '6B7280',
              }),
            ],
          }),
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  return buffer;
}

export function getStudyFileName(study: StudyDetail): string {
  const safeTitle = study.title.replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 40);
  const date = new Date().toISOString().slice(0, 10);
  return `Informe_Delphi_${safeTitle}_${date}.docx`;
}

                size: 26,
                color: '1E3A8A',
              }),
            ],
          }),

          }),


              return blocks;
            });
          }),

                }
              }

            });
          }),



                blocks.push(
                  new Paragraph({
                    spacing: { after: 200 },
                    children: [new TextRun({ text: item.description, italics: true, size: 20, color: '4B5563' })],
                  })
                );
              }

          }),

          }),

          }),

          }),

      parts.push(`  • ${sg.group} (n=${sg.n}): Media ${fmtNum(sg.mean)}, Mediana ${fmtNum(sg.median)}.`);
    }
  }
  return parts.join(' ');
}
