import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AlertTriangle, Camera, ChevronDown, ChevronUp, Eye, Volume2 } from 'lucide-react';
import type {
  HazardType,
  LaneDirection,
  LiveSensorFrame,
  SeverityLevel,
  VehicleMode,
} from '../types/telemetry';
import { HAZARD_TYPE_META, LANE_LABELS, SEVERITY_META } from '../utils/severityStyles';

type CameraPreset = 'chase' | 'bumper' | 'overhead';

interface AnimatedCycleHazard {
  id: number;
  hazardType: HazardType;
  lanePosition: LaneDirection;
  distanceMeters: number;
  severity: SeverityLevel;
  depthCm: number;
  confidence: number;
  hasSecondary: boolean;
  secondaryLane: LaneDirection;
  secondaryConfidence: number;
  secondarySeverity: SeverityLevel;
}

interface Road3DViewportProps {
  sensor: LiveSensorFrame;
  vehicleMode: VehicleMode;
  isRiding: boolean;
  isDark: boolean;
  onCaptureHazard?: (
    hazardType: HazardType,
    lane: LaneDirection,
    distanceMeters: number,
    severity: SeverityLevel,
  ) => void;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const PERIODIC_CYCLE_PRESETS: Array<Omit<AnimatedCycleHazard, 'id'>> = [
  {
    hazardType: 'pothole',
    lanePosition: 'left',
    distanceMeters: 8.6,
    severity: 'moderate',
    depthCm: 6.4,
    confidence: 0.71,
    hasSecondary: true,
    secondaryLane: 'right',
    secondaryConfidence: 0.72,
    secondarySeverity: 'low',
  },
  {
    hazardType: 'pothole',
    lanePosition: 'right',
    distanceMeters: 9.4,
    severity: 'critical',
    depthCm: 12.1,
    confidence: 0.91,
    hasSecondary: false,
    secondaryLane: 'left',
    secondaryConfidence: 0.74,
    secondarySeverity: 'low',
  },
  {
    hazardType: 'hurdle',
    lanePosition: 'ahead',
    distanceMeters: 10.2,
    severity: 'severe',
    depthCm: 9.5,
    confidence: 0.88,
    hasSecondary: false,
    secondaryLane: 'right',
    secondaryConfidence: 0.7,
    secondarySeverity: 'low',
  },
  {
    hazardType: 'pothole',
    lanePosition: 'ahead',
    distanceMeters: 7.8,
    severity: 'severe',
    depthCm: 9.8,
    confidence: 0.86,
    hasSecondary: true,
    secondaryLane: 'left',
    secondaryConfidence: 0.75,
    secondarySeverity: 'moderate',
  },
];

function getDetectionBoxStyle(severity: SeverityLevel, hazardType: HazardType) {
  if (hazardType === 'hurdle') {
    return {
      stroke: '#38bdf8',
      fill: 'rgba(56, 189, 248, 0.14)',
      tagBg: 'rgba(7, 13, 27, 0.92)',
      textColor: '#38bdf8',
      severityWord: severity === 'critical' ? 'Critical' : severity === 'severe' ? 'Severe' : 'Medium',
    };
  }
  switch (severity) {
    case 'critical':
      return {
        stroke: '#f43f5e',
        fill: 'rgba(244, 63, 94, 0.16)',
        tagBg: 'rgba(12, 10, 20, 0.94)',
        textColor: '#fb7185',
        severityWord: 'Critical',
      };
    case 'severe':
      return {
        stroke: '#f97316',
        fill: 'rgba(249, 115, 22, 0.15)',
        tagBg: 'rgba(15, 14, 24, 0.94)',
        textColor: '#fb923c',
        severityWord: 'Severe',
      };
    case 'moderate':
      return {
        stroke: '#eab308',
        fill: 'rgba(234, 179, 8, 0.14)',
        tagBg: 'rgba(13, 16, 28, 0.94)',
        textColor: '#facc15',
        severityWord: 'Medium',
      };
    default:
      return {
        stroke: '#2dd4bf',
        fill: 'rgba(45, 212, 191, 0.14)',
        tagBg: 'rgba(10, 18, 28, 0.94)',
        textColor: '#2dd4bf',
        severityWord: 'Low',
      };
  }
}

function projectBoxToScreen(
  cx: number,
  cz: number,
  halfW: number,
  heightY: number,
  halfD: number,
  camera: THREE.PerspectiveCamera,
  viewW: number,
  viewH: number,
): { visible: boolean; left: number; top: number; width: number; height: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let inFrontCount = 0;

  const xs = [cx - halfW, cx + halfW];
  const ys = [0.02, heightY];
  const zs = [cz - halfD, cz + halfD];

  for (let xi = 0; xi < 2; xi++) {
    for (let yi = 0; yi < 2; yi++) {
      for (let zi = 0; zi < 2; zi++) {
        _projVec.set(xs[xi], ys[yi], zs[zi]).project(camera);
        if (_projVec.z < 1 && _projVec.z > -1) {
          inFrontCount++;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * viewW;
        const sy = (-_projVec.y * 0.5 + 0.5) * viewH;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
    }
  }

  if (inFrontCount === 0) {
    return { visible: false, left: 0, top: 0, width: 0, height: 0 };
  }

  const rawW = maxX - minX;
  const rawH = maxY - minY;
  const width = Math.max(68, Math.min(viewW * 0.58, rawW));
  const height = Math.max(30, Math.min(viewH * 0.45, rawH));
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const left = centerX - width * 0.5;
  const top = centerY - height * 0.5;

  if (left + width < 0 || left > viewW || top + height < 24 || top > viewH) {
    return { visible: false, left: 0, top: 0, width: 0, height: 0 };
  }

  return { visible: true, left, top, width, height };
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAsphaltTexture(maxAnisotropy: number, dark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  if (dark) {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.14, '#1b2436');
    grad.addColorStop(0.5, '#242e42');
    grad.addColorStop(0.86, '#1b2436');
    grad.addColorStop(1, '#0f172a');
  } else {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.14, '#2d394d');
    grad.addColorStop(0.5, '#374459');
    grad.addColorStop(0.86, '#2d394d');
    grad.addColorStop(1, '#1e293b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const lum = 40 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${lum},${lum + 6},${lum + 14},0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white shoulder lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  ctx.fillRect(26, 0, 8, 512);
  ctx.fillRect(478, 0, 8, 512);

  // Double amber/yellow highway center divider (matches road vision reference)
  ctx.fillStyle = 'rgba(234, 179, 8, 0.92)';
  ctx.fillRect(244, 0, 7, 512);
  ctx.fillRect(261, 0, 7, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHurdleStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#facc15';
  for (let x = -32; x < 280; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 20, 64);
    ctx.lineTo(x + 38, 0);
    ctx.lineTo(x + 18, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  rad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  rad.addColorStop(0.6, 'rgba(2, 6, 23, 0.28)');
  rad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCarGroup(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  sensorGlowMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.82,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const cabinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.25,
    roughness: 0.06,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.45,
    roughness: 0.6,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    metalness: 0.1,
    roughness: 0.88,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.15,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xbae6fd,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.9,
    roughness: 0.25,
  });
  const sensorGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.48, 3.95), bodyMat);
  lowerHull.position.set(0, 0.56, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  group.add(lowerHull);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 1.18), bodyMat);
  hood.position.set(0, 0.78, -1.28);
  hood.rotation.x = 0.09;
  hood.castShadow = true;
  group.add(hood);

  [-0.93, 0.93].forEach((sx) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 2.2), trimMat);
    skirt.position.set(sx, 0.34, 0);
    group.add(skirt);
  });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.5, 1.9), cabinMat);
  cabin.position.set(0, 1.03, 0.16);
  cabin.castShadow = true;
  group.add(cabin);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.06, 1.4), bodyMat);
  roofCap.position.set(0, 1.29, 0.22);
  group.add(roofCap);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.24), trimMat);
  frontBumper.position.set(0, 0.38, -1.98);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.22), trimMat);
  rearBumper.position.set(0, 0.38, 1.98);
  group.add(rearBumper);

  const sensorBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.13, 0.3), trimMat);
  sensorBar.position.set(0, 1.36, -0.45);
  sensorBar.castShadow = true;
  group.add(sensorBar);

  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16), sensorGlowMat);
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, 1.36, -0.62);
  group.add(camLens);

  [-0.3, 0.3].forEach((ux) => {
    const ultraEye = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.09, 14), sensorGlowMat);
    ultraEye.rotation.x = Math.PI / 2;
    ultraEye.position.set(ux, 1.36, -0.59);
    group.add(ultraEye);
  });

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  [-0.66, 0.66].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.08), headlightMat);
    hl.position.set(x, 0.58, -1.98);
    group.add(hl);

    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6.5, 16, 1, true), beamMat);
    beam.rotation.x = Math.PI / 2 + 0.08;
    beam.position.set(x, 0.42, -5.2);
    group.add(beam);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.08), taillightMat);
    tl.position.set(x, 0.62, 1.98);
    group.add(tl);
  });

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 24);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.27, 12);
  const wheelPositions: Array<[number, number, number]> = [
    [-0.95, 0.38, -1.25],
    [0.95, 0.38, -1.25],
    [-0.95, 0.38, 1.25],
    [0.95, 0.38, 1.25],
  ];

  wheelPositions.forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, wy, wz);
    wheel.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    wheel.add(hub);
    group.add(wheel);
    wheels.push(wheel);
  });

  return { group, wheels, sensorGlowMat };
}

