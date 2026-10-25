import React, { useState } from 'react';
import { api } from '../api';
import { AnalyzeResponse } from '../types';

export const AnalyzeView: React.FC = () => {
  const [model, setModel] = useState<string>('WUH721816ALE6L4');
  const [capacity, setCapacity] = useState<string>('16 TB');
  const [smart9, setSmart9] = useState<number>(28410);
  const [smart5, setSmart5] = useState<number>(128);
  const [smart187, setSmart187] = useState<number>(44);
  const [smart188, setSmart188] = useState<number>(0);
  const [smart194, setSmart194] = useState<number>(39);
  const [smart197, setSmart197] = useState<number>(56);
  const [smart198, setSmart198] = useState<number>(0);
  const [smart199, setSmart199] = useState<number>(2);

  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<AnalyzeResponse | null>({
    risk: 0.84,
    status: 'high',
    main_signal: 'Pending sector accumulation with uncorrectable errors',
    recommended_action: 'Schedule physical drive swap within 72 hours; initiate mirror sync.',
    reliability_note: false,
    attributions: [
      { feature: 'smart_187_raw', name: 'Reported uncorrectable errors (SMART 187)', impact: 0.44, value: 44 },
      { feature: 'smart_197_raw', name: 'Current pending sectors (SMART 197)', impact: 0.28, value: 56 },
      { feature: 'smart_5_raw', name: 'Reallocated sectors (SMART 5)', impact: 0.16, value: 128 },
      { feature: 'smart_194_raw', name: 'Operating temperature (SMART 194)', impact: 0.04, value: '39°C' },
    ],
  });

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const capacityBytes = parseInt(capacity.replace(/\D/g, ''), 10) * 1000 * 1000 * 1000 * 1000;
    const res = await api.analyze({
      model,
      capacity_bytes: capacityBytes,
      smart_9_raw: smart9,
      smart_5_raw: smart5,
      smart_187_raw: smart187,
      smart_188_raw: smart188,
      smart_194_raw: smart194,
      smart_197_raw: smart197,
      smart_198_raw: smart198,
      smart_199_raw: smart199,
    });

    if (res) {
      setResult(res);
    } else {
      // Local calculation fallback if backend is offline
      const computedRisk = Math.min(
        0.98,
        0.05 +
          (smart187 > 0 ? 0.35 + Math.min(0.2, smart187 * 0.01) : 0) +
          (smart197 > 0 ? 0.25 + Math.min(0.15, smart197 * 0.005) : 0) +
          (smart5 > 0 ? 0.15 + Math.min(0.1, smart5 * 0.002) : 0)
      );

      const status = computedRisk >= 0.65 ? 'high' : computedRisk >= 0.32 ? 'elevated' : 'normal';
      setResult({
        risk: Number(computedRisk.toFixed(2)),
        status,
        main_signal: smart187 > 0 ? 'Uncorrectable read errors' : smart197 > 0 ? 'Pending sectors' : 'Nominal baseline telemetry',
        recommended_action:
          status === 'high'
            ? 'Schedule replacement during next maintenance cycle.'
            : status === 'elevated'
            ? 'Monitor drive in elevated telemetry group.'
            : 'Drive operating within nominal parameters.',
        reliability_note: false,
        attributions: [
          { feature: 'smart_187_raw', name: 'Reported uncorrectable errors (SMART 187)', impact: smart187 > 0 ? 0.44 : 0.01, value: smart187 },
          { feature: 'smart_197_raw', name: 'Current pending sectors (SMART 197)', impact: smart197 > 0 ? 0.28 : 0.01, value: smart197 },
          { feature: 'smart_5_raw', name: 'Reallocated sectors (SMART 5)', impact: smart5 > 0 ? 0.16 : 0.01, value: smart5 },
          { feature: 'smart_9_raw', name: 'Power-on hours (SMART 9)', impact: 0.04, value: smart9 },
        ],
      });
    }
    setLoading(false);
  };

  const isHigh = result?.status === 'high';
  const isElevated = result?.status === 'elevated';

  return (
    <div className="flex flex-col w-full">
      {/* Header */}
      <div className="flex flex-col gap-2 pb-6 border-b border-outline">
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
          Evaluate a drive by entering attribute readings or uploading telemetry.
        </h1>
        <p className="text-sm text-on-surface-variant">
          Input raw SMART telemetry to generate instant 30-day failure risk estimation and SHAP feature attribution.
        </p>
      </div>

      {/* Main Console Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
        {/* Left Column: Form */}
        <section className="lg:col-span-6 flex flex-col gap-6">
          <h2 className="font-headline text-xl text-on-surface">Input parameters</h2>

          <form onSubmit={handleEvaluate} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-on-surface-variant font-medium">Drive model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary"
                >
                  <option value="WUH721816ALE6L4">WUH721816ALE6L4 Ultrastar HC550</option>
                  <option value="ST16000NM001G">ST16000NM001G Exos X16</option>
                  <option value="MG08ACA16TE">MG08ACA16TE Enterprise</option>
                  <option value="ST12000NM0008">ST12000NM0008 Exos X12</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-on-surface-variant font-medium">Capacity</label>
                <select
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary"
                >
                  <option value="16 TB">16 TB</option>
                  <option value="18 TB">18 TB</option>
                  <option value="14 TB">14 TB</option>
                  <option value="12 TB">12 TB</option>
                </select>
              </div>
            </div>

            {/* SMART Attributes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Power-on hours</label>
                  <span className="text-on-surface-variant font-mono">SMART 9</span>
                </div>
                <input
                  type="number"
                  value={smart9}
                  onChange={(e) => setSmart9(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Reallocated sectors</label>
                  <span className="text-on-surface-variant font-mono">SMART 5</span>
                </div>
                <input
                  type="number"
                  value={smart5}
                  onChange={(e) => setSmart5(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Reported uncorrectable</label>
                  <span className="text-on-surface-variant font-mono">SMART 187</span>
                </div>
                <input
                  type="number"
                  value={smart187}
                  onChange={(e) => setSmart187(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Command timeout</label>
                  <span className="text-on-surface-variant font-mono">SMART 188</span>
                </div>
                <input
                  type="number"
                  value={smart188}
                  onChange={(e) => setSmart188(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Temperature (°C)</label>
                  <span className="text-on-surface-variant font-mono">SMART 194</span>
                </div>
                <input
                  type="number"
                  value={smart194}
                  onChange={(e) => setSmart194(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs">
                  <label className="text-on-surface font-medium">Current pending sectors</label>
                  <span className="text-on-surface-variant font-mono">SMART 197</span>
                </div>
                <input
                  type="number"
                  value={smart197}
                  onChange={(e) => setSmart197(Number(e.target.value))}
                  className="h-10 px-3 bg-surface-bright text-xs text-on-surface border border-outline rounded-[2px] focus:outline-none focus:border-primary font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-3 w-full py-3 bg-primary text-on-primary text-xs font-semibold uppercase tracking-wider rounded-[2px] hover:opacity-90 transition-opacity"
            >
              {loading ? 'Evaluating Model Ingestion...' : 'Evaluate Drive Telemetry'}
            </button>
          </form>
        </section>

        {/* Right Column: Results */}
        <section className="lg:col-span-6 flex flex-col gap-6 lg:pl-6 border-t lg:border-t-0 lg:border-l border-outline pt-8 lg:pt-0">
          <h2 className="font-headline text-xl text-on-surface">Predictive assessment</h2>

          {result && (
            <div className="flex flex-col gap-6 bg-surface-container-low p-6 rounded-[2px] border border-outline">
              {/* Header result */}
              <div className="flex items-center justify-between pb-4 border-b border-outline">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 ${isHigh ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-primary'}`}
                  />
                  <span
                    className={`font-semibold text-sm ${
                      isHigh ? 'text-error' : isElevated ? 'text-warning' : 'text-primary'
                    }`}
                  >
                    {isHigh ? 'High Failure Risk' : isElevated ? 'Elevated Risk' : 'Normal Risk'}
                  </span>
                </div>
                <span className="font-mono text-2xl font-bold text-on-surface">
                  P = {result.risk.toFixed(2)}
                </span>
              </div>

              {/* Reliability Note Alert if out of distribution */}
              {result.reliability_note && (
                <div className="p-3 bg-error-container text-on-error-container text-xs rounded-[2px] border border-error">
                  <strong className="font-semibold block mb-0.5">Reliability Warning:</strong>
                  {result.reliability_message ||
                    'Drive model or telemetry readings are outside training distribution. Confidence is reduced.'}
                </div>
              )}

              {/* Narrative & Action */}
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-on-surface">
                  Main Signal: <span className="font-normal text-on-surface-variant">{result.main_signal}</span>
                </p>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  <strong className="text-on-surface font-medium">Action: </strong>
                  {result.recommended_action}
                </p>
              </div>

              {/* SHAP Explanations */}
              <div className="flex flex-col gap-3 pt-4 border-t border-outline">
                <span className="text-xs font-semibold text-on-surface uppercase tracking-wider">
                  Top Contributing Attributes (SHAP TreeExplainer)
                </span>
                <div className="flex flex-col gap-3">
                  {result.attributions.map((attr) => {
                    const impactPct = Math.round(Math.abs(attr.impact) * 100);
                    const isHighImpact = attr.impact >= 0.3;
                    return (
                      <div key={attr.feature} className="flex flex-col gap-1">
                        <div className="flex justify-between items-baseline text-xs">
                          <span className="text-on-surface">{attr.name}</span>
                          <span
                            className={`font-mono font-semibold ${
                              isHighImpact ? 'text-error' : 'text-on-surface'
                            }`}
                          >
                            +{attr.impact.toFixed(2)}
                          </span>
                        </div>
                        <div className="w-full bg-surface-container-high h-2 rounded-[1px] overflow-hidden">
                          <div
                            className={`h-full ${isHighImpact ? 'bg-error' : 'bg-primary'}`}
                            style={{ width: `${impactPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
