import type { HazardType, LaneDirection, SeverityLevel } from '../types/telemetry';

export type AudioAlertMode = 'voice-and-buzzer' | 'buzzer-only' | 'voice-only' | 'muted';

let audioCtx: AudioContext | null = null;
let lastAlertAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function getStereoPanForLane(lane: LaneDirection): number {
  switch (lane) {
    case 'left':
      return -0.9;
    case 'right':
      return 0.9;
    case 'beside':
      return 0.55;
    case 'ahead':
    default:
      return 0;
  }
}

export function formatAlertPhrase(
  distanceMeters: number,
  lane: LaneDirection,
  severity: SeverityLevel,
  hazardType: HazardType = 'pothole',
): string {
  const roundedDist = Math.max(1, Math.round(distanceMeters));
  const noun = hazardType === 'hurdle' ? 'road hurdle' : 'pothole';
  const prefix =
    severity === 'critical' || severity === 'severe'
      ? `Caution, severe ${noun}`
      : hazardType === 'hurdle'
        ? 'Road hurdle'
        : 'Pothole';

  switch (lane) {
    case 'left':
      return `${prefix} ${roundedDist} meters left`;
    case 'right':
      return `${prefix} ${roundedDist} meters right`;
    case 'beside':
      return `${prefix} beside vehicle`;
    case 'ahead':
    default:
      return `${prefix} ${roundedDist} meters ahead`;
  }
}

export function playDirectionalBuzzer(
  lane: LaneDirection,
  severity: SeverityLevel,
  hazardType: HazardType = 'pothole',
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const panner = ctx.createStereoPanner();
  panner.pan.value = getStereoPanForLane(lane);
  panner.connect(ctx.destination);

  const now = ctx.currentTime;
  const baseFreq =
    hazardType === 'hurdle'
      ? severity === 'critical'
        ? 1180
        : 920
      : severity === 'critical'
        ? 1320
        : severity === 'severe'
          ? 1080
          : severity === 'moderate'
            ? 860
            : 680;
  const pulseCount = severity === 'critical' ? 3 : severity === 'severe' ? 2 : 1;
  const pulseDuration = severity === 'critical' ? 0.09 : 0.12;
  const gap = 0.07;

  for (let i = 0; i < pulseCount; i++) {
    const start = now + i * (pulseDuration + gap);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = hazardType === 'hurdle' ? 'square' : severity === 'critical' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, start);
    if (severity === 'critical') {
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, start + pulseDuration);
    }

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + pulseDuration);

    osc.connect(gain);
    gain.connect(panner);

    osc.start(start);
    osc.stop(start + pulseDuration + 0.02);
  }
}

export function triggerDirectionalWarning(
  params: {
    distanceMeters: number;
    lanePosition: LaneDirection;
    severity: SeverityLevel;
    hazardType?: HazardType;
    force?: boolean;
  },
  mode: AudioAlertMode,
): string {
  const hazardType = params.hazardType ?? 'pothole';
  const phrase = formatAlertPhrase(
    params.distanceMeters,
    params.lanePosition,
    params.severity,
    hazardType,
  );
  if (mode === 'muted') return phrase;

  const now = Date.now();
  if (!params.force && now - lastAlertAt < 1800) {
    return phrase;
  }
  lastAlertAt = now;

  if (mode === 'voice-and-buzzer' || mode === 'buzzer-only') {
    playDirectionalBuzzer(params.lanePosition, params.severity, hazardType);
  }

  if (
    (mode === 'voice-and-buzzer' || mode === 'voice-only') &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window
  ) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(phrase);
      utterance.rate = params.severity === 'critical' ? 1.15 : 1.05;
      utterance.pitch = hazardType === 'hurdle' ? 0.96 : params.severity === 'critical' ? 1.08 : 1.0;
      utterance.volume = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors in headless environments
    }
  }

  return phrase;
}
