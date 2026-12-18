import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  DetectionSource,
  HazardType,
  LaneDirection,
  LiveSensorFrame,
  PotholeRecord,
  SeverityLevel,
  TelemetrySnapshot,
  TripSession,
  VehicleMode,
} from './src/types/telemetry.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'telemetry-store.json');

function classifySeverity(depthCm: number, peakAccelZ: number): SeverityLevel {
  const score = depthCm * 1.4 + Math.max(0, peakAccelZ - 1.0) * 6.5;
  if (score >= 22 || depthCm >= 12) return 'critical';
  if (score >= 14 || depthCm >= 8) return 'severe';
  if (score >= 7 || depthCm >= 4.5) return 'moderate';
  return 'low';
}

function buildAnalysisSummary(
  hazardType: HazardType,
  depthCm: number,
  widthCm: number,
  lanePosition: LaneDirection,
  distanceMeters: number,
): string {
  if (hazardType === 'hurdle') {
    return `ESP32-CAM detected raised hurdle (${depthCm.toFixed(1)}cm height × ${widthCm}cm span) at ${distanceMeters.toFixed(1)}m ${lanePosition}`;
  }
  return `ESP32-CAM segmented asphalt crater (${depthCm.toFixed(1)}cm depth × ${widthCm}cm width) at ${distanceMeters.toFixed(1)}m ${lanePosition}`;
}

