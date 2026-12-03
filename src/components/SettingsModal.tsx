import React from 'react';
import { X } from 'lucide-react';
import { CameraMode, GameSettings, GraphicsQuality, WeatherMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  playerName: string;
  onUpdateSettings: (next: GameSettings) => void;
  onUpdatePlayerName: (name: string) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string; desc: string }> = [
  { id: 'low', label: 'Low', desc: 'Default · 1x DPR · No Shadows · Best for 3GB RAM' },
  { id: 'medium', label: 'Medium', desc: '1.5x DPR · Balanced Shadows & 15-NPC Crowds' },
  { id: 'high', label: 'High', desc: '2x DPR · Full Shadows & Sharp Details' },
  {
    id: 'ultra',
    label: 'Ultra',
    desc: '2.5x DPR · Max Shadows · Reflections · Full 15-NPC Crowds',
  },
];

const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: '1st', label: '1st Person' },
  { id: '2nd', label: '2nd Person' },
  { id: '3rd', label: '3rd Person' },
];

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'sunny', label: 'Sunny' },
  { id: 'fog', label: 'Fog' },
  { id: 'rain', label: 'Rain' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  playerName,
  onUpdateSettings,
  onUpdatePlayerName,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md bg-[#0f1922] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display font-bold text-lg text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl hover:bg-white/10 text-stone-300 flex items-center justify-center"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[72vh] overflow-y-auto">
          {/* Player Name */}
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-stone-300 mb-1.5">
              Citizen Name
            </label>
            <input
              id="settings-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => onUpdatePlayerName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#091016] border border-white/15 text-white text-sm focus:outline-none focus:border-teal-400"
            />
          </div>

          {/* Camera Perspective (1st / 2nd / 3rd Person) */}
          <div>
            <div className="text-xs font-medium text-stone-300 mb-2">
              Camera Mode (1st / 2nd / 3rd Person)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CAMERA_OPTIONS.map((cam) => {
                const active = settings.cameraMode === cam.id;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, cameraMode: cam.id })}
                    className={`h-11 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-amber-400 border-amber-200 text-slate-950'
                        : 'bg-[#15222d] border-white/10 text-stone-200 hover:bg-slate-800'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-stone-400 mt-1.5">
              {settings.cameraMode === '1st'
                ? '1st Person: Eye-level / driver seat POV.'
                : settings.cameraMode === '2nd'
                ? '2nd Person: Front cinematic view facing back at you.'
                : '3rd Person: Classic follow camera behind your character.'}
            </p>
          </div>

          {/* Minecraft-style Directional Render Distance (1 - 10 Chunks) */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-stone-300 mb-1.5">
              <span>Directional Render Distance</span>
              <span className="font-mono-num text-emerald-400 font-semibold">
                {settings.renderDistanceChunks} {settings.renderDistanceChunks === 1 ? 'Chunk' : 'Chunks'}
              </span>
            </div>
            <input
              type="range"
              min="1"
              max="10"
              step="1"
              value={settings.renderDistanceChunks}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  renderDistanceChunks: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-emerald-400 h-8"
            />
            <p className="text-[11px] text-stone-400">
              Minecraft-style: renders 1–10 chunks strictly in the direction you look for high mobile FPS.
            </p>
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="text-xs font-medium text-stone-300 mb-2">
              Graphics Quality (Android RAM / GPU Target)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = settings.quality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, quality: opt.id })}
                    className={`h-11 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-teal-500 border-teal-300 text-slate-950'
                        : 'bg-[#15222d] border-white/10 text-stone-200 hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-stone-400 mt-1.5">
              {QUALITY_OPTIONS.find((q) => q.id === settings.quality)?.desc}
            </p>
          </div>

          {/* Dynamic Dhaka Weather */}
          <div>
            <div className="text-xs font-medium text-stone-300 mb-2">
              Dhaka Weather (Sunny / Fog / Monsoon Rain)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {WEATHER_OPTIONS.map((w) => {
                const active = settings.weatherMode === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, weatherMode: w.id })}
                    className={`h-11 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-sky-400 border-sky-200 text-slate-950'
                        : 'bg-[#15222d] border-white/10 text-stone-200 hover:bg-slate-800'
                    }`}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Camera Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-stone-300 mb-1.5">
              <span>Camera Sensitivity</span>
              <span className="font-mono-num text-teal-300">
                {settings.cameraSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={settings.cameraSensitivity}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  cameraSensitivity: parseFloat(e.target.value),
                })
              }
              className="w-full accent-teal-400 h-8"
            />
          </div>

          {/* Touch Controls Visibility */}
          <div>
            <div className="text-xs font-medium text-stone-300 mb-2">On-Screen Touch Controls</div>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'always', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, showTouchControls: mode })}
                  className={`h-11 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                    settings.showTouchControls === mode
                      ? 'bg-amber-400 border-amber-200 text-slate-950'
                      : 'bg-[#15222d] border-white/10 text-stone-200 hover:bg-slate-800'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Toggle */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="text-sm font-medium text-white">Sound Effects</div>
              <div className="text-xs text-stone-400">CNG, Bus, Rickshaw, Metro & Traffic SFX</div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
              className={`min-w-[84px] h-11 px-4 rounded-xl text-xs font-semibold border transition-colors ${
                !settings.muted
                  ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                  : 'bg-[#15222d] border-white/15 text-stone-300'
              }`}
            >
              {settings.muted ? 'Muted' : 'Enabled'}
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 bg-[#091016]">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-stone-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
