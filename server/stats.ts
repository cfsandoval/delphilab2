export interface ChoiceStats {
  n: number;
  optionCounts: Record<string, number>;
  optionPcts: Record<string, number>;
  topOption: string | null;
}

export function computeChoiceStats(
  selectedLists: string[][],
  options: string[]
): ChoiceStats {
  const optionCounts: Record<string, number> = {};
  const optionPcts: Record<string, number> = {};
  for (const opt of options) {
    optionCounts[opt] = 0;
    optionPcts[opt] = 0;
  }

  const validResponses = selectedLists.filter((arr) => arr.length > 0);
  const n = validResponses.length;

  for (const arr of validResponses) {
    for (const opt of arr) {
      if (optionCounts[opt] === undefined) {
        optionCounts[opt] = 0;
      }
      optionCounts[opt]++;
    }
  }

  let topOption: string | null = null;
  let maxCount = 0;
  if (n > 0) {
    for (const [opt, cnt] of Object.entries(optionCounts)) {
      optionPcts[opt] = Number(((cnt / n) * 100).toFixed(1));
      if (cnt > maxCount) {
        maxCount = cnt;
        topOption = opt;
      }
    }
  }

  return { n, optionCounts, optionPcts, topOption };
}

export interface StakeholderStat {
  group: string;
  n: number;
  mean: number;
  median: number;
}

export interface ItemStats {
  n: number;
  mean: number | null;
  median: number | null;
  mode: number | null;
  modeFrequencyPct: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  sd: number | null;
  agreementPct: number | null;
  distribution: Record<number, number>;
  consensusReached: boolean;
  stabilityPct: number | null;
  // Beiderbeck et al. (2021) Dissent & Sentiment metrics
  bipolarityDetected: boolean;
  bipolarityDetail: string | null;
  outlierCount: number;
  iqrWithoutOutliers: number | null;
  desirabilityMean: number | null;
  impactMean: number | null;
  confidenceMean: number | null;
  desirabilityBiasCorr: number | null;
  stakeholderBreakdown: StakeholderStat[];
}

