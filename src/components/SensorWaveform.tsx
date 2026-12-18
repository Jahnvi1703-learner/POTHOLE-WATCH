import React, { useState } from 'react';
import type { LiveSensorFrame } from '../types/telemetry';

export interface TelemetrySamplePoint {
  timeLabel: string;
  accelZ: number;
  gyroPitch: number;
  ultrasonicMeters: number;
}

interface SensorWaveformProps {
  history: TelemetrySamplePoint[];
  latestSensor: LiveSensorFrame;
}

export const SensorWaveform: React.FC<SensorWaveformProps> = ({ history, latestSensor }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 620;
  const height = 168;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const samples = history.length > 1 ? history : [
    { timeLabel: '00:00', accelZ: 1.0, gyroPitch: 0.5, ultrasonicMeters: 12.0 },
    { timeLabel: '00:01', accelZ: latestSensor.accelZ, gyroPitch: latestSensor.gyroPitch, ultrasonicMeters: latestSensor.ultrasonicAheadMeters },
  ];

  const getX = (i: number) => padLeft + (i / Math.max(1, samples.length - 1)) * plotW;
  const getYAccel = (g: number) => {
    const clamped = Math.max(0.5, Math.min(3.8, g));
    return padTop + plotH - ((clamped - 0.5) / 3.3) * plotH;
  };
  const getYDist = (m: number) => {
    const clamped = Math.max(0, Math.min(15, m));
    return padTop + plotH - (clamped / 15) * plotH;
  };

  const accelPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getYAccel(s.accelZ).toFixed(1)}`)
    .join(' ');

  const distPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getYDist(s.ultrasonicMeters).toFixed(1)}`)
    .join(' ');

  const activeIdx = hoverIdx !== null && samples[hoverIdx] ? hoverIdx : samples.length - 1;
  const activePoint = samples[activeIdx];

  const areaAccelPath = `${accelPath} L ${getX(samples.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  return (
    <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-gradient-to-br from-white via-white to-slate-50/90 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950/90 p-4 shadow-sm transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            MPU6050 Z-Axis Impact & HC-SR04 Range Stream
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Amber Gradient: Vertical Accel (g) · Cyan Dashed: Ultrasonic Clearance (m)
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            Z: {activePoint.accelZ.toFixed(2)} g
          </span>
          <span className="text-sky-600 dark:text-cyan-400 font-semibold">
            DIST: {activePoint.ultrasonicMeters.toFixed(1)} m
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            GYRO: {activePoint.gyroPitch.toFixed(1)}°/s
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 cursor-crosshair select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
            setHoverIdx(Math.round(ratio * (samples.length - 1)));
          }}
        >
          <defs>
            <linearGradient id="accelAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="accelStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
            <linearGradient id="distStrokeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {[1.0, 2.0, 3.0].map((gVal) => {
            const y = getYAccel(gVal);
            return (
              <g key={gVal}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200/80 dark:text-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[9px] font-mono"
                >
                  {gVal.toFixed(0)}g
                </text>
              </g>
            );
          })}

          {/* Baseline 1.0g axis */}
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="currentColor"
            className="text-slate-300 dark:text-slate-700"
            strokeWidth="1"
          />

          {/* Gradient area fill under Z-accel */}
          <path d={areaAccelPath} fill="url(#accelAreaGrad)" />

          {/* Ultrasonic trace */}
          <path
            d={distPath}
            fill="none"
            stroke="url(#distStrokeGrad)"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />

          {/* MPU6050 Z-accel trace */}
          <path
            d={accelPath}
            fill="none"
            stroke="url(#accelStrokeGrad)"
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Hover crosshair */}
          <line
            x1={getX(activeIdx)}
            y1={padTop}
            x2={getX(activeIdx)}
            y2={padTop + plotH}
            stroke="currentColor"
            className="text-slate-400 dark:text-slate-600"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle
            cx={getX(activeIdx)}
            cy={getYAccel(activePoint.accelZ)}
            r="4.5"
            fill="#F59E0B"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          <circle
            cx={getX(activeIdx)}
            cy={getYDist(activePoint.ultrasonicMeters)}
            r="3.5"
            fill="#06B6D4"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />

          {/* Start / End timestamps */}
          <text x={padLeft} y={height - 6} className="fill-slate-400 text-[9px] font-mono">
            {samples[0].timeLabel}
          </text>
          <text
            x={width - padRight}
            y={height - 6}
            textAnchor="end"
            className="fill-slate-400 text-[9px] font-mono"
          >
            {activePoint.timeLabel}
          </text>
        </svg>
      </div>
    </div>
  );
};