function createInitialData(): TelemetrySnapshot {
  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;

  const trip1Route = [
    { lat: 26.2302, lng: 78.2044, timestamp: new Date(now - 26 * hr).toISOString(), speedKmh: 34 },
    { lat: 26.2286, lng: 78.2018, timestamp: new Date(now - 26 * hr + 2 * min).toISOString(), speedKmh: 38 },
    { lat: 26.2264, lng: 78.1981, timestamp: new Date(now - 26 * hr + 5 * min).toISOString(), speedKmh: 32 },
    { lat: 26.2241, lng: 78.1945, timestamp: new Date(now - 26 * hr + 8 * min).toISOString(), speedKmh: 27 },
    { lat: 26.2215, lng: 78.1902, timestamp: new Date(now - 26 * hr + 12 * min).toISOString(), speedKmh: 36 },
    { lat: 26.2189, lng: 78.1864, timestamp: new Date(now - 26 * hr + 16 * min).toISOString(), speedKmh: 30 },
  ];

  const trip2Route = [
    { lat: 26.2189, lng: 78.1864, timestamp: new Date(now - 8 * hr).toISOString(), speedKmh: 38 },
    { lat: 26.2168, lng: 78.1835, timestamp: new Date(now - 8 * hr + 3 * min).toISOString(), speedKmh: 42 },
    { lat: 26.2143, lng: 78.1806, timestamp: new Date(now - 8 * hr + 7 * min).toISOString(), speedKmh: 33 },
    { lat: 26.2121, lng: 78.1778, timestamp: new Date(now - 8 * hr + 11 * min).toISOString(), speedKmh: 27 },
    { lat: 26.2098, lng: 78.1752, timestamp: new Date(now - 8 * hr + 15 * min).toISOString(), speedKmh: 31 },
  ];

  const trip3Route = [
    { lat: 26.2314, lng: 78.2068, timestamp: new Date(now - 14 * min).toISOString(), speedKmh: 34 },
    { lat: 26.2294, lng: 78.2036, timestamp: new Date(now - 11 * min).toISOString(), speedKmh: 37 },
    { lat: 26.2275, lng: 78.2003, timestamp: new Date(now - 8 * min).toISOString(), speedKmh: 31 },
    { lat: 26.2257, lng: 78.1972, timestamp: new Date(now - 5 * min).toISOString(), speedKmh: 35 },
    { lat: 26.2239, lng: 78.1941, timestamp: new Date(now - 2 * min).toISOString(), speedKmh: 33 },
  ];

  const potholes: PotholeRecord[] = [
    {
      id: 'HZ-1041',
      tripId: 'TRP-01',
      timestamp: new Date(now - 26 * hr + 3 * min).toISOString(),
      lat: 26.2279,
      lng: 78.2006,
      distanceMeters: 9.2,
      lanePosition: 'right',
      hazardType: 'pothole',
      severity: 'severe',
      depthCm: 9.4,
      widthCm: 48,
      peakAccelZ: 2.38,
      gyroPitchDeg: 18.4,
      ultrasonicDipCm: 9.1,
      confidence: 94,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Gole Ka Mandir Rd',
      speedKmh: 34,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (9.4cm depth × 48cm width) at 9.2m right',
      status: 'confirmed',
    },
    {
      id: 'HZ-1042',
      tripId: 'TRP-01',
      timestamp: new Date(now - 26 * hr + 6 * min).toISOString(),
      lat: 26.2256,
      lng: 78.1969,
      distanceMeters: 8.0,
      lanePosition: 'ahead',
      hazardType: 'hurdle',
      severity: 'severe',
      depthCm: 10.5,
      widthCm: 180,
      peakAccelZ: 2.42,
      gyroPitchDeg: 19.6,
      ultrasonicDipCm: 10.2,
      confidence: 96,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Racecourse Speed Breaker',
      speedKmh: 28,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM detected unmarked raised speed hurdle (10.5cm height × 180cm span) at 8.0m ahead',
      status: 'confirmed',
    },
    {
      id: 'HZ-1043',
      tripId: 'TRP-01',
      timestamp: new Date(now - 26 * hr + 9 * min).toISOString(),
      lat: 26.2233,
      lng: 78.1932,
      distanceMeters: 5.8,
      lanePosition: 'left',
      hazardType: 'pothole',
      severity: 'moderate',
      depthCm: 5.6,
      widthCm: 34,
      peakAccelZ: 1.74,
      gyroPitchDeg: 11.2,
      ultrasonicDipCm: 5.3,
      confidence: 89,
      source: 'esp32-cam',
      vehicleType: 'car',
      roadLabel: 'Thatipur Crossing',
      speedKmh: 26,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (5.6cm depth × 34cm width) at 5.8m left',
      status: 'confirmed',
    },
    {
      id: 'HZ-1044',
      tripId: 'TRP-01',
      timestamp: new Date(now - 26 * hr + 13 * min).toISOString(),
      lat: 26.2202,
      lng: 78.1884,
      distanceMeters: 3.4,
      lanePosition: 'beside',
      hazardType: 'hurdle',
      severity: 'low',
      depthCm: 6.2,
      widthCm: 65,
      peakAccelZ: 1.32,
      gyroPitchDeg: 6.4,
      ultrasonicDipCm: 6.0,
      confidence: 86,
      source: 'esp32-cam',
      vehicleType: 'car',
      roadLabel: 'Station Barrier Cone',
      speedKmh: 33,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM detected lane divider hurdle (6.2cm height × 65cm span) at 3.4m beside',
      status: 'repaired',
    },
    {
      id: 'HZ-1045',
      tripId: 'TRP-02',
      timestamp: new Date(now - 8 * hr + 4 * min).toISOString(),
      lat: 26.2162,
      lng: 78.1828,
      distanceMeters: 10.4,
      lanePosition: 'ahead',
      hazardType: 'pothole',
      severity: 'critical',
      depthCm: 13.8,
      widthCm: 64,
      peakAccelZ: 3.12,
      gyroPitchDeg: 27.6,
      ultrasonicDipCm: 13.2,
      confidence: 97,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Padav Flyover Exit',
      speedKmh: 40,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (13.8cm depth × 64cm width) at 10.4m ahead',
      status: 'confirmed',
    },
    {
      id: 'HZ-1046',
      tripId: 'TRP-02',
      timestamp: new Date(now - 8 * hr + 8 * min).toISOString(),
      lat: 26.2138,
      lng: 78.1799,
      distanceMeters: 6.9,
      lanePosition: 'right',
      hazardType: 'hurdle',
      severity: 'moderate',
      depthCm: 8.4,
      widthCm: 110,
      peakAccelZ: 1.88,
      gyroPitchDeg: 12.9,
      ultrasonicDipCm: 8.1,
      confidence: 91,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Phoolbagh Barricade',
      speedKmh: 31,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM detected road hurdle obstacle (8.4cm height × 110cm span) at 6.9m right',
      status: 'unverified',
    },
    {
      id: 'HZ-1047',
      tripId: 'TRP-02',
      timestamp: new Date(now - 8 * hr + 12 * min).toISOString(),
      lat: 26.2111,
      lng: 78.1767,
      distanceMeters: 8.6,
      lanePosition: 'left',
      hazardType: 'pothole',
      severity: 'critical',
      depthCm: 14.5,
      widthCm: 71,
      peakAccelZ: 3.34,
      gyroPitchDeg: 29.1,
      ultrasonicDipCm: 14.0,
      confidence: 98,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Lashkar Main Corridor',
      speedKmh: 26,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (14.5cm depth × 71cm width) at 8.6m left',
      status: 'confirmed',
    },
    {
      id: 'HZ-1048',
      tripId: 'TRP-03',
      timestamp: new Date(now - 12 * min).toISOString(),
      lat: 26.2301,
      lng: 78.2048,
      distanceMeters: 9.8,
      lanePosition: 'right',
      hazardType: 'pothole',
      severity: 'moderate',
      depthCm: 6.1,
      widthCm: 37,
      peakAccelZ: 1.84,
      gyroPitchDeg: 12.1,
      ultrasonicDipCm: 5.8,
      confidence: 92,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'MITS Campus Gate Rd',
      speedKmh: 33,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (6.1cm depth × 37cm width) at 9.8m right',
      status: 'confirmed',
    },
    {
      id: 'HZ-1049',
      tripId: 'TRP-03',
      timestamp: new Date(now - 9 * min).toISOString(),
      lat: 26.2281,
      lng: 78.2014,
      distanceMeters: 10.0,
      lanePosition: 'ahead',
      hazardType: 'hurdle',
      severity: 'severe',
      depthCm: 11.2,
      widthCm: 175,
      peakAccelZ: 2.52,
      gyroPitchDeg: 21.0,
      ultrasonicDipCm: 10.8,
      confidence: 96,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Racecourse Speed Hurdle',
      speedKmh: 30,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM detected raised speed breaker hurdle (11.2cm height × 175cm span) at 10.0m ahead',
      status: 'confirmed',
    },
    {
      id: 'HZ-1050',
      tripId: 'TRP-03',
      timestamp: new Date(now - 6 * min).toISOString(),
      lat: 26.2263,
      lng: 78.1982,
      distanceMeters: 4.5,
      lanePosition: 'beside',
      hazardType: 'pothole',
      severity: 'low',
      depthCm: 3.7,
      widthCm: 25,
      peakAccelZ: 1.41,
      gyroPitchDeg: 7.2,
      ultrasonicDipCm: 3.5,
      confidence: 85,
      source: 'mpu6050',
      vehicleType: 'car',
      roadLabel: 'Mela Ground Perimeter',
      speedKmh: 34,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (3.7cm depth × 25cm width) at 4.5m beside',
      status: 'unverified',
    },
    {
      id: 'HZ-1051',
      tripId: 'TRP-03',
      timestamp: new Date(now - 3 * min).toISOString(),
      lat: 26.2244,
      lng: 78.1950,
      distanceMeters: 8.1,
      lanePosition: 'right',
      hazardType: 'pothole',
      severity: 'critical',
      depthCm: 12.6,
      widthCm: 62,
      peakAccelZ: 2.95,
      gyroPitchDeg: 25.4,
      ultrasonicDipCm: 12.1,
      confidence: 97,
      source: 'fused',
      vehicleType: 'car',
      roadLabel: 'Thatipur Junction',
      speedKmh: 29,
      capturedViaEspCam: true,
      analysisSummary: 'ESP32-CAM segmented asphalt crater (12.6cm depth × 62cm width) at 8.1m right',
      status: 'confirmed',
    },
  ];

  const trips: TripSession[] = [
    {
      id: 'TRP-01',
      name: 'Morning Campus Car Survey',
      vehicleType: 'car',
      startedAt: new Date(now - 26 * hr).toISOString(),
      endedAt: new Date(now - 26 * hr + 17 * min).toISOString(),
      status: 'completed',
      distanceKm: 4.6,
      potholeCount: 2,
      hurdleCount: 2,
      avgSpeedKmh: 31.4,
      maxImpactG: 2.42,
      routePoints: trip1Route,
    },
    {
      id: 'TRP-02',
      name: 'Evening Arterial Car Run',
      vehicleType: 'car',
      startedAt: new Date(now - 8 * hr).toISOString(),
      endedAt: new Date(now - 8 * hr + 16 * min).toISOString(),
      status: 'completed',
      distanceKm: 5.2,
      potholeCount: 2,
      hurdleCount: 1,
      avgSpeedKmh: 34.2,
      maxImpactG: 3.34,
      routePoints: trip2Route,
    },
    {
      id: 'TRP-03',
      name: 'Live Corridor Car Survey',
      vehicleType: 'car',
      startedAt: new Date(now - 14 * min).toISOString(),
      endedAt: null,
      status: 'active',
      distanceKm: 2.8,
      potholeCount: 3,
      hurdleCount: 1,
      avgSpeedKmh: 33.8,
      maxImpactG: 2.95,
      routePoints: trip3Route,
    },
  ];

  return {
    trips,
    activeTripId: 'TRP-03',
    potholes,
    latestSensor: {
      timestamp: new Date(now).toISOString(),
      lat: 26.2239,
      lng: 78.1941,
      speedKmh: 34,
      headingDeg: 228,
      gpsSatellites: 11,
      gpsAltitudeM: 198.4,
      gpsHdop: 0.92,
      gpsFixQuality: '3D Fix',
      ultrasonicAheadMeters: 11.4,
      ultrasonicLeftMeters: 2.4,
      ultrasonicRightMeters: 1.9,
      accelX: 0.04,
      accelY: -0.02,
      accelZ: 1.02,
      gyroPitch: 1.4,
      camFps: 18,
      camDetectionActive: false,
      camConfidence: 94,
      camPipelineStage: 'scanning',
      activeHazard: null,
    },
    hardwareConnected: false,
    lastHardwarePacketAt: null,
  };
}