export interface ResponseSample {
  score: number;
  desirability?: number | null;
  impact?: number | null;
  confidence?: number | null;
  stakeholderGroup?: string;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function pearsonCorr(pairs: Array<[number, number]>): number | null {
  if (pairs.length < 3) return null;
  const n = pairs.length;
  const meanX = pairs.reduce((s, p) => s + p[0], 0) / n;
  const meanY = pairs.reduce((s, p) => s + p[1], 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return Number((num / den).toFixed(2));
}

export function computeItemStats(
  samples: ResponseSample[],
  scaleMax: number,
  consensusThresholdPct: number,
  consensusMaxIqr: number,
  ruleType: string,
  pairedPrevScores?: Array<{ prev: number; curr: number }>
): ItemStats {
  const distribution: Record<number, number> = {};
  for (let i = 1; i <= scaleMax; i++) {
    distribution[i] = 0;
  }

  if (samples.length === 0) {
    return {
      n: 0,
      mean: null,
      median: null,
      mode: null,
      modeFrequencyPct: null,
      q1: null,
      q3: null,
      iqr: null,
      sd: null,
      agreementPct: null,
      distribution,
      consensusReached: false,
      stabilityPct: null,
      bipolarityDetected: false,
      bipolarityDetail: null,
      outlierCount: 0,
      iqrWithoutOutliers: null,
      desirabilityMean: null,
      impactMean: null,
      confidenceMean: null,
      desirabilityBiasCorr: null,
      stakeholderBreakdown: [],
    };
  }

  const scores = samples.map((s) => s.score);
  const sorted = [...scores].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = Number((sum / n).toFixed(2));
  const median = Number(quantile(sorted, 0.5).toFixed(2));
  const q1 = Number(quantile(sorted, 0.25).toFixed(2));
  const q3 = Number(quantile(sorted, 0.75).toFixed(2));
  const iqr = Number((q3 - q1).toFixed(2));

  const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
  const sd = Number(Math.sqrt(variance).toFixed(2));

  for (const s of sorted) {
    const rounded = Math.round(s);
    if (distribution[rounded] !== undefined) {
      distribution[rounded]++;
    }
  }

  let mode: number | null = null;
  let maxFreq = 0;
  for (const [valStr, cnt] of Object.entries(distribution)) {
    if (cnt > maxFreq) {
      maxFreq = cnt;
      mode = Number(valStr);
    }
  }
  const modeFrequencyPct = n > 0 ? Number(((maxFreq / n) * 100).toFixed(1)) : null;

  const top2Cutoff = scaleMax - 1;
  const top2Count = sorted.filter((s) => s >= top2Cutoff).length;
  const agreementPct = Number(((top2Count / n) * 100).toFixed(1));

  let consensusReached = false;
  if (n >= 2) {
    if (ruleType === 'percentage_top2') {
      consensusReached = agreementPct >= consensusThresholdPct;
    } else if (ruleType === 'iqr') {
      consensusReached = iqr <= consensusMaxIqr;
    } else {
      consensusReached = agreementPct >= consensusThresholdPct && iqr <= consensusMaxIqr;
    }
  }

  let stabilityPct: number | null = null;
  if (pairedPrevScores && pairedPrevScores.length > 0) {
    const stableCount = pairedPrevScores.filter((p) => Math.abs(p.curr - p.prev) <= 0.5).length;
    stabilityPct = Number(((stableCount / pairedPrevScores.length) * 100).toFixed(1));
  }

  // Bipolarity analysis (Beiderbeck et al., 2021)
  const lowPole = sorted.filter((s) => s <= 2).length;
  const highPole = sorted.filter((s) => s >= top2Cutoff).length;
  const midPole = n - lowPole - highPole;
  let bipolarityDetected = false;
  let bipolarityDetail: string | null = null;
  if (n >= 4 && lowPole / n >= 0.25 && highPole / n >= 0.25 && midPole / n <= 0.35) {
    bipolarityDetected = true;
    bipolarityDetail = `Distribución bimodal: ${Math.round((lowPole / n) * 100)}% en polo bajo (1–2) vs. ${Math.round((highPole / n) * 100)}% en polo alto (${top2Cutoff}–${scaleMax}).`;
  }

  // Outlier analysis (1.5 * IQR)
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const nonOutliers = sorted.filter((s) => s >= lowerFence && s <= upperFence);
  const outlierCount = n - nonOutliers.length;
  let iqrWithoutOutliers: number | null = null;
  if (outlierCount > 0 && nonOutliers.length >= 2) {
    const nq1 = quantile(nonOutliers, 0.25);
    const nq3 = quantile(nonOutliers, 0.75);
    iqrWithoutOutliers = Number((nq3 - nq1).toFixed(2));
  }

  const desVals = samples.map((s) => s.desirability).filter((v): v is number => v !== null && v !== undefined);
  const impVals = samples.map((s) => s.impact).filter((v): v is number => v !== null && v !== undefined);
  const confVals = samples.map((s) => s.confidence).filter((v): v is number => v !== null && v !== undefined);

  const desirabilityMean = desVals.length > 0 ? Number((desVals.reduce((a, b) => a + b, 0) / desVals.length).toFixed(2)) : null;
  const impactMean = impVals.length > 0 ? Number((impVals.reduce((a, b) => a + b, 0) / impVals.length).toFixed(2)) : null;
  const confidenceMean = confVals.length > 0 ? Number((confVals.reduce((a, b) => a + b, 0) / confVals.length).toFixed(2)) : null;

  const desPairs: Array<[number, number]> = samples
    .filter((s) => s.desirability !== null && s.desirability !== undefined)
    .map((s) => [s.score, s.desirability as number]);
  const desirabilityBiasCorr = pearsonCorr(desPairs);

  const groupMap = new Map<string, number[]>();
  for (const s of samples) {
    const g = s.stakeholderGroup || 'General';
    if (!groupMap.has(g)) groupMap.set(g, []);
    groupMap.get(g)!.push(s.score);
  }
  const stakeholderBreakdown: StakeholderStat[] = [];
  if (groupMap.size > 1) {
    for (const [group, vals] of groupMap.entries()) {
      const gs = [...vals].sort((a, b) => a - b);
      stakeholderBreakdown.push({
        group,
        n: gs.length,
        mean: Number((gs.reduce((a, b) => a + b, 0) / gs.length).toFixed(2)),
        median: Number(quantile(gs, 0.5).toFixed(2)),
      });
    }
  }

  return {
    n,
    mean,
    median,
    mode,
    modeFrequencyPct,
    q1,
    q3,
    iqr,
    sd,
    agreementPct,
    distribution,
    consensusReached,
    stabilityPct,
    bipolarityDetected,
    bipolarityDetail,
    outlierCount,
    iqrWithoutOutliers,
    desirabilityMean,
    impactMean,
    confidenceMean,
    desirabilityBiasCorr,
    stakeholderBreakdown,
  };
}
