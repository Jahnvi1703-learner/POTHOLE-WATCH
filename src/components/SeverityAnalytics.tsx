import React, { useState } from 'react';
import type { LaneDirection, PotholeRecord, SeverityLevel, TripSession } from '../types/telemetry';
import { LANE_LABELS, SEVERITY_META } from '../utils/severityStyles';

interface SeverityAnalyticsProps {
  potholes: PotholeRecord[];
  trips: TripSession[];
}

export const SeverityAnalytics: React.FC<SeverityAnalyticsProps> = ({ potholes, trips }) => {
  const [hoveredPothole, setHoveredPothole] = useState<PotholeRecord | null>(null);

  const total = Math.max(1, potholes.length);
  const severities: SeverityLevel[] = ['low', 'moderate', 'severe', 'critical'];
  const lanes: LaneDirection[] = ['ahead', 'right', 'left', 'beside'];

  const potholeOnlyCount = potholes.filter((p) => p.hazardType === 'pothole').length;
  const hurdleOnlyCount = potholes.filter((p) => p.hazardType === 'hurdle').length;

  const severityCounts = severities.map((sev) => {
    const count = potholes.filter((p) => p.severity === sev).length;
    return {
      sev,
      count,
      pct: Math.round((count / total) * 100),
      meta: SEVERITY_META[sev],
    };
  });

  const laneCounts = lanes.map((lane) => {
    const count = potholes.filter((p) => p.lanePosition === lane).length;
    return {
      lane,
      label: LANE_LABELS[lane],
      count,
      pct: Math.round((count / total) * 100),
    };
  });

  const avgDepth =
    potholes.length > 0
      ? potholes.reduce((acc, p) => acc + p.depthCm, 0) / potholes.length
      : 0;
  const maxImpact =
    potholes.length > 0 ? Math.max(...potholes.map((p) => p.peakAccelZ)) : 1.0;

  const w = 520;
  const h = 220;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const xForDepth = (d: number) => padL + (Math.min(18, Math.max(0, d)) / 18) * plotW;
  const yForAccel = (g: number) =>
    padT + plotH - ((Math.min(3.8, Math.max(1.0, g)) - 1.0) / 2.8) * plotH;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Severity Breakdown */}
        <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Severity Classification Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analyzed from ESP32-CAM capture & MPU6050 Z-axis shock ({potholeOnlyCount} potholes · {hurdleOnlyCount} hurdles)
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Mean Profile: {avgDepth.toFixed(1)} cm
            </span>
          </div>

          <div className="space-y-3.5">
            {severityCounts.map((item) => {
              const barGrad =
                item.sev === 'low'
                  ? 'linear-gradient(90deg, #10B981, #34D399)'
                  : item.sev === 'moderate'
                    ? 'linear-gradient(90deg, #D97706, #FBBF24)'
                    : item.sev === 'severe'
                      ? 'linear-gradient(90deg, #EA580C, #FB923C)'
                      : 'linear-gradient(90deg, #DC2626, #F43F5E)';
              return (
                <div key={item.sev}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className={`font-semibold ${item.meta.textClass}`}>
                      {item.meta.glyph} {item.meta.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.count} events · {item.pct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${item.pct}%`,
                        backgroundImage: barGrad,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Depth/Height vs Impact Correlation Scatter */}
        <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Crater Depth / Hurdle Height vs. Peak Shock (g)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hover points to inspect analyzed road hazard signature
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Max: {maxImpact.toFixed(2)} g
            </span>
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-52 select-none">
            {[1.0, 1.7, 2.4, 3.1, 3.8].map((g) => {
              const y = yForAccel(g);
              return (
                <g key={g}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={w - padR}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[9px] font-mono"
                  >
                    {g.toFixed(1)}g
                  </text>
                </g>
              );
            })}

            {[0, 4, 8, 12, 16].map((d) => {
              const x = xForDepth(d);
              return (
                <g key={d}>
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={padT + plotH}
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={h - 10}
                    textAnchor="middle"
                    className="fill-slate-400 text-[9px] font-mono"
                  >
                    {d}cm
                  </text>
                </g>
              );
            })}

            <line
              x1={xForDepth(2)}
              y1={yForAccel(1.2)}
              x2={xForDepth(16)}
              y2={yForAccel(3.5)}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />

            {potholes.map((p) => {
              const cx = xForDepth(p.depthCm);
              const cy = yForAccel(p.peakAccelZ);
              const meta = SEVERITY_META[p.severity];
              const isHovered = hoveredPothole?.id === p.id;
              return (
                <circle
                  key={p.id}
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 7 : 5}
                  fill={p.hazardType === 'hurdle' ? '#38BDF8' : meta.colorHex}
                  fillOpacity={0.9}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHoveredPothole(p)}
                  onMouseLeave={() => setHoveredPothole(null)}
                />
              );
            })}
          </svg>

          <div className="h-5 text-xs font-mono text-slate-600 dark:text-slate-300 flex items-center justify-between">
            {hoveredPothole ? (
              <span>
                {hoveredPothole.id} ({hoveredPothole.hazardType}) · {hoveredPothole.roadLabel} ·{' '}
                {hoveredPothole.depthCm.toFixed(1)}cm · {hoveredPothole.peakAccelZ.toFixed(2)}g
              </span>
            ) : (
              <span className="text-slate-400">
                Amber/Red = Potholes · Cyan = Road Hurdles
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Directional Hazard Distribution & Trip Health Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Directional Lane Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Where audio warnings fired relative to the car
          </p>
          <div className="space-y-3">
            {laneCounts.map((item) => (
              <div
                key={item.lane}
                className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">{item.pct}%</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 w-8 text-right">
                    {item.count}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Trip Hazard Density Summary
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Potholes and hurdles per kilometer across recorded vehicle trips
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {trips.length} trips recorded
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-medium">
                  <th className="py-2.5 px-4">Trip</th>
                  <th className="py-2.5 px-3 text-right">Distance</th>
                  <th className="py-2.5 px-3 text-right">Potholes</th>
                  <th className="py-2.5 px-3 text-right">Hurdles</th>
                  <th className="py-2.5 px-3 text-right">Density</th>
                  <th className="py-2.5 px-4 text-right">Peak Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {trips.map((trip) => {
                  const totalHazards = trip.potholeCount + (trip.hurdleCount ?? 0);
                  const density = trip.distanceKm > 0 ? totalHazards / trip.distanceKm : 0;
                  return (
                    <tr key={trip.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {trip.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {trip.id} · {trip.vehicleType} ·{' '}
                          {trip.status === 'active' ? '● Active' : 'Completed'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {trip.distanceKm.toFixed(2)} km
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                        {trip.potholeCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-sky-600 dark:text-cyan-400">
                        {trip.hurdleCount ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {density.toFixed(1)} /km
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {trip.maxImpactG.toFixed(2)} g
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
