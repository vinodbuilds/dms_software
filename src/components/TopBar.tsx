import React from 'react';
import {
  Activity,
  AlertTriangle,
  Moon,
  Radio,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type {
  ConnectionState,
  DataSourceMode,
  ScenarioId,
} from '../types/telemetry';

interface TopBarProps {
  overallStatus: 'safe' | 'warning' | 'critical';
  scenario: ScenarioId;
  onScenarioChange: (scenario: ScenarioId) => void;
  sourceMode: DataSourceMode;
  onSourceModeChange: (mode: DataSourceMode) => void;
  connectionState: ConnectionState;
  onOpenSettings: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

const SCENARIOS: Array<{ id: ScenarioId; label: string; activeClass: string }> = [
  { id: 'safe', label: 'Safe', activeClass: 'bg-[#1f8a5b] text-white border-[#1a734b]' },
  { id: 'lowTemp', label: 'Low Temp', activeClass: 'bg-[#2b6cb0] text-white border-[#235a96]' },
  { id: 'highTemp', label: 'High Temp', activeClass: 'bg-[#b7791f] text-white border-[#976216]' },
  { id: 'drowsy', label: 'Drowsy', activeClass: 'bg-[#c05621] text-white border-[#9c4215]' },
  { id: 'critical', label: 'Critical', activeClass: 'bg-[#c53030] text-white border-[#9b2222]' },
];

export const TopBar: React.FC<TopBarProps> = ({
  overallStatus,
  scenario,
  onScenarioChange,
  sourceMode,
  onSourceModeChange,
  connectionState,
  onOpenSettings,
  isDark,
  onToggleTheme,
}) => {
  const pillConfig = {
    safe: {
      label: 'ALL SAFE',
      icon: ShieldCheck,
      cls: 'bg-[#ebf7f1] text-[#1a6b47] border-[#b8dfc9] dark:bg-[#1f8a5b]/20 dark:text-[#68d391] dark:border-[#1f8a5b]/45',
    },
    warning: {
      label: 'WARNING',
      icon: AlertTriangle,
      cls: 'bg-[#fef7e6] text-[#8c5a12] border-[#ebd08c] dark:bg-[#b7791f]/20 dark:text-[#f6d57a] dark:border-[#b7791f]/45',
    },
    critical: {
      label: 'CRITICAL',
      icon: ShieldAlert,
      cls: 'bg-[#c53030] text-white border-[#9b2222] pill-pulse-critical',
    },
  }[overallStatus];

  const StatusIcon = pillConfig.icon;

  const connDotColor =
    connectionState === 'connected'
      ? 'bg-[#1f8a5b]'
      : connectionState === 'connecting' || connectionState === 'reconnecting'
      ? 'bg-[#b7791f]'
      : 'bg-[#c53030]';

  return (
    <header className="shrink-0 w-full min-h-[48px] lg:h-[48px] px-3 py-1.5 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 bg-white dark:bg-[#131820] border-b border-[#d7dde6] dark:border-[#2a3340]">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="lg:hidden w-7 h-7 rounded bg-[#3f5195] text-white flex items-center justify-center shrink-0">
          <Activity className="w-4 h-4" strokeWidth={2.2} />
        </div>

        <div className="min-w-0 flex items-baseline gap-2">
          <h1 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
            Driver Safety &amp; Biometric Telemetry
          </h1>
          <span className="hidden xl:inline font-mono text-[10px] text-slate-400 dark:text-slate-500">
            CAN-500k · DMS-01
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap ${pillConfig.cls}`}
        >
          <StatusIcon className="w-3 h-3 shrink-0" />
          {pillConfig.label}
        </span>
      </div>

      {sourceMode === 'simulated' && (
        <div
          className="flex items-center gap-1 overflow-x-auto max-w-full"
          role="group"
          aria-label="Test scenarios"
        >
          <span className="hidden 2xl:inline font-mono text-[9.5px] uppercase text-slate-400 mr-1">
            Test:
          </span>
          {SCENARIOS.map((s) => {
            const active = scenario === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onScenarioChange(s.id)}
                className={`px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? s.activeClass
                    : 'bg-[#f4f6f9] text-slate-600 border-[#d7dde6] hover:bg-slate-200/70 dark:bg-[#1c232d] dark:text-slate-300 dark:border-[#2a3340] dark:hover:bg-[#252e3a]'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center p-0.5 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-[#f4f6f9] dark:bg-[#0f1318]">
          <button
            type="button"
            onClick={() => onSourceModeChange('simulated')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10.5px] font-medium transition-colors cursor-pointer ${
              sourceMode === 'simulated'
                ? 'bg-white text-slate-900 border border-[#d7dde6] dark:bg-[#222a35] dark:text-white dark:border-[#344050]'
                : 'text-slate-500 hover:text-slate-800 border border-transparent dark:text-slate-400'
            }`}
          >
            <Radio className="w-3 h-3" />
            <span className="hidden sm:inline">Simulated</span>
          </button>
          <button
            type="button"
            onClick={() => onSourceModeChange('live')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10.5px] font-medium transition-colors cursor-pointer ${
              sourceMode === 'live'
                ? 'bg-white text-slate-900 border border-[#d7dde6] dark:bg-[#222a35] dark:text-white dark:border-[#344050]'
                : 'text-slate-500 hover:text-slate-800 border border-transparent dark:text-slate-400'
            }`}
          >
            <Server className="w-3 h-3" />
            <span className="hidden sm:inline">Live</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Configure endpoint"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white hover:bg-[#f4f6f9] dark:bg-[#1a212b] dark:hover:bg-[#232c38] text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
        >
          <span className={`w-1.5 h-1.5 rounded-full ${connDotColor}`} />
          <span className="hidden md:inline">Endpoint</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
          className="w-7 h-7 rounded border border-[#d7dde6] dark:border-[#2a3340] bg-white hover:bg-[#f4f6f9] dark:bg-[#1a212b] dark:hover:bg-[#232c38] text-slate-600 dark:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
};
