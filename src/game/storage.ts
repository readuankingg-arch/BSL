import { GameSettings, PlayerRole, PlayerSaveData } from './types';

const SAVE_KEY = 'bls_mirpur10_save_v1';
const SETTINGS_KEY = 'bls_mirpur10_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'low',
  muted: false,
  cameraSensitivity: 1.0,
  daySpeedMultiplier: 1.0,
  showTouchControls: 'auto',
  renderDistanceChunks: 3,
  cameraMode: '3rd',
  weatherMode: 'auto',
};

export function createInitialSave(
  playerName: string,
  role: PlayerRole = 'rickshaw_puller'
): PlayerSaveData {
  const cleanName = playerName.trim().slice(0, 20) || 'Rahim';
  const startingMoney =
    role === 'businessman' ? 1800 : role === 'bus_driver' ? 850 : 500;

  return {
    saveVersion: 2,
    playerName: cleanName,
    role,
    money: startingMoney,
    bankBalance: role === 'businessman' ? 5000 : 1000,
    energy: 100,
    hunger: 92,
    thirst: 92,
    timeOfDay: 8.5, // 8:30 AM Dhaka morning
    dayCount: 1,
    position: { x: 18, y: 0.16, z: 24 },
    yaw: Math.PI * 0.75,
    rickshawPosition:
      role === 'bus_driver'
        ? { x: 4.1, y: 0.02, z: 26 } // Bus starts right on the lane!
        : { x: 14.2, y: 0.02, z: 21.5 },
    rickshawYaw: Math.PI,
    propsSmashed: 0,
    gigsCompleted: 0,
    inventory: {
      tea_cup: 1,
    },
    savedAt: new Date().toISOString(),
  };
}

export const GameStorage = {
  hasSave(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  },

  loadSave(): PlayerSaveData | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
      if (
        typeof parsed.money !== 'number' ||
        typeof parsed.timeOfDay !== 'number' ||
        !parsed.position
      ) {
        return null;
      }
      const role: PlayerRole =
        parsed.role === 'bus_driver' || parsed.role === 'businessman'
          ? parsed.role
          : 'rickshaw_puller';
      const fallback = createInitialSave(parsed.playerName || 'Rahim', role);
      return {
        ...fallback,
        ...parsed,
        saveVersion: 2,
        role,
        energy: 100,
        bankBalance:
          typeof parsed.bankBalance === 'number'
            ? parsed.bankBalance
            : fallback.bankBalance,
        hunger: typeof parsed.hunger === 'number' ? parsed.hunger : fallback.hunger,
        thirst: typeof parsed.thirst === 'number' ? parsed.thirst : fallback.thirst,
        rickshawPosition: parsed.rickshawPosition ?? fallback.rickshawPosition,
        rickshawYaw:
          typeof parsed.rickshawYaw === 'number'
            ? parsed.rickshawYaw
            : fallback.rickshawYaw,
        propsSmashed:
          typeof parsed.propsSmashed === 'number' ? parsed.propsSmashed : 0,
      };
    } catch {
      return null;
    }
  },

  writeSave(data: PlayerSaveData): boolean {
    try {
      const payload: PlayerSaveData = {
        ...data,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  },

  clearSave(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
  },

  loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const chunks =
        typeof parsed.renderDistanceChunks === 'number'
          ? Math.max(1, Math.min(10, Math.round(parsed.renderDistanceChunks)))
          : DEFAULT_SETTINGS.renderDistanceChunks;
      const cameraMode =
        parsed.cameraMode === '1st' ||
        parsed.cameraMode === '2nd' ||
        parsed.cameraMode === '3rd'
          ? parsed.cameraMode
          : DEFAULT_SETTINGS.cameraMode;
      const weatherMode =
        parsed.weatherMode === 'auto' ||
        parsed.weatherMode === 'sunny' ||
        parsed.weatherMode === 'fog' ||
        parsed.weatherMode === 'rain'
          ? parsed.weatherMode
          : DEFAULT_SETTINGS.weatherMode;
      const quality =
        parsed.quality === 'low' ||
        parsed.quality === 'medium' ||
        parsed.quality === 'high' ||
        parsed.quality === 'ultra'
          ? parsed.quality
          : DEFAULT_SETTINGS.quality;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        quality,
        renderDistanceChunks: chunks,
        cameraMode,
        weatherMode,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  writeSettings(settings: GameSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  },
};
