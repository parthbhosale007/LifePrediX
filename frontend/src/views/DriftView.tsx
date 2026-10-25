import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { DriftResponse } from '../types';

export const DriftView: React.FC = () => {
  const [drift, setDrift] = useState<DriftResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [periodA, setPeriodA] = useState<string>('Q4 2025');
  const [periodB, setPeriodB] = useState<string>('Q1 2026');

  useEffect(() => {
    async function loadDrift() {
      setLoading(true);
      const res = await api.getDrift(periodA, periodB);
      if (res) {
        setDrift(res);
      } else {
        // Fallback default structure from Stitch design
        setDrift({
          period_a: 'Q4 2025',
          period_b: 'Q1 2026',
          period_a_count: 48120,
          period_b_count: 56320,
          max_psi: 0.186,
          max_psi_feature: 'Power-on hours',
          drift_status: 'Nominal operational gradient',
          features: [
            {
              name: 'Power-on hours',
              feature: 'smart_9_raw',
              psi: 0.186,
              status: 'moderate',
              distribution: {
                bins: ['0–5k', '5k–10k', '10k–20k', '20k–30k', '30k+'],
                period_a_counts: [12, 18, 32, 28, 10],
                period_b_counts: [22, 24, 26, 20, 8],
              },
            },
            {
              name: 'Operating temperature',
              feature: 'smart_194_raw',
              psi: 0.082,
              status: 'low',
              distribution: {
                bins: ['<30°C', '30–35°C', '35–40°C', '40–45°C', '>45°C'],
                period_a_counts: [8, 42, 38, 10, 2],
                period_b_counts: [5, 38, 44, 11, 2],
              },
            },
            {
              name: 'Current pending sectors',
              feature: 'smart_197_raw',
              psi: 0.014,
              status: 'low',
              distribution: {
                bins: ['0', '1–10', '11–50', '51–100', '100+'],
                period_a_counts: [98.2, 1.1, 0.4, 0.2, 0.1],
                period_b_counts: [98.1, 1.2, 0.4, 0.2, 0.1],
              },
            },
            {
              name: 'Reported uncorrectable errors',
              feature: 'smart_187_raw',
              psi: 0.019,
              status: 'low',
              distribution: {
                bins: ['0', '1–5', '6–20', '21–50', '50+'],
                period_a_counts: [98.6, 0.8, 0.3, 0.2, 0.1],
                period_b_counts: [98.4, 0.9, 0.4, 0.2, 0.1],
              },
            },
            {
              name: 'Reallocated sectors',
              feature: 'smart_5_raw',
              psi: 0.022,
              status: 'low',
              distribution: {
                bins: ['0', '1–10', '11–50', '51–100', '100+'],
                period_a_counts: [97.8, 1.3, 0.5, 0.3, 0.1],
                period_b_counts: [97.5, 1.5, 0.6, 0.3, 0.1],
              },
            },
            {
              name: 'Command timeout',
              feature: 'smart_188_raw',
              psi: 0.009,
              status: 'low',
              distribution: {
                bins: ['0', '1–5', '6–20', '20+'],
                period_a_counts: [99.1, 0.5, 0.3, 0.1],
                period_b_counts: [99.0, 0.6, 0.3, 0.1],
              },
            },
          ],
        });
      }
      setLoading(false);
    }

    loadDrift();
  }, [periodA, periodB]);

  return (
    <div className="flex flex-col w-full">
      {/* Top Archival Header */}
      <div className="flex flex-col gap-6 pb-8 border-b border-outline">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-on-surface-variant font-mono">
          <div>Evaluation window: {periodA} vs. {periodB}</div>
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-2">
              <span className="inline-block w-4 h-0 border-b border-dashed border-secondary" />
              Baseline: {periodA} (n={drift?.period_a_count.toLocaleString() ?? '48,120'})
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block w-4 h-0 border-b-2 border-solid border-primary" />
              Current: {periodB} (n={drift?.period_b_count.toLocaleString() ?? '56,320'})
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

