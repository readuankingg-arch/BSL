import React from 'react';
import { Home, Play, Save, Settings, Upload } from 'lucide-react';

interface PauseModalProps {
  districtLabel: string;
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  districtLabel,
  onResume,
  onSave,
  onLoad,
  onOpenSettings,
  onExitToMenu,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-sm bg-[#0f1922] border border-white/15 rounded-2xl p-5 shadow-2xl space-y-3">
        <div className="text-center pb-2 border-b border-white/10">
          <h2 className="font-display font-bold text-xl text-white">Game Paused</h2>
          <p className="text-xs text-stone-400 mt-0.5">{districtLabel}</p>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Resume Game</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSave}
            className="h-11 rounded-xl bg-[#15222d] hover:bg-slate-800 border border-white/10 text-stone-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Save className="w-4 h-4 text-teal-400" />
            <span>Save Game</span>
          </button>

          <button
            type="button"
            onClick={onLoad}
            className="h-11 rounded-xl bg-[#15222d] hover:bg-slate-800 border border-white/10 text-stone-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4 text-amber-400" />
            <span>Load Save</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full h-11 rounded-xl bg-[#15222d] hover:bg-slate-800 border border-white/10 text-stone-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Settings className="w-4 h-4 text-teal-400" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={onExitToMenu}
          className="w-full h-11 rounded-xl bg-[#091016] hover:bg-slate-900 border border-white/10 text-stone-300 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>Main Menu / Switch Map</span>
        </button>
      </div>
    </div>
  );
};
