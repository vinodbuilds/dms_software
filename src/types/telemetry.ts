export type TileStatus = 'safe' | 'warning' | 'critical' | 'low';

export type DriverHeadState = 'ALERT' | 'DROWSY' | 'STRESSED' | 'CRITICAL';

export type ScenarioId = 'safe' | 'lowTemp' | 'highTemp' | 'drowsy' | 'critical';

export type DataSourceMode = 'simulated' | 'live';

export type TransportType = 'websocket' | 'rest';

export type ConnectionState = 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'error';

export type EyeState = 'Open' | 'Closing' | 'Closed';

export type MotionArtifact = 'Low' | 'Moderate' | 'High';

export interface EcgTelemetry {
  bpm: number;
  hrv: number; // RMSSD in ms
  signalQuality: number; // 0-100 %
  waveform: number[];
}

export interface BcgTelemetry {
  bpm: number;
  respirationRate: number; // RPM
  motionArtifact: MotionArtifact;
  waveform: number[];
}

export interface ThermalTelemetry {
  driverTemp: number; // °C
  cabinTemp: number; // °C
  matrix: number[][]; // 8x8 °C grid
}

export interface PerclosTelemetry {
  percentage: number; // 0-100 %
  eyeState: EyeState;
  blinkRate: number; // blinks/min
  microsleeps: number;
}

export interface BlackBoxTelemetry {
  connected: boolean;
  recording: boolean;
  storageUsedGB: number;
  storageTotalGB: number;
  writeRateKBps: number;
}

export interface GpsPoint {
  lat: number;
  lon: number;
  timestamp: string;
}

export interface GpsTelemetry {
  lat: number;
  lon: number;
  speedKmh: number;
  headingDeg: number;
  satellites: number;
  fixQuality: '3D FIX' | '2D FIX' | 'NO FIX';
  ignitionOn: boolean;
  tripStart: GpsPoint;
  tripEnd: GpsPoint | null;
  tripPath: Array<[number, number]>;
  tripDistanceKm: number;
  tripStartedAt: string;
  tripEndedAt: string | null;
}

export interface TelemetryPacket {
  timestamp: string;
  driverState?: DriverHeadState;
  ecg: EcgTelemetry;
  bcg: BcgTelemetry;
  thermal: ThermalTelemetry;
  perclos: PerclosTelemetry;
  blackBox: BlackBoxTelemetry;
  gps: GpsTelemetry;
}

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  source: 'ECG' | 'BCG' | 'THERMAL' | 'PERCLOS' | 'CAMERA' | 'BLACKBOX' | 'SYSTEM';
  message: string;
  severity: 'safe' | 'warning' | 'critical' | 'info';
}

export interface EndpointConfig {
  transport: TransportType;
  wsUrl: string;
  restUrl: string;
  pollIntervalMs: number;
}

export interface RecordedSample {
  timestamp: string;
  ecgBpm: number;
  ecgHrv: number;
  ecgQuality: number;
  bcgBpm: number;
  respirationRate: number;
  motionArtifact: MotionArtifact;
  driverTemp: number;
  cabinTemp: number;
  perclosPct: number;
  eyeState: EyeState;
  blinkRate: number;
  microsleeps: number;
  driverState: DriverHeadState;
  blackBoxConnected: boolean;
  storageUsedGB: number;
  writeRateKBps: number;
  gpsLat: number;
  gpsLon: number;
  gpsSpeedKmh: number;
  gpsSatellites: number;
}

export interface TileStatuses {
  ecg: TileStatus;
  bcg: TileStatus;
  thermal: TileStatus;
  perclos: TileStatus;
  camera: TileStatus;
  blackBox: TileStatus;
  overall: 'safe' | 'warning' | 'critical';
  headState: DriverHeadState;
}
