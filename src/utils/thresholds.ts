import type {
  BlackBoxTelemetry,
  DriverHeadState,
  TelemetryPacket,
  TileStatus,
  TileStatuses,
} from '../types/telemetry';

export function getEcgStatus(bpm: number): TileStatus {
  const val = Math.round(bpm);
  if (val > 115 || val < 50) return 'critical';
  if ((val >= 101 && val <= 115) || (val >= 50 && val <= 59)) return 'warning';
  return 'safe';
}

export function getBcgStatus(respirationRate: number): TileStatus {
  const val = Math.round(respirationRate);
  if (val > 25 || val < 9) return 'critical';
  if ((val >= 21 && val <= 25) || (val >= 9 && val <= 11)) return 'warning';
  return 'safe';
}

export function getThermalStatus(driverTemp: number): TileStatus {
  const val = Math.round(driverTemp * 10) / 10;
  if (val < 35.5) return 'low';
  if (val > 38.0) return 'critical';
  if (val >= 37.4) return 'warning';
  return 'safe';
}

export function getPerclosStatus(percentage: number): TileStatus {
  const val = Math.round(percentage);
  if (val > 60) return 'critical';
  if (val >= 30) return 'warning';
  return 'safe';
}

export function getBlackBoxStatus(bb: BlackBoxTelemetry): TileStatus {
  if (!bb.connected) return 'critical';
  const usedPct = bb.storageTotalGB > 0 ? (bb.storageUsedGB / bb.storageTotalGB) * 100 : 0;
  if (!bb.recording || usedPct >= 85) return 'warning';
  return 'safe';
}

export function inferDriverHeadState(
  packet: TelemetryPacket,
  ecg: TileStatus,
  bcg: TileStatus,
  thermal: TileStatus,
  perclos: TileStatus
): DriverHeadState {
  if (packet.driverState) return packet.driverState;

  if (
    perclos === 'critical' ||
    ecg === 'critical' ||
    bcg === 'critical' ||
    thermal === 'critical'
  ) {
    return 'CRITICAL';
  }
  if (perclos === 'warning') {
    return 'DROWSY';
  }
  if (ecg === 'warning' || bcg === 'warning' || thermal === 'warning' || thermal === 'low') {
    return 'STRESSED';
  }
  return 'ALERT';
}

export function getCameraStatusFromHeadState(headState: DriverHeadState): TileStatus {
  if (headState === 'CRITICAL') return 'critical';
  if (headState === 'DROWSY' || headState === 'STRESSED') return 'warning';
  return 'safe';
}

export function evaluateTileStatuses(packet: TelemetryPacket): TileStatuses {
  const ecg = getEcgStatus(packet.ecg.bpm);
  const bcg = getBcgStatus(packet.bcg.respirationRate);
  const thermal = getThermalStatus(packet.thermal.driverTemp);
  const perclos = getPerclosStatus(packet.perclos.percentage);
  const blackBox = getBlackBoxStatus(packet.blackBox);
  const headState = inferDriverHeadState(packet, ecg, bcg, thermal, perclos);
  const camera = getCameraStatusFromHeadState(headState);

  const states: TileStatus[] = [ecg, bcg, thermal, perclos, camera, blackBox];
  let overall: 'safe' | 'warning' | 'critical' = 'safe';
  if (states.includes('critical')) {
    overall = 'critical';
  } else if (states.includes('warning') || states.includes('low')) {
    overall = 'warning';
  }

  return {
    ecg,
    bcg,
    thermal,
    perclos,
    camera,
    blackBox,
    overall,
    headState,
  };
}

/**
 * Restrained, engineer-grade flat palette:
 * Pure white surfaces, neutral 1px hairline borders, calm muted semantic hues:
 * - Safe: Forest Emerald (#1f8a5b)
 * - Warning: Ochre Amber (#b7791f)
 * - Critical: Muted Crimson (#c53030)
 * - Low Temp: Steel Blue (#2b6cb0)
 */
