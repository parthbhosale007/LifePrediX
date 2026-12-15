import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { FleetResponse, FleetStatsResponse, FleetTrendPoint } from '../types';

interface FleetViewProps {
  onSelectDrive: (serial: string) => void;
  threshold?: number;
}

export const FleetView: React.FC<FleetViewProps> = ({ onSelectDrive, threshold = 0.10 }) => {
  const [data, setData] = useState<FleetResponse | null>(null);
  const [stats, setStats] = useState<FleetStatsResponse | null>(null);
  const [trend, setTrend] = useState<FleetTrendPoint[] | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedModel, setSelectedModel] = useState<string>('all');
  const [selectedSort, setSelectedSort] = useState<string>('risk_desc');
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    async function loadFleetOverview() {
      setLoading(true);
      const [statsRes, fleetRes, trendRes] = await Promise.all([
        api.getFleetStats(),
        api.getFleet({
          search: searchTerm ? searchTerm.trim() : undefined,
          status: statusFilter === 'all' ? undefined : statusFilter,
          model: selectedModel === 'all' ? undefined : selectedModel,
          sort: selectedSort,
          threshold: threshold,
          page: page,
        }),
        api.getFleetTrend(),
      ]);

      if (statsRes) {
        setStats(statsRes);
      }
      if (fleetRes) {
        setData(fleetRes);
        setError(null);
      } else {
        setData(null);
        setError('Unable to connect to LifePredix backend service at http://localhost:8001. Start backend server with ./run.ps1 serve');
      }
      if (trendRes) {
        setTrend(trendRes);
      }
      setLoading(false);
    }

    loadFleetOverview();
  }, [searchTerm, statusFilter, selectedModel, selectedSort, threshold, page]);

  const drives = data?.drives || [];
  const totalScored = stats?.total_drives || data?.total_scored || 0;
  const criticalDrives = stats?.critical_drives || data?.above_threshold || 0;
  const warningDrives = stats?.warning_drives || 0;
  const healthyDrives = stats?.healthy_drives || Math.max(0, totalScored - criticalDrives - warningDrives);

  // Compute max count for trend chart normalization
  const maxTrendCount = trend && trend.length > 0 ? Math.max(...trend.map((t) => t.count), 1) : 50000;

  return (
    <div className="flex flex-col w-full gap-8">
      {error && (
        <div className="p-4 bg-error-container text-on-error-container text-sm rounded-[4px] border border-error">
          <strong className="font-semibold block mb-0.5">Backend Service Offline</strong>
          {error}
        </div>
      )}

      {/* Headline & Overview */}
      <section className="flex flex-col gap-2">
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface tracking-tight">
          Fleet Health & Failure Prediction Dashboard
        </h1>
        <p className="text-base text-on-surface-variant max-w-4xl">
          Real-time failure risk monitoring across active enterprise hard drives using genuine Backblaze daily SMART telemetry.
          Drives flagged with critical risk have high probability of hardware failure within 30 days.
        </p>
      </section>

      {/* KPI Metric Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Drives */}
        <div className="p-5 bg-surface-container-low border border-outline rounded-[4px] flex flex-col justify-between">
          <span className="text-xs font-medium text-on-surface-variant">Total Monitored Fleet</span>
          <div className="my-2">
            <span className="font-headline text-3xl font-semibold text-on-surface">
              {totalScored > 0 ? totalScored.toLocaleString() : '--'}
            </span>
          </div>
          <span className="text-xs text-on-surface-variant">Active Backblaze data centers</span>
        </div>

        {/* Critical Drives */}
        <div className="p-5 bg-surface-container-low border border-error/40 rounded-[4px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-error">Critical Failure Risk</span>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-error-container text-on-error-container rounded-[2px]">
              Danger
            </span>
          </div>
          <div className="my-2">
            <span className="font-headline text-3xl font-semibold text-error">
              {criticalDrives > 0 ? criticalDrives.toLocaleString() : '--'}
            </span>
          </div>
          <span className="text-xs text-error/80">Risk ≥ 10% · Immediate swap advised</span>
        </div>

        {/* Warning Drives */}
        <div className="p-5 bg-surface-container-low border border-warning/40 rounded-[4px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-warning">Elevated Warning</span>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#ffe4cc] text-[#7d4e1c] rounded-[2px]">
              Warning
            </span>
          </div>
          <div className="my-2">
            <span className="font-headline text-3xl font-semibold text-warning">
              {warningDrives > 0 ? warningDrives.toLocaleString() : '--'}
            </span>
          </div>
          <span className="text-xs text-on-surface-variant">Risk 5%–10% · Error counter growth</span>
        </div>

        {/* Healthy Fleet */}
        <div className="p-5 bg-surface-container-low border border-primary/30 rounded-[4px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-primary">Healthy Fleet</span>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-primary/10 text-primary rounded-[2px]">
              Optimal
            </span>
          </div>
          <div className="my-2">
            <span className="font-headline text-3xl font-semibold text-on-surface">
              {healthyDrives > 0 ? healthyDrives.toLocaleString() : '--'}
            </span>
          </div>
          <span className="text-xs text-on-surface-variant">Risk &lt; 5% · Standard telemetry</span>
        </div>
      </section>

      {/* Brand Reliability Breakdown */}
      {stats?.brands && stats.brands.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-headline text-xl text-on-surface">Reliability by Drive Manufacturer</h2>
            <span className="text-xs text-on-surface-variant font-mono">As of 31 March 2026</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.brands.map((b) => {
              const failureRate = b.total_drives > 0 ? ((b.critical_drives / b.total_drives) * 100).toFixed(2) : '0.00';
              return (
                <div key={b.brand} className="p-4 bg-surface-container-lowest border border-outline rounded-[4px] flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-on-surface">{b.brand}</span>
                    <span className="text-xs font-mono text-on-surface-variant">{b.total_drives.toLocaleString()} drives</span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs pt-1">
                    <span className="text-on-surface-variant">Critical at-risk:</span>
                    <span className="font-medium text-error font-mono">{b.critical_drives.toLocaleString()} ({failureRate}%)</span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-on-surface-variant">Average risk score:</span>
                    <span className="font-medium text-on-surface font-mono">{b.avg_risk_pct}%</span>
                  </div>
                  {/* Visual risk bar */}
                  <div className="w-full bg-surface-container-high h-1.5 rounded-[1px] overflow-hidden mt-1">
                    <div
                      className="bg-primary h-full rounded-[1px]"
                      style={{ width: `${Math.min(100, Math.max(8, Number(failureRate) * 15))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Genuine Quarterly Failure Trend */}
      {trend && trend.length > 0 && (
        <section className="flex flex-col gap-3 bg-surface-container-low p-5 border border-outline rounded-[4px]">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <h2 className="font-headline text-xl text-on-surface">Quarterly Fleet Failure Rate Trajectory</h2>
            <span className="text-xs text-on-surface-variant font-mono">
              Evaluated positive drive failure labels per quarter from Backblaze dataset
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
            {trend.map((pt) => {
              const heightPct = Math.round((pt.count / maxTrendCount) * 100);
              return (
                <div key={pt.quarter} className="flex flex-col gap-2 p-3 bg-surface-container-lowest border border-outline rounded-[3px]">
                  <span className="text-xs font-medium text-on-surface-variant font-mono">{pt.quarter}</span>
                  <span className="font-headline text-xl font-semibold text-on-surface">
                    {pt.count.toLocaleString()}
                  </span>
                  <div className="w-full bg-surface-container-high h-2 rounded-[1px] overflow-hidden">
                    <div
                      className="bg-primary h-full transition-all"
                      style={{ width: `${Math.max(6, heightPct)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-on-surface-variant">Drives flagged at risk</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Search, Filter & Controls Toolbar */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search serial number (e.g. ZHZ3DV02, ZLV197K) or model..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="w-full h-10 px-3 pl-9 bg-surface-container-lowest text-xs text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary placeholder:text-on-surface-variant/70 font-mono"
            />
            <span className="absolute left-3 top-3 text-on-surface-variant text-xs select-none">🔍</span>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-2.5 text-xs text-on-surface-variant hover:text-on-surface"
              >
                ✕
              </button>
            )}
          </div>

          {/* Status Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Fleet' },
              { id: 'high', label: 'Critical Risk' },
              { id: 'elevated', label: 'Warning' },
              { id: 'normal', label: 'Healthy' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setStatusFilter(f.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-[3px] transition-colors border ${
                  statusFilter === f.id
                    ? 'bg-on-surface text-surface border-on-surface'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline hover:border-on-surface-variant'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-on-surface-variant">Sort:</label>
            <select
              value={selectedSort}
              onChange={(e) => setSelectedSort(e.target.value)}
              className="h-10 px-3 bg-surface-container-lowest text-xs text-on-surface border border-outline rounded-[3px] focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="risk_desc">Highest Risk First</option>
              <option value="risk_asc">Lowest Risk First</option>
              <option value="age_desc">Oldest Drives First</option>
              <option value="serial_asc">Serial Number A–Z</option>
            </select>
          </div>
        </div>
      </section>

      {/* Monitored Drives Table */}
      <section className="w-full overflow-x-auto bg-surface-container-lowest border border-outline rounded-[4px]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline bg-surface-container-low text-xs text-on-surface-variant font-medium">
              <th className="py-3 px-4">Serial Number</th>
              <th className="py-3 px-4">Drive Model</th>
              <th className="py-3 px-4">Capacity</th>
              <th className="py-3 px-4">Runtime Age</th>
              <th className="py-3 px-4 w-44">Failure Risk</th>
              <th className="py-3 px-4">Health Status</th>
              <th className="py-3 px-4">Primary Risk Signal</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline text-xs">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-on-surface-variant text-xs">
                  Loading real fleet telemetry...
                </td>
              </tr>
            ) : drives.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-on-surface-variant text-xs">
                  {error
                    ? 'Backend service offline. Start backend server with ./run.ps1 serve'
                    : 'No drives matched your search criteria.'}
                </td>
              </tr>
            ) : (
              drives.map((drive) => {
                const riskVal = drive.risk !== null ? drive.risk : 0.0;
                const riskPct = Math.round(riskVal * 100);
                const isCritical = drive.status === 'high' || riskVal >= threshold;
                const isElevated = drive.status === 'elevated' || (riskVal >= threshold / 2.0 && !isCritical);

                return (
                  <tr
                    key={drive.serial}
                    onClick={() => onSelectDrive(drive.serial)}
                    className="hover:bg-surface-container-low transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-primary group-hover:underline">
                      {drive.serial}
                    </td>
                    <td className="py-3.5 px-4 text-on-surface font-medium">{drive.model}</td>
                    <td className="py-3.5 px-4 text-on-surface-variant font-mono">{drive.capacity}</td>
                    <td className="py-3.5 px-4 text-on-surface-variant font-mono">
                      {drive.age_days !== null ? `${(drive.age_days / 365.25).toFixed(1)} yrs (${drive.age_days.toLocaleString()}d)` : '--'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-semibold text-on-surface w-10">
                          {riskPct}%
                        </span>
                        <div className="flex-1 bg-surface-container-high h-2 rounded-[2px] overflow-hidden">
                          <div
                            className={`h-full ${
                              isCritical ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-primary'
                            }`}
                            style={{ width: `${Math.max(4, riskPct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] font-semibold text-[11px] ${
                          isCritical
                            ? 'bg-error-container text-on-error-container border border-error/30'
                            : isElevated
                            ? 'bg-[#ffe4cc] text-[#7d4e1c] border border-warning/30'
                            : 'bg-surface-container text-on-surface-variant border border-outline'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-[1px] ${
                            isCritical ? 'bg-error' : isElevated ? 'bg-warning' : 'bg-primary'
                          }`}
                        />
                        {isCritical ? 'Critical' : isElevated ? 'Warning' : 'Healthy'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-on-surface-variant">
                      {drive.main_signal || 'Nominal baseline telemetry'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDrive(drive.serial);
                        }}
                        className="px-2.5 py-1 text-xs text-primary font-medium hover:bg-surface-container rounded-[2px] border border-outline"
                      >
                        Inspect →
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
};
