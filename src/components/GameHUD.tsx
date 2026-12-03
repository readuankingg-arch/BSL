import React from 'react';
import {
  Bike,
  Bus,
  Camera,
  Clock,
  CloudFog,
  CloudRain,
  Hammer,
  Hand,
  MapPin,
  Navigation,
  Pause,
  ShieldAlert,
  Sun,
  SunMedium,
  TrainFront,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameHUDState } from '../game/types';
import { TrainControlCommand } from '../game/world/WorldInterface';
import { ROLE_CONFIGS } from '../game/world/MirpurData';

interface GameHUDProps {
  hud: GameHUDState;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSkipTime: () => void;
  onCycleWeather: () => void;
  onCycleCamera: () => void;
  onInteractClick: () => void;
  onToggleVehicle: () => void;
  onSummonPersonal: () => void;
  onBoardMetro: (stationId?: string) => void;
  onExitMetro: () => void;
  onBoardTrain: () => void;
  onExitTrain: () => void;
  onControlTrain: (cmd: TrainControlCommand) => void;
}

function formatClock(hourFloat: number): string {
  const totalMins = Math.floor(hourFloat * 60) % (24 * 60);
  const h24 = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onSkipTime,
  onCycleWeather,
  onCycleCamera,
  onInteractClick,
  onToggleVehicle,
  onSummonPersonal,
  onBoardMetro,
  onExitMetro,
  onBoardTrain,
  onExitTrain,
  onControlTrain,
}) => {
  const signalLabel =
    hud.trafficSignal === 'ns_go'
      ? 'N-S Go'
      : hud.trafficSignal === 'ew_go'
      ? 'E-W Go'
      : 'All Hold';

  const camLabel = hud.cameraMode === '1st' ? '1st' : hud.cameraMode === '2nd' ? '2nd' : '3rd';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Player, Role, Taka, Energy, District, Speed/Chunks */}
        <div className="pointer-events-auto bg-[#0c141a]/90 border border-white/12 rounded-xl px-3.5 py-2.5 shadow-lg max-w-[255px] sm:max-w-[295px]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-display font-bold text-sm text-white truncate block">
                {hud.playerName}
              </span>
              <span className="text-[10px] text-amber-300/90 font-medium block truncate">
                {ROLE_CONFIGS[hud.role].title}
              </span>
            </div>
            <span className="font-mono-num text-sm font-semibold text-emerald-400 whitespace-nowrap">
              ৳{hud.money.toLocaleString()}
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-[11px] font-medium text-stone-300">Energy</span>
            <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400 w-full" />
            </div>
            <span
              className="font-mono-num text-xs font-bold text-emerald-400 w-7 text-right"
              title="Unlimited Energy"
            >
              ∞
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-teal-300/90">
            <span className="flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{hud.districtLabel}</span>
            </span>
            <span className="font-mono-num text-stone-300 whitespace-nowrap">
              {hud.drivingVehicleKind || hud.inMetro || hud.inTrain ? `${hud.speedKmh} km/h` : signalLabel}
            </span>
          </div>

          {(hud.drivingVehicleKind === 'bus' || hud.drivingVehicleKind === 'microbus') && (
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] bg-emerald-500/15 border border-emerald-400/30 rounded-lg px-2 py-1 text-emerald-300">
              <span className="flex items-center gap-1 font-medium truncate">
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Passengers</span>
              </span>
              <span className="font-mono-num font-bold whitespace-nowrap">
                {hud.busPassengers} / {hud.busCapacity}
              </span>
            </div>
          )}

          {hud.inTrain && (
            <div className="mt-1.5 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] bg-emerald-500/15 border border-emerald-400/30 rounded-lg px-2 py-1 text-emerald-300">
                <span className="flex items-center gap-1 font-medium truncate">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Train Passengers</span>
                </span>
                <span className="font-mono-num font-bold whitespace-nowrap">
                  {hud.trainPassengers} / {hud.trainCapacity}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-amber-200 px-0.5">
                <span className="truncate">
                  {hud.trainCurrentStation
                    ? `At ${hud.trainCurrentStation}`
                    : `Next: ${hud.trainNextStop}`}
                </span>
                <span className="font-mono-num whitespace-nowrap">
                  {hud.trainCurrentStation ? 'Platform Stop' : `${hud.trainNextStationDistM}m`}
                </span>
              </div>
            </div>
          )}

          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-stone-400">
            <span className="flex items-center gap-1 font-mono-num">
              <Hammer className="w-3 h-3 text-orange-400" />
              {hud.propsSmashed}
            </span>
            <span className="font-mono-num text-stone-400">
              RD {hud.renderDistanceChunks}ch · {hud.visibleChunksCount} vis
            </span>
            {hud.policeHeat > 0 && (
              <span className="flex items-center gap-0.5 text-rose-400 font-semibold">
                <ShieldAlert className="w-3 h-3" />
                {hud.policeHeat}%
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Time + Camera View + Call Personal Ride + Utility Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <div className="bg-[#0c141a]/90 border border-white/12 rounded-xl px-3 py-2 shadow-lg text-right hidden sm:block">
            <div className="flex items-center justify-end gap-1.5 font-mono-num text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{formatClock(hud.timeOfDay)}</span>
            </div>
            <div className="text-[11px] text-stone-400 whitespace-nowrap">
              Day {hud.dayCount} · {hud.timePhase}
            </div>
          </div>

          <button
            type="button"
            onClick={onCycleCamera}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-amber-400/35 text-amber-300 flex items-center justify-center gap-1 text-xs font-semibold shadow-lg active:scale-95 transition-transform"
            title="Switch Camera (1st / 2nd / 3rd Person - Key V)"
            aria-label="Switch Camera Mode"
          >
            <Camera className="w-4 h-4" />
            <span className="font-mono-num">{camLabel}</span>
          </button>

          {!hud.drivingVehicleKind && !hud.inMetro && !hud.inTrain && (
            <button
              type="button"
              onClick={onSummonPersonal}
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-emerald-400/35 text-emerald-300 flex items-center justify-center gap-1.5 text-xs font-medium shadow-lg active:scale-95 transition-transform"
              title="Call My Ride"
              aria-label="Call My Ride"
            >
              {hud.role === 'bus_driver' ? (
                <Bus className="w-4 h-4" />
              ) : (
                <Bike className="w-4 h-4" />
              )}
              <span className="hidden md:inline whitespace-nowrap">
                {hud.role === 'bus_driver' ? 'Call Bus' : 'Call Rickshaw'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onCycleWeather}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-sky-400/30 text-sky-200 flex items-center justify-center gap-1 text-xs font-medium shadow-lg active:scale-95 transition-transform"
            title="Cycle Weather (Sunny / Fog / Rain)"
            aria-label="Cycle Weather"
          >
            {hud.weather === 'rain' ? (
              <CloudRain className="w-4 h-4 text-sky-400" />
            ) : hud.weather === 'fog' ? (
              <CloudFog className="w-4 h-4 text-slate-300" />
            ) : (
              <Sun className="w-4 h-4 text-amber-300" />
            )}
            <span className="hidden md:inline capitalize">{hud.weather}</span>
          </button>

          <button
            type="button"
            onClick={onSkipTime}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-white/12 text-amber-300 flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            title="Advance +3 Hours"
            aria-label="Advance time by 3 hours"
          >
            <SunMedium className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-white/12 text-stone-200 flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0c141a]/90 hover:bg-slate-800 border border-white/12 text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            title="Pause (Esc)"
            aria-label="Pause Game"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Center: Train Cab Console + Desktop Prompts & Active Mission Tracker */}
      <div className="flex flex-col items-center gap-2 pb-1">
        {hud.inTrain && (
          <div className="pointer-events-auto mb-36 sm:mb-0 bg-[#0b151d]/95 border border-emerald-400/40 rounded-2xl px-3 py-2.5 shadow-2xl max-w-[95vw] sm:max-w-xl w-full sm:w-auto space-y-2">
            <div className="flex items-center justify-between gap-3 text-[11px]">
              <span className="font-display font-bold text-emerald-300 flex items-center gap-1.5 truncate">
                <TrainFront className="w-4 h-4 shrink-0" />
                <span className="truncate">{hud.trainLabel}</span>
              </span>
              <span className="font-mono-num font-bold text-white whitespace-nowrap">
                {hud.speedKmh} / {hud.trainTargetSpeedKmh} km/h
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => onControlTrain({ running: true })}
                className={`min-h-[38px] px-3 rounded-xl font-display font-bold text-xs transition-colors active:scale-95 ${
                  hud.trainRunning
                    ? 'bg-emerald-400 text-slate-950 ring-2 ring-emerald-200'
                    : 'bg-emerald-500/80 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                START
              </button>

              <button
                type="button"
                onClick={() => onControlTrain({ running: false })}
                className={`min-h-[38px] px-3 rounded-xl font-display font-bold text-xs transition-colors active:scale-95 ${
                  !hud.trainRunning
                    ? 'bg-rose-500 text-white ring-2 ring-rose-200'
                    : 'bg-rose-500/80 hover:bg-rose-400 text-white'
                }`}
              >
                STOP
              </button>

              <div className="flex items-center bg-slate-900/90 border border-white/15 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    onControlTrain({ targetSpeedKmh: Math.max(700, hud.trainTargetSpeedKmh - 100) })
                  }
                  className="min-w-[40px] min-h-[38px] px-2 text-amber-300 hover:bg-white/10 font-mono-num font-bold text-xs"
                  aria-label="Decrease train speed"
                >
                  -100
                </button>
                <span className="px-2 font-mono-num text-xs font-bold text-white whitespace-nowrap">
                  {hud.trainTargetSpeedKmh}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onControlTrain({ targetSpeedKmh: Math.min(2000, hud.trainTargetSpeedKmh + 100) })
                  }
                  className="min-w-[40px] min-h-[38px] px-2 text-emerald-300 hover:bg-white/10 font-mono-num font-bold text-xs"
                  aria-label="Increase train speed"
                >
                  +100
                </button>
              </div>

              {[700, 1200, 1600, 2000].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onControlTrain({ targetSpeedKmh: sp })}
                  className={`min-h-[38px] px-2.5 rounded-xl font-mono-num font-bold text-[11px] transition-colors ${
                    hud.trainTargetSpeedKmh === sp
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-stone-200'
                  }`}
                >
                  {sp}
                </button>
              ))}

              <button
                type="button"
                onClick={() => onControlTrain({ autoStopStations: !hud.trainAutoStopStations })}
                className={`min-h-[38px] px-2.5 rounded-xl font-semibold text-[11px] transition-colors ${
                  hud.trainAutoStopStations
                    ? 'bg-teal-400 text-slate-950'
                    : 'bg-white/10 text-stone-300'
                }`}
                title="Automatically stop at every station for passengers"
              >
                All-Stop: {hud.trainAutoStopStations ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => onControlTrain({ reverseDirection: true })}
                className="min-h-[38px] px-2.5 rounded-xl bg-sky-400/20 hover:bg-sky-400/35 border border-sky-400/40 text-sky-200 font-semibold text-[11px]"
              >
                {hud.trainDirection === 1 ? '→ CTG' : '← DHK'}
              </button>

              <button
                type="button"
                onClick={onExitTrain}
                className="hidden sm:inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-white/12 hover:bg-rose-500 text-white font-semibold text-[11px] transition-colors"
              >
                Exit (R)
              </button>
            </div>
          </div>
        )}

        <div className="hidden sm:flex items-center gap-2 flex-wrap justify-center">

          {hud.inMetro && (
            <button
              type="button"
              onClick={onExitMetro}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-semibold text-xs shadow-lg transition-colors"
            >
              <TrainFront className="w-4 h-4" />
              <span>
                Riding MRT-6 ({hud.metroStationLabel}) · Press M or R to Exit
              </span>
            </button>
          )}

          {!hud.inMetro && !hud.inTrain && (hud.nearbyTrainLabel || hud.nearbyInteractable?.type === 'train') && (
            <button
              type="button"
              onClick={onBoardTrain}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs shadow-lg transition-colors"
            >
              <TrainFront className="w-4 h-4" />
              <span>
                {hud.nearbyTrainLabel ? `${hud.nearbyTrainLabel} at Platform` : 'Dhaka–Chattogram Platform'} — Press T/M to Board or E to Choose Train
              </span>
            </button>
          )}

          {!hud.inMetro && !hud.inTrain && hud.nearbyInteractable && (
            <button
              type="button"
              onClick={onInteractClick}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs shadow-lg transition-colors"
            >
              <Hand className="w-4 h-4" />
              <span>
                {hud.nearbyInteractable.title} — Press E to {hud.nearbyInteractable.actionLabel}
              </span>
            </button>
          )}

          {!hud.inMetro && !hud.inTrain && hud.nearbyInteractable?.type === 'metro' && (
            <button
              type="button"
              onClick={() => onBoardMetro(hud.nearbyInteractable?.id)}
              className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-semibold text-xs shadow-lg transition-colors"
            >
              <TrainFront className="w-4 h-4" />
              <span>Press M to Board MRT-6 Metro</span>
            </button>
          )}

          {!hud.inMetro && !hud.inTrain && (hud.nearbyVehicleLabel || hud.drivingVehicleKind) && (
            <button
              type="button"
              onClick={onToggleVehicle}
              className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs shadow-lg transition-colors"
            >
              {hud.drivingVehicleKind === 'bus' ||
              hud.drivingVehicleKind === 'microbus' ||
              hud.nearbyVehicleKind === 'bus' ||
              hud.nearbyVehicleKind === 'microbus' ? (
                <Bus className="w-4 h-4" />
              ) : (
                <Bike className="w-4 h-4" />
              )}
              <span>
                {hud.drivingVehicleKind
                  ? `Driving ${hud.drivingVehicleKind.toUpperCase()} · R Exit · Space Horn · F Smash`
                  : `${hud.nearbyVehicleLabel} · Press R to Drive`}
              </span>
            </button>
          )}
        </div>

        {!hud.inMetro && !hud.inTrain && hud.nearbyBusStandTitle && (
          <div className="pointer-events-none bg-[#0c141a]/92 border border-sky-400/45 rounded-xl px-3.5 py-1.5 shadow-lg flex items-center gap-2 text-xs text-sky-200 max-w-[92vw]">
            <Bus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate font-medium">
              {hud.nearbyBusStandTitle}
              {hud.drivingVehicleKind === 'bus' || hud.drivingVehicleKind === 'microbus'
                ? ' · Slow down to board/drop passengers!'
                : ' · Waiting Passengers (Drive a Bus/Microbus)'}
            </span>
          </div>
        )}

        {hud.activeGig && (
          <div className="pointer-events-none bg-[#0c141a]/90 border border-amber-400/40 rounded-xl px-3.5 py-2 shadow-lg flex items-center gap-2 text-xs text-stone-100 max-w-[92vw]">
            <Navigation className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate font-medium">
              {hud.activeGig.title} · Go to {hud.activeGig.targetLabel} (৳{hud.activeGig.reward})
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
