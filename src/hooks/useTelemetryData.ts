import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ConnectionState,
  DataSourceMode,
  EndpointConfig,
  EyeState,
  MotionArtifact,
  RecordedSample,
  ScenarioId,
  TelemetryEvent,
  TelemetryPacket,
  TileStatuses,
} from '../types/telemetry';
import { evaluateTileStatuses } from '../utils/thresholds';

const ECG_BUFFER_LEN = 260;
const BCG_BUFFER_LEN = 220;
const MAX_RECORDED_SAMPLES = 7200; // ~2 hours at 1Hz or ~12m at 10Hz
const MAX_EVENTS = 40;

export const SAMPLE_SCHEMA_JSON = `{
  "timestamp": "2026-12-29T09:30:00Z",
  "ecg": {
    "bpm": 74,
    "hrv": 48,
    "signalQuality": 96,
    "waveform": [0.1, 0.2, 0.9, -0.3, 0.0]
  },
  "bcg": {
    "bpm": 73,
    "respirationRate": 16,
    "motionArtifact": "Low",
    "waveform": [0.05, 0.15, -0.1, 0.02]
  },
  "thermal": {
    "driverTemp": 36.6,
    "cabinTemp": 24.1,
    "matrix": [[35.8, 36.2, ...]]
  },
  "perclos": {
    "percentage": 14,
    "eyeState": "Open",
    "blinkRate": 15,
    "microsleeps": 0
  },
  "blackBox": {
    "connected": true,
    "recording": true,
    "storageUsedGB": 14.2,
    "storageTotalGB": 64,
    "writeRateKBps": 128
  },
  "gps": {
    "lat": 12.9716,
    "lon": 77.5946,
    "speedKmh": 64,
    "headingDeg": 118,
    "satellites": 10,
    "fixQuality": "3D FIX",
    "ignitionOn": true,
    "tripStart": { "lat": 12.9756, "lon": 77.6066, "timestamp": "2026-12-29T09:18:00Z" },
    "tripEnd": null,
    "route": [[12.9756, 77.6066], [12.9716, 77.5946]]
  }
}`;

// Road-aligned waypoints across central/east Bengaluru for realistic live trip rendering
const SIM_ROUTE_WAYPOINTS: Array<[number, number]> = [
  [12.9756, 77.6066], // MG Road Metro (Key ON)
  [12.9749, 77.6122],
  [12.9739, 77.6177], // Trinity Circle
  [12.9732, 77.6242], // Halasuru
  [12.9721, 77.6318],
  [12.9716, 77.6382], // CMH Road
  [12.9708, 77.6410], // Indiranagar 100ft Rd
  [12.9668, 77.6409],
  [12.9624, 77.6407],
  [12.9593, 77.6408], // Domlur Flyover
  [12.9554, 77.6384],
  [12.9502, 77.6355],
  [12.9445, 77.6314], // Koramangala Inner Ring
  [12.9388, 77.6270],
  [12.9352, 77.6245], // Sony World Junction
  [12.9312, 77.6226],
  [12.9265, 77.6221],
  [12.9178, 77.6227], // Silk Board
];

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computeBearingDeg(a: [number, number], b: [number, number]): number {
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

function computePathDistanceKm(path: Array<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += haversineKm(path[i - 1], path[i]);
  }
  return Math.round(total * 100) / 100;
}

interface ScenarioProfile {
  ecgBpm: number;
  ecgHrv: number;
  ecgQuality: number;
  bcgOffset: number;
  respRate: number;
  motionArtifact: MotionArtifact;
  driverTemp: number;
  cabinTemp: number;
  perclosPct: number;
  eyeState: EyeState;
  blinkRate: number;
  microsleeps: number;
  blackBoxConnected: boolean;
  blackBoxStorageGB: number;
  writeRateKBps: number;
}

const SCENARIO_PROFILES: Record<ScenarioId, ScenarioProfile> = {
  safe: {
    ecgBpm: 74,
    ecgHrv: 48,
    ecgQuality: 96,
    bcgOffset: -1,
    respRate: 16,
    motionArtifact: 'Low',
    driverTemp: 36.6,
    cabinTemp: 23.4,
    perclosPct: 14,
    eyeState: 'Open',
    blinkRate: 15,
    microsleeps: 0,
    blackBoxConnected: true,
    blackBoxStorageGB: 14.2,
    writeRateKBps: 128,
  },
  lowTemp: {
    ecgBpm: 56,
    ecgHrv: 61,
    ecgQuality: 92,
    bcgOffset: -1,
    respRate: 11,
    motionArtifact: 'Low',
    driverTemp: 34.8,
    cabinTemp: 15.2,
    perclosPct: 24,
    eyeState: 'Open',
    blinkRate: 11,
    microsleeps: 0,
    blackBoxConnected: true,
    blackBoxStorageGB: 14.4,
    writeRateKBps: 134,
  },
  highTemp: {
    ecgBpm: 108,
    ecgHrv: 29,
    ecgQuality: 90,
    bcgOffset: 2,
    respRate: 23,
    motionArtifact: 'Moderate',
    driverTemp: 37.7,
    cabinTemp: 31.8,
    perclosPct: 28,
    eyeState: 'Open',
    blinkRate: 21,
    microsleeps: 0,
    blackBoxConnected: true,
    blackBoxStorageGB: 14.6,
    writeRateKBps: 148,
  },
  drowsy: {
    ecgBpm: 58,
    ecgHrv: 54,
    ecgQuality: 93,
    bcgOffset: -1,
    respRate: 11,
    motionArtifact: 'Moderate',
    driverTemp: 36.2,
    cabinTemp: 25.0,
    perclosPct: 48,
    eyeState: 'Closing',
    blinkRate: 27,
    microsleeps: 1,
    blackBoxConnected: true,
    blackBoxStorageGB: 14.9,
    writeRateKBps: 162,
  },
  critical: {
    ecgBpm: 126,
    ecgHrv: 18,
    ecgQuality: 84,
    bcgOffset: -3,
    respRate: 28,
    motionArtifact: 'High',
    driverTemp: 38.4,
    cabinTemp: 33.6,
    perclosPct: 76,
    eyeState: 'Closed',
    blinkRate: 34,
    microsleeps: 4,
    blackBoxConnected: true,
    blackBoxStorageGB: 15.3,
    writeRateKBps: 214,
  },
};

