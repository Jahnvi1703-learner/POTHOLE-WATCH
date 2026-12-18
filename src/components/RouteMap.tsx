import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, Volume2 } from 'lucide-react';
import type { LiveSensorFrame, PotholeRecord, TripSession } from '../types/telemetry';
import { SEVERITY_META, LANE_LABELS } from '../utils/severityStyles';

interface RouteMapProps {
  trips: TripSession[];
  selectedTripId: string | 'all';
  potholes: PotholeRecord[];
  latestSensor: LiveSensorFrame;
  selectedPotholeId: string | null;
  onSelectPothole: (pothole: PotholeRecord) => void;
  onReplayAlert: (pothole: PotholeRecord) => void;
  isDark: boolean;
  heightClass?: string;
}

export const RouteMap: React.FC<RouteMapProps> = ({
  trips,
  selectedTripId,
  potholes,
  latestSensor,
  selectedPotholeId,
  onSelectPothole,
  onReplayAlert,
  isDark,
  heightClass = 'h-[420px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const vehicleLayerRef = useRef<L.LayerGroup | null>(null);
  const [followVehicle, setFollowVehicle] = useState(true);
  const [mapStyle, setMapStyle] = useState<'street' | 'schematic'>('street');
  const [tileErrorCount, setTileErrorCount] = useState(0);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latestSensor.lat, latestSensor.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    vehicleLayerRef.current = L.layerGroup().addTo(map);

    map.on('dragstart', () => setFollowVehicle(false));
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile layer based on theme & style
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    if (mapStyle === 'schematic') return;

    const tileUrl = isDark
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    const layer = L.tileLayer(tileUrl, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    });

    layer.on('tileerror', () => {
      setTileErrorCount((c) => c + 1);
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [isDark, mapStyle]);

  // Draw route polylines
  useEffect(() => {
    const layer = routeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const visibleTrips =
      selectedTripId === 'all' ? trips : trips.filter((t) => t.id === selectedTripId);

    visibleTrips.forEach((trip) => {
      if (trip.routePoints.length < 2) return;
      const latlngs = trip.routePoints.map((pt) => [pt.lat, pt.lng] as [number, number]);
      const isActive = trip.status === 'active';

      L.polyline(latlngs, {
        color: isActive ? '#0284C7' : isDark ? '#64748B' : '#475569',
        weight: isActive ? 4 : 3,
        opacity: isActive ? 0.9 : 0.55,
        dashArray: isActive ? undefined : '6 6',
      }).addTo(layer);
    });
  }, [trips, selectedTripId, isDark]);

  // Draw pothole markers
  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const visiblePotholes =
      selectedTripId === 'all'
        ? potholes
        : potholes.filter((p) => p.tripId === selectedTripId);

    visiblePotholes.forEach((pothole) => {
      const meta = SEVERITY_META[pothole.severity];
      const isSelected = pothole.id === selectedPotholeId;
      const isHurdle = pothole.hazardType === 'hurdle';

      const marker = L.circleMarker([pothole.lat, pothole.lng], {
        radius: isSelected ? 10 : pothole.severity === 'critical' ? 8.5 : 7,
        color: isSelected ? '#FFFFFF' : isHurdle ? '#38BDF8' : '#FFFFFF',
        weight: isSelected ? 3 : isHurdle ? 2.5 : 1.75,
        fillColor: isHurdle ? '#0284C7' : meta.colorHex,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `<div style="font-family: 'JetBrains Mono', monospace; font-size: 11px;">
          <strong>${pothole.id}</strong> · ${isHurdle ? 'Hurdle' : 'Pothole'} · ${meta.glyph} ${meta.label}<br/>
          ${pothole.distanceMeters.toFixed(1)}m ${LANE_LABELS[pothole.lanePosition]} · ${pothole.depthCm.toFixed(1)}cm
        </div>`,
        { direction: 'top', offset: [0, -6] },
      );

      marker.on('click', () => {
        onSelectPothole(pothole);
      });

      marker.addTo(layer);
    });
  }, [potholes, selectedTripId, selectedPotholeId, onSelectPothole]);

  // Draw live vehicle marker and forward ultrasonic detection cone
  useEffect(() => {
    const map = mapRef.current;
    const layer = vehicleLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const { lat, lng, headingDeg, camDetectionActive } = latestSensor;
    const rad = (headingDeg * Math.PI) / 180;
    const coneLength = 0.00028;
    const spread = 0.42;

    const leftTip: [number, number] = [
      lat + Math.cos(rad - spread) * coneLength,
      lng + Math.sin(rad - spread) * coneLength,
    ];
    const rightTip: [number, number] = [
      lat + Math.cos(rad + spread) * coneLength,
      lng + Math.sin(rad + spread) * coneLength,
    ];

    L.polygon([[lat, lng], leftTip, rightTip], {
      color: camDetectionActive ? '#DC2626' : '#0284C7',
      weight: 1,
      opacity: 0.5,
      fillColor: camDetectionActive ? '#EF4444' : '#0EA5E9',
      fillOpacity: camDetectionActive ? 0.24 : 0.14,
    }).addTo(layer);

    const vehicleIcon = L.divIcon({
      className: 'roadsense-vehicle-marker',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0284C7;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(2,132,199,0.55);transform:rotate(${headingDeg}deg);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    L.marker([lat, lng], { icon: vehicleIcon, interactive: false }).addTo(layer);

    if (followVehicle) {
      map.panTo([lat, lng], { animate: true, duration: 0.35 });
    }
  }, [latestSensor, followVehicle]);

  const selectedPothole = potholes.find((p) => p.id === selectedPotholeId) ?? null;

  const handleRecenter = () => {
    setFollowVehicle(true);
    mapRef.current?.setView([latestSensor.lat, latestSensor.lng], 16, { animate: true });
  };

  return (
    <div className="relative flex flex-col border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 shadow-sm">
      {/* Compact Map Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
            GPS Route & Hazard Map
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {latestSensor.lat.toFixed(5)}°N, {latestSensor.lng.toFixed(5)}°E
          </span>
          {tileErrorCount > 3 && mapStyle === 'street' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-600 dark:text-amber-400">Offline grid fallback ready</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMapStyle('street')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapStyle === 'street'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Street Tiles
            </button>
            <button
              type="button"
              onClick={() => setMapStyle('schematic')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapStyle === 'schematic'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3 h-3" />
                Grid Mode
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecenter}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              followVehicle
                ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Center GPS
          </button>
        </div>
      </div>

      {/* Map Viewport */}
      <div className={`relative w-full ${heightClass}`}>
        {mapStyle === 'schematic' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(100,116,139,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.22) 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />
        )}
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Map Legend Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center gap-3">
          {(['low', 'moderate', 'severe', 'critical'] as const).map((lvl) => {
            const m = SEVERITY_META[lvl];
            return (
              <span key={lvl} className={`inline-flex items-center gap-1 font-medium ${m.textClass}`}>
                <span>{m.glyph}</span>
                <span>{m.label}</span>
              </span>
            );
          })}
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-medium text-sky-600 dark:text-cyan-400">■ Road Hurdle</span>
        </div>

        {/* Selected Hazard Inspection Drawer */}
        {selectedPothole && (
          <div className="absolute top-3 right-3 z-[400] w-76 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {selectedPothole.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={selectedPothole.hazardType === 'hurdle' ? 'text-sky-600 dark:text-cyan-400 font-medium' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                    {selectedPothole.hazardType === 'hurdle' ? 'Hurdle' : 'Pothole'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${SEVERITY_META[selectedPothole.severity].textClass}`}>
                    {SEVERITY_META[selectedPothole.severity].glyph}{' '}
                    {SEVERITY_META[selectedPothole.severity].label}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedPothole.roadLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onReplayAlert(selectedPothole)}
                title="Replay directional audio warning"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Play Alert
              </button>
            </div>

            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
              {selectedPothole.analysisSummary}
            </p>

            <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-xs border-t border-slate-200 dark:border-slate-800 pt-2.5">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Position</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {selectedPothole.distanceMeters.toFixed(1)}m {LANE_LABELS[selectedPothole.lanePosition]}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  {selectedPothole.hazardType === 'hurdle' ? 'Height / Span' : 'Depth / Width'}
                </dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {selectedPothole.depthCm.toFixed(1)}cm × {selectedPothole.widthCm}cm
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">MPU6050 Z-Peak</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {selectedPothole.peakAccelZ.toFixed(2)} g
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Coordinates</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {selectedPothole.lat.toFixed(4)}, {selectedPothole.lng.toFixed(4)}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
};