function buildBikeGroup(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  sensorGlowMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const fairingMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.7,
    roughness: 0.4,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    metalness: 0.12,
    roughness: 0.85,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.18,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.05,
    roughness: 0.82,
  });
  const sensorGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const tireGeo = new THREE.TorusGeometry(0.36, 0.1, 14, 28);
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12);

  [-0.95, 0.95].forEach((wz) => {
    const wheel = new THREE.Mesh(tireGeo, tireMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.44, wz);
    wheel.castShadow = true;

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);

    group.add(wheel);
    wheels.push(wheel);
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 1.35), frameMat);
  chassis.position.set(0, 0.68, 0.02);
  chassis.castShadow = true;
  group.add(chassis);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.68), fairingMat);
  tank.position.set(0, 1.0, -0.25);
  tank.rotation.x = 0.14;
  tank.castShadow = true;
  group.add(tank);

  [-0.12, 0.12].forEach((fx) => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 10), hubMat);
    fork.position.set(fx, 0.84, -0.78);
    fork.rotation.x = 0.34;
    group.add(fork);
  });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.78), seatMat);
  seat.position.set(0, 0.94, 0.42);
  group.add(seat);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 10), frameMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.24, -0.58);
  group.add(handlebar);

  const sensorPod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.14), frameMat);
  sensorPod.position.set(0, 1.27, -0.68);
  group.add(sensorPod);

  const camEye = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.06, 14), sensorGlowMat);
  camEye.rotation.x = Math.PI / 2;
  camEye.position.set(0, 1.27, -0.76);
  group.add(camEye);

  return { group, wheels, sensorGlowMat };
}

