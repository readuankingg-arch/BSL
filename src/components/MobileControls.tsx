import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  Bike,
  Bus,
  Footprints,
  Hammer,
  Hand,
  TrainFront,
} from 'lucide-react';
import { InteractablePoint, VehicleKind } from '../game/types';

interface MobileControlsProps {
  visible: boolean;
  nearbyInteractable: InteractablePoint | null;
  nearbyVehicleKind: VehicleKind | null;
  drivingVehicleKind: VehicleKind | null;
  inMetro: boolean;
  inTrain: boolean;
  nearbyTrainLabel: string | null;
  isSprinting: boolean;
  onJoystickMove: (x: number, y: number) => void;
  onSprintToggle: (active: boolean) => void;
  onJump: () => void;
  onInteract: () => void;
  onToggleVehicle: () => void;
  onBoardMetro: (stationId?: string) => void;
  onExitMetro: () => void;
  onBoardTrain: () => void;
  onExitTrain: () => void;
  onSmash: () => void;
  onCameraDrag: (dx: number, dy: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible,
  nearbyInteractable,
  nearbyVehicleKind,
  drivingVehicleKind,
  inMetro,
  inTrain,
  nearbyTrainLabel,
  isSprinting,
  onJoystickMove,
  onSprintToggle,
  onJump,
  onInteract,
  onToggleVehicle,
  onBoardMetro,
  onExitMetro,
  onBoardTrain,
  onExitTrain,
  onSmash,
  onCameraDrag,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });

  const MAX_RADIUS = 44;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setJoyActive(true);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    setKnobOffset({ x: ox, y: oy });
    onJoystickMove(ox / MAX_RADIUS, -oy / MAX_RADIUS);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onCameraDrag(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const toggleSprint = (e: React.PointerEvent) => {
    e.stopPropagation();
    const next = !sprintLocked;
    setSprintLocked(next);
    onSprintToggle(next);
  };

  const activeKind = drivingVehicleKind ?? nearbyVehicleKind;
  const rideLabel = drivingVehicleKind
    ? 'Exit'
    : nearbyVehicleKind === 'bus'
    ? 'Drive Bus'
    : nearbyVehicleKind === 'microbus'
    ? 'Drive Micro'
    : nearbyVehicleKind === 'cng'
    ? 'Drive CNG'
    : 'Ride';

  return (
    <>
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed inset-0 z-10 touch-none"
        aria-label="Drag to rotate camera"
      />

      {visible && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* Left Thumb Zone: Virtual Joystick */}
          <div className="absolute bottom-6 left-5 sm:bottom-8 sm:left-8 pointer-events-auto">
            <div
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              className={`relative w-[124px] h-[124px] rounded-full border-2 flex items-center justify-center touch-none transition-colors ${
                joyActive
                  ? 'bg-slate-950/65 border-teal-400/75'
                  : 'bg-slate-950/45 border-white/25'
              }`}
              role="application"
              aria-label="Virtual movement joystick"
            >
              <div className="absolute inset-4 rounded-full border border-white/10 pointer-events-none" />
              <div
                style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
                className={`w-[52px] h-[52px] rounded-full shadow-lg flex items-center justify-center pointer-events-none transition-colors ${
                  joyActive ? 'bg-teal-400 text-slate-950' : 'bg-white/85 text-slate-900'
                }`}
              >
                <div className="w-3 h-3 rounded-full bg-current opacity-40" />
              </div>
            </div>
          </div>

          {/* Right Thumb Zone: Metro / Train / Drive Any Vehicle / Interact / Smash / Sprint / Jump */}
          <div className="absolute bottom-6 right-5 sm:bottom-8 sm:right-8 flex items-end gap-2.5 pointer-events-auto">
            {inTrain ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onExitTrain();
                }}
                className="min-w-[68px] h-[58px] px-3 rounded-2xl bg-rose-500 active:bg-rose-400 text-white font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 border-rose-200 active:scale-95 transition-transform"
                aria-label="Exit Train"
              >
                <TrainFront className="w-5 h-5" />
                <span className="whitespace-nowrap">Exit Train</span>
              </button>
            ) : inMetro ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onExitMetro();
                }}
                className="min-w-[66px] h-[58px] px-3 rounded-2xl bg-rose-500 active:bg-rose-400 text-white font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 border-rose-200 active:scale-95 transition-transform"
                aria-label="Exit Metro"
              >
                <TrainFront className="w-5 h-5" />
                <span className="whitespace-nowrap">Exit MRT</span>
              </button>
            ) : (
              <>
                {(nearbyTrainLabel || nearbyInteractable?.type === 'train') && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onBoardTrain();
                    }}
                    className="min-w-[68px] h-[58px] px-3 rounded-2xl bg-emerald-400 active:bg-emerald-300 text-slate-950 font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 border-emerald-200 active:scale-95 transition-transform"
                    aria-label="Board Train"
                  >
                    <TrainFront className="w-5 h-5" />
                    <span className="whitespace-nowrap">Board Train</span>
                  </button>
                )}

                {nearbyInteractable?.type === 'metro' && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onBoardMetro(nearbyInteractable.id);
                    }}
                    className="min-w-[62px] h-[58px] px-3 rounded-2xl bg-teal-400 active:bg-teal-300 text-slate-950 font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 border-teal-200 active:scale-95 transition-transform"
                    aria-label="Board Metro"
                  >
                    <TrainFront className="w-5 h-5" />
                    <span className="whitespace-nowrap">Metro</span>
                  </button>
                )}

                {nearbyInteractable && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onInteract();
                    }}
                    className="min-w-[58px] h-[58px] px-3 rounded-2xl bg-amber-400 active:bg-amber-300 text-slate-950 font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 border-amber-200 active:scale-95 transition-transform"
                    aria-label={nearbyInteractable.actionLabel}
                  >
                    <Hand className="w-5 h-5" />
                    <span className="whitespace-nowrap">{nearbyInteractable.actionLabel}</span>
                  </button>
                )}

                {(nearbyVehicleKind || drivingVehicleKind) && (
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleVehicle();
                    }}
                    className={`min-w-[58px] h-[58px] px-3 rounded-2xl font-semibold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg border-2 active:scale-95 transition-transform ${
                      drivingVehicleKind
                        ? 'bg-rose-500 border-rose-300 text-white'
                        : 'bg-emerald-500 border-emerald-200 text-slate-950'
                    }`}
                    aria-label={rideLabel}
                  >
                    {activeKind === 'bus' || activeKind === 'microbus' ? (
                      <Bus className="w-5 h-5" />
                    ) : (
                      <Bike className="w-5 h-5" />
                    )}
                    <span className="whitespace-nowrap">{rideLabel}</span>
                  </button>
                )}
              </>
            )}

            <div className="flex flex-col items-center gap-2.5">
              {!inMetro && !inTrain && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSmash();
                    }}
                    className="w-[48px] h-[48px] rounded-full bg-orange-500/85 active:bg-orange-400 border-2 border-orange-200/70 text-slate-950 flex items-center justify-center shadow-md active:scale-95 transition-transform"
                    aria-label="Smash Props"
                    title="Smash"
                  >
                    <Hammer className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onPointerDown={toggleSprint}
                    className={`w-[48px] h-[48px] rounded-full border-2 flex items-center justify-center shadow-md active:scale-95 transition-transform ${
                      sprintLocked || isSprinting
                        ? 'bg-teal-500 border-teal-200 text-slate-950'
                        : 'bg-slate-950/65 border-white/25 text-white'
                    }`}
                    aria-label="Toggle Sprint"
                    title="Sprint / Turbo"
                  >
                    <Footprints className="w-5 h-5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="w-[64px] h-[64px] rounded-full bg-slate-950/75 active:bg-teal-500 active:text-slate-950 text-white border-2 border-white/35 flex flex-col items-center justify-center shadow-lg active:scale-95 transition-transform"
                aria-label={drivingVehicleKind || inTrain ? 'Horn / Bell' : 'Jump'}
              >
                {drivingVehicleKind || inTrain ? (
                  <Bell className="w-6 h-6" />
                ) : (
                  <ArrowUp className="w-6 h-6" />
                )}
                <span className="text-[10px] font-semibold tracking-wide">
                  {inTrain ? 'HORN' : inMetro ? 'CHIME' : drivingVehicleKind ? 'HORN' : 'JUMP'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
