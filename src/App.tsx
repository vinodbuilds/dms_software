import React, { useEffect, useState } from 'react';
import { useTelemetryData } from './hooks/useTelemetryData';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { KpiStrip } from './components/KpiStrip';
import { EndpointModal } from './components/EndpointModal';
import { EcgTile } from './components/tiles/EcgTile';
import { BcgTile } from './components/tiles/BcgTile';
import { ThermalTile } from './components/tiles/ThermalTile';
import { GpsMapTile } from './components/tiles/GpsMapTile';
import { IrCameraTile } from './components/tiles/IrCameraTile';
import { BlackBoxTile } from './components/tiles/BlackBoxTile';

const THEME_STORAGE_KEY = 'dms-telemetry-theme-v3';

const App: React.FC = () => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // Ignore storage access errors
    }
    return false; // Default to clean white corporate theme matching reference
  });

  const [endpointOpen, setEndpointOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const {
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
    toggleRecording,
    toggleIgnition,
    events,
    recordedCount,
    exportCSV,
    exportJSON,
    ecgBufferRef,
    bcgBufferRef,
    ecgWriteIdxRef,
    bcgWriteIdxRef,
  } = useTelemetryData();

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-[#eef1f5] text-slate-900 dark:bg-[#0f1318] dark:text-slate-100 transition-colors duration-200">
      <Sidebar onOpenSettings={() => setEndpointOpen(true)} />

      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        <TopBar
          overallStatus={statuses.overall}
          scenario={scenario}
          onScenarioChange={setScenario}
          sourceMode={sourceMode}
          onSourceModeChange={setSourceMode}
          connectionState={connectionState}
          onOpenSettings={() => setEndpointOpen(true)}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />

        <KpiStrip packet={packet} statuses={statuses} />

        <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 lg:grid-rows-2 gap-2.5 p-2.5">
          {/* Top Row: ECG (4 cols), BCG (4 cols), Thermal (4 cols) */}
          <div className="lg:col-span-4 min-h-0">
            <EcgTile
              data={packet.ecg}
              status={statuses.ecg}
              bufferRef={ecgBufferRef}
              writeIdxRef={ecgWriteIdxRef}
              isDark={isDark}
            />
          </div>

          <div className="lg:col-span-4 min-h-0">
            <BcgTile
              data={packet.bcg}
              status={statuses.bcg}
              bufferRef={bcgBufferRef}
              writeIdxRef={bcgWriteIdxRef}
              isDark={isDark}
            />
          </div>

          <div className="lg:col-span-4 min-h-0">
            <ThermalTile data={packet.thermal} status={statuses.thermal} />
          </div>

          {/* Bottom Row: GPS Live Trip Map (4 cols), IR Cabin Camera (4 cols), Automotive Black Box (4 cols) */}
          <div className="lg:col-span-4 min-h-0">
            <GpsMapTile
              data={packet.gps}
              isDark={isDark}
              onToggleIgnition={toggleIgnition}
            />
          </div>

          <div className="lg:col-span-4 min-h-0">
            <IrCameraTile
              headState={statuses.headState}
              status={statuses.camera}
              eyeState={packet.perclos.eyeState}
              perclosPct={packet.perclos.percentage}
            />
          </div>

          <div className="lg:col-span-4 min-h-0">
            <BlackBoxTile
              data={packet.blackBox}
              status={statuses.blackBox}
              events={events}
              recordedCount={recordedCount}
              onToggleRecording={toggleRecording}
              onExportCSV={exportCSV}
              onExportJSON={exportJSON}
            />
          </div>
        </main>
      </div>

      <EndpointModal
        open={endpointOpen}
        onClose={() => setEndpointOpen(false)}
        config={endpointConfig}
        onSave={setEndpointConfig}
        sourceMode={sourceMode}
        onSwitchToLive={() => setSourceMode('live')}
        connectionState={connectionState}
        latencyMs={latencyMs}
        lastError={lastError}
        onReconnect={reconnect}
      />
    </div>
  );
};

export default App;
