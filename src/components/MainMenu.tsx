import React, { useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Briefcase,
  Bus,
  Check,
  Info,
  MapPin,
  Plane,
  Play,
  RotateCcw,
  Settings,
  Smartphone,
  TrainFront,
} from 'lucide-react';
import { GameStorage } from '../game/storage';
import { GameMapId, PlayerRole } from '../game/types';
import { ROLE_CONFIGS } from '../game/world/MirpurData';
import { MAP_CATALOG } from '../game/world/MapCatalog';

interface MainMenuProps {
  initialPlayerName: string;
  initialRole: PlayerRole;
  initialMapId: GameMapId;
  onContinue: (mapId: GameMapId) => void;
  onNewGame: (playerName: string, role: PlayerRole, mapId: GameMapId) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
  onOpenApk: () => void;
}

const ROLE_ORDER: PlayerRole[] = ['rickshaw_puller', 'bus_driver', 'businessman'];

export const MainMenu: React.FC<MainMenuProps> = ({
  initialPlayerName,
  initialRole,
  initialMapId,
  onContinue,
  onNewGame,
  onOpenSettings,
  onOpenAbout,
  onOpenApk,
}) => {
  const hasSavedGame = GameStorage.hasSave();
  const [playerName, setPlayerName] = useState(initialPlayerName || 'Rahim');
  const [selectedRole, setSelectedRole] = useState<PlayerRole>(initialRole || 'rickshaw_puller');
  const [selectedMap, setSelectedMap] = useState<GameMapId>(initialMapId || 'dhaka');
  const [mapPickerMode, setMapPickerMode] = useState<'continue' | 'new' | null>(null);

  const handleLaunchMap = () => {
    if (mapPickerMode === 'continue') {
      onContinue(selectedMap);
    } else {
      onNewGame(playerName, selectedRole, selectedMap);
    }
    setMapPickerMode(null);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-8 bg-gradient-to-t from-[#081016]/92 via-[#081016]/50 to-[#081016]/80 overflow-y-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between shrink-0">
        <div className="text-xs font-medium text-teal-300 tracking-wide truncate max-w-[74vw]">
          Mirpur 1–14 · Uttara · Gulshan · Dhanmondi · Airport · Kamalapur Rail
        </div>
        <button
          type="button"
          onClick={onOpenAbout}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#0c141a]/88 hover:bg-slate-800 border border-white/15 text-stone-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Info className="w-4 h-4 text-teal-400" />
          <span>About</span>
        </button>
      </div>

      {/* Main Focal Menu */}
      <div className="max-w-lg w-full my-auto py-3">
        <div className="mb-3">
          <svg
            viewBox="0 0 360 84"
            className="w-full max-w-[310px] h-auto"
            aria-label="Bangladesh Life Simulator"
          >
            <rect x="0" y="4" width="42" height="26" rx="4" fill="#006a4e" />
            <circle cx="19" cy="17" r="8" fill="#f42a41" />
            <text
              x="52"
              y="23"
              fill="#5eead4"
              fontSize="13"
              fontWeight="700"
              fontFamily="Outfit, system-ui, sans-serif"
              letterSpacing="1.3"
            >
              OPEN-WORLD 3D · DHAKA
            </text>
            <text
              x="0"
              y="54"
              fill="#ffffff"
              fontSize="28"
              fontWeight="800"
              fontFamily="Outfit, system-ui, sans-serif"
            >
              Bangladesh Life
            </text>
            <text
              x="0"
              y="78"
              fill="#fbbf24"
              fontSize="22"
              fontWeight="700"
              fontFamily="Outfit, system-ui, sans-serif"
            >
              Simulator (BLS)
            </text>
          </svg>
        </div>

        {/* Citizen Name */}
        <div className="mb-3">
          <label
            htmlFor="bls-player-name"
            className="block text-xs font-medium text-stone-300 mb-1"
          >
            Citizen Name
          </label>
          <input
            id="bls-player-name"
            type="text"
            maxLength={20}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
            className="w-full h-11 px-3.5 rounded-xl bg-[#0c141a]/92 border border-white/20 text-white text-sm focus:outline-none focus:border-teal-400"
          />
        </div>

        {/* Choose Career Role */}
        <div className="mb-3.5">
          <div className="text-xs font-medium text-stone-300 mb-1.5">
            Choose Your Life / Career (নতুন লাইফ বেছে নিন)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {ROLE_ORDER.map((rId) => {
              const cfg = ROLE_CONFIGS[rId];
              const active = selectedRole === rId;
              const Icon =
                rId === 'bus_driver' ? Bus : rId === 'businessman' ? Briefcase : Bike;
              return (
                <button
                  key={rId}
                  type="button"
                  onClick={() => setSelectedRole(rId)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-teal-500/20 border-teal-400 text-white shadow-md'
                      : 'bg-[#0c141a]/88 border-white/12 text-stone-300 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-4 h-4 ${active ? 'text-teal-300' : 'text-amber-400'}`} />
                    <span className="font-mono-num text-[11px] text-emerald-400 font-semibold">
                      ৳{cfg.startingMoney}
                    </span>
                  </div>
                  <div className="font-display font-bold text-xs leading-tight">{cfg.title}</div>
                  <div className="text-[10px] text-stone-400 mt-0.5 truncate">{cfg.bnTitle}</div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-stone-300 mt-1.5 leading-snug">
            {ROLE_CONFIGS[selectedRole].subtitle} ({ROLE_CONFIGS[selectedRole].vehicleLabel})
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setMapPickerMode(hasSavedGame ? 'continue' : 'new')}
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg transition-all"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{hasSavedGame ? 'Play · Continue Saved Life' : `Play · ${ROLE_CONFIGS[selectedRole].title}`}</span>
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={() => setMapPickerMode('new')}
              className="w-full h-11 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-amber-400/35 text-amber-200 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-amber-400" />
              <span>Start New Life ({ROLE_CONFIGS[selectedRole].title})</span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-11 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-white/15 text-stone-100 font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Settings className="w-4 h-4 text-teal-400" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onOpenApk}
              className="h-11 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-emerald-400/30 text-emerald-200 font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span>Android APK</span>
            </button>

            <button
              type="button"
              onClick={onOpenAbout}
              className="h-11 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-white/15 text-stone-100 font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Info className="w-4 h-4 text-amber-400" />
              <span>About</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Controls Line */}
      <div className="text-[11px] text-stone-400 text-center sm:text-left shrink-0">
        R Drive Vehicle · M/T Board Metro or Train · V Camera (1st/2nd/3rd) · F Smash · E Interact
      </div>

      {/* Map Selection Modal triggered when Play is clicked */}
      {mapPickerMode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/80">
          <div className="w-full max-w-xl bg-[#0f1922] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h2 className="font-display font-bold text-lg text-white">
                  Choose Map (ম্যাপ সিলেক্ট করুন)
                </h2>
                <p className="text-xs text-teal-300 mt-0.5">
                  Select Dhaka Open World, Hazrat Shahjalal Airport, or Kamalapur Railway Station
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapPickerMode(null)}
                className="min-w-[44px] min-h-[44px] px-3 rounded-xl hover:bg-white/10 text-stone-300 text-xs font-medium inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
              {MAP_CATALOG.map((entry) => {
                const active = selectedMap === entry.id;
                const MapIcon =
                  entry.id === 'airport'
                    ? Plane
                    : entry.id === 'kamalapur'
                    ? TrainFront
                    : MapPin;

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedMap(entry.id)}
                    className={`w-full p-3.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400 shadow-lg'
                        : 'bg-[#15222d] border-white/10 hover:bg-slate-800/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-[#0c141a] text-teal-300 border border-white/10'
                          }`}
                        >
                          <MapIcon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-sm sm:text-base text-white">
                              {entry.title}
                            </span>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                              · {entry.badge}
                            </span>
                          </div>
                          <div className="text-xs text-teal-300 font-medium mt-0.5">
                            {entry.bnTitle}
                          </div>
                          <p className="text-xs text-stone-300 mt-1 leading-relaxed">
                            {entry.subtitle}
                          </p>
                          <div className="text-[11px] text-stone-400 mt-1.5">
                            {entry.highlights.join(' · ')}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-1 ${
                          active
                            ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                            : 'border-white/25 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-4 border-t border-white/10 bg-[#091016] flex items-center justify-between gap-3">
              <div className="text-xs text-stone-300 truncate">
                Map:{' '}
                <strong className="text-white">
                  {MAP_CATALOG.find((m) => m.id === selectedMap)?.title}
                </strong>
              </div>
              <button
                type="button"
                onClick={handleLaunchMap}
                className="min-w-[165px] h-12 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition-all shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