function normalizeSnapshot(parsed: TelemetrySnapshot): TelemetrySnapshot {
  const potholes = parsed.potholes.map((p) => {
    const hazardType: HazardType = p.hazardType === 'hurdle' ? 'hurdle' : 'pothole';
    return {
      ...p,
      hazardType,
      capturedViaEspCam: p.capturedViaEspCam ?? true,
      analysisSummary:
        p.analysisSummary ??
        buildAnalysisSummary(hazardType, p.depthCm, p.widthCm, p.lanePosition, p.distanceMeters),
    };
  });

  // If old seed had zero hurdles, inject two realistic hurdle records so both hazard types are visible immediately
  const hasHurdles = potholes.some((p) => p.hazardType === 'hurdle');
  if (!hasHurdles && potholes.length > 0) {
    const samplePothole = potholes[0];
    potholes.splice(1, 0, {
      ...samplePothole,
      id: 'HZ-1091',
      hazardType: 'hurdle',
      lanePosition: 'ahead',
      distanceMeters: 8.4,
      depthCm: 10.2,
      widthCm: 170,
      severity: 'severe',
      roadLabel: 'Racecourse Speed Hurdle',
      analysisSummary:
        'ESP32-CAM detected raised speed breaker hurdle (10.2cm height × 170cm span) at 8.4m ahead',
    });
  }

  const trips = parsed.trips.map((t) => {
    const tripHazards = potholes.filter((p) => p.tripId === t.id);
    return {
      ...t,
      potholeCount: tripHazards.filter((p) => p.hazardType === 'pothole').length,
      hurdleCount: tripHazards.filter((p) => p.hazardType === 'hurdle').length,
    };
  });

  return {
    ...parsed,
    potholes,
    trips,
    latestSensor: {
      ...parsed.latestSensor,
      gpsSatellites: parsed.latestSensor?.gpsSatellites ?? 11,
      gpsAltitudeM: parsed.latestSensor?.gpsAltitudeM ?? 198.4,
      gpsHdop: parsed.latestSensor?.gpsHdop ?? 0.92,
      gpsFixQuality: parsed.latestSensor?.gpsFixQuality ?? '3D Fix',
      camPipelineStage: parsed.latestSensor?.camPipelineStage ?? 'scanning',
    },
  };
}

