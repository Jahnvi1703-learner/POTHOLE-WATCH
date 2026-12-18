import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type {
  HazardType,
  LaneDirection,
  LiveSensorFrame,
  SeverityLevel,
  VehicleMode,
} from '../types/telemetry';
import type { AudioAlertMode } from '../utils/directionalAudio';
import { formatAlertPhrase } from '../utils/directionalAudio';
import { SEVERITY_META } from '../utils/severityStyles';

interface DirectionalRadarProps {
  sensor: LiveSensorFrame;
  vehicleMode: VehicleMode;
  audioMode: AudioAlertMode;
  onChangeAudioMode: (mode: AudioAlertMode) => void;
  onTestAlert: (
    hazardType: HazardType,
    lane: LaneDirection,
    distanceMeters: number,
    severity: SeverityLevel,
  ) => void;
  lastSpokenAlert: string | null;
}

export const DirectionalRadar: React.FC<DirectionalRadarProps> = ({
  sensor,
  vehicleMode,
  audioMode,
  onChangeAudioMode,
  onTestAlert,
  lastSpokenAlert,
}) => {
  const hazard = sensor.activeHazard;
  const severityMeta = hazard ? SEVERITY_META[hazard.severity] : null;
  const alertText = hazard
    ? formatAlertPhrase(
        hazard.distanceMeters,
        hazard.lanePosition,
        hazard.severity,
        hazard.hazardType,
      )
    : lastSpokenAlert || 'Road surface nominal · Scanning 12m forward arc';

  const getBlipCoords = () => {
    if (!hazard) return null;
    const clampedDist = Math.max(1.5, Math.min(12, hazard.distanceMeters));
    const normR = (clampedDist / 12) * 120;
    let angleDeg = 0;
    if (hazard.lanePosition === 'left') angleDeg = -28;
    if (hazard.lanePosition === 'right') angleDeg = 28;
    if (hazard.lanePosition === 'beside') angleDeg = 68;
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: 140 + Math.sin(rad) * normR,
      y: 172 - Math.cos(rad) * normR,
    };
  };

  const blip = getBlipCoords();

  return (
    <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-gradient-to-br from-white via-white to-sky-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 p-4 flex flex-col justify-between gap-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Directional Proximity & Audio Alert
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pothole & Hurdle Stereo Voice Spatializer
          </p>
        </div>
        <select
          aria-label="Audio alert mode"
          value={audioMode}
          onChange={(e) => onChangeAudioMode(e.target.value as AudioAlertMode)}
          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <option value="voice-and-buzzer">Voice + Stereo Buzzer</option>
          <option value="buzzer-only">Buzzer Only</option>
          <option value="voice-only">Voice Only</option>
          <option value="muted">Alerts Muted</option>
        </select>
      </div>

      {/* Active Directional Alert Banner */}
      <div
        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-all duration-200 ${
          hazard && severityMeta
            ? `${severityMeta.bgTintClass} ${severityMeta.borderClass} ${severityMeta.textClass}`
            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {audioMode === 'muted' ? (
            <VolumeX className="w-4 h-4 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 shrink-0" />
          )}
          <span className="text-xs font-semibold truncate">{alertText}</span>
        </div>
        {hazard && (
          <span className="font-mono text-xs font-semibold whitespace-nowrap shrink-0">
            {hazard.lanePosition === 'left'
              ? 'PAN: L'
              : hazard.lanePosition === 'right'
                ? 'PAN: R'
                : 'PAN: C'}
          </span>
        )}
      </div>

      {/* Forward Sensor Arc SVG */}
      <div className="relative flex justify-center">
        <svg
          viewBox="0 0 280 200"
          className="w-full max-w-[280px] h-auto select-none"
          role="img"
          aria-label="Forward ultrasonic and camera lane detection radar"
        >
          <defs>
            <radialGradient id="radarSweepGrad" cx="50%" cy="86%" r="72%">
              <stop
                offset="0%"
                stopColor={
                  hazard?.hazardType === 'hurdle'
                    ? '#38BDF8'
                    : severityMeta
                      ? severityMeta.colorHex
                      : '#0EA5E9'
                }
                stopOpacity="0.34"
              />
              <stop
                offset="65%"
                stopColor={
                  hazard?.hazardType === 'hurdle'
                    ? '#06B6D4'
                    : severityMeta
                      ? severityMeta.colorHex
                      : '#06B6D4'
                }
                stopOpacity="0.12"
              />
              <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
            </radialGradient>
            <linearGradient id="radarBeamSweep" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          <path
            d={`M 140 172 L ${140 - 126 * Math.sin(0.68)} ${172 - 126 * Math.cos(0.68)} A 126 126 0 0 1 ${
              140 + 126 * Math.sin(0.68)
            } ${172 - 126 * Math.cos(0.68)} Z`}
            fill="url(#radarSweepGrad)"
          />

          <path
            d="M 140 172 L 122 48 A 126 126 0 0 1 158 48 Z"
            fill="url(#radarBeamSweep)"
            className="animate-radar-sweep"
          />

          {[120, 80, 40].map((r, i) => (
            <path
              key={r}
              d={`M ${140 - r * Math.sin(0.68)} ${172 - r * Math.cos(0.68)} A ${r} ${r} 0 0 1 ${
                140 + r * Math.sin(0.68)
              } ${172 - r * Math.cos(0.68)}`}
              fill="none"
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-700"
              strokeWidth="1"
              strokeDasharray={i === 0 ? undefined : '4 4'}
            />
          ))}

          <line
            x1="140"
            y1="172"
            x2={140 - 128 * Math.sin(0.68)}
            y2={172 - 128 * Math.cos(0.68)}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-700"
            strokeWidth="1"
          />
          <line
            x1="140"
            y1="172"
            x2={140 - 128 * Math.sin(0.24)}
            y2={172 - 128 * Math.cos(0.24)}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-700"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1="140"
            y1="172"
            x2={140 + 128 * Math.sin(0.24)}
            y2={172 - 128 * Math.cos(0.24)}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-700"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1="140"
            y1="172"
            x2={140 + 128 * Math.sin(0.68)}
            y2={172 - 128 * Math.cos(0.68)}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-700"
            strokeWidth="1"
          />

          <text x="140" y="46" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            12m
          </text>
          <text x="140" y="86" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            8m
          </text>
          <text x="140" y="126" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            4m
          </text>

          <text x="64" y="64" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px] font-medium">
            LEFT
          </text>
          <text x="140" y="34" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px] font-medium">
            AHEAD
          </text>
          <text x="216" y="64" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9px] font-medium">
            RIGHT
          </text>
          <text x="235" y="168" textAnchor="middle" className="fill-slate-400 text-[8px] font-medium">
            BESIDE
          </text>

          {vehicleMode === 'bike' ? (
            <g transform="translate(132, 160)">
              <rect x="4" y="0" width="8" height="24" rx="4" fill="#0284C7" />
              <line x1="0" y1="7" x2="16" y2="7" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          ) : (
            <g transform="translate(127, 158)">
              <rect x="0" y="0" width="26" height="28" rx="5" fill="#0284C7" />
              <rect x="4" y="5" width="18" height="7" rx="1.5" fill="#BAE6FD" />
            </g>
          )}

          {blip && hazard && severityMeta && (
            <g>
              <circle
                cx={blip.x}
                cy={blip.y}
                r="13"
                fill={hazard.hazardType === 'hurdle' ? '#38BDF8' : severityMeta.colorHex}
                fillOpacity="0.24"
              />
              {hazard.hazardType === 'hurdle' ? (
                <rect
                  x={blip.x - 9}
                  y={blip.y - 4}
                  width="18"
                  height="8"
                  rx="2"
                  fill="#38BDF8"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              ) : (
                <circle
                  cx={blip.x}
                  cy={blip.y}
                  r="6"
                  fill={severityMeta.colorHex}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Directional Audio Test Triggers */}
      <div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
          Test stereo directional audio warnings:
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { type: 'pothole', lane: 'left', label: 'Pothole L', dist: 7, sev: 'moderate' },
              { type: 'pothole', lane: 'ahead', label: 'Pothole 10m', dist: 10, sev: 'critical' },
              { type: 'hurdle', lane: 'ahead', label: 'Hurdle 8m', dist: 8, sev: 'severe' },
              { type: 'hurdle', lane: 'right', label: 'Hurdle R', dist: 5, sev: 'moderate' },
            ] as const
          ).map((item) => (
            <button
              key={`${item.type}-${item.lane}`}
              type="button"
              onClick={() => onTestAlert(item.type, item.lane, item.dist, item.sev)}
              className="px-2 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
