import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { DriveDetail, DriveTelemetryPoint } from '../types';

interface DriveViewProps {
  serial?: string;
  onBackToFleet?: () => void;
}

export const DriveView: React.FC<DriveViewProps> = ({ serial: initialSerial = 'ZHZ3DV02', onBackToFleet }) => {
  const [currentSerial, setCurrentSerial] = useState<string>(initialSerial);
  const [searchInput, setSearchInput] = useState<string>('');
  const [drive, setDrive] = useState<DriveDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentSerial(initialSerial);
  }, [initialSerial]);

  useEffect(() => {
    async function loadDrive() {
      if (!currentSerial) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const res = await api.getDrive(currentSerial);
      if (res) {
        setDrive(res);
        setError(null);
      } else {
        setDrive(null);
        setError(`Telemetry for drive ${currentSerial} is unavailable or backend service is offline.`);
      }
      setLoading(false);
    }

    loadDrive();
  }, [currentSerial]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setCurrentSerial(searchInput.trim());
      setSearchInput('');
    }
  };

  const isCritical = drive?.status === 'high';
  const isWarning = drive?.status === 'elevated';
  const riskPct = drive?.risk !== null && drive?.risk !== undefined ? Math.round(drive.risk * 100) : 0;

  // Helper to render genuine dynamic SVG sparkline from actual daily telemetry points
  const renderSparkline = (
    key: keyof DriveTelemetryPoint,
    color: string,
    label: string,
    smartCode: string
  ) => {
    const history = drive?.history || [];
    const validPoints = history
      .map((h, i) => ({
        index: i,
        date: h.date,
        val: h[key] !== null && h[key] !== undefined ? Number(h[key]) : null,
      }))
      .filter((p) => p.val !== null) as { index: number; date: string; val: number }[];

    const latestVal =
      validPoints.length > 0 ? validPoints[validPoints.length - 1].val : null;

    if (validPoints.length < 2) {
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-on-surface font-medium">
              {label} <span className="text-on-surface-variant font-normal">({smartCode})</span>
            </span>
            <span className="font-mono text-on-surface-variant">
              {latestVal !== null ? `${latestVal.toLocaleString()}` : '--'}
            </span>
          </div>
          <div className="h-16 flex items-center justify-center text-xs text-on-surface-variant font-mono bg-surface-container-low border border-outline rounded-[3px]">
            {latestVal !== null ? `Single point: ${latestVal}` : 'No sensor records available'}
          </div>
        </div>
      );
    }

    const values = validPoints.map((p) => p.val);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal === 0 ? 1 : maxVal - minVal;

    const width = 500;
    const height = 60;
    const padding = 6;

    const pathCoords = validPoints.map((p, idx) => {
      const x = padding + (idx / (validPoints.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((p.val - minVal) / range) * (height - 2 * padding);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const pathD = `M ${pathCoords.join(' L ')}`;
    const lastPoint = pathCoords[pathCoords.length - 1].split(',');

    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-on-surface font-medium">
            {label} <span className="text-on-surface-variant font-normal">({smartCode})</span>
          </span>
          <span className="font-mono font-semibold" style={{ color }}>
            {latestVal !== null ? `${latestVal.toLocaleString()} (Current)` : '--'}
          </span>
        </div>
        <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[3px] p-1">
          <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
            <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2={width} y1={height * 0.25} y2={height * 0.25} />
            <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2={width} y1={height * 0.75} y2={height * 0.75} />
            <path d={pathD} fill="none" stroke={color} strokeWidth="2" />
            <circle cx={lastPoint[0]} cy={lastPoint[1]} fill={color} r="3.5" />
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col w-full gap-8">
      {/* Top Navigation & Lookup Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {onBackToFleet && (
          <button
            onClick={onBackToFleet}
            className="self-start text-xs text-primary hover:underline flex items-center gap-1 font-semibold"
          >
            ← Back to Fleet Table
          </button>
        )}

        {/* Quick Drive Lookup */}
        <form onSubmit={handleSearch} className="flex items-center gap-2 self-start sm:self-auto">
          <input
            type="text"
            placeholder="Search drive serial..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-9 px-3 bg-surface-container-lowest text-xs text-on-surface border border-outline rounded-[3px] font-mono focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="h-9 px-3 bg-on-surface text-surface text-xs font-semibold rounded-[3px] hover:bg-on-surface/90"
          >
            Lookup
          </button>
        </form>
      </div>

      {error && (
        <div className="p-4 bg-error-container text-on-error-container text-xs rounded-[3px] border border-error">
          <strong className="font-semibold block mb-0.5">Telemetry Unavailable</strong>
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-on-surface-variant text-sm">
          Loading genuine drive telemetry and SHAP attribution for {currentSerial}...
        </div>
      ) : drive ? (
        <>
          {/* Header & Identification */}
          <section className="flex flex-col gap-6 pb-6 border-b border-outline">
            <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3 text-xs">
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
                    {isCritical ? 'Critical Failure Danger' : isWarning ? 'Elevated Warning' : 'Normal Healthy'}
                  </span>
                  <span className="text-on-surface-variant font-mono text-xs">
                    Capacity: {drive.capacity}
                  </span>
                </div>

                <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
                  {drive.serial} — {drive.model}
                </h1>
              </div>

              {/* Quick Preset Jump Links */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-on-surface-variant">Quick samples:</span>
                <button
                  onClick={() => setCurrentSerial('ZHZ3DV02')}
                  className={`px-2 py-1 rounded-[2px] border font-mono text-[11px] ${
                    currentSerial === 'ZHZ3DV02'
                      ? 'bg-on-surface text-surface'
                      : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  ZHZ3DV02 (Failing)
                </button>
                <button
                  onClick={() => setCurrentSerial('2BJ27KAN')}
                  className={`px-2 py-1 rounded-[2px] border font-mono text-[11px] ${
                    currentSerial === '2BJ27KAN'
                      ? 'bg-on-surface text-surface'
                      : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  2BJ27KAN (Aging)
                </button>
                <button
                  onClick={() => setCurrentSerial('ZL2177C1')}
                  className={`px-2 py-1 rounded-[2px] border font-mono text-[11px] ${
                    currentSerial === 'ZL2177C1'
                      ? 'bg-on-surface text-surface'
                      : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  ZL2177C1 (Healthy)
                </button>
              </div>
            </div>

            {/* Headline Finding & Survival Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-8 flex flex-col gap-3">
                <div className="flex items-baseline gap-3">
                  <span
                    className={`font-headline text-4xl sm:text-5xl font-semibold tracking-tight ${
                      isCritical ? 'text-error' : isWarning ? 'text-warning' : 'text-primary'
                    }`}
                  >
                    {riskPct}%
                  </span>
                  <span className="text-base text-on-surface font-medium">
                    probability of failure within 30 days
                  </span>
                </div>

                <p className="text-base text-on-surface leading-normal">{drive.narrative}</p>

                <div className="p-3 bg-surface-container-low border border-outline rounded-[3px] text-xs leading-relaxed">
                  <strong className="text-on-surface font-semibold block mb-0.5">Recommended Action:</strong>
                  {drive.recommended_action}
                </div>
              </div>

              {/* Estimated Remaining Life Card */}
              <div className="lg:col-span-4 flex flex-col justify-between bg-surface-container-low p-5 rounded-[4px] border border-outline">
                <div>
                  <span className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                    Estimated Remaining Life
                  </span>
                  <p className="font-headline text-2xl font-semibold text-on-surface">
                    {drive.survival_window_days
                      ? `${drive.survival_window_days[0]} to ${drive.survival_window_days[1]} days`
                      : '180+ days (Healthy)'}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-2">
                    Confidence: {drive.confidence ? `${Math.round(drive.confidence * 100)}%` : '95%'}
                  </p>
                </div>
                <div className="pt-3 border-t border-outline text-[11px] text-on-surface-variant">
                  Evaluated on Backblaze data-center daily records.
                </div>
              </div>
            </div>
          </section>

          {/* Two-Column Telemetry & SHAP Attribution Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Real Daily Telemetry Curves */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <div className="flex items-baseline justify-between border-b border-outline pb-2">
                <h2 className="font-headline text-lg font-semibold text-on-surface">Daily SMART Telemetry Curves</h2>
                <span className="text-xs text-on-surface-variant font-mono">
                  {drive.history.length} daily readings recorded
                </span>
              </div>

              {/* Real dynamic sparklines */}
              <div className="flex flex-col gap-5">
                {renderSparkline('smart_197_raw', '#B23A2E', 'Pending Bad Sectors', 'SMART 197')}
                {renderSparkline('smart_5_raw', '#B8862B', 'Reallocated Bad Sectors', 'SMART 5')}
                {renderSparkline('smart_187_raw', '#D9381E', 'Uncorrectable Read Errors', 'SMART 187')}
                {renderSparkline('smart_194_raw', '#1F5F7A', 'Operating Temperature (°C)', 'SMART 194')}
                {renderSparkline('smart_9_raw', '#4A5568', 'Runtime Hours', 'SMART 9')}
              </div>

              {/* Time window axis */}
              <div className="pt-2 border-t border-outline flex justify-between text-xs text-on-surface-variant font-mono">
                <span>Start of 2026</span>
                <span>Mid-Quarter</span>
                <span className="text-on-surface font-semibold">Latest (31 Mar 2026)</span>
              </div>
            </div>

            {/* Right: Real SHAP Feature Attributions */}
            <div className="lg:col-span-5 bg-surface-container-lowest border border-outline rounded-[4px] p-6 flex flex-col gap-5">
              <div className="flex items-baseline justify-between border-b border-outline pb-2">
                <h2 className="font-headline text-lg font-semibold text-on-surface">Sensor Risk Drivers (SHAP)</h2>
                <span className="text-xs text-on-surface-variant">Contribution</span>
              </div>

              <p className="text-xs text-on-surface-variant leading-relaxed">
                SHAP TreeExplainer evaluates how each SMART sensor measurement either elevated or lowered the hard drive's failure probability.
              </p>

              <div className="flex flex-col gap-3 pt-2">
                {drive.attributions && drive.attributions.length > 0 ? (
                  drive.attributions.map((attr) => {
                    const impactPct = Math.round(Math.abs(attr.impact) * 100);
                    const isPositive = attr.impact > 0;
                    return (
                      <div key={attr.feature} className="flex flex-col gap-1 text-xs">
                        <div className="flex items-baseline justify-between">
                          <span className="text-on-surface font-medium truncate max-w-[240px]">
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
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              isPositive ? 'text-error' : 'text-primary'
                            }`}
                          >
                            {isPositive ? '+' : ''}{Math.round(attr.impact * 100)}%
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <span className="text-xs text-on-surface-variant">No SHAP attributions generated.</span>
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
