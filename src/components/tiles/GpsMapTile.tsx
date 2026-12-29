import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  KeyRound,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react';
import type { GpsTelemetry, TileStatus } from '../../types/telemetry';
import { TileShell } from '../TileShell';

interface GpsMapTileProps {
  data: GpsTelemetry;
  isDark: boolean;
  onToggleIgnition: () => void;
}

function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDuration(startIso: string, endIso: string | null): string {
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '00:00';
  const totalSec = Math.floor((end - start) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildStartIcon(): L.DivIcon {
  return L.divIcon({
    className: 'dms-gps-start-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:#1f8a5b;border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;color:#ffffff;">S</div>`,
  });
}

function buildEndIcon(): L.DivIcon {
  return L.divIcon({
    className: 'dms-gps-end-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:#c53030;border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;color:#ffffff;">E</div>`,
  });
}

function buildLiveVehicleIcon(headingDeg: number): L.DivIcon {
  return L.divIcon({
    className: 'dms-gps-live-icon',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span class="dms-live-marker-pulse" style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.35);"></span>
        <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 1px 5px rgba(37,99,235,0.55);display:flex;align-items:center;justify-content:center;transform:rotate(${headingDeg}deg);">
          <div style="width:0;height:0;border-left:3px solid transparent;border-right:3px solid transparent;border-bottom:5px solid #ffffff;margin-bottom:1px;"></div>
        </div>
      </div>
    `,
  });
}

const LIGHT_TILE_URL = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const DARK_TILE_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

export const GpsMapTile: React.FC<GpsMapTileProps> = ({
  data,
  isDark,
  onToggleIgnition,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const casingLineRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const startMarkerRef = useRef<L.Marker | null>(null);
  const endMarkerRef = useRef<L.Marker | null>(null);
  const liveMarkerRef = useRef<L.Marker | null>(null);
  const hasFittedInitialRef = useRef(false);
  const prevIgnitionRef = useRef<boolean>(data.ignitionOn);

  const status: TileStatus =
    data.fixQuality === 'NO FIX'
      ? 'critical'
      : data.fixQuality === '2D FIX'
      ? 'warning'
      : data.ignitionOn
      ? 'safe'
      : 'low';

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
    }).setView([data.lat, data.lon], 13);

    const tileLayer = L.tileLayer(isDark ? DARK_TILE_URL : LIGHT_TILE_URL, {
      attribution: '&copy; OSM &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    // Subtle white/dark casing beneath the solid blue route line for crisp legibility
    const casingLine = L.polyline([], {
      color: isDark ? '#0f172a' : '#ffffff',
      weight: 6.5,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    const routeLine = L.polyline([], {
      color: '#2563eb',
      weight: 3.5,
      opacity: 0.96,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    const startMarker = L.marker([data.tripStart.lat, data.tripStart.lon], {
      icon: buildStartIcon(),
      zIndexOffset: 200,
    }).addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    casingLineRef.current = casingLine;
    routeLineRef.current = routeLine;
    startMarkerRef.current = startMarker;

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => map.invalidateSize({ animate: false }));
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      casingLineRef.current = null;
      routeLineRef.current = null;
      startMarkerRef.current = null;
      endMarkerRef.current = null;
      liveMarkerRef.current = null;
      hasFittedInitialRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap tiles cleanly on Dark / Light theme change
  useEffect(() => {
    const layer = tileLayerRef.current;
    const casing = casingLineRef.current;
    if (layer) layer.setUrl(isDark ? DARK_TILE_URL : LIGHT_TILE_URL);
    if (casing) casing.setStyle({ color: isDark ? '#0f172a' : '#ffffff' });
  }, [isDark]);

  // Helper to fit full trip route cleanly inside viewport
  const fitTripBounds = (animate = true) => {
    const map = mapRef.current;
    if (!map) return;
    const pts: Array<[number, number]> =
      data.tripPath.length > 0
        ? data.tripPath
        : [[data.tripStart.lat, data.tripStart.lon], [data.lat, data.lon]];
    if (pts.length >= 2) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [26, 26], maxZoom: 15, animate });
    } else {
      map.setView(pts[0], 14, { animate });
    }
  };

  // Sync polyline, start/end pins, and live vehicle location on telemetry updates
  useEffect(() => {
    const map = mapRef.current;
    const casingLine = casingLineRef.current;
    const routeLine = routeLineRef.current;
    const startMarker = startMarkerRef.current;
    if (!map || !casingLine || !routeLine || !startMarker) return;

    const path: Array<[number, number]> =
      data.tripPath.length > 0
        ? data.tripPath
        : [[data.tripStart.lat, data.tripStart.lon]];

    casingLine.setLatLngs(path);
    routeLine.setLatLngs(path);

    startMarker.setLatLng([data.tripStart.lat, data.tripStart.lon]);
    startMarker.bindPopup(
      `<div style="font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.4;">
        <strong style="color:#1f8a5b;">KEY ON · TRIP START</strong><br/>
        Time: ${formatShortTime(data.tripStart.timestamp)}<br/>
        ${data.tripStart.lat.toFixed(5)}, ${data.tripStart.lon.toFixed(5)}
      </div>`
    );

    if (data.ignitionOn) {
      // Remove END marker while trip is active
      if (endMarkerRef.current) {
        map.removeLayer(endMarkerRef.current);
        endMarkerRef.current = null;
      }
      // Show/update blue live vehicle marker
      if (!liveMarkerRef.current) {
        liveMarkerRef.current = L.marker([data.lat, data.lon], {
          icon: buildLiveVehicleIcon(data.headingDeg),
          zIndexOffset: 400,
        }).addTo(map);
      } else {
        liveMarkerRef.current.setLatLng([data.lat, data.lon]);
        liveMarkerRef.current.setIcon(buildLiveVehicleIcon(data.headingDeg));
      }
      liveMarkerRef.current.bindPopup(
        `<div style="font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.4;">
          <strong style="color:#2563eb;">CURRENT LOCATION</strong><br/>
          Speed: ${data.speedKmh} km/h · HDG ${data.headingDeg}°<br/>
          ${data.lat.toFixed(5)}, ${data.lon.toFixed(5)}
        </div>`
      );
    } else {
      // Ignition OFF: remove live marker and place red END pin
      if (liveMarkerRef.current) {
        map.removeLayer(liveMarkerRef.current);
        liveMarkerRef.current = null;
      }
      const endPt = data.tripEnd ?? { lat: data.lat, lon: data.lon, timestamp: new Date().toISOString() };
      if (!endMarkerRef.current) {
        endMarkerRef.current = L.marker([endPt.lat, endPt.lon], {
          icon: buildEndIcon(),
          zIndexOffset: 350,
        }).addTo(map);
      } else {
        endMarkerRef.current.setLatLng([endPt.lat, endPt.lon]);
      }
      endMarkerRef.current.bindPopup(
        `<div style="font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.4;">
          <strong style="color:#c53030;">KEY OFF · TRIP END</strong><br/>
          Time: ${formatShortTime(endPt.timestamp)}<br/>
          ${endPt.lat.toFixed(5)}, ${endPt.lon.toFixed(5)}<br/>
          Distance: ${data.tripDistanceKm.toFixed(2)} km
        </div>`
      );
    }

    // Fit full trip on initial load or when ignition toggles OFF
    if (!hasFittedInitialRef.current) {
      hasFittedInitialRef.current = true;
      fitTripBounds(false);
    } else if (prevIgnitionRef.current !== data.ignitionOn) {
      fitTripBounds(true);
    }
    prevIgnitionRef.current = data.ignitionOn;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const badgeText = data.ignitionOn ? 'KEY ON · LIVE' : 'KEY OFF · PARKED';

  return (
    <TileShell
      status={status}
      icon={<MapPin className="w-4 h-4" strokeWidth={2} />}
      title="GPS · Live Trip Map"
      subtitle={`GNSS ${data.fixQuality} · ${data.satellites} Sats · Blue Route Track`}
      badgeText={badgeText}
      headerRight={
        <button
          type="button"
          onClick={onToggleIgnition}
          title={data.ignitionOn ? 'Simulate turning ignition key OFF' : 'Simulate turning ignition key ON'}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[9px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
            data.ignitionOn
              ? 'bg-[#f4f6f9] text-slate-700 border-[#cfd6e0] hover:bg-[#fdf0f0] hover:text-[#9b2222] hover:border-[#e8b4b4] dark:bg-[#1c232d] dark:text-slate-200 dark:border-[#344050]'
              : 'bg-[#1f8a5b] text-white border-[#1a734b] hover:bg-[#19754d]'
          }`}
        >
          <KeyRound className="w-2.5 h-2.5" />
          {data.ignitionOn ? 'Turn Off' : 'Turn On'}
        </button>
      }
    >
      <div className="flex-1 min-h-0 flex flex-col gap-1.5">
        {/* Interactive Leaflet Map Area */}
        <div className="relative flex-1 min-h-[128px] w-full rounded border border-[#d7dde6] dark:border-[#2a3340] overflow-hidden dms-map-grid-fallback">
          <div ref={containerRef} className="w-full h-full z-0" />

          {/* Compact Legend (top-left) */}
          <div className="pointer-events-none absolute top-1.5 left-1.5 z-[400] flex items-center gap-2 px-2 py-1 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white/92 dark:bg-[#131820]/92 font-mono text-[8.5px] font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#1f8a5b]" />
              START
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-[2.5px] rounded-full bg-[#2563eb]" />
              PATH
            </span>
            {data.ignitionOn ? (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#2563eb]" />
                LIVE
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#c53030]" />
                END
              </span>
            )}
          </div>

          {/* Map Zoom + Fit Trip controls (top-right) */}
          <div className="absolute top-1.5 right-1.5 z-[400] flex flex-col gap-1">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-6 h-6 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white/95 dark:bg-[#151b23]/95 hover:bg-slate-100 dark:hover:bg-[#222a35] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-6 h-6 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white/95 dark:bg-[#151b23]/95 hover:bg-slate-100 dark:hover:bg-[#222a35] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitTripBounds(true)}
              title="Fit full trip route"
              aria-label="Fit full trip route"
              className="w-6 h-6 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white/95 dark:bg-[#151b23]/95 hover:bg-slate-100 dark:hover:bg-[#222a35] text-[#2563eb] dark:text-[#60a5fa] flex items-center justify-center cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Compact Trip Summary Footer Bar */}
        <div className="shrink-0 grid grid-cols-4 gap-1.5">
          <div className="px-2 py-1 rounded border border-[#e2e7ee] dark:border-[#2a3340] bg-[#f7f9fb] dark:bg-[#1c232d]">
            <p className="font-mono text-[8px] uppercase text-slate-400">Key On</p>
            <p className="font-mono tabular-nums text-[10.5px] font-semibold text-[#1f8a5b] dark:text-[#68d391] leading-tight">
              {formatShortTime(data.tripStartedAt)}
            </p>
          </div>
          <div className="px-2 py-1 rounded border border-[#e2e7ee] dark:border-[#2a3340] bg-[#f7f9fb] dark:bg-[#1c232d]">
            <p className="font-mono text-[8px] uppercase text-slate-400">
              {data.ignitionOn ? 'Elapsed' : 'Key Off'}
            </p>
            <p
              className={`font-mono tabular-nums text-[10.5px] font-semibold leading-tight ${
                data.ignitionOn
                  ? 'text-slate-800 dark:text-white'
                  : 'text-[#c53030] dark:text-[#fc8181]'
              }`}
            >
              {data.ignitionOn
                ? formatDuration(data.tripStartedAt, null)
                : formatShortTime(data.tripEndedAt)}
            </p>
          </div>
          <div className="px-2 py-1 rounded border border-[#e2e7ee] dark:border-[#2a3340] bg-[#f7f9fb] dark:bg-[#1c232d]">
            <p className="font-mono text-[8px] uppercase text-slate-400">Distance</p>
            <p className="font-mono tabular-nums text-[10.5px] font-semibold text-slate-800 dark:text-white leading-tight">
              {data.tripDistanceKm.toFixed(2)} <span className="text-[8.5px] font-normal text-slate-400">km</span>
            </p>
          </div>
          <div className="px-2 py-1 rounded border border-[#e2e7ee] dark:border-[#2a3340] bg-[#f7f9fb] dark:bg-[#1c232d]">
            <p className="font-mono text-[8px] uppercase text-slate-400">Speed</p>
            <p className="font-mono tabular-nums text-[10.5px] font-semibold text-[#2563eb] dark:text-[#60a5fa] leading-tight">
              {data.speedKmh} <span className="text-[8.5px] font-normal text-slate-400">km/h</span>
            </p>
          </div>
        </div>
      </div>
    </TileShell>
  );
};
