import React, { useState } from 'react';
import { Check, Compass, Copy, MapPin, Navigation, Satellite } from 'lucide-react';
import type { LiveSensorFrame } from '../types/telemetry';

interface Neo6mGpsPanelProps {
  sensor: LiveSensorFrame;
  isRiding: boolean;
}

function formatNmeaCoord(val: number, isLat: boolean): string {
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const min = (abs - deg) * 60;
  const degPad = isLat ? String(deg).padStart(2, '0') : String(deg).padStart(3, '0');
  const minStr = min.toFixed(4).padStart(7, '0');
  const hemi = isLat ? (val >= 0 ? 'N' : 'S') : val >= 0 ? 'E' : 'W';
  return `${degPad}${minStr},${hemi}`;
}

function headingToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export const Neo6mGpsPanel: React.FC<Neo6mGpsPanelProps> = ({ sensor, isRiding }) => {
  const [copied, setCopied] = useState(false);

  const sats = sensor.gpsSatellites ?? 11;
  const altM = sensor.gpsAltitudeM ?? 198.4;
  const hdop = sensor.gpsHdop ?? 0.92;
  const fix = sensor.gpsFixQuality ?? '3D Fix';
  const knots = (sensor.speedKmh * 0.539957).toFixed(1);

  const d = new Date(sensor.timestamp);
  const utcTime =
    String(d.getUTCHours()).padStart(2, '0') +
    String(d.getUTCMinutes()).padStart(2, '0') +
    String(d.getUTCSeconds()).padStart(2, '0') +
    '.00';

  const gprmc = `$GPRMC,${utcTime},A,${formatNmeaCoord(sensor.lat, true)},${formatNmeaCoord(sensor.lng, false)},${knots},${sensor.headingDeg.toFixed(1)},181226,,,A*6B`;
  const gpgga = `$GPGGA,${utcTime},${formatNmeaCoord(sensor.lat, true)},${formatNmeaCoord(sensor.lng, false)},1,${String(sats).padStart(2, '0')},${hdop.toFixed(2)},${altM.toFixed(1)},M,-46.9,M,,*54`;

  const handleCopyCoords = () => {
    navigator.clipboard?.writeText(`${sensor.lat.toFixed(6)}, ${sensor.lng.toFixed(6)}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="relative overflow-hidden border border-sky-200/70 dark:border-sky-500/25 rounded-2xl bg-gradient-to-br from-white via-white to-cyan-50/45 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-sky-950/25 p-4 flex flex-col gap-3.5 shadow-sm">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-sky-500 to-teal-400" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-500/12 border border-sky-500/25 flex items-center justify-center text-sky-500">
            <Satellite className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              NEO-6M GPS Module
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              UART 9600 baud · {fix} · {sats} Satellites
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
              isRiding
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-sky-500/12 border-sky-500/30 text-sky-600 dark:text-sky-300'
            }`}
          >
            {isRiding ? 'NMEA LIVE' : 'LOCKED'}
          </span>
          <button
            type="button"
            onClick={handleCopyCoords}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Lat/Lng'}
          </button>
        </div>
      </div>

      {/* Primary Latitude & Longitude Readouts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin className="w-3 h-3 text-sky-500" />
              Latitude (LAT)
            </span>
            <span className="font-mono text-sky-600 dark:text-sky-400">
              {sensor.lat >= 0 ? 'NORTH' : 'SOUTH'}
            </span>
          </div>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {Math.abs(sensor.lat).toFixed(6)}° {sensor.lat >= 0 ? 'N' : 'S'}
          </p>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 font-medium">
              <Navigation className="w-3 h-3 text-cyan-500" />
              Longitude (LNG)
            </span>
            <span className="font-mono text-cyan-600 dark:text-cyan-400">
              {sensor.lng >= 0 ? 'EAST' : 'WEST'}
            </span>
          </div>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {Math.abs(sensor.lng).toFixed(6)}° {sensor.lng >= 0 ? 'E' : 'W'}
          </p>
        </div>
      </div>

      {/* Secondary NEO-6M Telemetry Readings */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="px-3 py-2 rounded-lg bg-slate-50/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Satellites</span>
          <div className="mt-0.5 flex items-center justify-between gap-1">
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {sats} SV
            </span>
            <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
              {[1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  className={`w-1 rounded-xs ${
                    sats >= bar * 2 + 2
                      ? 'bg-emerald-500'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                  style={{ height: `${bar * 25}%` }}
                />
              ))}
            </span>
          </div>
        </div>

        <div className="px-3 py-2 rounded-lg bg-slate-50/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">HDOP Accuracy</span>
          <span className="mt-0.5 block font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {hdop.toFixed(2)} (±{(hdop * 2.1).toFixed(1)}m)
          </span>
        </div>

        <div className="px-3 py-2 rounded-lg bg-slate-50/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Altitude (MSL)</span>
          <span className="mt-0.5 block font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {altM.toFixed(1)} m
          </span>
        </div>

        <div className="px-3 py-2 rounded-lg bg-slate-50/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Course & Speed</span>
          <span className="mt-0.5 inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            <Compass className="w-3 h-3 text-sky-500" />
            {Math.round(sensor.headingDeg)}° {headingToCompass(sensor.headingDeg)} · {sensor.speedKmh} km/h
          </span>
        </div>
      </div>

      {/* Live NMEA-0183 Sentence Stream */}
      <div className="rounded-xl bg-slate-950 text-sky-300 border border-slate-800 px-3 py-2 font-mono text-[11px] leading-relaxed overflow-x-auto">
        <div className="truncate">{gprmc}</div>
        <div className="truncate text-cyan-400/90">{gpgga}</div>
      </div>
    </div>
  );
};