export const Road3DViewport: React.FC<Road3DViewportProps> = ({
  sensor,
  vehicleMode,
  isRiding,
  isDark,
  onCaptureHazard,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const box1Ref = useRef<HTMLDivElement | null>(null);
  const box2Ref = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('chase');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [cycleHazard, setCycleHazard] = useState<AnimatedCycleHazard | null>(null);
  const [liveDistanceM, setLiveDistanceM] = useState<number>(8.6);
  const [dismissedCycleId, setDismissedCycleId] = useState<number | null>(null);

  // Periodic road animation pothole/hurdle cycle so hazards appear every few seconds automatically
  useEffect(() => {
    if (sensor.activeHazard) {
      setCycleHazard(null);
      return;
    }

    let stepIdx = 0;
    let clearTimer = 0;

    const triggerNextRoadHazard = () => {
      const item = PERIODIC_CYCLE_PRESETS[stepIdx % PERIODIC_CYCLE_PRESETS.length];
      stepIdx += 1;
      const nextId = Date.now() + stepIdx;
      setDismissedCycleId(null);
      setCycleHazard({ ...item, id: nextId });
      setLiveDistanceM(item.distanceMeters);

      window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
        setCycleHazard(null);
      }, 4200);
    };

    // First appearance quickly after load (1.4s), then every 6.2s
    const initialTimer = window.setTimeout(triggerNextRoadHazard, 1400);
    const interval = window.setInterval(triggerNextRoadHazard, 6200);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearTimeout(clearTimer);
      window.clearInterval(interval);
    };
  }, [sensor.activeHazard]);

  const effectiveHazard: AnimatedCycleHazard | null = sensor.activeHazard
    ? {
        id: 0,
        hazardType: sensor.activeHazard.hazardType,
        lanePosition: sensor.activeHazard.lanePosition,
        distanceMeters: sensor.activeHazard.distanceMeters,
        severity: sensor.activeHazard.severity,
        depthCm: sensor.activeHazard.depthCm,
        confidence: Number((sensor.camConfidence / 100).toFixed(2)),
        hasSecondary: false,
        secondaryLane: 'right',
        secondaryConfidence: 0.72,
        secondarySeverity: 'low',
      }
    : cycleHazard;

  const liveRef = useRef({
    sensor,
    effectiveHazard,
    vehicleMode,
    isRiding,
    isDark,
    preset,
  });
  liveRef.current = { sensor, effectiveHazard, vehicleMode, isRiding, isDark, preset };

  const presetChangedRef = useRef(false);
  const lastUiDistUpdateRef = useRef(0);

  const handleSelectPreset = (nextPreset: CameraPreset) => {
    setPreset(nextPreset);
    presetChangedRef.current = true;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let viewW = Math.max(320, container.clientWidth);
    let viewH = Math.max(260, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(viewW, viewH);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgHex = liveRef.current.isDark ? 0x070b16 : 0x0d1528;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(50, viewW / viewH, 0.1, 140);
    camera.position.set(3.8, 3.1, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 2.8;
    controls.maxDistance = 24;
    controls.target.set(0, 0.8, -3.2);
    controls.addEventListener('start', () => {
      presetChangedRef.current = false;
    });

    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.95);
    keyLight.position.set(8, 14, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    rimLight.position.set(-7, 5, -10);
    scene.add(rimLight);

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x090f1d,
      roughness: 0.92,
      metalness: 0.05,
    });
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), terrainMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.03;
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Distant twilight gradient horizon sky backdrop + glowing horizon ribbon
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext('2d')!;
    const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0, '#040712');
    skyGrad.addColorStop(0.55, '#0b1530');
    skyGrad.addColorStop(0.84, '#0c3559');
    skyGrad.addColorStop(0.95, '#0ea5e9');
    skyGrad.addColorStop(1, '#070b16');
    skyCtx.fillStyle = skyGrad;
    skyCtx.fillRect(0, 0, 16, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const horizonSky = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 48),
      new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }),
    );
    horizonSky.position.set(0, 18, -68);
    scene.add(horizonSky);

    // Distant stylized skyline towers for depth
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      roughness: 0.7,
    });
    for (let t = 0; t < 18; t++) {
      const h = 3.5 + ((t * 7) % 10);
      const w = 2.4 + (t % 3) * 1.4;
      const sideX = (t - 8.5) * 8.2;
      if (Math.abs(sideX) < 8) continue;
      const tower = new THREE.Mesh(towerGeo, towerMat);
      tower.scale.set(w, h, 3.2);
      tower.position.set(sideX, h * 0.5 - 0.1, -56 - (t % 4) * 4);
      scene.add(tower);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const asphaltTex = createAsphaltTexture(maxAniso, liveRef.current.isDark);
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 88), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0, -24);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    const railMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    [-5.05, 5.05].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 88), railMat);
      rail.position.set(rx, 0.07, -24);
      scene.add(rail);
    });

    const poleCount = 24;
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.8,
      roughness: 0.3,
    });
    const polesInstanced = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    polesInstanced.frustumCulled = false;
    scene.add(polesInstanced);

    const lampGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
    });
    const lampsInstanced = new THREE.InstancedMesh(lampGeo, lampMat, poleCount);
    lampsInstanced.frustumCulled = false;
    scene.add(lampsInstanced);

    const carBuild = buildCarGroup();
    const bikeBuild = buildBikeGroup();
    scene.add(carBuild.group);
    scene.add(bikeBuild.group);

    const shadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 4.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.02, 0);
    scene.add(contactShadow);

    // Subtle cyan neon underglow beneath vehicle
    const underglowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const underglowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.2), underglowMat);
    underglowMesh.rotation.x = -Math.PI / 2;
    underglowMesh.position.set(0, 0.03, 0);
    scene.add(underglowMesh);

    const scanShape = new THREE.Shape();
    scanShape.moveTo(0, 0);
    scanShape.lineTo(-2.8, 13.0);
    scanShape.quadraticCurveTo(0, 14.3, 2.8, 13.0);
    scanShape.closePath();

    const scanGeo = new THREE.ShapeGeometry(scanShape);
    scanGeo.rotateX(-Math.PI / 2);
    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const scanCone = new THREE.Mesh(scanGeo, scanMat);
    scanCone.position.set(0, 0.04, -1.2);
    scene.add(scanCone);

    // Animated forward sweeping radar wave along the asphalt road
    const sweepWaveMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sweepWave = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.35), sweepWaveMat);
    sweepWave.rotation.x = -Math.PI / 2;
    sweepWave.position.set(0, 0.05, -3.0);
    scene.add(sweepWave);

    const frustumPts = [
      new THREE.Vector3(0, 1.36, -0.62),
      new THREE.Vector3(-2.4, 0.06, -12.5),
      new THREE.Vector3(0, 1.36, -0.62),
      new THREE.Vector3(2.4, 0.06, -12.5),
      new THREE.Vector3(-2.4, 0.06, -12.5),
      new THREE.Vector3(2.4, 0.06, -12.5),
    ];
    const frustumGeo = new THREE.BufferGeometry().setFromPoints(frustumPts);
    const frustumMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const camFrustumLines = new THREE.LineSegments(frustumGeo, frustumMat);
    scene.add(camFrustumLines);

    // Primary 3D Hazard Container (Pothole Crater OR Raised Striped Speed Hurdle)
    const hazardGroup = new THREE.Group();
    hazardGroup.visible = false;
    scene.add(hazardGroup);

    const potholeMeshGroup = new THREE.Group();
    const craterDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.6, 0.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.96, metalness: 0.04 }),
    );
    craterDisc.position.y = 0.02;
    potholeMeshGroup.add(craterDisc);

    const craterRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.065, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }),
    );
    craterRim.rotation.x = Math.PI / 2;
    craterRim.position.y = 0.03;
    potholeMeshGroup.add(craterRim);
    hazardGroup.add(potholeMeshGroup);

    const hurdleMeshGroup = new THREE.Group();
    const hurdleTex = createHurdleStripeTexture();
    const hurdleMat = new THREE.MeshStandardMaterial({
      map: hurdleTex,
      roughness: 0.55,
      metalness: 0.15,
    });
    const speedBreaker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 2.3, 18, 1, false, 0, Math.PI),
      hurdleMat,
    );
    speedBreaker.rotation.z = Math.PI / 2;
    speedBreaker.rotation.y = Math.PI / 2;
    speedBreaker.castShadow = true;
    hurdleMeshGroup.add(speedBreaker);

    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 16), coneMat);
    cone.position.set(1.05, 0.33, 0);
    cone.castShadow = true;
    hurdleMeshGroup.add(cone);

    const coneBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.4 }),
    );
    coneBand.position.set(1.05, 0.38, 0);
    hurdleMeshGroup.add(coneBand);
    hazardGroup.add(hurdleMeshGroup);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const alertRing1 = new THREE.Mesh(new THREE.RingGeometry(1.06, 1.2, 32), ringMat);
    alertRing1.rotation.x = -Math.PI / 2;
    alertRing1.position.y = 0.04;
    hazardGroup.add(alertRing1);

    const ring2Mat = ringMat.clone();
    const alertRing2 = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.5, 32), ring2Mat);
    alertRing2.rotation.x = -Math.PI / 2;
    alertRing2.position.y = 0.04;
    hazardGroup.add(alertRing2);

    // Secondary companion pothole for multi-box road detection scenes
    const secondaryHazardGroup = new THREE.Group();
    secondaryHazardGroup.visible = false;
    scene.add(secondaryHazardGroup);

    const secCrater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.52, 0.09, 22),
      new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.96, metalness: 0.04 }),
    );
    secCrater.position.y = 0.02;
    secondaryHazardGroup.add(secCrater);

    const secRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.055, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 }),
    );
    secRim.rotation.x = Math.PI / 2;
    secRim.position.y = 0.03;
    secondaryHazardGroup.add(secRim);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    const dummy = new THREE.Object3D();
    let roadOffset = 0;
    let suspensionY = 0;
    let vehiclePitch = 0;
    let vehicleLateralX = 0;
    let hazardZ = -13;
    let secHazardZ = -10;
    let lastHazardKey = '';
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const state = liveRef.current;
      const {
        sensor: s,
        effectiveHazard: hazard,
        vehicleMode: vMode,
        isRiding: riding,
        preset: camPreset,
      } = state;

      carBuild.group.visible = vMode === 'car';
      bikeBuild.group.visible = vMode === 'bike';

      const activeBuild = vMode === 'car' ? carBuild : bikeBuild;
      const activeWheels = activeBuild.wheels;

      const speedUnits = riding ? Math.max(5.5, s.speedKmh * 0.36) : 5.4;
      roadOffset += delta * speedUnits;
      asphaltTex.offset.y = -(roadOffset * 0.085);

      for (let i = 0; i < poleCount; i++) {
        const side = i % 2 === 0 ? -5.8 : 5.8;
        const pairIdx = Math.floor(i / 2);
        const rawZ = ((pairIdx * 7.2 + roadOffset) % 86) - 66;
        dummy.position.set(side, 1.8, rawZ);
        dummy.updateMatrix();
        polesInstanced.setMatrixAt(i, dummy.matrix);

        dummy.position.set(side + (side < 0 ? 0.35 : -0.35), 3.55, rawZ);
        dummy.updateMatrix();
        lampsInstanced.setMatrixAt(i, dummy.matrix);
      }
      polesInstanced.instanceMatrix.needsUpdate = true;
      lampsInstanced.instanceMatrix.needsUpdate = true;

      const wheelSpin = delta * speedUnits * 1.45;
      for (let i = 0; i < activeWheels.length; i++) {
        if (vMode === 'car') {
          activeWheels[i].rotation.x -= wheelSpin;
        } else {
          activeWheels[i].rotation.z -= wheelSpin;
        }
      }

      const shockDelta = Math.max(0, s.accelZ - 1.05);
      const targetBounce =
        shockDelta > 0.25
          ? Math.sin(elapsed * 22) * Math.min(0.15, shockDelta * 0.05)
          : Math.sin(elapsed * 5.2) * 0.014;
      suspensionY = THREE.MathUtils.damp(suspensionY, targetBounce, 12, delta);
      const targetPitch = shockDelta > 0.25 ? -Math.min(0.06, shockDelta * 0.025) : 0;
      vehiclePitch = THREE.MathUtils.damp(vehiclePitch, targetPitch, 10, delta);

      let targetLateralX = 0;
      if (hazard && hazard.lanePosition === 'ahead') {
        targetLateralX = -0.38;
      }
      vehicleLateralX = THREE.MathUtils.damp(vehicleLateralX, targetLateralX, 5, delta);

      activeBuild.group.position.set(vehicleLateralX, suspensionY, 0);
      activeBuild.group.rotation.x = vehiclePitch;
      contactShadow.position.x = vehicleLateralX;
      underglowMesh.position.x = vehicleLateralX;
      camFrustumLines.position.x = vehicleLateralX;
      scanCone.position.x = vehicleLateralX;

      // Animated forward radar pulse wave traveling down the scan cone
      const waveProgress = (elapsed * 0.72) % 1;
      sweepWave.position.set(vehicleLateralX, 0.05, -2.0 - waveProgress * 12.2);
      sweepWave.scale.x = 0.35 + waveProgress * 0.75;
      sweepWaveMat.opacity = (1 - waveProgress) * 0.6;

      if (hazard) {
        const meta = SEVERITY_META[hazard.severity];
        const hazardColor = new THREE.Color(
          hazard.hazardType === 'hurdle' ? '#38BDF8' : meta.colorHex,
        );
        scanMat.color.lerp(hazardColor, 0.25);
        scanMat.opacity = 0.3 + Math.sin(elapsed * 8) * 0.08;
        sweepWaveMat.color.copy(hazardColor);
        underglowMat.color.lerp(hazardColor, 0.18);
        frustumMat.color.copy(hazardColor);
        frustumMat.opacity = 0.85;
        activeBuild.sensorGlowMat.emissive.copy(hazardColor);

        potholeMeshGroup.visible = hazard.hazardType === 'pothole';
        hurdleMeshGroup.visible = hazard.hazardType === 'hurdle';

        const hKey = `${hazard.id}-${hazard.hazardType}-${hazard.lanePosition}-${hazard.distanceMeters}-${hazard.severity}`;
        if (hKey !== lastHazardKey) {
          lastHazardKey = hKey;
          hazardZ = -Math.max(4.5, Math.min(13.5, hazard.distanceMeters));
          secHazardZ = hazardZ + 2.2;
        } else {
          hazardZ += delta * speedUnits * 0.45;
          secHazardZ += delta * speedUnits * 0.45;
          if (hazardZ > 3.2) hazardZ = -Math.max(6.0, hazard.distanceMeters);
          if (secHazardZ > 3.2) secHazardZ = hazardZ + 2.0;
        }

        let laneX = 0;
        if (hazard.lanePosition === 'left') laneX = -2.0;
        if (hazard.lanePosition === 'right') laneX = 2.0;
        if (hazard.lanePosition === 'beside') {
          laneX = 3.0;
          hazardZ = 0.4;
        }

        hazardGroup.visible = true;
        hazardGroup.position.set(laneX, 0, hazardZ);
        const pulseScale = 1 + ((elapsed * 1.9) % 0.65);
        alertRing1.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.08);
        alertRing2.scale.setScalar(pulseScale);
        ringMat.color.copy(hazardColor);
        ring2Mat.color.copy(hazardColor);
        ring2Mat.opacity = Math.max(0.05, 0.85 - (pulseScale - 1) * 1.2);

        // Secondary companion pothole on road
        let secLaneX = 1.9;
        if (hazard.hasSecondary) {
          secLaneX = hazard.secondaryLane === 'left' ? -1.95 : 1.95;
          secondaryHazardGroup.visible = true;
          secondaryHazardGroup.position.set(secLaneX, 0, secHazardZ);
        } else {
          secondaryHazardGroup.visible = false;
        }

        // Throttled live distance readout for the alert notification banner
        const nowMs = performance.now();
        if (nowMs - lastUiDistUpdateRef.current > 200) {
          lastUiDistUpdateRef.current = nowMs;
          const distAhead = Math.max(1.2, Number(Math.abs(hazardZ + 1.4).toFixed(1)));
          setLiveDistanceM(distAhead);
        }
      } else {
        hazardGroup.visible = false;
        secondaryHazardGroup.visible = false;
        scanMat.color.lerp(new THREE.Color(0x06b6d4), 0.12);
        scanMat.opacity = 0.2 + Math.sin(elapsed * 3) * 0.03;
        sweepWaveMat.color.setHex(0x38bdf8);
        underglowMat.color.lerp(new THREE.Color(0x22d3ee), 0.12);
        frustumMat.color.setHex(0x38bdf8);
        frustumMat.opacity = 0.45;
        activeBuild.sensorGlowMat.emissive.setHex(0x06b6d4);
      }

      if (presetChangedRef.current) {
        if (camPreset === 'chase') {
          _desiredCamPos.set(3.8, 3.1, 6.2);
          _desiredTarget.set(0, 0.8, -3.2);
        } else if (camPreset === 'bumper') {
          _desiredCamPos.set(0, 1.5, -0.5);
          _desiredTarget.set(0, 0.45, -10.5);
        } else {
          _desiredCamPos.set(0.1, 13.5, 4.5);
          _desiredTarget.set(0, 0, -5.5);
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 6, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 6, delta);

        if (camera.position.distanceTo(_desiredCamPos) < 0.06) {
          presetChangedRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Update projected 3D-to-2D detection bounding boxes smoothly over the road
      const box1El = box1Ref.current;
      if (box1El) {
        if (hazard && hazardGroup.visible && hazardZ < 1.2) {
          const halfW = hazard.hazardType === 'hurdle' ? 1.25 : 0.96;
          const heightY = hazard.hazardType === 'hurdle' ? 0.62 : 0.24;
          const halfD = hazard.hazardType === 'hurdle' ? 0.55 : 0.92;
          const proj = projectBoxToScreen(
            hazardGroup.position.x,
            hazardGroup.position.z,
            halfW,
            heightY,
            halfD,
            camera,
            viewW,
            viewH,
          );
          if (proj.visible) {
            box1El.style.display = 'block';
            box1El.style.transform = `translate3d(${proj.left.toFixed(1)}px, ${proj.top.toFixed(1)}px, 0)`;
            box1El.style.width = `${proj.width.toFixed(1)}px`;
            box1El.style.height = `${proj.height.toFixed(1)}px`;
          } else {
            box1El.style.display = 'none';
          }
        } else {
          box1El.style.display = 'none';
        }
      }

      const box2El = box2Ref.current;
      if (box2El) {
        if (hazard && hazard.hasSecondary && secondaryHazardGroup.visible && secHazardZ < 1.2) {
          const proj2 = projectBoxToScreen(
            secondaryHazardGroup.position.x,
            secondaryHazardGroup.position.z,
            0.86,
            0.22,
            0.82,
            camera,
            viewW,
            viewH,
          );
          if (proj2.visible) {
            box2El.style.display = 'block';
            box2El.style.transform = `translate3d(${proj2.left.toFixed(1)}px, ${proj2.top.toFixed(1)}px, 0)`;
            box2El.style.width = `${proj2.width.toFixed(1)}px`;
            box2El.style.height = `${proj2.height.toFixed(1)}px`;
          } else {
            box2El.style.display = 'none';
          }
        } else {
          box2El.style.display = 'none';
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (!container) return;
      viewW = Math.max(320, container.clientWidth);
      viewH = Math.max(260, container.clientHeight);
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
      asphaltTex.dispose();
      hurdleTex.dispose();
      shadowTex.dispose();
      skyTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeHazard = effectiveHazard;
  const severityMeta = activeHazard ? SEVERITY_META[activeHazard.severity] : null;
  const typeMeta = activeHazard ? HAZARD_TYPE_META[activeHazard.hazardType] : null;
  const primaryBoxStyle = activeHazard
    ? getDetectionBoxStyle(activeHazard.severity, activeHazard.hazardType)
    : null;
  const secondaryBoxStyle = activeHazard?.hasSecondary
    ? getDetectionBoxStyle(activeHazard.secondarySeverity, 'pothole')
    : null;

  const showNotification =
    Boolean(activeHazard && severityMeta && typeMeta) &&
    (activeHazard?.id === 0 || activeHazard?.id !== dismissedCycleId);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 bg-slate-950 shadow-lg">
      {/* Minimal Top-Left Spec Overlay */}
      <div className="pointer-events-none absolute top-3.5 left-4 z-10 flex flex-wrap items-center gap-2 text-xs">
        <span className="px-2.5 py-1 rounded-md bg-slate-950/90 border border-sky-500/40 tracking-wide bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-300 bg-clip-text text-transparent animate-brand-shimmer shadow-[0_0_16px_rgba(14,165,233,0.22)]">
          <span className="font-masthead font-black uppercase tracking-[0.04em]">POTHOLE WATCH</span> · 3D Car ESP32-CAM
        </span>
        <span className="px-2.5 py-1 rounded-md bg-slate-950/90 border border-slate-800 text-slate-200 font-mono tabular-nums">
          {sensor.speedKmh} km/h · Z {sensor.accelZ.toFixed(2)} g
        </span>
      </div>

      {/* Top-Right In-Viewport Alert Notification with Severity */}
      {showNotification && activeHazard && severityMeta && typeMeta && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-3.5 right-4 z-20 w-[min(320px,calc(100%-2rem))] rounded-xl bg-slate-950/94 border shadow-xl px-3.5 py-2.5 text-xs transition-all duration-200"
          style={{ borderColor: severityMeta.colorHex }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold tracking-wide uppercase">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: severityMeta.colorHex }} />
              <span style={{ color: severityMeta.colorHex }}>
                {severityMeta.label} Alert · {typeMeta.shortLabel}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-300">
              {(activeHazard.confidence * 100).toFixed(0)}% conf
            </span>
          </div>

          <p className="mt-1 text-slate-100 font-medium">
            {activeHazard.hazardType === 'hurdle' ? 'Road Hurdle' : 'Pothole'}{' '}
            <span className="font-mono tabular-nums font-semibold" style={{ color: severityMeta.colorHex }}>
              {liveDistanceM.toFixed(1)}m
            </span>{' '}
            {LANE_LABELS[activeHazard.lanePosition]}
          </p>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {activeHazard.hazardType === 'hurdle' ? 'Height' : 'Depth'} {activeHazard.depthCm.toFixed(1)} cm
            </span>
            <div className="flex items-center gap-1.5">
              {onCaptureHazard && (
                <button
                  type="button"
                  onClick={() => {
                    onCaptureHazard(
                      activeHazard.hazardType,
                      activeHazard.lanePosition,
                      liveDistanceM,
                      activeHazard.severity,
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] text-slate-950 transition-opacity hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: severityMeta.colorHex }}
                >
                  <Volume2 className="w-3 h-3" />
                  Alert & Log
                </button>
              )}
              {activeHazard.id !== 0 && (
                <button
                  type="button"
                  onClick={() => setDismissedCycleId(activeHazard.id)}
                  className="px-1.5 py-0.5 rounded text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Hide
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Projected 3D-to-2D Detection Bounding Box Overlay Layer */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {/* Primary Hazard Bounding Box */}
        <div
          ref={box1Ref}
          style={{
            display: 'none',
            borderColor: primaryBoxStyle?.stroke ?? '#eab308',
            backgroundColor: primaryBoxStyle?.fill ?? 'rgba(234, 179, 8, 0.14)',
          }}
          className="absolute top-0 left-0 border-2 rounded-[2px] will-change-transform"
        >
          {activeHazard && primaryBoxStyle && (
            <div
              style={{
                borderColor: primaryBoxStyle.stroke,
                backgroundColor: primaryBoxStyle.tagBg,
                color: primaryBoxStyle.textColor,
              }}
              className="absolute -top-[23px] -left-[2px] px-2 py-[2px] border text-[11px] font-bold font-mono tabular-nums whitespace-nowrap shadow-sm"
            >
              {activeHazard.hazardType === 'hurdle' ? 'HURDLE' : 'POTHOLE'}{' '}
              {activeHazard.confidence.toFixed(2)} · {primaryBoxStyle.severityWord}
            </div>
          )}
        </div>

        {/* Secondary Companion Pothole Bounding Box */}
        <div
          ref={box2Ref}
          style={{
            display: 'none',
            borderColor: secondaryBoxStyle?.stroke ?? '#2dd4bf',
            backgroundColor: secondaryBoxStyle?.fill ?? 'rgba(45, 212, 191, 0.14)',
          }}
          className="absolute top-0 left-0 border-2 rounded-[2px] will-change-transform"
        >
          {activeHazard?.hasSecondary && secondaryBoxStyle && (
            <div
              style={{
                borderColor: secondaryBoxStyle.stroke,
                backgroundColor: secondaryBoxStyle.tagBg,
                color: secondaryBoxStyle.textColor,
              }}
              className="absolute -top-[23px] -left-[2px] px-2 py-[2px] border text-[11px] font-bold font-mono tabular-nums whitespace-nowrap shadow-sm"
            >
              POTHOLE {activeHazard.secondaryConfidence.toFixed(2)} · {secondaryBoxStyle.severityWord}
            </div>
          )}
        </div>
      </div>

      {/* Dedicated WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-[360px] sm:h-[410px]" />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/90 text-slate-200 text-sm">
          Restoring 3D graphics context...
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-10 transition-transform duration-200 ease-out w-[min(740px,95%)] ${
          dockCollapsed ? 'bottom-[-44px]' : 'bottom-3'
        }`}
      >
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 px-3 py-0.5 text-[11px] font-medium rounded-t-lg bg-slate-900/92 border border-b-0 border-slate-700/80 text-slate-300 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" />
                Show 3D Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" />
                Hide Controls
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/94 border border-slate-700/80 text-xs text-slate-200">
          <div className="flex items-center gap-1">
            <Eye className="w-3.5 h-3.5 text-sky-400 mr-1" />
            {(
              [
                { id: 'chase', label: 'Chase Cam' },
                { id: 'bumper', label: 'ESP32-CAM View' },
                { id: 'overhead', label: 'Tactical Top' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => handleSelectPreset(cam.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preset === cam.id
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          {onCaptureHazard && (
            <div className="flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <button
                type="button"
                onClick={() => onCaptureHazard('pothole', 'right', 8.0, 'severe')}
                className="px-2.5 py-1 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Capture Pothole
              </button>
              <button
                type="button"
                onClick={() => onCaptureHazard('hurdle', 'ahead', 9.0, 'severe')}
                className="px-2.5 py-1 rounded-md bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Capture Hurdle
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
