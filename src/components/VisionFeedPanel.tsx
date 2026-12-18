import React, { useRef, useState } from 'react';
import { Camera, RotateCcw, ScanSearch, Upload } from 'lucide-react';
import type { HazardType, LaneDirection, LiveSensorFrame } from '../types/telemetry';
import { HAZARD_TYPE_META, LANE_LABELS, SEVERITY_META } from '../utils/severityStyles';

interface VisionFeedPanelProps {
  sensor: LiveSensorFrame;
  onCaptureAndAnalyze: (sample: {
    hazardType: HazardType;
    distanceMeters: number;
    lanePosition: LaneDirection;
    depthCm: number;
    confidence: number;
    roadLabel: string;
  }) => Promise<void>;
}

const POTHOLE_CAM_IMG = '/src/assets/images/road_cam_pothole_1797585265606.jpg';
const HURDLE_CAM_IMG = '/src/assets/images/road_cam_hurdle_1797586691800.jpg';
const CLEAR_CAM_IMG = '/src/assets/images/road_cam_clear_1797585265958.jpg';

export const VisionFeedPanel: React.FC<VisionFeedPanelProps> = ({ sensor, onCaptureAndAnalyze }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewMode, setPreviewMode] = useState<'live' | 'pothole' | 'hurdle' | 'uploaded'>('live');
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<{
    url: string;
    hazardType: HazardType;
    confidence: number;
    depthCm: number;
    lane: LaneDirection;
    distanceMeters: number;
  } | null>(null);
  const [imgError, setImgError] = useState(false);

  const hazard = sensor.activeHazard;

  const effectiveHazard: {
    hazardType: HazardType;
    lanePosition: LaneDirection;
    distanceMeters: number;
    depthCm: number;
    confidence: number;
    severityLabel: string;
    severityGlyph: string;
  } | null = (() => {
    if (previewMode === 'uploaded' && uploadedPreview) {
      return {
        hazardType: uploadedPreview.hazardType,
        lanePosition: uploadedPreview.lane,
        distanceMeters: uploadedPreview.distanceMeters,
        depthCm: uploadedPreview.depthCm,
        confidence: uploadedPreview.confidence,
        severityLabel: uploadedPreview.depthCm >= 9 ? 'Severe' : 'Moderate',
        severityGlyph: uploadedPreview.depthCm >= 9 ? '▲' : '◆',
      };
    }
    if (previewMode === 'pothole') {
      return {
        hazardType: 'pothole',
        lanePosition: 'right',
        distanceMeters: 7.8,
        depthCm: 10.4,
        confidence: 95,
        severityLabel: 'Severe',
        severityGlyph: '▲',
      };
    }
    if (previewMode === 'hurdle') {
      return {
        hazardType: 'hurdle',
        lanePosition: 'ahead',
        distanceMeters: 8.6,
        depthCm: 11.2,
        confidence: 96,
        severityLabel: 'Severe',
        severityGlyph: '▲',
      };
    }
    if (hazard) {
      const m = SEVERITY_META[hazard.severity];
      return {
        hazardType: hazard.hazardType,
        lanePosition: hazard.lanePosition,
        distanceMeters: hazard.distanceMeters,
        depthCm: hazard.depthCm,
        confidence: sensor.camConfidence,
        severityLabel: m.label,
        severityGlyph: m.glyph,
      };
    }
    return null;
  })();

  const activeImgSrc = (() => {
    if (previewMode === 'uploaded' && uploadedPreview) return uploadedPreview.url;
    if (previewMode === 'pothole') return POTHOLE_CAM_IMG;
    if (previewMode === 'hurdle') return HURDLE_CAM_IMG;
    if (hazard) return hazard.hazardType === 'hurdle' ? HURDLE_CAM_IMG : POTHOLE_CAM_IMG;
    return CLEAR_CAM_IMG;
  })();

  const boxCoords = (() => {
    if (!effectiveHazard) return null;
    if (effectiveHazard.hazardType === 'hurdle') {
      return { left: '20%', top: '54%', width: '60%', height: '20%' };
    }
    if (effectiveHazard.lanePosition === 'left') {
      return { left: '16%', top: '54%', width: '25%', height: '24%' };
    }
    if (effectiveHazard.lanePosition === 'right') {
      return { left: '54%', top: '50%', width: '30%', height: '28%' };
    }
    if (effectiveHazard.lanePosition === 'beside') {
      return { left: '70%', top: '62%', width: '22%', height: '22%' };
    }
    return { left: '36%', top: '52%', width: '28%', height: '26%' };
  })();

  const handleUploadFrame = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 54;
      const ctx = canvas.getContext('2d');
      let leftDark = 0;
      let centerDark = 0;
      let rightDark = 0;
      let brightStripePixels = 0;

      if (ctx) {
        ctx.drawImage(img, 0, 0, 96, 54);
        const data = ctx.getImageData(0, 26, 96, 28).data;
        for (let y = 0; y < 28; y++) {
          for (let x = 0; x < 96; x++) {
            const idx = (y * 96 + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum < 72) {
              if (x < 32) leftDark++;
              else if (x < 64) centerDark++;
              else rightDark++;
            }
            if (r > 180 && g > 140 && b < 100) {
              brightStripePixels++;
            }
          }
        }
      }

      const hazardType: HazardType = brightStripePixels > 90 ? 'hurdle' : 'pothole';
      const maxDark = Math.max(leftDark, centerDark, rightDark);
      const lane: LaneDirection =
        hazardType === 'hurdle'
          ? 'ahead'
          : maxDark === leftDark
            ? 'left'
            : maxDark === rightDark
              ? 'right'
              : 'ahead';
      const ratio = Math.min(1, maxDark / 350);
      const depthCm = Number((5.0 + ratio * 9.0).toFixed(1));
      const confidence = Math.round(80 + ratio * 17);
      const distanceMeters = Number((4.5 + (1 - ratio) * 6.0).toFixed(1));

      setUploadedPreview({ url, hazardType, confidence, depthCm, lane, distanceMeters });
      setPreviewMode('uploaded');
      setImgError(false);

      void onCaptureAndAnalyze({
        hazardType,
        distanceMeters,
        lanePosition: lane,
        depthCm,
        confidence,
        roadLabel: 'ESP32-CAM Uploaded Frame',
      });
    };
    img.src = url;
  };

  const handleCaptureClick = async (type: HazardType) => {
    setAnalyzing(true);
    setPreviewMode(type);
    try {
      await onCaptureAndAnalyze(
        type === 'hurdle'
          ? {
              hazardType: 'hurdle',
              distanceMeters: 8.6,
              lanePosition: 'ahead',
              depthCm: 11.2,
              confidence: 96,
              roadLabel: 'ESP32-CAM Captured Speed Hurdle',
            }
          : {
              hazardType: 'pothole',
              distanceMeters: 7.8,
              lanePosition: 'right',
              depthCm: 10.4,
              confidence: 95,
              roadLabel: 'ESP32-CAM Captured Crater',
            },
      );
    } finally {
      setTimeout(() => setAnalyzing(false), 450);
    }
  };

  return (
    <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <Camera className="w-4 h-4 text-sky-600 dark:text-cyan-400" />
          <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            ESP32-CAM Capture & Analysis
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{sensor.camFps} FPS</span>
        </div>

        <div className="flex items-center gap-1.5">
          {previewMode !== 'live' && (
            <button
              type="button"
              onClick={() => setPreviewMode('live')}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Live
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadFrame}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3 h-3" />
            Analyze Photo
          </button>
        </div>
      </div>

      {/* ESP32-CAM 3-Step Pipeline Strip */}
      <div className="px-4 py-2 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono">
        <span className="text-sky-600 dark:text-cyan-400 font-semibold">
          1. ESP32 Capture
        </span>
        <span className="text-slate-400">→</span>
        <span className={effectiveHazard ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}>
          2. {analyzing ? 'Analyzing Frame...' : effectiveHazard ? `Analyzed (${HAZARD_TYPE_META[effectiveHazard.hazardType].shortLabel})` : 'Vision Scanning'}
        </span>
        <span className="text-slate-400">→</span>
        <span className={effectiveHazard ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}>
          3. Audio Alert & Log
        </span>
      </div>

      {/* Camera Viewport */}
      <div className="relative aspect-video bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src={activeImgSrc}
            alt={
              effectiveHazard
                ? `ESP32-CAM captured road view showing detected ${effectiveHazard.hazardType}`
                : 'ESP32-CAM forward road view showing clear asphalt lane'
            }
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-300 p-4 text-center">
            <Camera className="w-8 h-8 mb-2 text-slate-400" />
            <p className="text-xs font-medium">ESP32-CAM OV2640 Frame Buffer</p>
          </div>
        )}

        {/* Perspective Lane Guide Lines */}
        <svg
          viewBox="0 0 160 90"
          className="absolute inset-0 w-full h-full pointer-events-none"
          preserveAspectRatio="none"
        >
          <line x1="22" y1="90" x2="64" y2="38" stroke="rgba(56,189,248,0.45)" strokeWidth="0.6" strokeDasharray="3 2" />
          <line x1="138" y1="90" x2="96" y2="38" stroke="rgba(56,189,248,0.45)" strokeWidth="0.6" strokeDasharray="3 2" />
          <line x1="80" y1="90" x2="80" y2="38" stroke="rgba(56,189,248,0.25)" strokeWidth="0.5" strokeDasharray="2 3" />
        </svg>

        {/* Analyzed Bounding Box */}
        {boxCoords && effectiveHazard && (
          <div
            style={{
              ...boxCoords,
              borderColor: effectiveHazard.hazardType === 'hurdle' ? '#38BDF8' : '#F59E0B',
            }}
            className="absolute border-2 rounded-sm pointer-events-none transition-all duration-200"
          >
            <div
              className={`absolute -top-6 left-0 px-1.5 py-0.5 bg-slate-950/90 font-mono text-[10px] font-semibold whitespace-nowrap rounded-xs ${
                effectiveHazard.hazardType === 'hurdle' ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              {effectiveHazard.hazardType === 'hurdle' ? 'HURDLE' : 'POTHOLE'}{' '}
              {effectiveHazard.confidence}% · {effectiveHazard.distanceMeters.toFixed(1)}m{' '}
              {LANE_LABELS[effectiveHazard.lanePosition]}
            </div>
          </div>
        )}

        {/* Bottom Contrast Scrim */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3.5 py-2.5 flex items-center justify-between text-xs text-white">
          <div className="font-mono tabular-nums flex items-center gap-3">
            <span>SPEED {sensor.speedKmh} km/h</span>
            <span aria-hidden="true">·</span>
            <span>HC-SR04 {sensor.ultrasonicAheadMeters.toFixed(1)} m</span>
          </div>
          {effectiveHazard ? (
            <span
              className={`font-mono font-semibold ${
                effectiveHazard.hazardType === 'hurdle' ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              {effectiveHazard.severityGlyph} {effectiveHazard.severityLabel.toUpperCase()} (
              {effectiveHazard.depthCm.toFixed(1)} cm)
            </span>
          ) : (
            <span className="font-mono text-emerald-300">● SURFACE CLEAR</span>
          )}
        </div>
      </div>

      {/* Quick Capture & Analyze Triggers */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/50">
        <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
          <ScanSearch className="w-3.5 h-3.5 text-sky-500" />
          Capture & analyze frame:
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={analyzing}
            onClick={() => handleCaptureClick('pothole')}
            className="px-2.5 py-1 text-xs font-semibold rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:from-amber-400 hover:to-orange-400 transition-colors whitespace-nowrap shrink-0"
          >
            Capture Pothole
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => handleCaptureClick('hurdle')}
            className="px-2.5 py-1 text-xs font-semibold rounded-md bg-gradient-to-r from-sky-500 to-cyan-400 text-slate-950 hover:from-sky-400 hover:to-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Capture Hurdle
          </button>
        </div>
      </div>
    </div>
  );
};
