import React, { useState } from 'react';
import { Briefcase, ShieldAlert, ShoppingBag, TrainFront, X } from 'lucide-react';
import {
  ActiveGig,
  InteractablePoint,
  PlayerRole,
  ShopItem,
  TrafficSignalAxis,
} from '../game/types';
import { ROLE_CONFIGS } from '../game/world/MirpurData';

interface ShopModalProps {
  point: InteractablePoint;
  role: PlayerRole;
  money: number;
  energy: number;
  policeHeat: number;
  trafficSignal: TrafficSignalAxis;
  activeGig: ActiveGig | null;
  gigsCompleted: number;
  onBuyItem: (item: ShopItem) => { ok: boolean; reason?: string };
  onAcceptGig: () => boolean;
  onBoardMetro: (stationId: string) => void;
  onBoardTrain: (trainId?: string) => void;
  onPayFine: () => boolean;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  point,
  role,
  money,
  energy,
  policeHeat,
  trafficSignal,
  activeGig,
  gigsCompleted,
  onBuyItem,
  onAcceptGig,
  onBoardMetro,
  onBoardTrain,
  onPayFine,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleBuy = (item: ShopItem) => {
    const res = onBuyItem(item);
    if (res.ok) {
      setFeedback(`Bought ${item.name}! Added to inventory.`);
    } else {
      setFeedback(res.reason || 'Cannot buy right now.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/65">
      <div className="w-full max-w-md bg-[#0f1922] border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-lg text-white leading-tight">
              {point.title}
            </h2>
            <p className="text-xs text-teal-300 mt-0.5">
              {point.bnTitle ? `${point.bnTitle} · ` : ''}
              {point.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 rounded-xl hover:bg-white/10 text-stone-300 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-5 py-2.5 bg-[#091016] text-xs border-b border-white/10">
          <span className="text-stone-300">
            Wallet:{' '}
            <strong className="font-mono-num text-emerald-400">
              ৳{money.toLocaleString()}
            </strong>
          </span>
          <span className="text-stone-300">
            Energy: <strong className="font-mono-num text-emerald-400">∞ Unlimited</strong>
          </span>
        </div>

        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-3">
          {feedback && (
            <div className="px-3.5 py-2 rounded-xl bg-teal-950/80 border border-teal-500/40 text-xs text-teal-200">
              {feedback}
            </div>
          )}

          {point.type === 'metro' && (
            <div className="p-4 rounded-xl bg-teal-950/45 border border-teal-400/35 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <TrainFront className="w-4 h-4 text-teal-300" />
                <span>Dhaka MRT Line-6 Train</span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Ride the elevated Metro Rail between Mirpur 11, Mirpur 10, and Kazipara Stations!
              </p>
              <button
                type="button"
                onClick={() => {
                  onBoardMetro(point.id);
                  onClose();
                }}
                className="w-full h-11 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-display font-bold text-sm transition-colors"
              >
                Board MRT-6 Metro Train
              </button>
            </div>
          )}

          {point.type === 'train' && (
            <div className="p-4 rounded-xl bg-emerald-950/45 border border-emerald-400/35 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <TrainFront className="w-4 h-4 text-emerald-300" />
                <span>Bangladesh Railway · Dhaka – Chattogram</span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Pick any Intercity or Local train to drive (700–2000 km/h) with Start/Stop controls — stops at all 24 stations for passengers!
              </p>
              <div className="grid grid-cols-1 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onBoardTrain('suborno_express');
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs transition-colors"
                >
                  Suborno Express · Intercity (East → Chattogram)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onBoardTrain('sonar_bangla');
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-display font-bold text-xs transition-colors"
                >
                  Sonar Bangla Express · Intercity (West → Dhaka)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onBoardTrain('karnafuli_local');
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-xs transition-colors"
                >
                  Karnafuli Commuter · Local All-Stop (→ Chattogram)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onBoardTrain('chattala_local');
                    onClose();
                  }}
                  className="w-full h-11 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 font-display font-bold text-xs transition-colors"
                >
                  Chattala Local · Local All-Stop (→ Kamalapur)
                </button>
              </div>
            </div>
          )}

          {point.type === 'police' ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#15222d] border border-white/10 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  <span>Mirpur 10 Traffic Control</span>
                </div>
                <p className="text-xs text-stone-300 leading-relaxed">
                  Current Golchottor Signal:{' '}
                  <strong className="text-teal-300">
                    {trafficSignal === 'ns_go'
                      ? 'North-South Open (Begum Rokeya Sarani)'
                      : trafficSignal === 'ew_go'
                      ? 'East-West Open (Mirpur 2 - 14 Road)'
                      : 'All Traffic Hold'}
                  </strong>
                </p>
                <p className="text-xs text-stone-400">
                  Block roads with any vehicle to cause a Dhaka jam, or avoid smashing street props
                  near patrolling DMP officers.
                </p>
              </div>

              {policeHeat > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onPayFine()) onClose();
                  }}
                  className="w-full h-12 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm transition-colors"
                >
                  Pay Traffic Fine (৳50) & Clear Alert
                </button>
              ) : (
                <div className="text-xs text-emerald-400 font-medium px-1">
                  Clean record — no active Traffic Police alert.
                </div>
              )}
            </div>
          ) : point.type === 'gig_board' ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#15222d] border border-white/10">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Briefcase className="w-4 h-4 text-amber-400" />
                  <span>{ROLE_CONFIGS[role].title} Career Missions</span>
                </div>
                <p className="text-xs text-stone-300 mt-1.5 leading-relaxed">
                  {ROLE_CONFIGS[role].subtitle} Completed missions:{' '}
                  <strong className="font-mono-num text-white">{gigsCompleted}</strong>.
                </p>
              </div>

              {activeGig ? (
                <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-400/35 text-xs text-amber-100 space-y-1">
                  <div className="font-semibold text-amber-300">Active Mission in Progress</div>
                  <div>{activeGig.title}</div>
                  <div className="text-stone-300">
                    Go to <strong>{activeGig.targetLabel}</strong> and press Interact to earn ৳
                    {activeGig.reward}.
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (onAcceptGig()) onClose();
                  }}
                  className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm transition-colors"
                >
                  Accept {ROLE_CONFIGS[role].title} Mission
                </button>
              )}
            </div>
          ) : (
            point.items?.map((item) => {
              const canAfford = money >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#15222d] border border-white/10"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <span className="font-semibold text-sm text-white truncate">{item.name}</span>
                    </div>
                    <div className="text-[11px] text-stone-400 mt-0.5">
                      {item.bnName} · +{item.energyRestore} Energy
                    </div>
                    <div className="text-[11px] text-stone-300 mt-0.5">{item.description}</div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleBuy(item)}
                    className={`min-w-[78px] h-11 px-3 rounded-xl font-mono-num font-semibold text-xs shrink-0 transition-colors ${
                      canAfford
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-white/10 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    ৳{item.price}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
