import React from 'react';
import type { ItemStats } from '../types';

interface Props {
  stats: ItemStats;
  scaleMax: number;
  myScore?: number | null;
}

export const DistributionChart: React.FC<Props> = ({ stats, scaleMax, myScore }) => {
  const values = Array.from({ length: scaleMax }, (_, i) => i + 1);
  const maxCount = Math.max(1, ...values.map((v) => stats.distribution[v] || 0));

  return (
    <div className="space-y-1.5">
      <div className="flex items-end gap-2 h-20 pt-3">
        {values.map((v) => {
          const count = stats.distribution[v] || 0;
          const heightPct = Math.round((count / maxCount) * 100);
          const isTop2 = v >= scaleMax - 1;
          const isMine = myScore !== null && myScore !== undefined && Math.round(myScore) === v;

          return (
            <div key={v} className="flex-1 flex flex-col items-center justify-end h-full group relative">
              {count > 0 && (
                <span className="text-[11px] font-semibold text-slate-600 mb-0.5">{count}</span>
              )}
              <div
                className={`w-full rounded-t-md transition-all duration-300 ${
                  isMine
                    ? 'bg-indigo-600 ring-2 ring-indigo-300'
                    : isTop2
                    ? 'bg-emerald-500/85'
                    : 'bg-slate-300'
                }`}
                style={{ height: `${Math.max(count > 0 ? 14 : 4, heightPct)}%` }}
                title={`Valor ${v}: ${count} respuesta(s)`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-2 border-t border-slate-200 pt-1">
        {values.map((v) => {
          const isMine = myScore !== null && myScore !== undefined && Math.round(myScore) === v;
          return (
            <div key={v} className="flex-1 text-center">
              <span
                className={`inline-block text-xs font-medium px-1.5 rounded ${
                  isMine ? 'bg-indigo-100 text-indigo-800 font-bold' : 'text-slate-500'
                }`}
              >
                {v}
              </span>
            </div>
          );
        })}
      </div>
      {myScore !== null && myScore !== undefined && (
        <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-0.5">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" /> Tu voto ({myScore})
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/85 inline-block" /> Acuerdo superior ({scaleMax - 1}–{scaleMax})
          </span>
        </div>
      )}
    </div>
  );
};