// Anatomical face weight kernel (8x8) used to synthesize realistic thermal IR frames
const FACE_KERNEL: number[][] = [
  [0.05, 0.08, 0.14, 0.18, 0.18, 0.14, 0.08, 0.05],
  [0.08, 0.25, 0.72, 0.88, 0.88, 0.72, 0.25, 0.08],
  [0.10, 0.34, 0.94, 0.98, 0.98, 0.94, 0.34, 0.10],
  [0.08, 0.30, 0.78, 0.90, 0.90, 0.78, 0.30, 0.08],
  [0.06, 0.24, 0.68, 0.82, 0.82, 0.68, 0.24, 0.06],
  [0.06, 0.18, 0.56, 0.92, 0.92, 0.56, 0.18, 0.06],
  [0.12, 0.36, 0.62, 0.74, 0.74, 0.62, 0.36, 0.12],
  [0.14, 0.30, 0.44, 0.50, 0.50, 0.44, 0.30, 0.14],
];

function buildThermalMatrix(driverTemp: number, cabinTemp: number, phase: number): number[][] {
  const baseline = Math.min(cabinTemp + 3.2, driverTemp - 7.8);
  const delta = Math.max(2.5, driverTemp - baseline);
  return FACE_KERNEL.map((row, r) =>
    row.map((weight, c) => {
      const shimmer =
        Math.sin(phase * 1.1 + r * 0.7 + c * 0.9) * 0.14 +
        Math.cos(phase * 0.6 + r * 1.3 - c * 0.5) * 0.08;
      // Subtle nasal breathing cooling cycle
      const breathCool =
        (r === 4 && (c === 3 || c === 4)) ? Math.sin(phase * 1.8) * 0.45 : 0;
      return Math.round((baseline + weight * delta + shimmer + breathCool) * 10) / 10;
    })
  );
}

/** Synthesize a single ECG P-Q-R-S-T beat sample for phase in [0, 1). */
function sampleEcgPQRST(phase: number): number {
  const g = (mu: number, sigma: number, amp: number) => {
    const d = (phase - mu) / sigma;
    return amp * Math.exp(-0.5 * d * d);
  };
  const p = g(0.16, 0.032, 0.15);
  const q = g(0.285, 0.011, -0.14);
  const r = g(0.312, 0.012, 1.0);
  const s = g(0.338, 0.013, -0.32);
  const t = g(0.56, 0.055, 0.28);
  return p + q + r + s + t;
}

/** Synthesize a single BCG micro-vibration sample (respiration + H-I-J-K cardiac wave). */
function sampleBcgWave(cardiacPhase: number, respPhase: number, artifactScale: number): number {
  const g = (mu: number, sigma: number, amp: number) => {
    const d = (cardiacPhase - mu) / sigma;
    return amp * Math.exp(-0.5 * d * d);
  };
  const respEnvelope = Math.sin(respPhase * Math.PI * 2) * 0.34;
  const h = g(0.18, 0.024, 0.18);
  const i = g(0.24, 0.020, -0.36);
  const j = g(0.30, 0.026, 0.62);
  const k = g(0.37, 0.026, -0.28);
  const l = g(0.45, 0.030, 0.14);
  const motionNoise = (Math.sin(respPhase * 43) * 0.03 + Math.cos(respPhase * 71) * 0.025) * artifactScale;
  return respEnvelope + h + i + j + k + l + motionNoise;
}

