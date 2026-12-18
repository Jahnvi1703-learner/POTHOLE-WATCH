import type { HazardType, LaneDirection, SeverityLevel } from '../types/telemetry';

export const SEVERITY_META: Record<
  SeverityLevel,
  {
    label: string;
    glyph: string;
    colorHex: string;
    textClass: string;
    bgTintClass: string;
    borderClass: string;
  }
> = {
  low: {
    label: 'Low',
    glyph: '●',
    colorHex: '#10B981',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    bgTintClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/25',
  },
  moderate: {
    label: 'Moderate',
    glyph: '◆',
    colorHex: '#F59E0B',
    textClass: 'text-amber-700 dark:text-amber-400',
    bgTintClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/25',
  },
  severe: {
    label: 'Severe',
    glyph: '▲',
    colorHex: '#F97316',
    textClass: 'text-orange-700 dark:text-orange-400',
    bgTintClass: 'bg-orange-500/10',
    borderClass: 'border-orange-500/25',
  },
  critical: {
    label: 'Critical',
    glyph: '✖',
    colorHex: '#EF4444',
    textClass: 'text-rose-700 dark:text-rose-400',
    bgTintClass: 'bg-rose-500/10',
    borderClass: 'border-rose-500/25',
  },
};

export const HAZARD_TYPE_META: Record<
  HazardType,
  {
    label: string;
    shortLabel: string;
    colorHex: string;
    textClass: string;
  }
> = {
  pothole: {
    label: 'Road Pothole',
    shortLabel: 'Pothole',
    colorHex: '#F59E0B',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  hurdle: {
    label: 'Road Hurdle',
    shortLabel: 'Hurdle',
    colorHex: '#38BDF8',
    textClass: 'text-sky-700 dark:text-cyan-400',
  },
};

export const LANE_LABELS: Record<LaneDirection, string> = {
  ahead: 'Ahead',
  left: 'Left Lane',
  right: 'Right Lane',
  beside: 'Beside',
};

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
