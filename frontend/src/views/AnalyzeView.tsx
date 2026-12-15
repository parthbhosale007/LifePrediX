import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { AnalyzeResponse, PresetDrive } from '../types';

interface AnalyzeViewProps {
  onSelectDrive?: (serial: string) => void;
}

export const AnalyzeView: React.FC<AnalyzeViewProps> = ({ onSelectDrive }) => {
  const [model, setModel] = useState<string>('ST12000NM0008');
  const [capacity, setCapacity] = useState<string>('12 TB');
  const [smart9, setSmart9] = useState<number>(28410);
  const [smart5, setSmart5] = useState<number>(4808);
  const [smart187, setSmart187] = useState<number>(197);
  const [smart188, setSmart188] = useState<number>(0);
  const [smart194, setSmart194] = useState<number>(33);
  const [smart197, setSmart197] = useState<number>(2208);
  const [smart198, setSmart198] = useState<number>(0);
  const [smart199, setSmart199] = useState<number>(0);
  const [activeSerial, setActiveSerial] = useState<string>('ZHZ3DV02');

  const [presets, setPresets] = useState<PresetDrive[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load presets on mount
  useEffect(() => {
    async function loadPresets() {
      const p = await api.getAnalyzePresets();
      if (p && p.length > 0) {
        setPresets(p);
      }
    }
    loadPresets();
    // Run initial evaluation for the default preset
    runAnalysis({
      model: 'ST12000NM0008',
      capacity_bytes: 12000000000000,
      smart_9_raw: 28410,
      smart_5_raw: 4808,
      smart_187_raw: 197,
      smart_188_raw: 0,
      smart_194_raw: 33,
      smart_197_raw: 2208,
      smart_198_raw: 0,
      smart_199_raw: 0,
    });
  }, []);

  const runAnalysis = async (params: {
    model: string;
    capacity_bytes: number;
    smart_9_raw: number;
    smart_5_raw: number;
    smart_187_raw: number;
    smart_188_raw: number;
    smart_194_raw: number;
    smart_197_raw: number;
    smart_198_raw: number;
    smart_199_raw: number;
  }) => {
    setLoading(true);
    setError(null);
    const res = await api.analyze(params);
    if (res) {
      setResult(res);
      setError(null);
    } else {
      setResult(null);
      setError('Backend prediction service offline. Start backend server with ./run.ps1 serve');
    }
    setLoading(false);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    const capacityBytes = parseInt(capacity.replace(/\D/g, ''), 10) * 1000 * 1000 * 1000 * 1000;
    await runAnalysis({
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
  };

  const applyPreset = (preset: PresetDrive) => {
    setModel(preset.model);
    setCapacity(preset.capacity_bytes >= 16000000000000 ? '16 TB' : preset.capacity_bytes >= 14000000000000 ? '14 TB' : '12 TB');
    setSmart9(preset.smart_9_raw);
    setSmart5(preset.smart_5_raw);
    setSmart187(preset.smart_187_raw || 0);
    setSmart188(preset.smart_188_raw || 0);
    setSmart194(preset.smart_194_raw);
    setSmart197(preset.smart_197_raw);
    setSmart198(0);
    setSmart199(0);
    setActiveSerial(preset.serial);

    runAnalysis({
      model: preset.model,
      capacity_bytes: preset.capacity_bytes,
      smart_9_raw: preset.smart_9_raw,
      smart_5_raw: preset.smart_5_raw,
      smart_187_raw: preset.smart_187_raw || 0,
      smart_188_raw: preset.smart_188_raw || 0,
      smart_194_raw: preset.smart_194_raw,
      smart_197_raw: preset.smart_197_raw,
      smart_198_raw: 0,
      smart_199_raw: 0,
    });
  };

  const isCritical = result?.status === 'high';
  const isWarning = result?.status === 'elevated';
  const riskPct = result ? Math.round(result.risk * 100) : 0;

  return (
    <div className="flex flex-col w-full gap-8">
      {/* Page Header */}
      <section className="flex flex-col gap-2">
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
          Predict Hard Drive Health & Remaining Life
        </h1>
        <p className="text-base text-on-surface-variant max-w-4xl">
          Enter current SMART telemetry readings or choose a real drive from the Backblaze data-center fleet.
          The AI model predicts whether the drive is at risk of failure in the next 30 days and explains which sensors indicate damage.
        </p>
      </section>

      {/* 1-Click Real Presets Strip */}
      <section className="flex flex-col gap-3 bg-surface-container-low p-5 border border-outline rounded-[4px]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-on-surface uppercase tracking-wider">
            1-Click Verified Backblaze Presets
          </span>
          <span className="text-xs text-on-surface-variant">Real telemetry samples</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {presets.map((p) => {
            const isSelected = activeSerial === p.serial;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className={`p-3 text-left rounded-[3px] border transition-all flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-surface-bright border-primary shadow-sm'
                    : 'bg-surface-container-lowest border-outline hover:border-on-surface-variant'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-xs text-on-surface">{p.label}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-[2px] ${
                      p.expected_status === 'high'
                        ? 'bg-error-container text-on-error-container'
                        : p.expected_status === 'elevated'
                        ? 'bg-[#ffe4cc] text-[#7d4e1c]'
                        : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {p.expected_status === 'high' ? 'Failing' : p.expected_status === 'elevated' ? 'Aging' : 'Healthy'}
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-variant line-clamp-2 leading-relaxed">
                  {p.description}
                </p>
                <span className="text-[10px] font-mono text-primary font-medium mt-1">
                  Serial: {p.serial} · {p.model}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two Column Layout: Form & Result Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Input Form */}
        <section className="lg:col-span-6 bg-surface-container-lowest border border-outline rounded-[4px] p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-outline pb-3">
            <h2 className="font-headline text-lg font-semibold text-on-surface">SMART Sensor Inputs</h2>
            <span className="text-xs text-on-surface-variant font-mono">Raw attribute values</span>
          </div>

          <form onSubmit={handleEvaluate} className="flex flex-col gap-4">
            {/* Drive Model & Capacity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Drive Model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="h-10 px-3 bg-surface-container-low text-xs text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                >
                  <option value="ST12000NM0008">Seagate Exos X12 (ST12000NM0008)</option>
                  <option value="ST16000NM001G">Seagate Exos X16 (ST16000NM001G)</option>
                  <option value="WUH721816ALE6L4">Western Digital Ultrastar 16TB (WUH721816ALE6L4)</option>
                  <option value="MG08ACA16TE">Toshiba Enterprise 16TB (MG08ACA16TE)</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-on-surface-variant">Capacity</label>
                <select
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="h-10 px-3 bg-surface-container-low text-xs text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                >
                  <option value="12 TB">12 TB</option>
                  <option value="14 TB">14 TB</option>
                  <option value="16 TB">16 TB</option>
                  <option value="18 TB">18 TB</option>
                </select>
              </div>
            </div>

            {/* Critical Damage Sensors */}
            <div className="flex flex-col gap-3 pt-2">
              <span className="text-xs font-semibold text-on-surface border-b border-outline pb-1">
                Hardware Reliability & Sector Damage Sensors
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* SMART 197: Pending Sectors */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Pending Bad Sectors</label>
                    <span className="text-on-surface-variant font-mono">SMART 197</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={smart197}
                    onChange={(e) => setSmart197(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">Unstable sectors awaiting reallocation</span>
                </div>

                {/* SMART 5: Reallocated Sectors */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Reallocated Bad Sectors</label>
                    <span className="text-on-surface-variant font-mono">SMART 5</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={smart5}
                    onChange={(e) => setSmart5(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">Permanent physical bad sectors</span>
                </div>

                {/* SMART 187: Uncorrectable Errors */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Uncorrectable Errors</label>
                    <span className="text-on-surface-variant font-mono">SMART 187</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={smart187}
                    onChange={(e) => setSmart187(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">Read/write errors that failed recovery</span>
                </div>

                {/* SMART 188: Command Timeouts */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Command Timeouts</label>
                    <span className="text-on-surface-variant font-mono">SMART 188</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={smart188}
                    onChange={(e) => setSmart188(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">Aborted drive operations</span>
                </div>

                {/* SMART 9: Power-On Hours */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Runtime in Hours</label>
                    <span className="text-on-surface-variant font-mono">SMART 9</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={smart9}
                    onChange={(e) => setSmart9(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">
                    {smart9 > 0 ? `~${(smart9 / 8760).toFixed(1)} years operational age` : 'Drive age in hours'}
                  </span>
                </div>

                {/* SMART 194: Operating Temperature */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <label className="text-on-surface font-medium">Temperature (°C)</label>
                    <span className="text-on-surface-variant font-mono">SMART 194</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={smart194}
                    onChange={(e) => setSmart194(Number(e.target.value))}
                    className="h-10 px-3 bg-surface-container-low text-xs font-mono text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-on-surface-variant">Normal operating envelope is 25°C–45°C</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-3 w-full h-11 bg-on-surface text-surface text-sm font-semibold rounded-[3px] hover:bg-on-surface/90 transition-colors flex items-center justify-center gap-2"
            >
              {loading ? 'Evaluating Model...' : 'Predict Drive Failure Risk →'}
            </button>
          </form>
        </section>

        {/* Right: Modern Dashboard Prediction Result */}
        <section className="lg:col-span-6 flex flex-col gap-5">
          {error && (
            <div className="p-4 bg-error-container text-on-error-container text-xs rounded-[3px] border border-error">
              <strong className="font-semibold block mb-0.5">Evaluation Error</strong>
              {error}
            </div>
          )}

          {result && (
            <div className="bg-surface-container-lowest border border-outline rounded-[4px] p-6 flex flex-col gap-6">
              {/* Header Status & Risk Gauge */}
              <div className="flex flex-col gap-3 pb-4 border-b border-outline">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Prediction Result</span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] font-semibold text-xs ${
                      isCritical
                        ? 'bg-error-container text-on-error-container border border-error/30'
                        : isWarning
                        ? 'bg-[#ffe4cc] text-[#7d4e1c] border border-warning/30'
                        : 'bg-primary/10 text-primary border border-primary/20'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-[1px] ${
                        isCritical ? 'bg-error' : isWarning ? 'bg-warning' : 'bg-primary'
                      }`}
                    />
                    {isCritical ? 'Critical Failure Danger' : isWarning ? 'Elevated Warning' : 'Normal Healthy Condition'}
                  </span>
                </div>

                <div className="flex items-baseline gap-3 my-1">
                  <span
                    className={`font-headline text-4xl sm:text-5xl font-semibold tracking-tight ${
                      isCritical ? 'text-error' : isWarning ? 'text-warning' : 'text-primary'
                    }`}
                  >
                    {riskPct}%
                  </span>
                  <span className="text-base text-on-surface-variant font-medium">
                    probability of failure within 30 days
                  </span>
                </div>

                {/* Risk Progress Bar */}
                <div className="w-full bg-surface-container-high h-3 rounded-[2px] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isCritical ? 'bg-error' : isWarning ? 'bg-warning' : 'bg-primary'
                    }`}
                    style={{ width: `${Math.max(4, riskPct)}%` }}
                  />
                </div>
              </div>

              {/* Estimated Remaining Life Card */}
              <div className="p-4 bg-surface-container-low border border-outline rounded-[4px] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface uppercase tracking-wider">
                    Estimated Remaining Drive Life
                  </span>
                  <span className="text-xs font-mono text-on-surface-variant">
                    {result.confidence ? `${Math.round(result.confidence * 100)}% confidence` : '95% confidence'}
                  </span>
                </div>
                <div className="font-headline text-2xl font-semibold text-on-surface">
                  {result.survival_window_days
                    ? `${result.survival_window_days[0]} to ${result.survival_window_days[1]} days`
                    : isCritical
                    ? '1 to 14 days remaining'
                    : isWarning
                    ? '30 to 90 days remaining'
                    : '180 to 365+ days (Healthy)'}
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Based on current degradation rate and damage acceleration compared against historical Backblaze drive lifespans.
                </p>
              </div>

              {/* Recommended Action */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-on-surface">Recommended Maintenance Action:</span>
                <p className="text-sm text-on-surface bg-surface-container-low p-3 rounded-[3px] border border-outline leading-relaxed">
                  {result.recommended_action}
                </p>
              </div>

              {/* Primary Signal */}
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Primary AI Diagnosis:</span>
                <p className="text-xs text-on-surface-variant font-mono">
                  {result.main_signal || 'Nominal baseline telemetry'}
                </p>
              </div>

              {/* Feature Attribution (SHAP Sensor Impact) */}
              {result.attributions && result.attributions.length > 0 && (
                <div className="flex flex-col gap-3 pt-2 border-t border-outline">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-on-surface">Sensor Impact Breakdown (SHAP)</span>
                    <span className="text-[11px] text-on-surface-variant">Contribution to risk</span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {result.attributions.map((attr) => {
                      const impactPct = Math.round(Math.abs(attr.impact) * 100);
                      const isPositive = attr.impact > 0;
                      return (
                        <div key={attr.feature} className="flex flex-col gap-1 text-xs">
                          <div className="flex items-baseline justify-between">
                            <span className="text-on-surface font-medium truncate max-w-[280px]">
                              {attr.name}
                            </span>
                            <span className="font-mono text-on-surface-variant">
                              {attr.value !== null ? String(attr.value) : '--'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-surface-container-high h-2 rounded-[1px] overflow-hidden">
                              <div
                                className={`h-full ${isPositive ? 'bg-error' : 'bg-primary'}`}
                                style={{ width: `${Math.min(100, Math.max(5, impactPct))}%` }}
                              />
                            </div>
                            <span className={`font-mono text-[11px] font-semibold ${isPositive ? 'text-error' : 'text-primary'}`}>
                              {isPositive ? '+' : ''}{Math.round(attr.impact * 100)}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Deep Inspection Link */}
              {onSelectDrive && activeSerial && (
                <button
                  type="button"
                  onClick={() => onSelectDrive(activeSerial)}
                  className="mt-2 text-xs font-semibold text-primary hover:underline text-center"
                >
                  View full historical daily telemetry for drive {activeSerial} →
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
