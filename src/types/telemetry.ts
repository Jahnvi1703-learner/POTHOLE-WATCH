export type SeverityLevel = 'low' | 'moderate' | 'severe' | 'critical';

export type HazardType = 'pothole' | 'hurdle';

export type LaneDirection = 'ahead' | 'left' | 'right' | 'beside';

export type VehicleMode = 'car' | 'bike';

export type DetectionSource = 'esp32-cam' | 'ultrasonic' | 'mpu6050' | 'fused';

export interface PotholeRecord {
  id: string;
  tripId: string;
  timestamp: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  lanePosition: LaneDirection;
  hazardType: HazardType;
  severity: SeverityLevel;
  depthCm: number; // Depth for potholes, height/clearance offset for hurdles
  widthCm: number;
  peakAccelZ: number; // in g (baseline ~1.0g)
  gyroPitchDeg: number; // deg/s
  ultrasonicDipCm: number;
  confidence: number; // 0-100
  source: DetectionSource;
  vehicleType: VehicleMode;
  roadLabel: string;
  speedKmh: number;
  capturedViaEspCam: boolean;
  analysisSummary: string;
  status: 'unverified' | 'confirmed' | 'repaired';
}

export interface RouteCoordinate {
  lat: number;
  lng: number;
  timestamp: string;
  speedKmh: number;
}

export interface TripSession {
  id: string;
  name: string;
  vehicleType: VehicleMode;
  startedAt: string;
  endedAt: string | null;
  status: 'active' | 'completed';
  distanceKm: number;
  potholeCount: number;
  hurdleCount: number;
  avgSpeedKmh: number;
  maxImpactG: number;
  routePoints: RouteCoordinate[];
}

export interface LiveSensorFrame {
  timestamp: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg: number;
  gpsSatellites?: number;
  gpsAltitudeM?: number;
  gpsHdop?: number;
  gpsFixQuality?: '3D Fix' | 'DGPS Fix' | 'Searching';
  ultrasonicAheadMeters: number;
  ultrasonicLeftMeters: number;
  ultrasonicRightMeters: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  gyroPitch: number;
  camFps: number;
  camDetectionActive: boolean;
  camConfidence: number;
  camPipelineStage: 'scanning' | 'captured' | 'analyzing' | 'alerted';
  activeHazard: {
    hazardType: HazardType;
    distanceMeters: number;
    lanePosition: LaneDirection;
    severity: SeverityLevel;
    depthCm: number;
  } | null;
}

export interface TelemetrySnapshot {
  trips: TripSession[];
  activeTripId: string;
  potholes: PotholeRecord[];
  latestSensor: LiveSensorFrame;
  hardwareConnected: boolean;
  lastHardwarePacketAt: string | null;
}
