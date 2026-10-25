import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { DriftResponse } from '../types';

export const DriftView: React.FC = () => {
  const [drift, setDrift] = useState<DriftResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [periodA, setPeriodA] = useState<string>('Q4 2025');
  const [periodB, setPeriodB] = useState<string>('Q1 2026');

  useEffect(() => {
    async function loadDrift() {
      setLoading(true);
      const res = await api.getDrift(periodA, periodB);
      if (res) {
        setDrift(res);
        setError(null);
      } else {
        setDrift(null);
        setError('Fleet drift analytics unavailable or backend service is offline.');
      }
      setLoading(false);
    }

    loadDrift();
  }, [periodA, periodB]);

  return (
    <div className="flex flex-col w-full">
      {error && (
        <div className="mb-6 p-4 bg-error-container text-on-error-container text-xs rounded-[2px] border border-error">
          <strong className="font-semibold block mb-0.5">Drift Analytics Unavailable</strong>
          {error}
        </div>
      )}

      {/* Top Archival Header */}
      <div className="flex flex-col gap-6 pb-8 border-b border-outline">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-on-surface-variant font-mono">
          <div>Evaluation window: {periodA} vs. {periodB}</div>
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2">
              <span className="inline-block w-4 h-0 border-b border-dashed border-secondary" />
              Baseline: {periodA} (n={drift?.period_a_count?.toLocaleString() ?? '--'})
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block w-4 h-0 border-b-2 border-solid border-primary" />
              Current: {periodB} (n={drift?.period_b_count?.toLocaleString() ?? '--'})
            </span>
          </div>
        </div>

        {/* Headline & Narrative */}
        <div className="grid grid-cols-12 gap-8 items-start">
          <div className="col-span-12 lg:col-span-7">
            <h1 className="font-headline text-3xl sm:text-4xl text-on-surface leading-tight font-normal">
              Population stability metrics show moderate distribution shift in temperature and power-on hours between {periodA} and {periodB}.
            </h1>
          </div>
          <div className="col-span-12 lg:col-span-5">
            <p className="text-sm text-on-surface-variant leading-relaxed">
              The addition of 16TB drives shifted the fleet age distribution downward and introduced a slightly higher operating thermal profile across Enclosure pods. Failure predictors for pending sectors and uncorrectable read errors remain stationary with low drift.
            </p>
          </div>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="w-full py-4 border-b border-outline mb-8 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-on-surface-variant">Features tracked: </span>
            <span className="font-semibold text-on-surface">6 primary variables</span>
          </div>
          <div className="h-4 w-px bg-outline" />
          <div>
            <span className="text-on-surface-variant">Maximum shift: </span>
            <span className="font-semibold text-warning font-mono">
              PSI {drift?.max_psi.toFixed(3) ?? '0.186'} ({drift?.max_psi_feature ?? 'Power-on hours'})
            </span>
          </div>
          <div className="h-4 w-px bg-outline" />
          <div>
            <span className="text-on-surface-variant">Drift status: </span>
            <span className="font-semibold text-on-surface">{drift?.drift_status ?? 'Nominal operational gradient'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="px-3 py-1.5 border border-outline hover:bg-surface-container-high text-on-surface rounded-[2px] transition-colors"
          >
            Export drift matrix
          </button>
          <button
            type="button"
            className="px-3 py-1.5 bg-primary text-on-primary rounded-[2px] transition-opacity hover:opacity-90 font-medium"
          >
            Review retrain schedule
          </button>
        </div>
      </div>

      {/* Population Stability Index (PSI) Matrix Table */}
      <section className="bg-surface-container-lowest border border-outline rounded-[2px] p-6 mb-10">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-headline text-xl text-on-surface">Population Stability Index (PSI) matrix</h2>
          <span className="text-xs text-on-surface-variant font-mono">
            Threshold: PSI &lt; 0.1 (Stable), 0.1–0.25 (Moderate shift), &gt; 0.25 (Significant shift)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-outline bg-surface-container-low text-on-surface-variant font-medium">
                <th className="py-2.5 px-4">Telemetry Feature</th>
                <th className="py-2.5 px-4">Column</th>
                <th className="py-2.5 px-4">PSI Score</th>
                <th className="py-2.5 px-4">Classification</th>
                <th className="py-2.5 px-4">Distribution Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {drift?.features.map((feat) => {
                const isModerate = feat.status === 'moderate';
                const isHigh = feat.status === 'high';

                return (
                  <tr key={feat.feature} className="hover:bg-surface-container-low">
                    <td className="py-3 px-4 font-medium text-on-surface">{feat.name}</td>
                    <td className="py-3 px-4 font-mono text-on-surface-variant">{feat.feature}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-on-surface">
                      {feat.psi.toFixed(3)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-[2px] font-medium text-[11px] ${
                          isHigh
                            ? 'bg-error-container text-on-error-container'
                            : isModerate
                            ? 'bg-[#ffe4cc] text-[#7d4e1c]'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {isHigh ? 'High drift' : isModerate ? 'Moderate shift' : 'Low / Stable'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 h-4 w-40">
                        {feat.distribution.bins.map((bin, idx) => {
                          const valA = feat.distribution.period_a_counts[idx] || 0;
                          const valB = feat.distribution.period_b_counts[idx] || 0;
                          return (
                            <div key={bin} className="flex-1 flex flex-col justify-end h-full gap-0.5">
                              <div
                                className="bg-secondary/40 w-full rounded-[1px]"
                                style={{ height: `${Math.min(100, valA * 2)}%` }}
                                title={`${bin} (${periodA}): ${valA}%`}
                              />
                              <div
                                className="bg-primary w-full rounded-[1px]"
                                style={{ height: `${Math.min(100, valB * 2)}%` }}
                                title={`${bin} (${periodB}): ${valB}%`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