function loadStore(): TelemetrySnapshot {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as TelemetrySnapshot;
      if (parsed && Array.isArray(parsed.trips) && Array.isArray(parsed.potholes)) {
        return normalizeSnapshot(parsed);
      }
    }
  } catch (err) {
    console.error('Failed to read telemetry store, using initial dataset:', err);
  }
  const initial = createInitialData();
  saveStore(initial);
  return initial;
}

function saveStore(snapshot: TelemetrySnapshot): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist telemetry store:', err);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const store: TelemetrySnapshot = loadStore();
  const sseClients = new Set<express.Response>();

  const broadcast = (event: string, payload: unknown) => {
    const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      res.write(serialized);
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', trips: store.trips.length, hazards: store.potholes.length });
  });

  app.get('/api/telemetry/state', (_req, res) => {
    res.json(store);
  });

  app.get('/api/telemetry/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: snapshot\ndata: ${JSON.stringify(store)}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Ingestion endpoint for ESP32-CAM / Arduino UNO or Live Simulation (Potholes & Hurdles)
  app.post('/api/telemetry', (req, res) => {
    const body = req.body ?? {};
    const nowIso = new Date().toISOString();

    const lat = Number(body.lat ?? store.latestSensor.lat);
    const lng = Number(body.lng ?? store.latestSensor.lng);
    const distanceMeters = Math.max(0.5, Math.min(25, Number(body.distanceMeters ?? 8.5)));
    const hazardType: HazardType = body.hazardType === 'hurdle' ? 'hurdle' : 'pothole';
    const depthCm = Math.max(1.5, Math.min(35, Number(body.depthCm ?? 7.2)));
    const widthCm = Math.max(
      10,
      Math.min(220, Number(body.widthCm ?? Math.round(depthCm * (hazardType === 'hurdle' ? 14 : 5.2)))),
    );
    const peakAccelZ = Math.max(1.0, Math.min(6.0, Number(body.accelZ ?? 2.15)));
    const gyroPitchDeg = Math.max(0, Math.min(90, Number(body.gyroPitch ?? 15.2)));
    const ultrasonicDipCm = Math.max(0, Math.min(35, Number(body.ultrasonicDipCm ?? depthCm * 0.95)));
    const confidence = Math.max(40, Math.min(100, Number(body.confidence ?? 92)));
    const speedKmh = Math.max(0, Math.min(140, Number(body.speedKmh ?? store.latestSensor.speedKmh)));

    const allowedLanes: LaneDirection[] = ['ahead', 'left', 'right', 'beside'];
    const lanePosition: LaneDirection = allowedLanes.includes(body.lanePosition)
      ? body.lanePosition
      : 'ahead';

    const allowedSources: DetectionSource[] = ['esp32-cam', 'ultrasonic', 'mpu6050', 'fused'];
    const source: DetectionSource = allowedSources.includes(body.source) ? body.source : 'esp32-cam';

    const targetTrip =
      store.trips.find((t) => t.id === body.tripId) ??
      store.trips.find((t) => t.id === store.activeTripId) ??
      store.trips[store.trips.length - 1];

    const vehicleType: VehicleMode =
      body.vehicleType === 'car' || body.vehicleType === 'bike'
        ? body.vehicleType
        : targetTrip.vehicleType;

    const severity: SeverityLevel =
      body.severity && ['low', 'moderate', 'severe', 'critical'].includes(body.severity)
        ? body.severity
        : classifySeverity(depthCm, peakAccelZ);

    const nextSeq = 1041 + store.potholes.length + Math.floor(Math.random() * 5);
    const pothole: PotholeRecord = {
      id: `HZ-${nextSeq}`,
      tripId: targetTrip.id,
      timestamp: nowIso,
      lat,
      lng,
      distanceMeters: Number(distanceMeters.toFixed(1)),
      lanePosition,
      hazardType,
      severity,
      depthCm: Number(depthCm.toFixed(1)),
      widthCm: Math.round(widthCm),
      peakAccelZ: Number(peakAccelZ.toFixed(2)),
      gyroPitchDeg: Number(gyroPitchDeg.toFixed(1)),
      ultrasonicDipCm: Number(ultrasonicDipCm.toFixed(1)),
      confidence: Math.round(confidence),
      source,
      vehicleType,
      roadLabel:
        typeof body.roadLabel === 'string' && body.roadLabel.trim()
          ? body.roadLabel.trim().slice(0, 64)
          : hazardType === 'hurdle'
            ? 'Detected Road Hurdle'
            : 'Survey Segment',
      speedKmh: Math.round(speedKmh),
      capturedViaEspCam: true,
      analysisSummary:
        typeof body.analysisSummary === 'string' && body.analysisSummary.trim()
          ? body.analysisSummary.trim().slice(0, 140)
          : buildAnalysisSummary(hazardType, depthCm, widthCm, lanePosition, distanceMeters),
      status: 'unverified',
    };

    store.potholes.unshift(pothole);
    if (store.potholes.length > 500) {
      store.potholes.length = 500;
    }

    if (hazardType === 'hurdle') {
      targetTrip.hurdleCount = (targetTrip.hurdleCount ?? 0) + 1;
    } else {
      targetTrip.potholeCount += 1;
    }
    targetTrip.maxImpactG = Number(Math.max(targetTrip.maxImpactG, pothole.peakAccelZ).toFixed(2));
    targetTrip.routePoints.push({
      lat,
      lng,
      timestamp: nowIso,
      speedKmh: pothole.speedKmh,
    });
    targetTrip.distanceKm = Number((targetTrip.distanceKm + 0.12).toFixed(2));

    const isRealHardware = Boolean(body.fromHardware);
    if (isRealHardware) {
      store.hardwareConnected = true;
      store.lastHardwarePacketAt = nowIso;
    }

    store.latestSensor = {
      ...store.latestSensor,
      timestamp: nowIso,
      lat,
      lng,
      speedKmh: pothole.speedKmh,
      gpsSatellites: Number(body.gpsSatellites ?? store.latestSensor.gpsSatellites ?? 11),
      gpsAltitudeM: Number(body.gpsAltitudeM ?? store.latestSensor.gpsAltitudeM ?? 198.4),
      gpsHdop: Number(body.gpsHdop ?? store.latestSensor.gpsHdop ?? 0.92),
      gpsFixQuality: body.gpsFixQuality ?? store.latestSensor.gpsFixQuality ?? '3D Fix',
      ultrasonicAheadMeters: lanePosition === 'ahead' ? pothole.distanceMeters : 11.8,
      accelZ: pothole.peakAccelZ,
      gyroPitch: pothole.gyroPitchDeg,
      camDetectionActive: true,
      camConfidence: pothole.confidence,
      camPipelineStage: 'alerted',
      activeHazard: {
        hazardType: pothole.hazardType,
        distanceMeters: pothole.distanceMeters,
        lanePosition: pothole.lanePosition,
        severity: pothole.severity,
        depthCm: pothole.depthCm,
      },
    };

    saveStore(store);
    broadcast('pothole', { pothole, trip: targetTrip, sensor: store.latestSensor });
    res.status(201).json({ ok: true, pothole, trip: targetTrip });
  });

  // Live continuous sensor frame update (for real-time waveform + GPS movement)
  app.post('/api/sensor-frame', (req, res) => {
    const body = req.body ?? {};
    const nowIso = new Date().toISOString();
    const frame: LiveSensorFrame = {
      timestamp: nowIso,
      lat: Number(body.lat ?? store.latestSensor.lat),
      lng: Number(body.lng ?? store.latestSensor.lng),
      speedKmh: Number(body.speedKmh ?? store.latestSensor.speedKmh),
      headingDeg: Number(body.headingDeg ?? store.latestSensor.headingDeg),
      gpsSatellites: Number(body.gpsSatellites ?? store.latestSensor.gpsSatellites ?? 11),
      gpsAltitudeM: Number(body.gpsAltitudeM ?? store.latestSensor.gpsAltitudeM ?? 198.4),
      gpsHdop: Number(body.gpsHdop ?? store.latestSensor.gpsHdop ?? 0.92),
      gpsFixQuality: body.gpsFixQuality ?? store.latestSensor.gpsFixQuality ?? '3D Fix',
      ultrasonicAheadMeters: Number(body.ultrasonicAheadMeters ?? 12.0),
      ultrasonicLeftMeters: Number(body.ultrasonicLeftMeters ?? 2.4),
      ultrasonicRightMeters: Number(body.ultrasonicRightMeters ?? 2.2),
      accelX: Number(body.accelX ?? 0.02),
      accelY: Number(body.accelY ?? -0.01),
      accelZ: Number(body.accelZ ?? 1.01),
      gyroPitch: Number(body.gyroPitch ?? 0.8),
      camFps: Number(body.camFps ?? 18),
      camDetectionActive: Boolean(body.camDetectionActive),
      camConfidence: Number(body.camConfidence ?? 93),
      camPipelineStage: body.camPipelineStage ?? 'scanning',
      activeHazard: body.activeHazard ?? null,
    };

    store.latestSensor = frame;
    if (body.fromHardware) {
      store.hardwareConnected = true;
      store.lastHardwarePacketAt = nowIso;
    }

    const activeTrip = store.trips.find((t) => t.id === store.activeTripId);
    if (activeTrip && activeTrip.status === 'active' && body.appendRoutePoint) {
      activeTrip.routePoints.push({
        lat: frame.lat,
        lng: frame.lng,
        timestamp: nowIso,
        speedKmh: frame.speedKmh,
      });
      if (activeTrip.routePoints.length > 400) {
        activeTrip.routePoints = activeTrip.routePoints.slice(-400);
      }
      activeTrip.distanceKm = Number((activeTrip.distanceKm + 0.04).toFixed(2));
    }

    broadcast('sensor_frame', {
      sensor: frame,
      activeTripId: store.activeTripId,
      hardwareConnected: store.hardwareConnected,
    });
    res.json({ ok: true });
  });

  app.post('/api/trips', (req, res) => {
    const body = req.body ?? {};
    const nowIso = new Date().toISOString();
    const vehicleType: VehicleMode = body.vehicleType === 'bike' ? 'bike' : 'car';
    const nextNum = store.trips.length + 1;
    const tripId = `TRP-${String(nextNum).padStart(2, '0')}`;

    for (const t of store.trips) {
      if (t.status === 'active') {
        t.status = 'completed';
        t.endedAt = nowIso;
      }
    }

    const startLat = Number(body.lat ?? store.latestSensor.lat ?? 26.2239);
    const startLng = Number(body.lng ?? store.latestSensor.lng ?? 78.1941);

    const newTrip: TripSession = {
      id: tripId,
      name:
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim().slice(0, 60)
          : `${vehicleType === 'car' ? 'Car' : 'Bike'} Road Survey #${nextNum}`,
      vehicleType,
      startedAt: nowIso,
      endedAt: null,
      status: 'active',
      distanceKm: 0,
      potholeCount: 0,
      hurdleCount: 0,
      avgSpeedKmh: 34,
      maxImpactG: 1.0,
      routePoints: [
        {
          lat: startLat,
          lng: startLng,
          timestamp: nowIso,
          speedKmh: 32,
        },
      ],
    };

    store.trips.push(newTrip);
    store.activeTripId = tripId;
    saveStore(store);
    broadcast('trip_updated', { trips: store.trips, activeTripId: store.activeTripId });
    res.status(201).json({ ok: true, trip: newTrip });
  });

  app.post('/api/trips/:id/end', (req, res) => {
    const trip = store.trips.find((t) => t.id === req.params.id);
    if (!trip) {
      res.status(404).json({ error: 'Trip not found' });
      return;
    }
    trip.status = 'completed';
    trip.endedAt = new Date().toISOString();
    saveStore(store);
    broadcast('trip_updated', { trips: store.trips, activeTripId: store.activeTripId });
    res.json({ ok: true, trip });
  });

  app.patch('/api/potholes/:id', (req, res) => {
    const pothole = store.potholes.find((p) => p.id === req.params.id);
    if (!pothole) {
      res.status(404).json({ error: 'Hazard record not found' });
      return;
    }
    const status = req.body?.status;
    if (status === 'unverified' || status === 'confirmed' || status === 'repaired') {
      pothole.status = status;
    }
    saveStore(store);
    broadcast('pothole_updated', { pothole });
    res.json({ ok: true, pothole });
  });

  app.delete('/api/potholes/:id', (req, res) => {
    const idx = store.potholes.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Hazard record not found' });
      return;
    }
    const [removed] = store.potholes.splice(idx, 1);
    const trip = store.trips.find((t) => t.id === removed.tripId);
    if (trip) {
      if (removed.hazardType === 'hurdle' && trip.hurdleCount > 0) {
        trip.hurdleCount -= 1;
      } else if (trip.potholeCount > 0) {
        trip.potholeCount -= 1;
      }
    }
    saveStore(store);
    broadcast('pothole_deleted', { id: removed.id });
    res.json({ ok: true });
  });

  app.get('/api/export.csv', (_req, res) => {
    const header = [
      'ID',
      'TripID',
      'Timestamp',
      'HazardType',
      'Latitude',
      'Longitude',
      'DistanceMeters',
      'LanePosition',
      'Severity',
      'DepthOrHeightCm',
      'WidthCm',
      'PeakAccelZ_G',
      'GyroPitchDegPerSec',
      'UltrasonicDipCm',
      'ConfidencePct',
      'Source',
      'VehicleType',
      'RoadLabel',
      'SpeedKmh',
      'AnalysisSummary',
      'Status',
    ].join(',');

    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

    const rows = store.potholes.map((p) =>
      [
        p.id,
        p.tripId,
        p.timestamp,
        p.hazardType,
        p.lat.toFixed(6),
        p.lng.toFixed(6),
        p.distanceMeters.toFixed(1),
        p.lanePosition,
        p.severity,
        p.depthCm.toFixed(1),
        p.widthCm,
        p.peakAccelZ.toFixed(2),
        p.gyroPitchDeg.toFixed(1),
        p.ultrasonicDipCm.toFixed(1),
        p.confidence,
        p.source,
        p.vehicleType,
        p.roadLabel,
        p.speedKmh,
        p.analysisSummary,
        p.status,
      ]
        .map(escapeCsv)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pothole-watch-hazards.csv"');
    res.send([header, ...rows].join('\n'));
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`POTHOLE WATCH telemetry server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
