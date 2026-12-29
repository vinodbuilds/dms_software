import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  RefreshCw,
  Server,
  X,
  AlertCircle,
  Radio,
} from 'lucide-react';
import type {
  ConnectionState,
  DataSourceMode,
  EndpointConfig,
  TransportType,
} from '../types/telemetry';
import { SAMPLE_SCHEMA_JSON } from '../hooks/useTelemetryData';

interface EndpointModalProps {
  open: boolean;
  onClose: () => void;
  config: EndpointConfig;
  onSave: (cfg: EndpointConfig) => void;
  sourceMode: DataSourceMode;
  onSwitchToLive: () => void;
  connectionState: ConnectionState;
  latencyMs: number | null;
  lastError: string | null;
  onReconnect: () => void;
}

function isValidWsUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'ws:' || u.protocol === 'wss:';
  } catch {
    return false;
  }
}

function isValidHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const EndpointModal: React.FC<EndpointModalProps> = ({
  open,
  onClose,
  config,
  onSave,
  sourceMode,
  onSwitchToLive,
  connectionState,
  latencyMs,
  lastError,
  onReconnect,
}) => {
  const [transport, setTransport] = useState<TransportType>(config.transport);
  const [wsUrl, setWsUrl] = useState(config.wsUrl);
  const [restUrl, setRestUrl] = useState(config.restUrl);
  const [pollMs, setPollMs] = useState(config.pollIntervalMs);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setTransport(config.transport);
      setWsUrl(config.wsUrl);
      setRestUrl(config.restUrl);
      setPollMs(config.pollIntervalMs);
    }
  }, [open, config]);

  if (!open) return null;

  const wsValid = isValidWsUrl(wsUrl);
  const restValid = isValidHttpUrl(restUrl);
  const activeValid = transport === 'websocket' ? wsValid : restValid;

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeValid) return;
    onSave({
      transport,
      wsUrl: wsUrl.trim(),
      restUrl: restUrl.trim(),
      pollIntervalMs: Math.max(150, Math.min(10000, Number(pollMs) || 500)),
    });
    if (sourceMode !== 'live') {
      onSwitchToLive();
    } else {
      onReconnect();
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SAMPLE_SCHEMA_JSON);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const statusBadge = {
    connected: {
      label: 'CONNECTED',
      cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/40 dark:text-emerald-300',
      dot: 'bg-emerald-500',
    },
    connecting: {
      label: 'CONNECTING',
      cls: 'bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300',
      dot: 'bg-amber-500 animate-pulse',
    },
    reconnecting: {
      label: 'RECONNECTING',
      cls: 'bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300',
      dot: 'bg-amber-500 animate-pulse',
    },
    disconnected: {
      label: 'DISCONNECTED',
      cls: 'bg-slate-500/15 text-slate-700 border-slate-400/40 dark:text-slate-300',
      dot: 'bg-slate-400',
    },
    error: {
      label: 'ERROR',
      cls: 'bg-red-500/15 text-red-700 border-red-500/45 dark:text-red-300',
      dot: 'bg-red-500',
    },
  }[connectionState];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="endpoint-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f151e] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-slate-900/5 dark:bg-white/10 flex items-center justify-center text-slate-800 dark:text-sky-300">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="endpoint-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Telemetry Endpoint Configuration
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                WebSocket stream with auto-reconnect backoff &amp; REST polling fallback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md hover:bg-slate-200/80 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleApply} className="p-5 space-y-4">
          {/* Live Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/35">
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold tracking-wider ${statusBadge.cls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                {statusBadge.label}
              </span>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                Mode:{' '}
                <strong className="uppercase">
                  {sourceMode === 'simulated' ? 'Simulated' : transport}
                </strong>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                Latency: <strong>{latencyMs !== null ? `${latencyMs} ms` : '—'}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Reconnect
            </button>
          </div>

          {lastError && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-md border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-mono">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{lastError}</span>
            </div>
          )}

          {/* Transport Picker */}
          <div className="grid grid-cols-2 gap-2">
            {(['websocket', 'rest'] as TransportType[]).map((t) => {
              const active = transport === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTransport(t)}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#6369d1] text-white border-[#545bc4]'
                      : 'bg-[#f4f6fb] text-slate-600 border-slate-200 dark:bg-white/[0.04] dark:text-slate-300 dark:border-white/10'
                  }`}
                >
                  {t === 'websocket' ? <Radio className="w-3.5 h-3.5" /> : <Server className="w-3.5 h-3.5" />}
                  {t === 'websocket' ? 'WebSocket Stream' : 'REST Polling Endpoint'}
                </button>
              );
            })}
          </div>

          {/* URL Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                WebSocket URL <span className="font-mono text-[10px] text-slate-400">(ws:// / wss://)</span>
              </label>
              <input
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder="ws://localhost:8000/ws"
                className={`w-full px-3 py-2 rounded-md border font-mono text-xs bg-white dark:bg-black/45 text-slate-900 dark:text-white outline-none transition-colors ${
                  wsValid
                    ? 'border-slate-300 dark:border-white/15 focus:border-sky-500'
                    : 'border-red-500 focus:border-red-500'
                }`}
              />
              {!wsValid && (
                <p className="mt-1 text-[10.5px] text-red-600 dark:text-red-400">
                  Enter a valid ws:// or wss:// URL
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                REST Fallback URL <span className="font-mono text-[10px] text-slate-400">(http:// / https://)</span>
              </label>
              <input
                type="text"
                value={restUrl}
                onChange={(e) => setRestUrl(e.target.value)}
                placeholder="http://localhost:8000/api/telemetry"
                className={`w-full px-3 py-2 rounded-md border font-mono text-xs bg-white dark:bg-black/45 text-slate-900 dark:text-white outline-none transition-colors ${
                  restValid
                    ? 'border-slate-300 dark:border-white/15 focus:border-sky-500'
                    : 'border-red-500 focus:border-red-500'
                }`}
              />
              {!restValid && (
                <p className="mt-1 text-[10.5px] text-red-600 dark:text-red-400">
                  Enter a valid http:// or https:// URL
                </p>
              )}
            </div>
          </div>

          {transport === 'rest' && (
            <div className="max-w-[200px]">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Poll Interval (ms)
              </label>
              <input
                type="number"
                min={150}
                max={10000}
                step={50}
                value={pollMs}
                onChange={(e) => setPollMs(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-md border border-slate-300 dark:border-white/15 bg-white dark:bg-black/45 font-mono tabular-nums text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
              />
            </div>
          )}

          {/* Copyable JSON Schema Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Expected Telemetry Packet JSON Schema
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="dms-scroll max-h-40 overflow-auto rounded-md border border-slate-300 dark:border-white/10 bg-slate-900 text-emerald-300/95 p-3 font-mono text-[10.5px] leading-relaxed">
              {SAMPLE_SCHEMA_JSON}
            </pre>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!activeValid}
              className="px-4 py-1.5 rounded-md bg-[#6369d1] hover:bg-[#545bc4] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {sourceMode === 'live' ? 'Save & Reconnect' : 'Save & Switch to Live'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