export const TILE_STYLE_MAP: Record<
  TileStatus,
  {
    container: string;
    topAccent: string;
    accentText: string;
    badge: string;
    stroke: string;
    track: string;
    waveform: string;
    subtleBg: string;
    divider: string;
    kpiBg: string;
    label: string;
  }
> = {
  safe: {
    container:
      'bg-white border-[#d7dde6] dark:bg-[#151b23] dark:border-[#2a3340] tile-glow-safe',
    topAccent: 'bg-[#1f8a5b]',
    accentText: 'text-[#1f8a5b] dark:text-[#48bb78]',
    badge:
      'bg-[#ebf7f1] text-[#1a6b47] border-[#b8dfc9] dark:bg-[#1f8a5b]/15 dark:text-[#68d391] dark:border-[#1f8a5b]/40',
    stroke: '#1f8a5b',
    track: '#e6ebf1',
    waveform: '#1f8a5b',
    subtleBg:
      'bg-[#f7f9fb] border-[#e2e7ee] dark:bg-[#1c232d] dark:border-[#2a3340]',
    divider: 'border-[#e8ecf1] dark:border-[#262f3b]',
    kpiBg: '#1f8a5b',
    label: 'NORMAL',
  },
  warning: {
    container:
      'bg-white border-[#d69e2e] dark:bg-[#1c1914] dark:border-[#b7791f] tile-glow-warning',
    topAccent: 'bg-[#b7791f]',
    accentText: 'text-[#975a16] dark:text-[#ecc94b]',
    badge:
      'bg-[#fef7e6] text-[#8c5a12] border-[#ebd08c] dark:bg-[#b7791f]/18 dark:text-[#f6d57a] dark:border-[#b7791f]/45',
    stroke: '#c0821d',
    track: '#f1eadb',
    waveform: '#b7791f',
    subtleBg:
      'bg-[#fcf9f2] border-[#ece0c4] dark:bg-[#231f16] dark:border-[#493b21]',
    divider: 'border-[#eee6d3] dark:border-[#342c1d]',
    kpiBg: '#b7791f',
    label: 'WARNING',
  },
  critical: {
    container:
      'bg-white border-[#c53030] dark:bg-[#1d1516] dark:border-[#c53030] tile-glow-critical',
    topAccent: 'bg-[#c53030]',
    accentText: 'text-[#b22828] dark:text-[#fc8181]',
    badge:
      'bg-[#fdf0f0] text-[#9b2222] border-[#e8b4b4] dark:bg-[#c53030]/20 dark:text-[#feb2b2] dark:border-[#c53030]/50',
    stroke: '#c53030',
    track: '#f1e3e3',
    waveform: '#c53030',
    subtleBg:
      'bg-[#fdf6f6] border-[#eed4d4] dark:bg-[#24181a] dark:border-[#4a2626]',
    divider: 'border-[#f0dada] dark:border-[#3b2222]',
    kpiBg: '#c53030',
    label: 'CRITICAL',
  },
  low: {
    container:
      'bg-white border-[#2b6cb0] dark:bg-[#131a22] dark:border-[#2b6cb0] tile-glow-low',
    topAccent: 'bg-[#2b6cb0]',
    accentText: 'text-[#235a96] dark:text-[#63b3ed]',
    badge:
      'bg-[#edf4fc] text-[#1e4f86] border-[#b7d3ef] dark:bg-[#2b6cb0]/18 dark:text-[#90cdf4] dark:border-[#2b6cb0]/45',
    stroke: '#2b6cb0',
    track: '#e2ebf5',
    waveform: '#2b6cb0',
    subtleBg:
      'bg-[#f4f8fc] border-[#d6e4f2] dark:bg-[#18212b] dark:border-[#26384d]',
    divider: 'border-[#e0eaf4] dark:border-[#233142]',
    kpiBg: '#2b6cb0',
    label: 'LOW TEMP',
  },
};
