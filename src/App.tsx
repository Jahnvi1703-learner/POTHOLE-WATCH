import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Bike, Car, Moon, Play, Plus, Radar, Route, Square, Sun } from 'lucide-react';
import { DirectionalRadar } from './components/DirectionalRadar';
import { HardwareGuide } from './components/HardwareGuide';
import { Neo6mGpsPanel } from './components/Neo6mGpsPanel';
import { PotholeLogTable } from './components/PotholeLogTable';
import { Road3DViewport } from './components/Road3DViewport';
import { RouteMap } from './components/RouteMap';
import { SensorWaveform, type TelemetrySamplePoint } from './components/SensorWaveform';
import { SeverityAnalytics } from './components/SeverityAnalytics';
import { VisionFeedPanel } from './components/VisionFeedPanel';
import type {
  HazardType,
  LaneDirection,
  LiveSensorFrame,
  PotholeRecord,
  SeverityLevel,
  TelemetrySnapshot,
  VehicleMode,
} from './types/telemetry';
import { triggerDirectionalWarning, type AudioAlertMode } from './utils/directionalAudio';

type DashboardTab = 'cockpit' | 'routes' | 'analytics' | 'hardware';

const DEMO_CORRIDOR: Array<{ lat: number; lng: number; road: string }> = [
  { lat: 26.2239, lng: 78.1941, road: 'Thatipur Main Rd' },
  { lat: 26.2248, lng: 78.1956, road: 'Racecourse Crossing' },
  { lat: 26.2260, lng: 78.1975, road: 'Mela Ground Perimeter' },
  { lat: 26.2274, lng: 78.1999, road: 'Racecourse Rd East' },
  { lat: 26.2289, lng: 78.2024, road: 'Gole Ka Mandir Approach' },
  { lat: 26.2304, lng: 78.2049, road: 'MITS Campus Gate Rd' },
  { lat: 26.2312, lng: 78.2063, road: 'Morar Link Corridor' },
  { lat: 26.2297, lng: 78.2040, road: 'Surya Mandir Turn' },
  { lat: 26.2280, lng: 78.2011, road: 'Racecourse Rd West' },
  { lat: 26.2262, lng: 78.1980, road: 'Silver Estate Junction' },
  { lat: 26.2245, lng: 78.1952, road: 'Mayur Market Rd' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('cockpit');
  const [isDark, setIsDark] = useState(true);
  const [snapshot, setSnapshot] = useState<TelemetrySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const [selectedTripId, setSelectedTripId] = useState<string | 'all'>('all');
  const [selectedPotholeId, setSelectedPotholeId] = useState<string | null>(null);
  const [vehicleMode, setVehicleMode] = useState<VehicleMode>('car');
  const [audioMode, setAudioMode] = useState<AudioAlertMode>('voice-and-buzzer');
  const [lastSpokenAlert, setLastSpokenAlert] = useState<string | null>(null);

  const [isRiding, setIsRiding] = useState(false);
  const [waveformHistory, setWaveformHistory] = useState<TelemetrySamplePoint[]>([]);

  const simIndexRef = useRef(0);
  const simTickRef = useRef(0);
  const audioModeRef = useRef<AudioAlertMode>(audioMode);
  audioModeRef.current = audioMode;

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const appendWaveformSample = useCallback((sensor: LiveSensorFrame) => {
    const label = new Date(sensor.timestamp).toLocaleTimeString([], {
      minute: '2-digit',
      second: '2-digit',
    });
    setWaveformHistory((prev) => {
      const next = [
        ...prev,
        {
          timeLabel: label,
          accelZ: sensor.accelZ,
          gyroPitch: sensor.gyroPitch,
          ultrasonicMeters: sensor.ultrasonicAheadMeters,
        },
      ];
      return next.slice(-36);
    });
  }, []);

  // Fetch initial telemetry state and connect SSE real-time stream
  useEffect(() => {
    let mounted = true;
    fetch('/api/telemetry/state')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load telemetry state');
        return res.json();
      })
      .then((data: TelemetrySnapshot) => {
        if (!mounted) return;
        setSnapshot(data);
        setLoading(false);
        appendWaveformSample(data.latestSensor);
      })
      .catch((err) => {
        if (!mounted) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach telemetry server');
        setLoading(false);
      });

    const evtSource = new EventSource('/api/telemetry/stream');

    evtSource.onopen = () => {
      if (mounted) setSseConnected(true);
    };

    evtSource.onerror = () => {
      if (mounted) setSseConnected(false);
    };

    evtSource.addEventListener('snapshot', (e) => {
      if (!mounted) return;
      const data = JSON.parse((e as MessageEvent).data) as TelemetrySnapshot;
      setSnapshot(data);
      setLoading(false);
      appendWaveformSample(data.latestSensor);
    });

    evtSource.addEventListener('sensor_frame', (e) => {
      if (!mounted) return;
      const payload = JSON.parse((e as MessageEvent).data) as {
        sensor: LiveSensorFrame;
        activeTripId: string;
        hardwareConnected: boolean;
      };
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          latestSensor: payload.sensor,
          activeTripId: payload.activeTripId,
          hardwareConnected: payload.hardwareConnected,
        };
      });
      appendWaveformSample(payload.sensor);
    });

    evtSource.addEventListener('pothole', (e) => {
      if (!mounted) return;
      const payload = JSON.parse((e as MessageEvent).data) as {
        pothole: PotholeRecord;
        trip: TelemetrySnapshot['trips'][number];
        sensor: LiveSensorFrame;
      };
      setSnapshot((prev) => {
        if (!prev) return prev;
        const exists = prev.potholes.some((p) => p.id === payload.pothole.id);
        const potholes = exists ? prev.potholes : [payload.pothole, ...prev.potholes];
        const trips = prev.trips.map((t) => (t.id === payload.trip.id ? payload.trip : t));
        return {
          ...prev,
          potholes,
          trips,
          latestSensor: payload.sensor,
        };
      });
      setSelectedPotholeId(payload.pothole.id);
      appendWaveformSample(payload.sensor);

      const spoken = triggerDirectionalWarning(
        {
          hazardType: payload.pothole.hazardType,
          distanceMeters: payload.pothole.distanceMeters,
          lanePosition: payload.pothole.lanePosition,
          severity: payload.pothole.severity,
        },
        audioModeRef.current,
      );
      setLastSpokenAlert(spoken);
    });

    evtSource.addEventListener('trip_updated', (e) => {
      if (!mounted) return;
      const payload = JSON.parse((e as MessageEvent).data) as {
        trips: TelemetrySnapshot['trips'];
        activeTripId: string;
      };
      setSnapshot((prev) =>
        prev ? { ...prev, trips: payload.trips, activeTripId: payload.activeTripId } : prev,
      );
    });

    evtSource.addEventListener('pothole_updated', (e) => {
      if (!mounted) return;
      const payload = JSON.parse((e as MessageEvent).data) as { pothole: PotholeRecord };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              potholes: prev.potholes.map((p) =>
                p.id === payload.pothole.id ? payload.pothole : p,
              ),
            }
          : prev,
      );
    });

    evtSource.addEventListener('pothole_deleted', (e) => {
      if (!mounted) return;
      const payload = JSON.parse((e as MessageEvent).data) as { id: string };
      setSnapshot((prev) =>
        prev
          ? { ...prev, potholes: prev.potholes.filter((p) => p.id !== payload.id) }
          : prev,
      );
    });

    return () => {
      mounted = false;
      evtSource.close();
    };
  }, [appendWaveformSample]);

  // Live Ride Simulator Loop (streams realistic GPS + ultrasonic + MPU6050 + pothole events)
  useEffect(() => {
    if (!isRiding) return;

    const timer = window.setInterval(async () => {
      simTickRef.current += 1;
      const idx = simIndexRef.current % DEMO_CORRIDOR.length;
      const nextIdx = (idx + 1) % DEMO_CORRIDOR.length;
      const curr = DEMO_CORRIDOR[idx];
      const next = DEMO_CORRIDOR[nextIdx];

      const subStep = (simTickRef.current % 4) / 4;
      const lat = curr.lat + (next.lat - curr.lat) * subStep + (Math.random() - 0.5) * 0.00012;
      const lng = curr.lng + (next.lng - curr.lng) * subStep + (Math.random() - 0.5) * 0.00012;
      if (simTickRef.current % 4 === 0) {
        simIndexRef.current += 1;
      }

      const speedKmh = vehicleMode === 'bike' ? 26 + Math.round(Math.random() * 12) : 34 + Math.round(Math.random() * 14);
      const headingDeg = Math.round((Math.atan2(next.lng - curr.lng, next.lat - curr.lat) * 180) / Math.PI + 360) % 360;

      // Every 5th tick (~6.5s), simulate an ESP32-CAM frame capture -> analysis -> pothole or hurdle event
      const shouldDetect = simTickRef.current % 5 === 0;

      if (shouldDetect) {
        const lanes: LaneDirection[] = ['ahead', 'right', 'left', 'beside'];
        const lanePosition = lanes[Math.floor(Math.random() * lanes.length)];
        const hazardType: HazardType = Math.random() > 0.45 ? 'pothole' : 'hurdle';
        const distanceMeters =
          lanePosition === 'beside'
            ? Number((1.8 + Math.random() * 1.4).toFixed(1))
            : Number((4.5 + Math.random() * 6.5).toFixed(1));
        const depthCm =
          hazardType === 'hurdle'
            ? Number((6.5 + Math.random() * 6.5).toFixed(1))
            : Number((4.2 + Math.random() * 9.8).toFixed(1));
        const accelZ = Number((1.35 + depthCm * 0.14 + Math.random() * 0.35).toFixed(2));

        await fetch('/api/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat,
            lng,
            hazardType,
            distanceMeters,
            lanePosition,
            depthCm,
            widthCm: hazardType === 'hurdle' ? Math.round(90 + Math.random() * 95) : Math.round(35 + Math.random() * 55),
            accelZ,
            gyroPitch: Number((depthCm * 1.7 + Math.random() * 4).toFixed(1)),
            confidence: Math.round(88 + Math.random() * 10),
            source: 'esp32-cam',
            vehicleType: vehicleMode,
            speedKmh,
            roadLabel: curr.road,
          }),
        });
      } else {
        await fetch('/api/sensor-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat,
            lng,
            speedKmh,
            headingDeg,
            gpsSatellites: 10 + (simTickRef.current % 3),
            gpsAltitudeM: Number((197.8 + Math.sin(simTickRef.current * 0.4) * 1.6).toFixed(1)),
            gpsHdop: Number((0.88 + Math.random() * 0.22).toFixed(2)),
            gpsFixQuality: '3D Fix',
            ultrasonicAheadMeters: Number((10.5 + Math.random() * 3.5).toFixed(1)),
            ultrasonicLeftMeters: Number((2.0 + Math.random() * 0.8).toFixed(1)),
            ultrasonicRightMeters: Number((1.8 + Math.random() * 0.8).toFixed(1)),
            accelX: Number(((Math.random() - 0.5) * 0.14).toFixed(2)),
            accelY: Number(((Math.random() - 0.5) * 0.14).toFixed(2)),
            accelZ: Number((0.97 + Math.random() * 0.12).toFixed(2)),
            gyroPitch: Number((Math.random() * 2.4).toFixed(1)),
            camFps: 18,
            camDetectionActive: false,
            camConfidence: 93,
            camPipelineStage: 'scanning',
            activeHazard: null,
            appendRoutePoint: true,
          }),
        });
      }
    }, 1300);

    return () => window.clearInterval(timer);
  }, [isRiding, vehicleMode]);

  // Clear temporary activeHazard after 4.8s when idle so periodic 3D road pothole cycle resumes
  useEffect(() => {
    if (isRiding || !snapshot?.latestSensor.activeHazard) return;
    const clearTimer = window.setTimeout(() => {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              latestSensor: {
                ...prev.latestSensor,
                camDetectionActive: false,
                camPipelineStage: 'scanning',
                activeHazard: null,
              },
            }
          : prev,
      );
    }, 4800);
    return () => window.clearTimeout(clearTimer);
  }, [isRiding, snapshot?.latestSensor.activeHazard]);

  const handleToggleRide = async () => {
    if (!isRiding) {
      // Trigger one immediate audio check phrase on user click so AudioContext unlocks cleanly
      triggerDirectionalWarning(
        { hazardType: 'pothole', distanceMeters: 10, lanePosition: 'ahead', severity: 'low', force: true },
        audioMode,
      );
      setIsRiding(true);
    } else {
      setIsRiding(false);
    }
  };

  const handleStartNewTrip = async () => {
    const res = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleType: vehicleMode,
        lat: snapshot?.latestSensor.lat ?? 26.2239,
        lng: snapshot?.latestSensor.lng ?? 78.1941,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setSelectedTripId(data.trip.id);
    }
  };

  const handleTestDirectionalAlert = (
    hazardType: HazardType,
    lane: LaneDirection,
    distanceMeters: number,
    severity: SeverityLevel,
  ) => {
    const phrase = triggerDirectionalWarning(
      { hazardType, distanceMeters, lanePosition: lane, severity, force: true },
      audioMode,
    );
    setLastSpokenAlert(phrase);
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            latestSensor: {
              ...prev.latestSensor,
              camDetectionActive: true,
              camPipelineStage: 'alerted',
              activeHazard: {
                hazardType,
                distanceMeters,
                lanePosition: lane,
                severity,
                depthCm: severity === 'critical' ? 12.5 : severity === 'severe' ? 8.8 : 5.4,
              },
            },
          }
        : prev,
    );
  };

  const handleCaptureHazard = async (
    hazardType: HazardType,
    lane: LaneDirection,
    distanceMeters: number,
    severity: SeverityLevel,
  ) => {
    const depthCm = severity === 'critical' ? 12.4 : severity === 'severe' ? 8.9 : 5.6;
    handleTestDirectionalAlert(hazardType, lane, distanceMeters, severity);

    await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: (snapshot?.latestSensor.lat ?? 26.2239) + (Math.random() - 0.5) * 0.0006,
        lng: (snapshot?.latestSensor.lng ?? 78.1941) + (Math.random() - 0.5) * 0.0006,
        hazardType,
        distanceMeters,
        lanePosition: lane,
        depthCm,
        widthCm: hazardType === 'hurdle' ? 140 : 62,
        accelZ: severity === 'critical' ? 2.65 : severity === 'severe' ? 2.05 : 1.55,
        gyroPitch: severity === 'critical' ? 24.5 : 15.2,
        confidence: 95,
        source: 'esp32-cam',
        vehicleType: vehicleMode,
        roadLabel: hazardType === 'hurdle' ? '3D Car Cam Hurdle Capture' : '3D Car Cam Pothole Capture',
      }),
    });
  };

  const handleReplayPotholeAlert = (pothole: PotholeRecord) => {
    const phrase = triggerDirectionalWarning(
      {
        hazardType: pothole.hazardType,
        distanceMeters: pothole.distanceMeters,
        lanePosition: pothole.lanePosition,
        severity: pothole.severity,
        force: true,
      },
      audioMode,
    );
    setLastSpokenAlert(phrase);
    setSelectedPotholeId(pothole.id);
  };

  const handleUpdatePotholeStatus = async (id: string, status: PotholeRecord['status']) => {
    await fetch(`/api/potholes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  };

  const handleDeletePothole = async (id: string) => {
    await fetch(`/api/potholes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (selectedPotholeId === id) setSelectedPotholeId(null);
  };

  const handleSendHardwarePacket = async (payload: {
    hazardType: HazardType;
    distanceMeters: number;
    lanePosition: LaneDirection;
    depthCm: number;
    accelZ: number;
    roadLabel: string;
  }) => {
    await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        lat: (snapshot?.latestSensor.lat ?? 26.2239) + (Math.random() - 0.5) * 0.001,
        lng: (snapshot?.latestSensor.lng ?? 78.1941) + (Math.random() - 0.5) * 0.001,
        vehicleType: vehicleMode,
        source: 'fused',
        fromHardware: true,
      }),
    });
  };

  const handleCaptureAndAnalyze = async (sample: {
    hazardType: HazardType;
    distanceMeters: number;
    lanePosition: LaneDirection;
    depthCm: number;
    confidence: number;
    roadLabel: string;
  }) => {
    await fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: snapshot?.latestSensor.lat ?? 26.2239,
        lng: snapshot?.latestSensor.lng ?? 78.1941,
        hazardType: sample.hazardType,
        distanceMeters: sample.distanceMeters,
        lanePosition: sample.lanePosition,
        depthCm: sample.depthCm,
        widthCm: sample.hazardType === 'hurdle' ? 145 : 58,
        accelZ: Number((1.2 + sample.depthCm * 0.13).toFixed(2)),
        confidence: sample.confidence,
        source: 'esp32-cam',
        vehicleType: vehicleMode,
        roadLabel: sample.roadLabel,
      }),
    });
  };

  const visiblePotholes = useMemo(() => {
    if (!snapshot) return [];
    if (selectedTripId === 'all') return snapshot.potholes;
    return snapshot.potholes.filter((p) => p.tripId === selectedTripId);
  }, [snapshot, selectedTripId]);

  const kpis = useMemo(() => {
    if (!snapshot) {
      return {
        totalHazards: 0,
        totalPotholes: 0,
        totalHurdles: 0,
        criticalSevereCount: 0,
        totalDistanceKm: 0,
        tripCount: 0,
        meanAccelZ: 1.0,
        meanDepthCm: 0,
      };
    }
    const totalPotholes = visiblePotholes.filter((p) => p.hazardType === 'pothole').length;
    const totalHurdles = visiblePotholes.filter((p) => p.hazardType === 'hurdle').length;
    const criticalSevereCount = visiblePotholes.filter(
      (p) => p.severity === 'critical' || p.severity === 'severe',
    ).length;
    const relevantTrips =
      selectedTripId === 'all'
        ? snapshot.trips
        : snapshot.trips.filter((t) => t.id === selectedTripId);
    const totalDistanceKm = relevantTrips.reduce((acc, t) => acc + t.distanceKm, 0);
    const meanAccelZ =
      visiblePotholes.length > 0
        ? visiblePotholes.reduce((acc, p) => acc + p.peakAccelZ, 0) / visiblePotholes.length
        : 1.0;
    const meanDepthCm =
      visiblePotholes.length > 0
        ? visiblePotholes.reduce((acc, p) => acc + p.depthCm, 0) / visiblePotholes.length
        : 0;

    return {
      totalHazards: visiblePotholes.length,
      totalPotholes,
      totalHurdles,
      criticalSevereCount,
      totalDistanceKm,
      tripCount: relevantTrips.length,
      meanAccelZ,
      meanDepthCm,
    };
  }, [snapshot, visiblePotholes, selectedTripId]);

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 dark:bg-[#050812] text-slate-900 dark:text-slate-100 transition-colors duration-300 overflow-x-clip">
      {/* Subtle Telemetry Grid & Ambient Radial Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-telemetry-grid opacity-80 dark:opacity-100"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,rgba(14,165,233,0.16),rgba(245,158,11,0.06)_50%,transparent_80%)] dark:bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,rgba(14,165,233,0.22),rgba(250,204,21,0.07)_55%,transparent_82%)]"
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#070B16]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element animated brand wordmark with custom radar-road emblem */}
          <button
            type="button"
            onClick={() => setActiveTab('cockpit')}
            className="group relative inline-flex items-center gap-2.5 py-1 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none"
          >
            <span className="relative flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500/20 via-cyan-500/15 to-amber-500/20 border border-sky-400/40 shadow-[0_0_16px_rgba(56,189,248,0.28)]">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="rgba(56,189,248,0.35)" strokeWidth="1.4" />
                <path
                  d="M12 3 A9 9 0 0 1 20.5 9"
                  stroke="#22d3ee"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="animate-emblem-spin"
                />
                <path
                  d="M7.5 18L10 9.5M16.5 18L14 9.5"
                  stroke="#94a3b8"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <ellipse cx="12" cy="14.5" rx="2.6" ry="1.35" fill="#f59e0b" />
              </svg>
            </span>
            <span className="relative flex flex-col items-start leading-none">
              <span className="font-masthead text-xl sm:text-2xl font-black tracking-[0.04em] uppercase bg-gradient-to-r from-sky-600 via-cyan-400 via-amber-400 to-sky-600 dark:from-sky-300 dark:via-cyan-200 dark:via-amber-300 dark:to-sky-300 bg-clip-text text-transparent animate-brand-shimmer drop-shadow-[0_0_12px_rgba(56,189,248,0.3)]">
                POTHOLE WATCH
              </span>
              <span className="mt-0.5 h-[2px] w-full rounded-full bg-gradient-to-r from-sky-500 via-amber-400 to-cyan-400 opacity-85 group-hover:opacity-100 transition-opacity animate-brand-shimmer" />
            </span>
          </button>

          {/* Zone 2: 4 single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'cockpit', label: 'Live Cockpit' },
                { id: 'routes', label: 'Route & Logs' },
                { id: 'analytics', label: 'Severity Analysis' },
                { id: 'hardware', label: 'Hardware & Firmware' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-cyan-500 text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleRide}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 whitespace-nowrap shrink-0 shadow-sm ${
                isRiding
                  ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white hover:from-rose-500 hover:to-orange-400'
                  : 'bg-gradient-to-r from-sky-600 via-cyan-500 to-teal-500 text-white dark:text-slate-950 hover:from-sky-500 hover:to-teal-400'
              }`}
            >
              {isRiding ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isRiding ? 'Stop Live Ride' : 'Start Live Ride'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Bar (compact single-line scroll on narrow viewports) */}
      <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 flex items-center gap-3 overflow-x-auto">
        {(
          [
            { id: 'cockpit', label: 'Live Cockpit' },
            { id: 'routes', label: 'Route & Logs' },
            { id: 'analytics', label: 'Severity Analysis' },
            { id: 'hardware', label: 'Hardware' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Workspace */}
      <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Workspace Toolbar (Mode switches, trip selector, connection state, theme switch) */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {sseConnected ? '● Telemetry Stream Live' : '○ Connecting Stream'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isRiding
                ? 'Ride Simulation Active (ESP32-CAM + HC-SR04 + MPU6050)'
                : snapshot?.hardwareConnected
                  ? 'Hardware Node Streaming'
                  : 'Hardware Standby · Ready for Live Ride or ESP32 POST'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Vehicle Mount Selector (Car Mount First) */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setVehicleMode('car')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  vehicleMode === 'car'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Car className="w-3.5 h-3.5" />
                Car Mount
              </button>
              <button
                type="button"
                onClick={() => setVehicleMode('bike')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  vehicleMode === 'bike'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                Bike Mount
              </button>
            </div>

            {/* Trip Filter */}
            <select
              aria-label="Select trip session"
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Trips ({snapshot?.trips.length ?? 0})</option>
              {snapshot?.trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleStartNewTrip}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Trip
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to daylight mode' : 'Switch to night ride mode'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Loading / Error State */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
              />
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm">
            {errorMsg}
          </div>
        )}

        {snapshot && !loading && (
          <>
            {/* 4-Column KPI Strip with Luminous Gradient Borders & Vector Graphics */}
            <section
              aria-label="Telemetry Summary Metrics"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <div className="relative overflow-hidden border border-rose-200/70 dark:border-rose-500/25 rounded-2xl bg-gradient-to-br from-white via-white to-rose-50/50 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-rose-950/25 p-4 shadow-sm hover:shadow-[0_10px_28px_-12px_rgba(244,63,94,0.45)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-rose-500 via-amber-400 to-transparent" />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Analyzed Road Hazards
                  </p>
                  <span className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums bg-gradient-to-r from-slate-900 to-rose-700 dark:from-white dark:to-rose-200 bg-clip-text text-transparent">
                    {kpis.totalHazards}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    {kpis.totalPotholes} potholes · {kpis.totalHurdles} hurdles
                  </span>
                </div>
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-mono tabular-nums">
                  {kpis.criticalSevereCount} critical or severe alerts
                </p>
              </div>

              <div className="relative overflow-hidden border border-sky-200/70 dark:border-sky-500/25 rounded-2xl bg-gradient-to-br from-white via-white to-sky-50/50 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-sky-950/30 p-4 shadow-sm hover:shadow-[0_10px_28px_-12px_rgba(14,165,233,0.45)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-500 via-cyan-400 to-transparent" />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Surveyed Distance & Trips
                  </p>
                  <span className="w-7 h-7 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500">
                    <Route className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums bg-gradient-to-r from-sky-700 to-cyan-500 dark:from-sky-300 dark:to-cyan-300 bg-clip-text text-transparent">
                    {kpis.totalDistanceKm.toFixed(1)}
                  </span>
                  <span className="text-xs font-mono text-slate-400">km</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  {kpis.tripCount} recorded trips
                </p>
              </div>

              <div className="relative overflow-hidden border border-amber-200/70 dark:border-amber-500/25 rounded-2xl bg-gradient-to-br from-white via-white to-amber-50/50 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-amber-950/25 p-4 shadow-sm hover:shadow-[0_10px_28px_-12px_rgba(245,158,11,0.45)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-500 via-orange-400 to-transparent" />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Mean Impact & Crater Depth
                  </p>
                  <span className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                    <Activity className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums bg-gradient-to-r from-amber-600 to-orange-500 dark:from-amber-300 dark:to-orange-300 bg-clip-text text-transparent">
                    {kpis.meanAccelZ.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono text-slate-400">g peak Z</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  Avg depth {kpis.meanDepthCm.toFixed(1)} cm
                </p>
              </div>

              <div className="relative overflow-hidden border border-teal-200/70 dark:border-teal-500/25 rounded-2xl bg-gradient-to-br from-white via-white to-teal-50/50 dark:from-slate-900/95 dark:via-slate-900/95 dark:to-teal-950/30 p-4 shadow-sm hover:shadow-[0_10px_28px_-12px_rgba(20,184,166,0.45)] transition-all duration-200 hover:-translate-y-0.5">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-teal-400 to-transparent" />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Forward Sensor Clearance
                  </p>
                  <span className="w-7 h-7 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-500">
                    <Radar className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums bg-gradient-to-r from-cyan-600 to-teal-500 dark:from-cyan-300 dark:to-emerald-300 bg-clip-text text-transparent">
                    {snapshot.latestSensor.ultrasonicAheadMeters.toFixed(1)}
                  </span>
                  <span className="text-xs font-mono text-slate-400">m ahead</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  Speed {snapshot.latestSensor.speedKmh} km/h · ESP32-CAM {snapshot.latestSensor.camConfidence}%
                </p>
              </div>
            </section>

            {/* Tab Views */}
            {activeTab === 'cockpit' && (
              <div className="space-y-5">
                <Road3DViewport
                  sensor={snapshot.latestSensor}
                  vehicleMode={vehicleMode}
                  isRiding={isRiding}
                  isDark={isDark}
                  onCaptureHazard={handleCaptureHazard}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <div className="lg:col-span-7 flex flex-col gap-5">
                    <RouteMap
                      trips={snapshot.trips}
                      selectedTripId={selectedTripId}
                      potholes={snapshot.potholes}
                      latestSensor={snapshot.latestSensor}
                      selectedPotholeId={selectedPotholeId}
                      onSelectPothole={(p) => setSelectedPotholeId(p.id)}
                      onReplayAlert={handleReplayPotholeAlert}
                      isDark={isDark}
                      heightClass="h-[380px]"
                    />
                    <SensorWaveform
                      history={waveformHistory}
                      latestSensor={snapshot.latestSensor}
                    />
                    <Neo6mGpsPanel
                      sensor={snapshot.latestSensor}
                      isRiding={isRiding}
                    />
                  </div>

                  <div className="lg:col-span-5 flex flex-col gap-5">
                    <DirectionalRadar
                      sensor={snapshot.latestSensor}
                      vehicleMode={vehicleMode}
                      audioMode={audioMode}
                      onChangeAudioMode={setAudioMode}
                      onTestAlert={handleTestDirectionalAlert}
                      lastSpokenAlert={lastSpokenAlert}
                    />
                    <VisionFeedPanel
                      sensor={snapshot.latestSensor}
                      onCaptureAndAnalyze={handleCaptureAndAnalyze}
                    />
                  </div>
                </div>

                <PotholeLogTable
                  potholes={visiblePotholes}
                  selectedPotholeId={selectedPotholeId}
                  onSelectPothole={(p) => setSelectedPotholeId(p.id)}
                  onReplayAlert={handleReplayPotholeAlert}
                  onUpdateStatus={handleUpdatePotholeStatus}
                  onDeletePothole={handleDeletePothole}
                />
              </div>
            )}

            {activeTab === 'routes' && (
              <div className="space-y-5">
                <RouteMap
                  trips={snapshot.trips}
                  selectedTripId={selectedTripId}
                  potholes={snapshot.potholes}
                  latestSensor={snapshot.latestSensor}
                  selectedPotholeId={selectedPotholeId}
                  onSelectPothole={(p) => setSelectedPotholeId(p.id)}
                  onReplayAlert={handleReplayPotholeAlert}
                  isDark={isDark}
                  heightClass="h-[480px]"
                />
                <PotholeLogTable
                  potholes={visiblePotholes}
                  selectedPotholeId={selectedPotholeId}
                  onSelectPothole={(p) => setSelectedPotholeId(p.id)}
                  onReplayAlert={handleReplayPotholeAlert}
                  onUpdateStatus={handleUpdatePotholeStatus}
                  onDeletePothole={handleDeletePothole}
                />
              </div>
            )}

            {activeTab === 'analytics' && (
              <SeverityAnalytics potholes={visiblePotholes} trips={snapshot.trips} />
            )}

            {activeTab === 'hardware' && (
              <HardwareGuide
                onSendHardwarePacket={handleSendHardwarePacket}
                hardwareConnected={snapshot.hardwareConnected}
                lastHardwarePacketAt={snapshot.lastHardwarePacketAt}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