function nowTimeLabel(date = new Date()): string {
  return date.toLocaleTimeString('en-GB', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createInitialPacket(): TelemetryPacket {
  const p = SCENARIO_PROFILES.safe;
  const seededPath = SIM_ROUTE_WAYPOINTS.slice(0, 6);
  const startCoord = seededPath[0];
  const currentCoord = seededPath[seededPath.length - 1];
  const startedAt = new Date(Date.now() - 8 * 60 * 1000).toISOString();
  return {
    timestamp: new Date().toISOString(),
    ecg: { bpm: p.ecgBpm, hrv: p.ecgHrv, signalQuality: p.ecgQuality, waveform: [] },
    bcg: { bpm: p.ecgBpm + p.bcgOffset, respirationRate: p.respRate, motionArtifact: p.motionArtifact, waveform: [] },
    thermal: {
      driverTemp: p.driverTemp,
      cabinTemp: p.cabinTemp,
      matrix: buildThermalMatrix(p.driverTemp, p.cabinTemp, 0),
    },
    perclos: {
      percentage: p.perclosPct,
      eyeState: p.eyeState,
      blinkRate: p.blinkRate,
      microsleeps: p.microsleeps,
    },
    blackBox: {
      connected: true,
      recording: true,
      storageUsedGB: p.blackBoxStorageGB,
      storageTotalGB: 64,
      writeRateKBps: p.writeRateKBps,
    },
    gps: {
      lat: currentCoord[0],
      lon: currentCoord[1],
      speedKmh: 58,
      headingDeg: computeBearingDeg(seededPath[seededPath.length - 2], currentCoord),
      satellites: 10,
      fixQuality: '3D FIX',
      ignitionOn: true,
      tripStart: { lat: startCoord[0], lon: startCoord[1], timestamp: startedAt },
      tripEnd: null,
      tripPath: seededPath,
      tripDistanceKm: computePathDistanceKm(seededPath),
      tripStartedAt: startedAt,
      tripEndedAt: null,
    },
  };
}

function createInitialEvents(): TelemetryEvent[] {
  const now = Date.now();
  return [
    {
      id: 'init-1',
      timestamp: nowTimeLabel(new Date(now - 9000)),
      source: 'SYSTEM',
      message: 'DMS sensor fusion initialized',
      severity: 'info',
    },
    {
      id: 'init-2',
      timestamp: nowTimeLabel(new Date(now - 5000)),
      source: 'BLACKBOX',
      message: 'EDR loop logging started (64 GB)',
      severity: 'safe',
    },
    {
      id: 'init-3',
      timestamp: nowTimeLabel(new Date(now - 1000)),
      source: 'CAMERA',
      message: '850nm IR face lock acquired',
      severity: 'safe',
    },
  ];
}

function normalizeIncomingPacket(raw: unknown, fallback: TelemetryPacket): TelemetryPacket | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, any>;
  if (!d.ecg || !d.bcg || !d.thermal || !d.perclos || !d.blackBox) return null;

  return {
    timestamp: typeof d.timestamp === 'string' ? d.timestamp : new Date().toISOString(),
    driverState: d.driverState,
    ecg: {
      bpm: Number(d.ecg.bpm ?? fallback.ecg.bpm),
      hrv: Number(d.ecg.hrv ?? fallback.ecg.hrv),
      signalQuality: Number(d.ecg.signalQuality ?? fallback.ecg.signalQuality),
      waveform: Array.isArray(d.ecg.waveform) ? d.ecg.waveform.map(Number) : [],
    },
    bcg: {
      bpm: Number(d.bcg.bpm ?? fallback.bcg.bpm),
      respirationRate: Number(d.bcg.respirationRate ?? fallback.bcg.respirationRate),
      motionArtifact: (['Low', 'Moderate', 'High'].includes(d.bcg.motionArtifact)
        ? d.bcg.motionArtifact
        : 'Low') as MotionArtifact,
      waveform: Array.isArray(d.bcg.waveform) ? d.bcg.waveform.map(Number) : [],
    },
    thermal: {
      driverTemp: Number(d.thermal.driverTemp ?? fallback.thermal.driverTemp),
      cabinTemp: Number(d.thermal.cabinTemp ?? fallback.thermal.cabinTemp),
      matrix:
        Array.isArray(d.thermal.matrix) && d.thermal.matrix.length === 8
          ? d.thermal.matrix.map((r: unknown[]) =>
              Array.isArray(r) ? r.slice(0, 8).map(Number) : fallback.thermal.matrix[0]
            )
          : fallback.thermal.matrix,
    },
    perclos: {
      percentage: Number(d.perclos.percentage ?? fallback.perclos.percentage),
      eyeState: (['Open', 'Closing', 'Closed'].includes(d.perclos.eyeState)
        ? d.perclos.eyeState
        : 'Open') as EyeState,
      blinkRate: Number(d.perclos.blinkRate ?? fallback.perclos.blinkRate),
      microsleeps: Number(d.perclos.microsleeps ?? fallback.perclos.microsleeps),
    },
    blackBox: {
      connected: Boolean(d.blackBox.connected),
      recording: Boolean(d.blackBox.recording),
      storageUsedGB: Number(d.blackBox.storageUsedGB ?? fallback.blackBox.storageUsedGB),
      storageTotalGB: Number(d.blackBox.storageTotalGB ?? fallback.blackBox.storageTotalGB),
      writeRateKBps: Number(d.blackBox.writeRateKBps ?? fallback.blackBox.writeRateKBps),
    },
    gps: (() => {
      const g = d.gps ?? {};
      const lat = Number(g.lat ?? fallback.gps.lat);
      const lon = Number(g.lon ?? fallback.gps.lon);
      const ignitionOn =
        typeof g.ignitionOn === 'boolean' ? g.ignitionOn : fallback.gps.ignitionOn;
      const incomingRoute: Array<[number, number]> | null = Array.isArray(g.route)
        ? g.route
            .filter((pt: unknown) => Array.isArray(pt) && pt.length >= 2)
            .map((pt: number[]) => [Number(pt[0]), Number(pt[1])] as [number, number])
        : null;
      const tripPath =
        incomingRoute && incomingRoute.length > 0
          ? incomingRoute
          : [...fallback.gps.tripPath, [lat, lon] as [number, number]].slice(-600);
      const tripStart =
        g.tripStart && typeof g.tripStart.lat === 'number'
          ? {
              lat: Number(g.tripStart.lat),
              lon: Number(g.tripStart.lon),
              timestamp: String(g.tripStart.timestamp ?? fallback.gps.tripStartedAt),
            }
          : fallback.gps.tripStart;
      const tripEnd =
        g.tripEnd && typeof g.tripEnd.lat === 'number'
          ? {
              lat: Number(g.tripEnd.lat),
              lon: Number(g.tripEnd.lon),
              timestamp: String(g.tripEnd.timestamp ?? new Date().toISOString()),
            }
          : ignitionOn
          ? null
          : fallback.gps.tripEnd ?? { lat, lon, timestamp: new Date().toISOString() };

      return {
        lat,
        lon,
        speedKmh: Number(g.speedKmh ?? fallback.gps.speedKmh),
        headingDeg: Number(g.headingDeg ?? fallback.gps.headingDeg),
        satellites: Number(g.satellites ?? fallback.gps.satellites),
        fixQuality: (['3D FIX', '2D FIX', 'NO FIX'].includes(g.fixQuality)
          ? g.fixQuality
          : fallback.gps.fixQuality) as TelemetryPacket['gps']['fixQuality'],
        ignitionOn,
        tripStart,
        tripEnd,
        tripPath,
        tripDistanceKm: computePathDistanceKm(tripPath),
        tripStartedAt: tripStart.timestamp,
        tripEndedAt: tripEnd ? tripEnd.timestamp : null,
      };
    })(),
  };
}

export interface UseTelemetryReturn {
  packet: TelemetryPacket;
  statuses: TileStatuses;
  scenario: ScenarioId;
  setScenario: (s: ScenarioId) => void;
  sourceMode: DataSourceMode;
  setSourceMode: (mode: DataSourceMode) => void;
  endpointConfig: EndpointConfig;
  setEndpointConfig: (cfg: EndpointConfig) => void;
  connectionState: ConnectionState;
  latencyMs: number | null;
  lastError: string | null;
  reconnect: () => void;
  isRecording: boolean;
  toggleRecording: () => void;
  ignitionOn: boolean;
  toggleIgnition: () => void;
  events: TelemetryEvent[];
  recordedCount: number;
  exportCSV: () => void;
  exportJSON: () => void;
  /** Live 60fps ring buffer refs read directly by HTML5 Canvas renderers. */
  ecgBufferRef: React.MutableRefObject<Float32Array>;
  bcgBufferRef: React.MutableRefObject<Float32Array>;
  ecgWriteIdxRef: React.MutableRefObject<number>;
  bcgWriteIdxRef: React.MutableRefObject<number>;
  sampleCountRef: React.MutableRefObject<number>;
}

export function useTelemetryData(): UseTelemetryReturn {
  const [packet, setPacket] = useState<TelemetryPacket>(() => createInitialPacket());
  const [scenario, setScenarioState] = useState<ScenarioId>('safe');
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('simulated');
  const [isRecording, setIsRecording] = useState<boolean>(true);
  const [ignitionOn, setIgnitionOn] = useState<boolean>(true);
  const [events, setEvents] = useState<TelemetryEvent[]>(() => createInitialEvents());
  const [recordedCount, setRecordedCount] = useState<number>(0);

  const [endpointConfig, setEndpointConfig] = useState<EndpointConfig>({
    transport: 'websocket',
    wsUrl: 'ws://localhost:8000/ws',
    restUrl: 'http://localhost:8000/api/telemetry',
    pollIntervalMs: 500,
  });

  const [connectionState, setConnectionState] = useState<ConnectionState>('connected');
  const [latencyMs, setLatencyMs] = useState<number | null>(12);
  const [lastError, setLastError] = useState<string | null>(null);
  const [reconnectTrigger, setReconnectTrigger] = useState(0);

  // High-frequency ring buffers so canvases run smoothly at 60fps without React re-renders
  const ecgBufferRef = useRef<Float32Array>(new Float32Array(ECG_BUFFER_LEN));
  const bcgBufferRef = useRef<Float32Array>(new Float32Array(BCG_BUFFER_LEN));
  const ecgWriteIdxRef = useRef<number>(0);
  const bcgWriteIdxRef = useRef<number>(0);
  const sampleCountRef = useRef<number>(0);

  // Simulation smooth interpolation state
  const simRef = useRef({
    ecgPhase: 0,
    cardiacPhase: 0,
    respPhase: 0,
    thermalPhase: 0,
    blinkTimer: 0,
    isBlinking: false,
    bpm: SCENARIO_PROFILES.safe.ecgBpm,
    hrv: SCENARIO_PROFILES.safe.ecgHrv,
    quality: SCENARIO_PROFILES.safe.ecgQuality,
    respRate: SCENARIO_PROFILES.safe.respRate,
    driverTemp: SCENARIO_PROFILES.safe.driverTemp,
    cabinTemp: SCENARIO_PROFILES.safe.cabinTemp,
    perclos: SCENARIO_PROFILES.safe.perclosPct,
    blinkRate: SCENARIO_PROFILES.safe.blinkRate,
    microsleeps: SCENARIO_PROFILES.safe.microsleeps,
    storageGB: SCENARIO_PROFILES.safe.blackBoxStorageGB,
    writeRate: SCENARIO_PROFILES.safe.writeRateKBps,
    gpsLat: SIM_ROUTE_WAYPOINTS[5][0],
    gpsLon: SIM_ROUTE_WAYPOINTS[5][1],
    gpsSpeed: 58,
    gpsHeading: computeBearingDeg(SIM_ROUTE_WAYPOINTS[4], SIM_ROUTE_WAYPOINTS[5]),
    gpsSats: 10,
    routeSegIdx: 5,
    routeSegT: 0,
    tripStart: {
      lat: SIM_ROUTE_WAYPOINTS[0][0],
      lon: SIM_ROUTE_WAYPOINTS[0][1],
      timestamp: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    },
    tripEnd: null as { lat: number; lon: number; timestamp: string } | null,
    tripPath: SIM_ROUTE_WAYPOINTS.slice(0, 6).map((p) => [p[0], p[1]] as [number, number]),
  });

  const ignitionOnRef = useRef(ignitionOn);
  ignitionOnRef.current = ignitionOn;

  const scenarioRef = useRef<ScenarioId>(scenario);
  scenarioRef.current = scenario;

  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;

  const latestPacketRef = useRef<TelemetryPacket>(packet);
  latestPacketRef.current = packet;

  const recordedSamplesRef = useRef<RecordedSample[]>([]);
  const prevStatusRef = useRef<TileStatuses | null>(null);

  const pushEvent = useCallback(
    (source: TelemetryEvent['source'], message: string, severity: TelemetryEvent['severity']) => {
      setEvents((prev) => {
        const entry: TelemetryEvent = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowTimeLabel(),
          source,
          message,
          severity,
        };
        return [entry, ...prev].slice(0, MAX_EVENTS);
      });
    },
    []
  );

  // Pre-seed waveform ring buffers on first mount so canvases look alive instantly
  useEffect(() => {
    for (let i = 0; i < ECG_BUFFER_LEN; i++) {
      const p = (i / 60) % 1;
      ecgBufferRef.current[i] = sampleEcgPQRST(p);
    }
    for (let i = 0; i < BCG_BUFFER_LEN; i++) {
      const cp = (i / 58) % 1;
      const rp = (i / 210) % 1;
      bcgBufferRef.current[i] = sampleBcgWave(cp, rp, 0.25);
    }
    ecgWriteIdxRef.current = ECG_BUFFER_LEN - 1;
    bcgWriteIdxRef.current = BCG_BUFFER_LEN - 1;
  }, []);

  const pushWaveformSamples = useCallback((ecgSamples: number[], bcgSamples: number[]) => {
    if (ecgSamples.length > 0) {
      const buf = ecgBufferRef.current;
      let idx = ecgWriteIdxRef.current;
      for (let i = 0; i < ecgSamples.length; i++) {
        idx = (idx + 1) % buf.length;
        buf[idx] = ecgSamples[i];
      }
      ecgWriteIdxRef.current = idx;
    }
    if (bcgSamples.length > 0) {
      const buf = bcgBufferRef.current;
      let idx = bcgWriteIdxRef.current;
      for (let i = 0; i < bcgSamples.length; i++) {
        idx = (idx + 1) % buf.length;
        buf[idx] = bcgSamples[i];
      }
      bcgWriteIdxRef.current = idx;
    }
    sampleCountRef.current += Math.max(ecgSamples.length, bcgSamples.length);
  }, []);

  const setScenario = useCallback(
    (next: ScenarioId) => {
      setScenarioState(next);
      scenarioRef.current = next;
      const labels: Record<ScenarioId, { msg: string; sev: TelemetryEvent['severity'] }> = {
        safe: { msg: 'Baseline nominal state restored', sev: 'safe' },
        lowTemp: { msg: 'Hypothermia alert: Skin temp < 35.5°C', sev: 'warning' },
        highTemp: { msg: 'Elevated thermal load: 37.7°C', sev: 'warning' },
        drowsy: { msg: 'PERCLOS warning: Drowsiness detected', sev: 'warning' },
        critical: { msg: 'CRITICAL: Microsleep & tachycardia', sev: 'critical' },
      };
      pushEvent('SYSTEM', labels[next].msg, labels[next].sev);
      if (next === 'critical') {
        simRef.current.microsleeps = Math.max(simRef.current.microsleeps, 3);
      } else if (next === 'drowsy') {
        simRef.current.microsleeps = Math.max(simRef.current.microsleeps, 1);
      } else if (next === 'safe') {
        simRef.current.microsleeps = 0;
      }
    },
    [pushEvent]
  );

  const toggleRecording = useCallback(() => {
    setIsRecording((prev) => {
      const next = !prev;
      pushEvent(
        'BLACKBOX',
        next ? 'Recording resumed (EDR active)' : 'Recording paused — standby',
        next ? 'safe' : 'warning'
      );
      return next;
    });
  }, [pushEvent]);

  const toggleIgnition = useCallback(() => {
    setIgnitionOn((prev) => {
      const next = !prev;
      const s = simRef.current;
      const nowIso = new Date().toISOString();

      if (!next) {
        // Key turned OFF: lock current position as tripEnd
        s.tripEnd = { lat: s.gpsLat, lon: s.gpsLon, timestamp: nowIso };
        s.gpsSpeed = 0;
        pushEvent(
          'SYSTEM',
          `Ignition OFF — trip ended (${s.gpsLat.toFixed(4)}, ${s.gpsLon.toFixed(4)})`,
          'info'
        );
      } else {
        // Key turned ON: begin a fresh trip from current stopped position
        s.tripStart = { lat: s.gpsLat, lon: s.gpsLon, timestamp: nowIso };
        s.tripEnd = null;
        s.tripPath = [[s.gpsLat, s.gpsLon]];
        s.gpsSpeed = 12;
        pushEvent(
          'SYSTEM',
          `Ignition ON — new trip started (${s.gpsLat.toFixed(4)}, ${s.gpsLon.toFixed(4)})`,
          'safe'
        );
      }

      setPacket((cur) => ({
        ...cur,
        gps: {
          ...cur.gps,
          ignitionOn: next,
          speedKmh: next ? Math.round(s.gpsSpeed) : 0,
          tripStart: s.tripStart,
          tripEnd: s.tripEnd,
          tripPath: [...s.tripPath],
          tripDistanceKm: computePathDistanceKm(s.tripPath),
          tripStartedAt: s.tripStart.timestamp,
          tripEndedAt: s.tripEnd ? s.tripEnd.timestamp : null,
        },
      }));

      return next;
    });
  }, [pushEvent]);

  const reconnect = useCallback(() => {
    setReconnectTrigger((c) => c + 1);
    pushEvent('SYSTEM', 'Manual endpoint reconnect requested', 'info');
  }, [pushEvent]);

  // ── 60Hz Waveform Synthesis (Simulated Mode) ────────────────────────────
  useEffect(() => {
    if (sourceMode !== 'simulated') return;

    let rafId = 0;
    let lastTs = performance.now();
    let sampleAccum = 0;

    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const s = simRef.current;
      const target = SCENARIO_PROFILES[scenarioRef.current];

      // Sample at ~60 Hz into the ring buffers
      sampleAccum += dt;
      const step = 1 / 60;
      while (sampleAccum >= step) {
        sampleAccum -= step;
        const beatsPerSec = s.bpm / 60;
        const respPerSec = s.respRate / 60;

        s.ecgPhase = (s.ecgPhase + step * beatsPerSec) % 1;
        s.cardiacPhase = (s.cardiacPhase + step * beatsPerSec) % 1;
        s.respPhase = (s.respPhase + step * respPerSec) % 1;
        s.thermalPhase += step;

        const ecgNoise =
          (Math.random() - 0.5) * (scenarioRef.current === 'critical' ? 0.08 : 0.025);
        const ecgVal = sampleEcgPQRST(s.ecgPhase) + ecgNoise;
        const artifactScale =
          target.motionArtifact === 'High' ? 2.4 : target.motionArtifact === 'Moderate' ? 1.0 : 0.25;
        const bcgVal = sampleBcgWave(s.cardiacPhase, s.respPhase, artifactScale);

        pushWaveformSamples([ecgVal], [bcgVal]);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sourceMode, pushWaveformSamples]);

  // ── 5Hz Numeric Telemetry Update Loop (Simulated Mode) ──────────────────
  useEffect(() => {
    if (sourceMode !== 'simulated') return;

    setConnectionState('connected');
    setLatencyMs(8);
    setLastError(null);

    const interval = window.setInterval(() => {
      const s = simRef.current;
      const target = SCENARIO_PROFILES[scenarioRef.current];
      const lerp = 0.16;

      s.bpm += (target.ecgBpm - s.bpm) * lerp + (Math.random() - 0.5) * 1.1;
      s.hrv += (target.ecgHrv - s.hrv) * lerp + (Math.random() - 0.5) * 1.4;
      s.quality += (target.ecgQuality - s.quality) * lerp + (Math.random() - 0.5) * 0.6;
      s.respRate += (target.respRate - s.respRate) * lerp + (Math.random() - 0.5) * 0.35;
      s.driverTemp += (target.driverTemp - s.driverTemp) * lerp + (Math.random() - 0.5) * 0.03;
      s.cabinTemp += (target.cabinTemp - s.cabinTemp) * lerp + (Math.random() - 0.5) * 0.04;
      s.perclos += (target.perclosPct - s.perclos) * lerp + (Math.random() - 0.5) * 0.9;
      s.blinkRate += (target.blinkRate - s.blinkRate) * lerp + (Math.random() - 0.5) * 0.35;
      s.writeRate +=
        ((isRecordingRef.current ? target.writeRateKBps : 0) - s.writeRate) * 0.3 +
        (isRecordingRef.current ? (Math.random() - 0.5) * 6 : 0);

      if (isRecordingRef.current) {
        s.storageGB = Math.min(64, s.storageGB + 0.0004);
      }

      // Advance simulated GPS along real road-aligned waypoints while Key is ON
      if (ignitionOnRef.current) {
        const targetSpeed =
          scenarioRef.current === 'critical'
            ? 24
            : scenarioRef.current === 'drowsy'
            ? 46
            : scenarioRef.current === 'highTemp'
            ? 68
            : scenarioRef.current === 'lowTemp'
            ? 52
            : 58;
        s.gpsSpeed += (targetSpeed - s.gpsSpeed) * 0.1 + (Math.random() - 0.5) * 0.8;

        // Smooth interpolation along waypoint sequence
        s.routeSegT += 0.045 * (s.gpsSpeed / 58);
        if (s.routeSegT >= 1) {
          s.routeSegT -= 1;
          s.routeSegIdx = (s.routeSegIdx + 1) % (SIM_ROUTE_WAYPOINTS.length - 1);
          // If looping back to the beginning, reset trip cleanly to start of loop
          if (s.routeSegIdx === 0) {
            const loopStart = SIM_ROUTE_WAYPOINTS[0];
            s.tripStart = { lat: loopStart[0], lon: loopStart[1], timestamp: new Date().toISOString() };
            s.tripPath = [[loopStart[0], loopStart[1]]];
          }
        }
        const a = SIM_ROUTE_WAYPOINTS[s.routeSegIdx];
        const b = SIM_ROUTE_WAYPOINTS[s.routeSegIdx + 1];
        s.gpsLat = a[0] + (b[0] - a[0]) * s.routeSegT;
        s.gpsLon = a[1] + (b[1] - a[1]) * s.routeSegT;
        s.gpsHeading = computeBearingDeg(a, b);

        const lastPt = s.tripPath[s.tripPath.length - 1];
        if (!lastPt || haversineKm(lastPt, [s.gpsLat, s.gpsLon]) > 0.03) {
          s.tripPath.push([s.gpsLat, s.gpsLon]);
          if (s.tripPath.length > 600) s.tripPath.shift();
        }
      } else {
        s.gpsSpeed = 0;
      }
      s.gpsSats = Math.max(7, Math.min(12, Math.round(10 + Math.sin(s.thermalPhase * 0.2) * 1.4)));

      // Dynamic eye state based on PERCLOS + natural blinks
      let eyeState: EyeState = target.eyeState;
      s.blinkTimer += 0.2;
      if (s.perclos < 30) {
        if (s.blinkTimer > 4.0) {
          s.blinkTimer = 0;
          eyeState = 'Closing';
        } else {
          eyeState = 'Open';
        }
      } else if (s.perclos <= 60) {
        eyeState = s.blinkTimer % 3.2 > 2.0 ? 'Closed' : 'Closing';
      } else {
        eyeState = 'Closed';
      }

      const nextPacket: TelemetryPacket = {
        timestamp: new Date().toISOString(),
        ecg: {
          bpm: Math.round(s.bpm),
          hrv: Math.max(8, Math.round(s.hrv)),
          signalQuality: Math.max(60, Math.min(100, Math.round(s.quality))),
          waveform: [],
        },
        bcg: {
          bpm: Math.round(s.bpm + target.bcgOffset + (Math.random() - 0.5) * 1.2),
          respirationRate: Math.max(6, Math.round(s.respRate)),
          motionArtifact: target.motionArtifact,
          waveform: [],
        },
        thermal: {
          driverTemp: Math.round(s.driverTemp * 10) / 10,
          cabinTemp: Math.round(s.cabinTemp * 10) / 10,
          matrix: buildThermalMatrix(s.driverTemp, s.cabinTemp, s.thermalPhase),
        },
        perclos: {
          percentage: Math.max(0, Math.min(100, Math.round(s.perclos))),
          eyeState,
          blinkRate: Math.max(4, Math.round(s.blinkRate)),
          microsleeps: s.microsleeps,
        },
        blackBox: {
          connected: target.blackBoxConnected,
          recording: isRecordingRef.current,
          storageUsedGB: Math.round(s.storageGB * 10) / 10,
          storageTotalGB: 64,
          writeRateKBps: Math.max(0, Math.round(s.writeRate)),
        },
        gps: {
          lat: Math.round(s.gpsLat * 10000) / 10000,
          lon: Math.round(s.gpsLon * 10000) / 10000,
          speedKmh: ignitionOnRef.current ? Math.max(0, Math.round(s.gpsSpeed)) : 0,
          headingDeg: Math.round(s.gpsHeading),
          satellites: s.gpsSats,
          fixQuality: s.gpsSats >= 4 ? '3D FIX' : '2D FIX',
          ignitionOn: ignitionOnRef.current,
          tripStart: s.tripStart,
          tripEnd: s.tripEnd,
          tripPath: [...s.tripPath],
          tripDistanceKm: computePathDistanceKm(s.tripPath),
          tripStartedAt: s.tripStart.timestamp,
          tripEndedAt: s.tripEnd ? s.tripEnd.timestamp : null,
        },
      };

      setPacket(nextPacket);
      setLatencyMs(6 + Math.round(Math.random() * 6));
    }, 200);

    return () => window.clearInterval(interval);
  }, [sourceMode]);

  // ── Live Backend Mode (WebSocket w/ backoff + REST polling fallback) ────
  useEffect(() => {
    if (sourceMode !== 'live') return;

    let cancelled = false;
    let ws: WebSocket | null = null;
    let pollTimer: number | null = null;
    let retryTimer: number | null = null;
    let retryAttempt = 0;

    const handlePacket = (raw: unknown, rttMs?: number) => {
      const normalized = normalizeIncomingPacket(raw, latestPacketRef.current);
      if (!normalized) {
        setLastError('Invalid telemetry JSON payload shape');
        return;
      }
      setLastError(null);
      setConnectionState('connected');
      if (typeof rttMs === 'number') setLatencyMs(rttMs);

      if (normalized.ecg.waveform.length || normalized.bcg.waveform.length) {
        pushWaveformSamples(normalized.ecg.waveform, normalized.bcg.waveform);
      }

      setPacket({
        ...normalized,
        blackBox: {
          ...normalized.blackBox,
          recording: isRecordingRef.current ? normalized.blackBox.recording : false,
        },
      });
    };

    const startRestPolling = () => {
      if (cancelled) return;
      const poll = async () => {
        if (cancelled) return;
        const t0 = performance.now();
        try {
          const res = await fetch(endpointConfig.restUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          handlePacket(json, Math.round(performance.now() - t0));
        } catch (err) {
          if (!cancelled) {
            setConnectionState('error');
            setLatencyMs(null);
            setLastError(err instanceof Error ? err.message : 'REST fetch failed');
          }
        }
      };
      setConnectionState('connecting');
      void poll();
      pollTimer = window.setInterval(poll, Math.max(150, endpointConfig.pollIntervalMs));
    };

    const connectWebSocket = () => {
      if (cancelled) return;
      setConnectionState(retryAttempt > 0 ? 'reconnecting' : 'connecting');
      setLastError(null);

      try {
        const openedAt = performance.now();
        ws = new WebSocket(endpointConfig.wsUrl);

        ws.onopen = () => {
          if (cancelled) return;
          retryAttempt = 0;
          setConnectionState('connected');
          setLatencyMs(Math.round(performance.now() - openedAt));
          setLastError(null);
          pushEvent('SYSTEM', `WebSocket connected: ${endpointConfig.wsUrl}`, 'safe');
        };

        ws.onmessage = (evt) => {
          if (cancelled) return;
          try {
            const parsed = JSON.parse(evt.data);
            const serverTs = parsed?.timestamp ? Date.parse(parsed.timestamp) : NaN;
            const estLatency = Number.isFinite(serverTs)
              ? Math.max(1, Math.min(999, Math.abs(Date.now() - serverTs)))
              : undefined;
            handlePacket(parsed, estLatency);
          } catch {
            setLastError('Malformed JSON received from WebSocket');
          }
        };

        ws.onerror = () => {
          if (cancelled) return;
          setLastError(`WebSocket error on ${endpointConfig.wsUrl}`);
        };

        ws.onclose = () => {
          if (cancelled) return;
          setConnectionState('reconnecting');
          setLatencyMs(null);
          // After 2 failed WS attempts, also kick in exponential backoff reconnect
          retryAttempt += 1;
          const delay = Math.min(10000, 1000 * Math.pow(1.6, retryAttempt - 1));
          retryTimer = window.setTimeout(() => {
            if (retryAttempt >= 3 && endpointConfig.restUrl) {
              setLastError('WS unavailable — falling back to REST polling');
              startRestPolling();
            } else {
              connectWebSocket();
            }
          }, delay);
        };
      } catch (err) {
        setConnectionState('error');
        setLastError(err instanceof Error ? err.message : 'WebSocket init error');
      }
    };

    if (endpointConfig.transport === 'websocket') {
      connectWebSocket();
    } else {
      startRestPolling();
    }

    return () => {
      cancelled = true;
      if (ws) ws.close();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [sourceMode, endpointConfig, reconnectTrigger, pushEvent, pushWaveformSamples]);

  const statuses = useMemo(() => evaluateTileStatuses(packet), [packet]);

  // Record session samples and log threshold state transitions
  useEffect(() => {
    if (isRecording && packet.blackBox.connected) {
      const sample: RecordedSample = {
        timestamp: packet.timestamp,
        ecgBpm: packet.ecg.bpm,
        ecgHrv: packet.ecg.hrv,
        ecgQuality: packet.ecg.signalQuality,
        bcgBpm: packet.bcg.bpm,
        respirationRate: packet.bcg.respirationRate,
        motionArtifact: packet.bcg.motionArtifact,
        driverTemp: packet.thermal.driverTemp,
        cabinTemp: packet.thermal.cabinTemp,
        perclosPct: packet.perclos.percentage,
        eyeState: packet.perclos.eyeState,
        blinkRate: packet.perclos.blinkRate,
        microsleeps: packet.perclos.microsleeps,
        driverState: statuses.headState,
        blackBoxConnected: packet.blackBox.connected,
        storageUsedGB: packet.blackBox.storageUsedGB,
        writeRateKBps: packet.blackBox.writeRateKBps,
        gpsLat: packet.gps.lat,
        gpsLon: packet.gps.lon,
        gpsSpeedKmh: packet.gps.speedKmh,
        gpsSatellites: packet.gps.satellites,
      };
      const arr = recordedSamplesRef.current;
      arr.push(sample);
      if (arr.length > MAX_RECORDED_SAMPLES) arr.shift();
      setRecordedCount(arr.length);
    }

    const prev = prevStatusRef.current;
    if (prev) {
      if (prev.ecg !== statuses.ecg && statuses.ecg === 'critical') {
        pushEvent('ECG', `Abnormal HR: ${packet.ecg.bpm} BPM`, 'critical');
      }
      if (prev.bcg !== statuses.bcg && statuses.bcg === 'critical') {
        pushEvent('BCG', `Respiration anomaly: ${packet.bcg.respirationRate} RPM`, 'critical');
      }
      if (prev.thermal !== statuses.thermal && statuses.thermal === 'critical') {
        pushEvent('THERMAL', `Fever threshold: ${packet.thermal.driverTemp.toFixed(1)}°C`, 'critical');
      } else if (prev.thermal !== statuses.thermal && statuses.thermal === 'low') {
        pushEvent('THERMAL', `Low skin temp: ${packet.thermal.driverTemp.toFixed(1)}°C`, 'warning');
      }
      if (prev.perclos !== statuses.perclos && statuses.perclos === 'critical') {
        pushEvent('PERCLOS', `High sleep risk: ${packet.perclos.percentage}%`, 'critical');
      }
      if (prev.blackBox !== statuses.blackBox && statuses.blackBox === 'critical') {
        pushEvent('BLACKBOX', 'EDR storage unit disconnected', 'critical');
      }
    }
    prevStatusRef.current = statuses;
  }, [packet, statuses, isRecording, pushEvent]);

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportCSV = useCallback(() => {
    const rows = recordedSamplesRef.current;
    const headers = [
      'timestamp',
      'ecgBpm',
      'ecgHrv',
      'ecgQuality',
      'bcgBpm',
      'respirationRate',
      'motionArtifact',
      'driverTemp',
      'cabinTemp',
      'perclosPct',
      'eyeState',
      'blinkRate',
      'microsleeps',
      'driverState',
      'blackBoxConnected',
      'storageUsedGB',
      'writeRateKBps',
      'gpsLat',
      'gpsLon',
      'gpsSpeedKmh',
      'gpsSatellites',
    ];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => String(r[h as keyof RecordedSample])).join(',')),
    ];
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    triggerDownload(`dms-telemetry-${stamp}.csv`, csvLines.join('\n'), 'text/csv;charset=utf-8');
    pushEvent('BLACKBOX', `Exported ${rows.length} samples to CSV`, 'info');
  }, [pushEvent]);

  const exportJSON = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sampleCount: recordedSamplesRef.current.length,
      events,
      samples: recordedSamplesRef.current,
    };
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    triggerDownload(
      `dms-telemetry-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    pushEvent('BLACKBOX', `Exported session JSON (${recordedSamplesRef.current.length})`, 'info');
  }, [events, pushEvent]);

  return {
    packet,
    statuses,
    scenario,
    setScenario,
    sourceMode,
    setSourceMode,
    endpointConfig,
    setEndpointConfig,
    connectionState,
    latencyMs,
    lastError,
    reconnect,
    isRecording,
    toggleRecording,
    ignitionOn,
    toggleIgnition,
    events,
    recordedCount,
    exportCSV,
    exportJSON,
    ecgBufferRef,
    bcgBufferRef,
    ecgWriteIdxRef,
    bcgWriteIdxRef,
    sampleCountRef,
  };
}
