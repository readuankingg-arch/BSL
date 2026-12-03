export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type GameScreen = 'menu' | 'playing' | 'paused';

export type TimePhase = 'Dawn' | 'Morning' | 'Afternoon' | 'Golden Hour' | 'Dusk' | 'Night';

export type TrafficSignalAxis = 'ns_go' | 'ew_go' | 'all_stop';

export type PlayerRole = 'rickshaw_puller' | 'bus_driver' | 'businessman';

export type CameraMode = '1st' | '2nd' | '3rd';

export type VehicleKind = 'rickshaw' | 'cng' | 'bus' | 'microbus';

export type WeatherMode = 'auto' | 'sunny' | 'fog' | 'rain';

export type WeatherCondition = 'sunny' | 'fog' | 'rain';

export type GameMapId = 'dhaka' | 'airport' | 'kamalapur';

export interface ShopItem {
  id: string;
  name: string;
  bnName: string;
  price: number;
  energyRestore: number;
  description: string;
}

export interface InteractablePoint {
  id: string;
  type: 'shop' | 'gig_board' | 'metro' | 'npc' | 'police' | 'train';
  title: string;
  subtitle: string;
  bnTitle?: string;
  position: { x: number; y: number; z: number };
  radius: number;
  items?: ShopItem[];
  actionLabel: string;
}

export interface BusStandSpec {
  id: string;
  title: string;
  bnTitle: string;
  x: number;
  z: number;
  yaw: number;
}

export interface ActiveGig {
  id: string;
  title: string;
  description: string;
  targetPointId: string;
  targetLabel: string;
  targetPos: { x: number; z: number };
  reward: number;
  energyCost: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  muted: boolean;
  cameraSensitivity: number; // 0.5 - 2.0
  daySpeedMultiplier: number; // 1 = normal, 0 = paused time
  showTouchControls: 'auto' | 'always' | 'off';
  renderDistanceChunks: number; // 1 - 10 chunks (Minecraft-style directional)
  cameraMode: CameraMode; // '1st' | '2nd' | '3rd'
  weatherMode: WeatherMode;
}

export interface PlayerSaveData {
  saveVersion?: number;
  playerName: string;
  role: PlayerRole;
  money: number; // Bangladeshi Taka (BDT)
  bankBalance: number;
  energy: number; // 0 - 100
  hunger: number; // 0 - 100 (for upcoming Real Life phase)
  thirst: number; // 0 - 100
  timeOfDay: number; // 0 - 24 hours
  dayCount: number;
  position: { x: number; y: number; z: number };
  yaw: number;
  rickshawPosition: { x: number; y: number; z: number };
  rickshawYaw: number;
  propsSmashed: number;
  gigsCompleted: number;
  inventory: Record<string, number>;
  savedAt: string;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type TrainServiceType = 'intercity' | 'local';

export interface GameHUDState {
  mapId: GameMapId;
  playerName: string;
  role: PlayerRole;
  money: number;
  energy: number;
  timeOfDay: number;
  dayCount: number;
  timePhase: TimePhase;
  weather: WeatherCondition;
  nearbyInteractable: InteractablePoint | null;
  nearbyVehicleKind: VehicleKind | null;
  nearbyVehicleLabel: string | null;
  drivingVehicleKind: VehicleKind | null;
  busPassengers: number;
  busCapacity: number;
  nearbyBusStandTitle: string | null;
  inMetro: boolean;
  metroStationLabel: string;
  inTrain: boolean;
  trainLabel: string;
  trainServiceType: TrainServiceType;
  trainNextStop: string;
  trainCurrentStation: string | null;
  trainNextStationDistM: number;
  trainRunning: boolean;
  trainTargetSpeedKmh: number;
  trainAutoStopStations: boolean;
  trainDirection: 1 | -1;
  trainPassengers: number;
  trainCapacity: number;
  nearbyTrainLabel: string | null;
  speedKmh: number;
  propsSmashed: number;
  policeHeat: number; // 0 - 100
  trafficSignal: TrafficSignalAxis;
  cameraMode: CameraMode;
  renderDistanceChunks: number;
  visibleChunksCount: number;
  activeGig: ActiveGig | null;
  gigsCompleted: number;
  districtLabel: string;
  isMoving: boolean;
  isSprinting: boolean;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  tag?: string;
}

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
  maxY: number;
  tag?: string;
}

export interface InputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  jumpPressed: boolean; // edge-triggered
  interactPressed: boolean; // edge-triggered
  lookDeltaX: number;
  lookDeltaY: number;
}
