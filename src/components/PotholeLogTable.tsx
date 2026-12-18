import React, { useMemo, useState } from 'react';
import { Check, Download, Search, Trash2, Volume2 } from 'lucide-react';
import type { HazardType, LaneDirection, PotholeRecord, SeverityLevel } from '../types/telemetry';
import {
  formatRelativeTime,
  HAZARD_TYPE_META,
  LANE_LABELS,
  SEVERITY_META,
} from '../utils/severityStyles';

interface PotholeLogTableProps {
  potholes: PotholeRecord[];
  selectedPotholeId: string | null;
  onSelectPothole: (pothole: PotholeRecord) => void;
  onReplayAlert: (pothole: PotholeRecord) => void;
  onUpdateStatus: (id: string, status: PotholeRecord['status']) => void;
  onDeletePothole: (id: string) => void;
}

export const PotholeLogTable: React.FC<PotholeLogTableProps> = ({
  potholes,
  selectedPotholeId,
  onSelectPothole,
  onReplayAlert,
  onUpdateStatus,
  onDeletePothole,
}) => {
  const [query, setQuery] = useState('');
  const [hazardFilter, setHazardFilter] = useState<'all' | HazardType>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | SeverityLevel>('all');
  const [laneFilter, setLaneFilter] = useState<'all' | LaneDirection>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return potholes.filter((p) => {
      if (hazardFilter !== 'all' && p.hazardType !== hazardFilter) return false;
      if (severityFilter !== 'all' && p.severity !== severityFilter) return false;
      if (laneFilter !== 'all' && p.lanePosition !== laneFilter) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.roadLabel.toLowerCase().includes(q) ||
        p.tripId.toLowerCase().includes(q) ||
        p.analysisSummary.toLowerCase().includes(q)
      );
    });
  }, [potholes, query, hazardFilter, severityFilter, laneFilter]);

  return (
    <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search road, ID, analysis..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 w-48"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'all', label: 'All Hazards' },
                { id: 'pothole', label: 'Potholes' },
                { id: 'hurdle', label: 'Road Hurdles' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setHazardFilter(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  hazardFilter === item.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            {(['all', 'low', 'moderate', 'severe', 'critical'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === sev
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {sev === 'all' ? 'All Severities' : SEVERITY_META[sev].label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by lane direction"
            value={laneFilter}
            onChange={(e) => setLaneFilter(e.target.value as 'all' | LaneDirection)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Directions</option>
            <option value="ahead">Ahead</option>
            <option value="left">Left Lane</option>
            <option value="right">Right Lane</option>
            <option value="beside">Beside</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {filtered.length} of {potholes.length} analyzed
          </span>
          <a
            href="/api/export.csv"
            download="pothole-watch-hazards.csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Data Table */}
      {filtered.length === 0 ? (
        <div className="py-12 px-4 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No analyzed hazards match these filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Clear your search or capture a pothole/hurdle frame via ESP32-CAM.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">Event ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">ESP32-CAM Capture & Analysis</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Type</th>
                <th className="py-2.5 px-3 whitespace-nowrap">GPS Coordinates</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Warning Vector</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Severity</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Depth/Ht</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Peak Z</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((p) => {
                const meta = SEVERITY_META[p.severity];
                const typeMeta = HAZARD_TYPE_META[p.hazardType];
                const isSelected = p.id === selectedPotholeId;
                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelectPothole(p)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-sky-50/70 dark:bg-sky-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {p.id}
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {formatRelativeTime(p.timestamp)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {p.roadLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {p.tripId} · {p.confidence}% conf · {p.analysisSummary}
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${typeMeta.textClass}`}>
                      {typeMeta.shortLabel}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {p.distanceMeters.toFixed(1)} m · {LANE_LABELS[p.lanePosition]}
                    </td>
                    <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${meta.textClass}`}>
                      {meta.glyph} {meta.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {p.depthCm.toFixed(1)} cm
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {p.peakAccelZ.toFixed(2)} g
                    </td>
                    <td
                      className="py-2.5 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onReplayAlert(p)}
                          title="Replay directional audio alert"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStatus(p.id, p.status === 'confirmed' ? 'repaired' : 'confirmed')
                          }
                          title={`Status: ${p.status} (click to cycle)`}
                          className={`p-1.5 rounded-md border transition-colors ${
                            p.status === 'confirmed'
                              ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                              : p.status === 'repaired'
                                ? 'border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40'
                                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePothole(p.id)}
                          title="Delete record"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
