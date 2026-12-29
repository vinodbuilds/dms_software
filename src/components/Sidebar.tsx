import React from 'react';
import {
  Activity,
  Camera,
  HardDrive,
  HeartPulse,
  LayoutGrid,
  MapPin,
  Settings2,
  Thermometer,
} from 'lucide-react';

interface SidebarProps {
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenSettings }) => {
  const navItems = [
    { id: 'overview', label: 'Telemetry Overview', icon: LayoutGrid, active: true },
    { id: 'ecg', label: 'Biopotential (ECG/BCG)', icon: HeartPulse, active: false },
    { id: 'thermal', label: 'Thermal Zones', icon: Thermometer, active: false },
    { id: 'camera', label: 'IR Camera', icon: Camera, active: false },
    { id: 'blackbox', label: 'Black Box EDR', icon: HardDrive, active: false },
    { id: 'gps', label: 'GNSS / GPS', icon: MapPin, active: false },
  ];

  return (
    <aside className="hidden lg:flex flex-col items-center w-[52px] shrink-0 bg-white dark:bg-[#131820] border-r border-[#d7dde6] dark:border-[#2a3340] py-2.5 gap-4 z-20">
      <div
        title="DMS Telemetry Console"
        className="w-8 h-8 rounded bg-[#3f5195] text-white flex items-center justify-center"
      >
        <Activity className="w-4 h-4" strokeWidth={2.2} />
      </div>

      <nav className="flex-1 flex flex-col items-center gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              className={`w-9 h-9 rounded flex items-center justify-center transition-colors cursor-pointer ${
                item.active
                  ? 'bg-[#edf0f7] text-[#3f5195] border border-[#c7d0e6] dark:bg-[#3f5195]/20 dark:text-[#9eaef0] dark:border-[#3f5195]/40'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenSettings}
        title="Endpoint Configuration"
        aria-label="Endpoint Configuration"
        className="w-9 h-9 rounded flex items-center justify-center text-slate-500 hover:text-[#3f5195] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
      >
        <Settings2 className="w-[17px] h-[17px]" strokeWidth={1.9} />
      </button>
    </aside>
  );
};
