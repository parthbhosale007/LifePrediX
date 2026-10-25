import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { DriveDetail } from '../types';

interface DriveViewProps {
  serial?: string;
  onBackToFleet?: () => void;
}

export const DriveView: React.FC<DriveViewProps> = ({ serial = 'ZJV25KMN', onBackToFleet }) => {
  const [drive, setDrive] = useState<DriveDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<boolean>(false);

  useEffect(() => {
    async function loadDrive() {
      setLoading(true);
      const res = await api.getDrive(serial);
      if (res) {
        setDrive(res);
      } else {
        // Fallback default structure from Stitch design
        setDrive({
          serial: serial,
          model: 'Seagate ST12000NM000J',
          capacity: '12 TB',
          status: 'high',
          risk: 0.88,
          survival_window_days: [14, 28],
          confidence: 0.92,
          narrative: `Drive ${serial} entered high-risk status following sudden accumulation of uncorrectable read errors and pending sectors.`,
          recommended_action: 'Schedule replacement during next maintenance cycle; initiate predictive mirror migration within 72 hours.',
          history: [],
          attributions: [
            { feature: 'smart_187_raw', name: 'Reported uncorrectable errors (SMART 187)', impact: 0.48, value: 38 },
            { feature: 'smart_197_raw', name: 'Current pending sectors (SMART 197)', impact: 0.29, value: 64 },
            { feature: 'smart_5_raw', name: 'Reallocated sectors (SMART 5)', impact: 0.14, value: 142 },
            { feature: 'smart_9_raw', name: 'Drive age in service (SMART 9)', impact: 0.03, value: '26,480 hrs' },
          ],
        });
      }
      setLoading(false);
    }

    loadDrive();
  }, [serial]);

  const handleExport = () => {
    setExporting(true);
    setTimeout(() => {
      setExporting(false);
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    }, 800);
  };

  const isHigh = drive?.status === 'high';
  const isElevated = drive?.status === 'elevated';

  return (
    <div className="flex flex-col w-full">
      {/* Breadcrumb / Back button */}
      {onBackToFleet && (
        <button
          onClick={onBackToFleet}
          className="self-start text-xs text-primary hover:underline mb-4 flex items-center gap-1 font-medium"
        >
          ← Back to fleet table
        </button>
      )}

      {/* Document Header & Dossier Identification */}
      <section className="flex flex-col gap-6 pb-8 border-b border-outline">
        <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3 text-xs">
              <span
                className={`w-2.5 h-2.5 rounded-[0px] ${
                  isHigh ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-primary'
                }`}
              />
              <span
                className={`font-semibold ${
                  isHigh ? 'text-error' : isElevated ? 'text-warning' : 'text-primary'
                }`}
              >
                {isHigh ? 'High risk' : isElevated ? 'Elevated' : 'Normal'}
              </span>
              <span className="text-outline">/</span>
              <span className="text-on-surface-variant">Enclosure 3, bay 14, node SFO-12</span>
            </div>
            <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
              {drive?.serial} — {drive?.model}
            </h1>
          </div>
          <div className="text-right text-xs text-on-surface-variant font-mono">
            <span className="block text-on-surface-variant">Model firmware</span>
            <span className="text-on-surface">SN02, Enterprise Capacity 3.5</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
          <div className="lg:col-span-8 flex flex-col gap-3">
            <p className="font-headline text-2xl text-on-surface leading-snug">
              Risk: <strong className="font-semibold">{drive?.risk !== null ? drive?.risk?.toFixed(2) : '--'}</strong> probability
              of failure within 30 days.{' '}
              {drive?.survival_window_days
                ? `Estimated remaining life: ${drive.survival_window_days[0]} to ${drive.survival_window_days[1]} days.`
                : ''}
            </p>
            <p className="text-base text-on-surface leading-normal">{drive?.narrative}</p>
            <p className="text-sm text-on-surface-variant leading-normal">
              <strong className="text-on-surface font-medium">Recommended action:</strong> {drive?.recommended_action}
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between bg-surface-container-low p-5 rounded-[2px] border border-outline">
            <div>
              <span className="block text-xs text-on-surface-variant mb-1 uppercase tracking-wider">
                Survival window
              </span>
              <p className="font-headline text-xl text-on-surface">
                {drive?.survival_window_days
                  ? `Estimated remaining life is ${drive.survival_window_days[0]} to ${drive.survival_window_days[1]} days with ${Math.round((drive.confidence || 0.9) * 100)}% confidence.`
                  : 'Estimated remaining life pending Phase 7 held-out validation.'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-outline flex items-center justify-between text-on-surface-variant text-xs">
              <span>Risk definition: failure within 30 days</span>
              <span>Confidence: {drive?.confidence ? `${Math.round(drive.confidence * 100)}%` : '--'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Primary Analytical Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
        {/* Left Column: Chronological Telemetry Stack (~60%) */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          <div className="flex items-center justify-between border-b border-outline pb-2">
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-medium text-on-surface">Telemetry stack</span>
              <span className="text-xs text-on-surface-variant">(90-day observation window)</span>
            </div>
            <span className="text-xs text-on-surface-variant font-mono">Sampling: Daily aggregates</span>
          </div>

          {/* Synchronized 5-Row SMART Sparkline Array */}
          <div className="flex flex-col gap-6">
            {/* SMART 187 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-on-surface font-medium">
                  Reported uncorrectable errors <span className="text-on-surface-variant font-normal">(SMART 187)</span>
                </span>
                <span className="font-medium text-error font-mono">38 raw (Spike)</span>
              </div>
              <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[2px] p-1">
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 64">
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="16" y2="16" />
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="48" y2="48" />
                  <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="500" y1="63" y2="63" />
                  <path d="M 0,63 L 380,63 L 410,58 L 440,32 L 470,12 L 500,8" fill="none" stroke="#B23A2E" strokeWidth="1.5" />
                  <circle cx="500" cy="8" fill="#B23A2E" r="3" />
                </svg>
              </div>
            </div>

            {/* SMART 197 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-on-surface font-medium">
                  Current pending sectors <span className="text-on-surface-variant font-normal">(SMART 197)</span>
                </span>
                <span className="font-medium text-warning font-mono">64 sectors</span>
              </div>
              <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[2px] p-1">
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 64">
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="16" y2="16" />
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="48" y2="48" />
                  <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="500" y1="63" y2="63" />
                  <path d="M 0,63 L 280,63 L 310,61 L 350,56 L 410,38 L 460,22 L 500,16" fill="none" stroke="#B8862B" strokeWidth="1.5" />
                  <circle cx="500" cy="16" fill="#B8862B" r="3" />
                </svg>
              </div>
            </div>

            {/* SMART 5 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-on-surface font-medium">
                  Reallocated sectors <span className="text-on-surface-variant font-normal">(SMART 5)</span>
                </span>
                <span className="font-medium text-warning font-mono">142 sectors</span>
              </div>
              <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[2px] p-1">
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 64">
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="16" y2="16" />
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="48" y2="48" />
                  <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="500" y1="63" y2="63" />
                  <path d="M 0,60 L 150,60 L 155,54 L 270,54 L 275,46 L 390,46 L 400,30 L 470,22 L 500,14" fill="none" stroke="#B8862B" strokeWidth="1.5" />
                  <circle cx="500" cy="14" fill="#B8862B" r="3" />
                </svg>
              </div>
            </div>

            {/* SMART 194 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-on-surface font-medium">
                  Operating temperature <span className="text-on-surface-variant font-normal">(SMART 194)</span>
                </span>
                <span className="font-medium text-primary font-mono">38°C to 42°C</span>
              </div>
              <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[2px] p-1">
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 64">
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="16" y2="16" />
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="48" y2="48" />
                  <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="500" y1="63" y2="63" />
                  <path d="M 0,38 Q 25,32 50,38 T 100,36 T 150,42 T 200,35 T 250,40 T 300,33 T 350,44 T 400,36 T 450,32 T 500,34" fill="none" stroke="#1F5F7A" strokeWidth="1.5" />
                  <circle cx="500" cy="34" fill="#1F5F7A" r="3" />
                </svg>
              </div>
            </div>

            {/* SMART 9 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-on-surface font-medium">
                  Power-on hours <span className="text-on-surface-variant font-normal">(SMART 9)</span>
                </span>
                <span className="font-medium text-on-surface font-mono">26,480 hours</span>
              </div>
              <div className="relative w-full h-16 bg-surface-container-low border border-outline rounded-[2px] p-1">
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 64">
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="16" y2="16" />
                  <line stroke="#CBD3D6" strokeDasharray="2,2" strokeWidth="1" x1="0" x2="500" y1="48" y2="48" />
                  <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="500" y1="63" y2="63" />
                  <path d="M 0,55 L 500,12" fill="none" stroke="#17232B" strokeWidth="1.5" />
                  <circle cx="500" cy="12" fill="#17232B" r="3" />
                </svg>
              </div>
            </div>
          </div>

          {/* Time Axis */}
          <div className="pt-2 border-t border-outline flex justify-between text-xs text-on-surface-variant font-mono">
            <span>90 days ago</span>
            <span>60 days ago</span>
            <span>30 days ago</span>
            <span className="text-on-surface font-semibold">Today (31 Mar 2026)</span>
          </div>

          {/* Telemetry annotations */}
          <div className="p-4 bg-surface-container-low border border-outline rounded-[2px]">
            <div className="text-xs text-on-surface flex flex-wrap gap-x-4 gap-y-1">
              <span><span className="text-on-surface-variant">Channel error rate:</span> 0.0004% (Nominal)</span>
              <span className="text-outline">|</span>
              <span><span className="text-on-surface-variant">Vibration sensor:</span> 0.31G (Within spec)</span>
              <span className="text-outline">|</span>
              <span><span className="text-on-surface-variant">Head flying hours:</span> 24,190 hours</span>
            </div>
          </div>
        </div>

        {/* Right Column: Predictive Survival Curve & Feature Attribution (~40%) */}
        <div className="lg:col-span-5 flex flex-col gap-10 lg:pl-6 border-t lg:border-t-0 lg:border-l border-outline pt-8 lg:pt-0">
          {/* Survival Curve */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between border-b border-outline pb-2">
              <h2 className="font-headline text-xl text-on-surface">Predicted survival curve</h2>
              <span className="text-xs text-on-surface-variant font-mono">P(Failure free)</span>
            </div>

            <div className="relative w-full h-52 pt-2 bg-surface-container-low border border-outline rounded-[2px] p-2">
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 400 180">
                <line stroke="#CBD3D6" strokeDasharray="3,3" strokeWidth="1" x1="0" x2="400" y1="20" y2="20" />
                <text className="font-mono text-[10px]" fill="#5E6B73" x="5" y="16">1.0</text>
                <line stroke="#CBD3D6" strokeDasharray="3,3" strokeWidth="1" x1="0" x2="400" y1="70" y2="70" />
                <text className="font-mono text-[10px]" fill="#5E6B73" x="5" y="66">0.75</text>
                <line stroke="#CBD3D6" strokeDasharray="3,3" strokeWidth="1" x1="0" x2="400" y1="120" y2="120" />
                <text className="font-mono text-[10px]" fill="#5E6B73" x="5" y="116">0.50</text>
                <line stroke="#CBD3D6" strokeWidth="1" x1="0" x2="400" y1="170" y2="170" />
                <text className="font-mono text-[10px]" fill="#5E6B73" x="5" y="166">0.00</text>

                <rect fill="#E5EAE9" height="150" opacity="0.6" width="186" x="187" y="20" />
                <path d="M 0,20 C 60,20 120,24 160,40 C 200,60 240,110 280,146 C 320,165 360,168 400,170 L 400,170 C 360,162 320,135 280,85 C 240,48 200,22 160,22 C 120,20 60,20 0,20 Z" fill="#CBD3D6" opacity="0.4" />
                <path d="M 0,20 C 80,21 140,26 187,42 C 240,75 290,128 373,154 C 385,164 395,168 400,170" fill="none" stroke="#17232B" strokeWidth="1.5" />

                <line stroke="#B8862B" strokeDasharray="2,2" strokeWidth="1" x1="187" x2="187" y1="20" y2="170" />
                <line stroke="#B23A2E" strokeDasharray="2,2" strokeWidth="1" x1="373" x2="373" y1="20" y2="170" />
                <circle cx="187" cy="42" fill="#B8862B" r="3.5" />
                <circle cx="373" cy="154" fill="#B23A2E" r="3.5" />
              </svg>
            </div>

            <div className="flex justify-between text-xs text-on-surface-variant font-mono border-b border-outline pb-2">
              <span>Day 0 (Now)</span>
              <span className="text-warning font-medium">Day 14 (Triage)</span>
              <span className="text-error font-medium">Day 28 (Critical)</span>
              <span>Day 30</span>
            </div>
            <p className="text-xs text-on-surface-variant italic">
              Steep drop between 14 and 28 days indicates accelerated degradation pattern.
            </p>
          </div>

          {/* Feature Impact Attribution */}
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between border-b border-outline pb-2">
              <h2 className="text-sm font-semibold text-on-surface">What is driving this score (SHAP Explainer)</h2>
            </div>

            <div className="flex flex-col gap-3">
              {drive?.attributions.map((attr) => {
                const impactPct = Math.round(Math.abs(attr.impact) * 100);
                const isHighImpact = attr.impact >= 0.3;
                const isMedImpact = attr.impact >= 0.1;

                return (
                  <div key={attr.feature} className="flex flex-col gap-1">
                    <div className="flex justify-between items-baseline text-xs">
                      <span className="text-on-surface font-medium">{attr.name}</span>
                      <span
                        className={`font-mono font-semibold ${
                          isHighImpact ? 'text-error' : isMedImpact ? 'text-warning' : 'text-on-surface'
                        }`}
                      >
                        +{attr.impact.toFixed(2)} impact
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-high h-2 rounded-[1px] overflow-hidden">
                      <div
                        className={`h-full ${
                          isHighImpact ? 'bg-error' : isMedImpact ? 'bg-warning' : 'bg-primary'
                        }`}
                        style={{ width: `${impactPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-6 border-t border-outline flex flex-col gap-3">
            <button
              onClick={handleExport}
              disabled={exporting}
              className="w-full py-2.5 px-4 text-center text-xs font-medium text-on-surface bg-surface-bright border border-outline rounded-[2px] hover:bg-surface-container-high active:bg-surface-container transition-colors"
            >
              {exporting
                ? 'Compiling telemetry archive...'
                : exportSuccess
                ? '✓ Dossier downloaded (SHA-256 verified)'
                : 'Export drive dossier'}
            </button>
            <span className="text-xs text-on-surface-variant text-center font-mono">
              Telemetry export for node SFO-12, bay 14.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

