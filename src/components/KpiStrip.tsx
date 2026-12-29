import React from 'react';
import {
  Eye,
  HardDrive,
  HeartPulse,
  MapPin,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { TelemetryPacket, TileStatus, TileStatuses } from '../types/telemetry';

interface KpiStripProps {
  packet: TelemetryPacket;
  statuses: TileStatuses;
}

function accentForStatus(status: TileStatus, defaultColor: string): string {
  if (status === 'critical') return '#c53030';
  if (status === 'warning') return '#b7791f';
  if (status === 'low') return '#2b6cb0';
  return defaultColor;
}

function valueTintForStatus(status: TileStatus): string {
  if (status === 'critical') return 'text-[#b22828] dark:text-[#fc8181]';
  if (status === 'warning') return 'text-[#975a16] dark:text-[#ecc94b]';
  if (status === 'low') return 'text-[#235a96] dark:text-[#63b3ed]';
  return 'text-slate-900 dark:text-white';
}

export const KpiStrip: React.FC<KpiStripProps> = ({ packet, statuses }) => {
  const gpsStatus: TileStatus =
    packet.gps.fixQuality === 'NO FIX'
      ? 'critical'
      : packet.gps.fixQuality === '2D FIX'
      ? 'warning'
      : 'safe';

  const items = [
    {
      key: 'ecg',
      label: 'HEART RATE',
      value: `${packet.ecg.bpm}`,
      unit: 'BPM',
      metaLeft: `HRV ${packet.ecg.hrv}ms`,
      metaRight: `SQ ${packet.ecg.signalQuality}%`,
      accent: accentForStatus(statuses.ecg, '#3f5195'),
      status: statuses.ecg,
      icon: HeartPulse,
    },
    {
      key: 'bcg',
      label: 'RESPIRATION',
      value: `${packet.bcg.respirationRate}`,
      unit: 'RPM',
      metaLeft: `Seat ${packet.bcg.bpm} bpm`,
      metaRight: packet.bcg.motionArtifact,
      accent: accentForStatus(statuses.bcg, '#2e7d9b'),
      status: statuses.bcg,
      icon: Wind,
    },
    {
      key: 'thermal',
      label: 'SKIN TEMP',
      value: packet.thermal.driverTemp.toFixed(1),
      unit: '°C',
      metaLeft: 'Ambient',
      metaRight: `${packet.thermal.cabinTemp.toFixed(1)}°C`,
      accent: accentForStatus(statuses.thermal, '#1f8a5b'),
      status: statuses.thermal,
      icon: Thermometer,
    },
    {
      key: 'perclos',
      label: 'PERCLOS',
      value: `${packet.perclos.percentage}%`,
      unit: '',
      metaLeft: `Eye: ${packet.perclos.eyeState}`,
      metaRight: `${packet.perclos.microsleeps} micro`,
      accent: accentForStatus(statuses.perclos, '#2d7a73'),
      status: statuses.perclos,
      icon: Eye,
    },
    {
      key: 'blackbox',
      label: 'BLACK BOX',
      value: packet.blackBox.storageUsedGB.toFixed(1),
      unit: `/${packet.blackBox.storageTotalGB} GB`,
      metaLeft: packet.blackBox.recording ? 'Logging' : 'Standby',
      metaRight: `${packet.blackBox.writeRateKBps} KB/s`,
      accent: accentForStatus(statuses.blackBox, '#4b5563'),
      status: statuses.blackBox,
      icon: HardDrive,
    },
    {
      key: 'gps',
      label: packet.gps.ignitionOn ? 'GPS · KEY ON' : 'GPS · KEY OFF',
      value: `${packet.gps.speedKmh}`,
      unit: 'km/h',
      metaLeft: `${packet.gps.tripDistanceKm.toFixed(2)} km`,
      metaRight: `${packet.gps.satellites} SAT`,
      accent: packet.gps.ignitionOn ? '#2563eb' : '#c53030',
      status: gpsStatus,
      icon: MapPin,
    },
  ];

  return (
    <div className="shrink-0 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 px-2.5 pt-2.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.key}
            className="bg-white dark:bg-[#151b23] border border-[#d7dde6] dark:border-[#2a3340] rounded-md overflow-hidden flex flex-col justify-between px-3 py-2 transition-colors duration-300"
            style={{
              borderLeftWidth: '3px',
              borderLeftColor: item.accent,
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 truncate">
                {item.label}
              </span>
              <Icon
                className="w-3.5 h-3.5 shrink-0 opacity-80"
                style={{ color: item.accent }}
                strokeWidth={2}
              />
            </div>

            <div className="mt-1 flex items-baseline gap-1 min-w-0">
              <span
                className={`font-mono tabular-nums text-[20px] font-bold leading-none tracking-tight ${valueTintForStatus(
                  item.status
                )}`}
              >
                {item.value}
              </span>
              {item.unit && (
                <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {item.unit}
                </span>
              )}
            </div>

            <div className="mt-1.5 pt-1 border-t border-[#eef1f5] dark:border-[#232b36] flex items-center justify-between gap-1 font-mono text-[9px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="truncate">{item.metaLeft}</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                {item.metaRight}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
