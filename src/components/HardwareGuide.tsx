import React, { useState } from 'react';
import { Check, Copy, Cpu, Send } from 'lucide-react';
import type { LaneDirection } from '../types/telemetry';

interface HardwareGuideProps {
  onSendHardwarePacket: (payload: {
    hazardType: 'pothole' | 'hurdle';
    distanceMeters: number;
    lanePosition: LaneDirection;
    depthCm: number;
    accelZ: number;
    roadLabel: string;
  }) => Promise<void>;
  hardwareConnected: boolean;
  lastHardwarePacketAt: string | null;
}

const PINOUT_ROWS = [
  {
    module: 'ESP32-CAM (AI-Thinker)',
    interface: 'Wi-Fi HTTP + UART',
    pins: 'U0T (GPIO1) -> UNO RX (via 1k/2k divider) · U0R (GPIO3) <- UNO TX · 5V & GND',
    role: 'Captures road potholes & hurdles, classifies frame, and POSTs analysis to dashboard',
  },
  {
    module: 'Arduino UNO R3',
    interface: 'Master Sensor Hub',
    pins: '5V / 3.3V rails · Hardware/SoftwareSerial to ESP32-CAM & NEO-6M GPS',
    role: 'Polls HC-SR04, MPU6050, GPS & triggers hardware piezo buzzer',
  },
  {
    module: 'HC-SR04 Ultrasonic',
    interface: 'Digital Pulse',
    pins: 'TRIG -> D9 · ECHO -> D10 · VCC -> 5V · GND -> GND',
    role: 'Measures forward road depression or raised hurdle clearance (0.5m–4m)',
  },
  {
    module: 'MPU6050 (IMU)',
    interface: 'I2C Bus (0x68)',
    pins: 'SDA -> A4 · SCL -> A5 · VCC -> 3.3V/5V · GND -> GND',
    role: 'Detects vertical Z-axis shock impulses (g) & suspension pitch (°/s)',
  },
  {
    module: 'NEO-6M GPS Module',
    interface: 'UART (9600 baud)',
    pins: 'TX -> D4 (SoftSerial RX) · RX -> D3 · VCC -> 3.3V/5V · GND -> GND',
    role: 'Streams NMEA latitude, longitude, and ground speed (km/h)',
  },
  {
    module: 'Piezo Buzzer',
    interface: 'PWM Output',
    pins: 'Signal (+) -> D8 · GND (-) -> GND',
    role: 'Immediate local tone escalation synced with directional rider audio',
  },
];

export const HardwareGuide: React.FC<HardwareGuideProps> = ({
  onSendHardwarePacket,
  hardwareConnected,
  lastHardwarePacketAt,
}) => {
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [testHazardType, setTestHazardType] = useState<'pothole' | 'hurdle'>('hurdle');
  const [testLane, setTestLane] = useState<LaneDirection>('ahead');
  const [testDist, setTestDist] = useState(8.5);
  const [testDepth, setTestDepth] = useState(10.2);
  const [testAccel, setTestAccel] = useState(2.45);
  const [testRoad, setTestRoad] = useState('Campus Gate Speed Hurdle');

  const endpointUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/telemetry`
      : 'https://your-dashboard-host/api/telemetry';

  const sketchCode = `#include <WiFi.h>
#include <HTTPClient.h>

const char* SSID = "YOUR_HOTSPOT_SSID";
const char* PASS = "YOUR_HOTSPOT_PASSWORD";
const char* SERVER_URL = "${endpointUrl}";

void sendHazardAnalysis(const char* hazardType, float lat, float lng, float distM, const char* lane, float depthCm, float accelZ, float speedKmh) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");

  String payload = "{";
  payload += "\\"hazardType\\":\\"" + String(hazardType) + "\\",";
  payload += "\\"lat\\":" + String(lat, 6) + ",";
  payload += "\\"lng\\":" + String(lng, 6) + ",";
  payload += "\\"distanceMeters\\":" + String(distM, 1) + ",";
  payload += "\\"lanePosition\\":\\"" + String(lane) + "\\",";
  payload += "\\"depthCm\\":" + String(depthCm, 1) + ",";
  payload += "\\"accelZ\\":" + String(accelZ, 2) + ",";
  payload += "\\"speedKmh\\":" + String(speedKmh, 0) + ",";
  payload += "\\"source\\":\\"esp32-cam\\",";
  payload += "\\"fromHardware\\":true";
  payload += "}";

  int code = http.POST(payload);
  http.end();
}`;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(sketchCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSubmitPacket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await onSendHardwarePacket({
        hazardType: testHazardType,
        distanceMeters: testDist,
        lanePosition: testLane,
        depthCm: testDepth,
        accelZ: testAccel,
        roadLabel: testRoad,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Wiring & Pinout Matrix */}
      <div className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Vehicle Hardware Architecture & Pinout Matrix
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ESP32-CAM + Arduino UNO + HC-SR04 + MPU6050 + NEO-6M GPS + Buzzer
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
            {hardwareConnected && lastHardwarePacketAt
              ? `● Hardware Packet Received (${new Date(lastHardwarePacketAt).toLocaleTimeString()})`
              : '○ Awaiting ESP32-CAM Wi-Fi POST'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-2.5 px-4">Hardware Module</th>
                <th className="py-2.5 px-3">Interface</th>
                <th className="py-2.5 px-3">Pin / Wiring Assignment</th>
                <th className="py-2.5 px-4">Telemetry Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {PINOUT_ROWS.map((row) => (
                <tr key={row.module} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.module}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.interface}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                    {row.pins}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{row.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Ingestion Tester & Firmware Snippet */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSubmitPacket}
          className="border border-slate-200/80 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Test ESP32-CAM Capture & Analysis Ingestion
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Send an analyzed pothole or road hurdle payload to <span className="font-mono">POST /api/telemetry</span>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                Captured Hazard Type
              </span>
              <select
                value={testHazardType}
                onChange={(e) => setTestHazardType(e.target.value as 'pothole' | 'hurdle')}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="pothole">Road Pothole</option>
                <option value="hurdle">Road Hurdle / Breaker</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                Lane Direction
              </span>
              <select
                value={testLane}
                onChange={(e) => setTestLane(e.target.value as LaneDirection)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="ahead">Ahead</option>
                <option value="right">Right Lane</option>
                <option value="left">Left Lane</option>
                <option value="beside">Beside</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                Distance Ahead (m)
              </span>
              <input
                type="number"
                step="0.5"
                min="1"
                max="20"
                value={testDist}
                onChange={(e) => setTestDist(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                Depth / Hurdle Height (cm)
              </span>
              <input
                type="number"
                step="0.5"
                min="2"
                max="30"
                value={testDepth}
                onChange={(e) => setTestDepth(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                MPU6050 Peak Z (g)
              </span>
              <input
                type="number"
                step="0.1"
                min="1.0"
                max="5.0"
                value={testAccel}
                onChange={(e) => setTestAccel(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium block">
                Road Segment Label
              </span>
              <input
                type="text"
                value={testRoad}
                onChange={(e) => setTestRoad(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-sky-500 to-cyan-400 text-slate-950 hover:from-sky-400 hover:to-cyan-300 transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Streaming Analysis...' : 'Send ESP32-CAM Packet'}
          </button>
        </form>

        {/* ESP32-CAM Sketch */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                ESP32-CAM Telemetry Upload Snippet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-xs">
                {endpointUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
          </div>
          <pre className="p-4 text-[11px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 overflow-x-auto flex-1">
            <code>{sketchCode}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
