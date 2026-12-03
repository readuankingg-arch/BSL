import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import { GameStorage } from './game/storage';
import {
  GameHUDState,
  GameMapId,
  GameScreen,
  GameSettings,
  InteractablePoint,
  PlayerRole,
  ShopItem,
} from './game/types';
import { soundEngine } from './game/audio';
import { MainMenu } from './components/MainMenu';
import { GameHUD } from './components/GameHUD';
import { MobileControls } from './components/MobileControls';
import { ShopModal } from './components/ShopModal';
import { SettingsModal } from './components/SettingsModal';
import { AboutModal } from './components/AboutModal';
import { PauseModal } from './components/PauseModal';
import { AndroidAPKModal } from './components/AndroidAPKModal';
import { useOnlineStatus } from './hooks/usePWAInstall';

const INITIAL_HUD: GameHUDState = {
  mapId: 'dhaka',
  playerName: 'Rahim',
  role: 'rickshaw_puller',
  money: 500,
  energy: 100,
  timeOfDay: 8.5,
  dayCount: 1,
  timePhase: 'Morning',
  weather: 'sunny',
  nearbyInteractable: null,
  nearbyVehicleKind: null,
  nearbyVehicleLabel: null,
  drivingVehicleKind: null,
  busPassengers: 0,
  busCapacity: 0,
  nearbyBusStandTitle: null,
  inMetro: false,
  metroStationLabel: 'Mirpur 10 Metro',
  inTrain: false,
  trainLabel: 'Suborno Express (Intercity)',
  trainServiceType: 'intercity',
  trainNextStop: 'Tejgaon',
  trainCurrentStation: 'Kamalapur (Dhaka)',
  trainNextStationDistM: 2000,
  trainRunning: false,
  trainTargetSpeedKmh: 700,
  trainAutoStopStations: true,
  trainDirection: 1,
  trainPassengers: 90,
  trainCapacity: 320,
  nearbyTrainLabel: null,
  speedKmh: 0,
  propsSmashed: 0,
  policeHeat: 0,
  trafficSignal: 'ns_go',
  cameraMode: '3rd',
  renderDistanceChunks: 3,
  visibleChunksCount: 0,
  activeGig: null,
  gigsCompleted: 0,
  districtLabel: 'Mirpur 10 Golchottor',
  isMoving: false,
  isSprinting: false,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => GameStorage.loadSettings());
  const [screen, setScreen] = useState<GameScreen>('menu');
  const [hud, setHud] = useState<GameHUDState>(INITIAL_HUD);
  const [activeShop, setActiveShop] = useState<InteractablePoint | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showApk, setShowApk] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);
  const isOnline = useOnlineStatus();

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const initialSettings = GameStorage.loadSettings();
    const engine = new GameEngine(host, initialSettings, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onInteractPrompt: (point) => {
        soundEngine.playTap();
        setActiveShop(point);
        engine.setScreen('paused');
      },
      onToast: (msg) => showToast(msg),
      onContextLost: (lost) => setContextLost(lost),
      onCameraModeChange: (mode) => {
        setSettings((prev) => ({ ...prev, cameraMode: mode }));
      },
      onWeatherModeChange: (mode) => {
        setSettings((prev) => ({ ...prev, weatherMode: mode }));
      },
    });

    engineRef.current = engine;

    return () => {
      window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (showSettings) {
        setShowSettings(false);
        return;
      }
      if (showAbout) {
        setShowAbout(false);
        return;
      }
      if (showApk) {
        setShowApk(false);
        return;
      }
      if (activeShop) {
        setActiveShop(null);
        setScreen('playing');
        engineRef.current?.setScreen('playing');
        return;
      }
      if (screen === 'playing') {
        setScreen('paused');
        engineRef.current?.setScreen('paused');
      } else if (screen === 'paused') {
        setScreen('playing');
        engineRef.current?.setScreen('playing');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, activeShop, showSettings, showAbout, showApk]);

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    GameStorage.writeSettings(next);
    engineRef.current?.applySettings(next);
  };

  const handleContinue = (mapId: GameMapId) => {
    soundEngine.unlock();
    soundEngine.playTap();
    engineRef.current?.continueSavedGame(mapId);
    setScreen('playing');
  };

  const handleNewGame = (playerName: string, role: PlayerRole, mapId: GameMapId) => {
    soundEngine.unlock();
    soundEngine.playTap();
    engineRef.current?.startNewGame(playerName, role, mapId);
    setScreen('playing');
  };

  const handlePause = () => {
    soundEngine.playTap();
    setScreen('paused');
    engineRef.current?.setScreen('paused');
  };

  const handleResume = () => {
    soundEngine.playTap();
    setScreen('playing');
    engineRef.current?.setScreen('playing');
  };

  const handleExitToMenu = () => {
    soundEngine.playTap();
    engineRef.current?.saveGameNow();
    setScreen('menu');
    engineRef.current?.setScreen('menu');
  };

  const handleToggleMute = () => {
    const next = { ...settings, muted: !settings.muted };
    handleUpdateSettings(next);
    if (!next.muted) soundEngine.playTap();
  };

  const handleCloseShop = () => {
    soundEngine.playTap();
    setActiveShop(null);
    setScreen('playing');
    engineRef.current?.setScreen('playing');
  };

  const handleBuyItem = (item: ShopItem) => {
    if (!engineRef.current) return { ok: false, reason: 'Engine not ready' };
    return engineRef.current.buyShopItem(item);
  };

  const handleAcceptGig = () => {
    return engineRef.current?.acceptGig() ?? false;
  };

  const touchControlsVisible =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b141a]">
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b141a] p-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display font-bold text-lg text-white">Restoring 3D View</h2>
            <p className="text-xs text-stone-300">
              Graphics context was interrupted. Waiting for WebGL recovery...
            </p>
          </div>
        </div>
      )}

      {screen === 'menu' && (
        <MainMenu
          initialPlayerName={hud.playerName}
          initialRole={hud.role}
          initialMapId={hud.mapId}
          onContinue={handleContinue}
          onNewGame={handleNewGame}
          onOpenSettings={() => {
            soundEngine.playTap();
            setShowSettings(true);
          }}
          onOpenAbout={() => {
            soundEngine.playTap();
            setShowAbout(true);
          }}
          onOpenApk={() => {
            soundEngine.playTap();
            setShowApk(true);
          }}
        />
      )}

      {screen === 'playing' && !activeShop && (
        <>
          <MobileControls
            visible={touchControlsVisible}
            nearbyInteractable={hud.nearbyInteractable}
            nearbyVehicleKind={hud.nearbyVehicleKind}
            drivingVehicleKind={hud.drivingVehicleKind}
            inMetro={hud.inMetro}
            inTrain={hud.inTrain}
            nearbyTrainLabel={hud.nearbyTrainLabel}
            isSprinting={hud.isSprinting}
            onJoystickMove={(x, y) => engineRef.current?.setTouchJoystick(x, y)}
            onSprintToggle={(active) => engineRef.current?.setTouchSprint(active)}
            onJump={() => engineRef.current?.triggerJump()}
            onInteract={() => engineRef.current?.triggerInteract()}
            onToggleVehicle={() => engineRef.current?.toggleEnterVehicle()}
            onBoardMetro={(stationId) => engineRef.current?.boardMetro(stationId)}
            onExitMetro={() => engineRef.current?.exitMetro()}
            onBoardTrain={() => engineRef.current?.boardTrain()}
            onExitTrain={() => engineRef.current?.exitTrain()}
            onSmash={() => engineRef.current?.triggerSmashKick()}
            onCameraDrag={(dx, dy) => engineRef.current?.addCameraLookDelta(dx, dy)}
          />
          <GameHUD
            hud={hud}
            muted={settings.muted}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
            onSkipTime={() => {
              soundEngine.playTap();
              engineRef.current?.advanceTimeOfDay(3);
            }}
            onCycleWeather={() => {
              engineRef.current?.cycleWeather();
            }}
            onCycleCamera={() => {
              engineRef.current?.cycleCameraMode();
            }}
            onInteractClick={() => engineRef.current?.triggerInteract()}
            onToggleVehicle={() => engineRef.current?.toggleEnterVehicle()}
            onSummonPersonal={() => engineRef.current?.summonPersonalVehicle()}
            onBoardMetro={(stationId) => engineRef.current?.boardMetro(stationId)}
            onExitMetro={() => engineRef.current?.exitMetro()}
            onBoardTrain={() => engineRef.current?.boardTrain()}
            onExitTrain={() => engineRef.current?.exitTrain()}
            onControlTrain={(cmd) => engineRef.current?.controlActiveTrain(cmd)}
          />
        </>
      )}

      {screen === 'paused' && !activeShop && !showSettings && !showAbout && (
        <PauseModal
          districtLabel={hud.districtLabel}
          onResume={handleResume}
          onSave={() => {
            soundEngine.playTap();
            engineRef.current?.saveGameNow();
          }}
          onLoad={() => {
            soundEngine.playTap();
            engineRef.current?.continueSavedGame(hud.mapId);
            setScreen('playing');
            showToast('Loaded saved progress');
          }}
          onOpenSettings={() => {
            soundEngine.playTap();
            setShowSettings(true);
          }}
          onExitToMenu={handleExitToMenu}
        />
      )}

      {activeShop && (
        <ShopModal
          point={activeShop}
          role={hud.role}
          money={hud.money}
          energy={hud.energy}
          policeHeat={hud.policeHeat}
          trafficSignal={hud.trafficSignal}
          activeGig={hud.activeGig}
          gigsCompleted={hud.gigsCompleted}
          onBuyItem={handleBuyItem}
          onAcceptGig={handleAcceptGig}
          onBoardMetro={(stationId) => {
            engineRef.current?.boardMetro(stationId);
            setScreen('playing');
            engineRef.current?.setScreen('playing');
          }}
          onBoardTrain={(trainId) => {
            engineRef.current?.boardTrain(trainId);
            setScreen('playing');
            engineRef.current?.setScreen('playing');
          }}
          onPayFine={() => engineRef.current?.payPoliceFine() ?? false}
          onClose={handleCloseShop}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          playerName={hud.playerName}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePlayerName={(name) => engineRef.current?.setPlayerName(name)}
          onClose={() => {
            soundEngine.playTap();
            setShowSettings(false);
          }}
        />
      )}

      {showAbout && (
        <AboutModal
          onClose={() => {
            soundEngine.playTap();
            setShowAbout(false);
          }}
        />
      )}

      {showApk && (
        <AndroidAPKModal
          onClose={() => {
            soundEngine.playTap();
            setShowApk(false);
          }}
        />
      )}

      {!isOnline && (
        <div className="fixed bottom-3 left-3 z-50 px-3 py-1.5 rounded-lg bg-amber-500/95 text-slate-950 text-[11px] font-semibold shadow-lg pointer-events-none">
          Offline Mode — Cached game data active
        </div>
      )}

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#0c141a]/95 border border-teal-400/40 text-xs font-medium text-teal-200 shadow-lg pointer-events-none whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
