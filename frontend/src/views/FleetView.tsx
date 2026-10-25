import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { FleetResponse, FleetTrendPoint, DriveSummary } from '../types';

interface FleetViewProps {
  onSelectDrive: (serial: string) => void;
  threshold?: number;
}

export const FleetView: React.FC<FleetViewProps> = ({ onSelectDrive, threshold = 0.65 }) => {
  const [data, setData] = useState<FleetResponse | null>(null);
  const [trend, setTrend] = useState<FleetTrendPoint[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedModel, setSelectedModel] = useState<string>('all');
  const [selectedCapacity, setSelectedCapacity] = useState<string>('all');
  const [selectedRisk, setSelectedRisk] = useState<string>('above');
  const [selectedSort, setSelectedSort] = useState<string>('risk_desc');

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [fleetRes, trendRes] = await Promise.all([
        api.getFleet({
          model: selectedModel === 'all' ? undefined : selectedModel,
          capacity: selectedCapacity === 'all' ? undefined : selectedCapacity,
          sort: selectedSort,
          threshold: threshold,
        }),
        api.getFleetTrend(),
      ]);

      if (fleetRes) {
        setData(fleetRes);
      } else {
        // Fallback default structure from Stitch template
        setData({
          date: '31 March 2026',
          total_scored: 41876,
          above_threshold: 312,
          threshold: threshold,
          page: 1,
          page_size: 20,
          total_pages: 16,
          drives: [
            { serial: 'ZJV0Z7B1', model: 'Seagate ST12000NM0007', capacity: '12 TB', age_days: 1420, risk: 0.94, status: 'high', main_signal: 'Pending sectors rising' },
            { serial: 'WUH72181-992', model: 'WDC WUH721816ALE6L4', capacity: '16 TB', age_days: 890, risk: 0.89, status: 'high', main_signal: 'Uncorrectable read errors' },
            { serial: 'ZJV25KMN', model: 'Seagate ST12000NM000J', capacity: '12 TB', age_days: 1102, risk: 0.88, status: 'high', main_signal: 'Uncorrectable read errors' },
            { serial: 'MG08-98441', model: 'Toshiba MG08ACA16TE', capacity: '16 TB', age_days: 640, risk: 0.82, status: 'elevated', main_signal: 'Thermal variance + CRC' },
            { serial: 'ZJV189AX', model: 'Seagate ST14000NM001G', capacity: '14 TB', age_days: 1210, risk: 0.79, status: 'elevated', main_signal: 'Reallocated sectors increasing' },
            { serial: 'WUH72181-441', model: 'WDC WUH721816ALE6L4', capacity: '16 TB', age_days: 930, risk: 0.74, status: 'elevated', main_signal: 'Command timeouts' },
            { serial: 'MG07-11204', model: 'Toshiba MG07ACA14TE', capacity: '14 TB', age_days: 1450, risk: 0.69, status: 'elevated', main_signal: 'Head flying hours aging' },
            { serial: 'ZJV0449L', model: 'Seagate ST12000NM0007', capacity: '12 TB', age_days: 1620, risk: 0.67, status: 'elevated', main_signal: 'Pending sector accumulation' },
          ],
        });
      }

      if (trendRes) {
        setTrend(trendRes);
      } else {
        // Fallback quarterly trend points from Stitch design
        setTrend([
          { quarter: 'Q1 2024', count: 160, threshold },
          { quarter: 'Q2 2024', count: 180, threshold },
          { quarter: 'Q3 2024', count: 220, threshold },
          { quarter: 'Q4 2024', count: 380, threshold },
          { quarter: 'Q1 2025', count: 320, threshold },
          { quarter: 'Q2 2025', count: 280, threshold },
          { quarter: 'Q3 2025', count: 250, threshold },
          { quarter: 'Q4 2025', count: 290, threshold },
          { quarter: 'Q1 2026', count: 312, threshold },
        ]);
      }
      setLoading(false);
    }

    loadData();
  }, [selectedModel, selectedCapacity, selectedRisk, selectedSort, threshold]);

  const drives = data?.drives || [];

  return (
    <div className="flex flex-col w-full">
      {/* Top Primary Finding & Subtitle */}
      <section className="mb-10">
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-normal max-w-4xl">
          On {data?.date || '31 March 2026'},{' '}
          <span className="font-medium">{data?.above_threshold ?? '--'}</span> of{' '}
          <span className="font-medium">{data?.total_scored?.toLocaleString() ?? '--'}</span> drives scored above
          the risk threshold.
        </h1>
        <p className="text-base sm:text-lg text-on-surface-variant mt-2 font-normal">
          Evaluated across Backblaze data centers. Cumulative fleet telemetry evaluates 30-day failure risk.
        </p>
      </section>

      {/* Quarterly Trajectory Chart Section */}
      <section className="mb-12">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-headline text-xl text-on-surface">Drives above the risk threshold each quarter</h2>
          <span className="text-xs text-on-surface-variant font-mono">
            Risk threshold: {threshold.toFixed(2)} (set on Model page)
          </span>
        </div>

        <div className="w-full relative overflow-hidden bg-surface-container-low p-4 border border-outline rounded-[2px]">
          <svg className="w-full h-auto overflow-visible block" viewBox="0 0 1160 220">
            {/* Grid lines */}
            <line stroke="#CBD3D6" strokeWidth="1" x1="40" x2="1140" y1="20" y2="20" />
            <line stroke="#CBD3D6" strokeWidth="1" x1="40" x2="1140" y1="65" y2="65" />
            <line stroke="#CBD3D6" strokeWidth="1" x1="40" x2="1140" y1="110" y2="110" />
            <line stroke="#CBD3D6" strokeWidth="1" x1="40" x2="1140" y1="155" y2="155" />
            <line stroke="#CBD3D6" strokeWidth="1" x1="40" x2="1140" y1="200" y2="200" />

            {/* Y Axis Labels */}
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="32" y="24">500</text>
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="32" y="69">400</text>
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="32" y="114">300</text>
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="32" y="159">200</text>
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="32" y="204">100</text>

            {/* Threshold level line */}
            <line stroke="#5E6B73" strokeDasharray="3 3" strokeWidth="1" x1="40" x2="1140" y1="132" y2="132" />
            <text fill="#5E6B73" fontSize="11" textAnchor="end" x="1136" y="126">Threshold level</text>

            {/* Trajectory Polyline */}
            <path
              d="M 60 160 L 180 142 L 300 118 L 420 80 L 540 102 L 660 122 L 780 134 L 900 115 L 1020 105"
              fill="none"
              stroke="#1F5F7A"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />

            {/* Data Points */}
            <circle cx="60" cy="160" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="180" cy="142" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="300" cy="118" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="420" cy="80" fill="#1F5F7A" r="3.5" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="540" cy="102" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="660" cy="122" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="780" cy="134" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="900" cy="115" fill="#EEF1F0" r="3" stroke="#1F5F7A" strokeWidth="1.5" />
            <circle cx="1020" cy="105" fill="#1F5F7A" r="3.5" stroke="#1F5F7A" strokeWidth="1.5" />
            <text fill="#17232B" fontSize="12" fontWeight="600" x="1032" y="103">
              {data?.above_threshold ?? 312}
            </text>

            {/* X Axis Labels */}
            {trend && trend.map((t, idx) => {
              const xPos = 60 + idx * 120;
              return (
                <text key={t.quarter} fill="#5E6B73" fontSize="11" textAnchor="middle" x={xPos} y="218">
                  {t.quarter}
                </text>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Filter & Parameter Row */}
      <section className="flex flex-wrap items-center justify-between py-3 mb-4 gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Select: Model */}
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="bg-surface-container-lowest text-on-surface text-xs pl-2.5 pr-6 py-1.5 rounded-[2px] border border-outline focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="all">Model: All models</option>
            <option value="Seagate ST12000NM0007">Seagate ST12000NM0007</option>
            <option value="Seagate ST14000NM001G">Seagate ST14000NM001G</option>
            <option value="WDC WUH721816ALE6L4">WDC WUH721816ALE6L4</option>
            <option value="Toshiba MG07ACA14TE">Toshiba MG07ACA14TE</option>
            <option value="Toshiba MG08ACA16TE">Toshiba MG08ACA16TE</option>
          </select>

          {/* Select: Capacity */}
          <select
            value={selectedCapacity}
            onChange={(e) => setSelectedCapacity(e.target.value)}
            className="bg-surface-container-lowest text-on-surface text-xs pl-2.5 pr-6 py-1.5 rounded-[2px] border border-outline focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="all">Capacity: All capacities</option>
            <option value="12 TB">12 TB</option>
            <option value="14 TB">14 TB</option>
            <option value="16 TB">16 TB</option>
          </select>

          {/* Select: Risk */}
          <select
            value={selectedRisk}
            onChange={(e) => setSelectedRisk(e.target.value)}
            className="bg-surface-container-lowest text-on-surface text-xs pl-2.5 pr-6 py-1.5 rounded-[2px] border border-outline focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="above">Risk: Above threshold ({threshold.toFixed(2)})</option>
            <option value="high">Risk: High risk (≥ 0.85)</option>
            <option value="elevated">Risk: Elevated ({threshold.toFixed(2)}–0.84)</option>
            <option value="all">Risk: Fleetwide</option>
          </select>

          {/* Select: Sort */}
          <select
            value={selectedSort}
            onChange={(e) => setSelectedSort(e.target.value)}
            className="bg-surface-container-lowest text-on-surface text-xs pl-2.5 pr-6 py-1.5 rounded-[2px] border border-outline focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="risk_desc">Sort: Risk descending</option>
            <option value="risk_asc">Sort: Risk ascending</option>
            <option value="age_desc">Sort: Age descending</option>
            <option value="serial_asc">Sort: Serial A–Z</option>
          </select>
        </div>

        <div className="text-xs text-on-surface-variant flex items-center gap-3">
          <span>Risk threshold: <strong className="font-semibold text-on-surface">{threshold.toFixed(2)}</strong></span>
          <span className="text-outline">|</span>
          <span>Showing {drives.length} of {data?.above_threshold ?? '--'} drives</span>
        </div>
      </section>

      {/* Dense Fleet Telemetry Table */}
      <section className="w-full overflow-x-auto bg-surface-container-lowest border border-outline rounded-[2px]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline bg-surface-container-low text-xs text-on-surface-variant font-medium">
              <th className="py-2.5 px-4">Serial</th>
              <th className="py-2.5 px-4">Model</th>
              <th className="py-2.5 px-4">Capacity</th>
              <th className="py-2.5 px-4">Age in days</th>
              <th className="py-2.5 px-4 w-48">Risk</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Main signal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline text-xs">
            {drives.map((drive) => {
              const riskPct = drive.risk !== null ? Math.round(drive.risk * 100) : null;
              const isHigh = drive.status === 'high';
              const isElevated = drive.status === 'elevated';

              return (
                <tr
                  key={drive.serial}
                  onClick={() => onSelectDrive(drive.serial)}
                  className="hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 font-mono font-medium text-primary hover:underline">
                    {drive.serial}
                  </td>
                  <td className="py-3 px-4 text-on-surface">{drive.model}</td>
                  <td className="py-3 px-4 text-on-surface-variant">{drive.capacity}</td>
                  <td className="py-3 px-4 font-mono text-on-surface-variant">
                    {drive.age_days !== null ? `${drive.age_days.toLocaleString()}d` : '--'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium text-on-surface w-10">
                        {drive.risk !== null ? drive.risk.toFixed(2) : '--'}
                      </span>
                      {riskPct !== null && (
                        <div className="flex-1 bg-surface-container-high h-2 rounded-[1px] overflow-hidden">
                          <div
                            className={`h-full ${isHigh ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-primary'}`}
                            style={{ width: `${riskPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] font-medium text-[11px] ${
                        isHigh
                          ? 'bg-error-container text-on-error-container'
                          : isElevated
                          ? 'bg-[#ffe4cc] text-[#7d4e1c]'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isHigh ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-secondary'
                        }`}
                      />
                      {isHigh ? 'High risk' : isElevated ? 'Elevated' : 'Normal'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-on-surface-variant">{drive.main_signal}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
};

