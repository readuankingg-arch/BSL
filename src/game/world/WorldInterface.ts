import * as THREE from 'three';
import {
  BusStandSpec,
  ColliderBox,
  ColliderCircle,
  GameMapId,
  GraphicsQuality,
  InteractablePoint,
  TrainServiceType,
  WorldBounds,
} from '../types';
import { BuildingFootprint } from '../systems/BuildingCrowdSystem';
import { DriveableVehicle } from '../entities/DriveableVehicle';

export interface TrainControlCommand {
  running?: boolean;
  targetSpeedKmh?: number;
  autoStopStations?: boolean;
  reverseDirection?: boolean;
}

export interface TrainStationStopEvent {
  stationName: string;
  dropped: number;
  boarded: number;
  fareEarned: number;
}

export interface TrainRideState {
  active: boolean;
  trainId: string;
  trainLabel: string;
  serviceType: TrainServiceType;
  nextStationName: string;
  currentStationName: string | null;
  nextStationDistM: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  targetSpeedKmh: number;
  isRunning: boolean;
  autoStopStations: boolean;
  passengers: number;
  capacity: number;
  direction: 1 | -1;
  stoppedAtStation: boolean;
}

export interface MetroRideState {
  x: number;
  y: number;
  z: number;
  speed: number;
  direction: 1 | -1;
  stoppedAtStationId: string | null;
  stationLabel: string;
}

export interface CustomWorldPropSmash {
  smashedCount: number;
  bonusTaka: number;
  hitPosition: { x: number; y: number; z: number } | null;
}

export interface AirportOrRailWorldResult {
  mapId: GameMapId;
  worldGroup: THREE.Group;
  worldLimit: number;
  worldBounds?: WorldBounds;
  spawnPlayerPos: { x: number; y: number; z: number; yaw: number };
  spawnVehiclePos: { x: number; y: number; z: number; yaw: number };
  menuCameraTarget: { x: number; y: number; z: number };
  menuCameraOrbitRadius: number;
  boxColliders: ColliderBox[];
  circleColliders: ColliderCircle[];
  buildingFootprints: BuildingFootprint[];
  interactables: InteractablePoint[];
  busStands: BusStandSpec[];
  streetVehicles: DriveableVehicle[];
  metroState?: MetroRideState;
  getNearestTrain?: (x: number, z: number, maxDist: number) => TrainRideState | null;
  getActiveTrainState?: (trainId?: string) => TrainRideState | null;
  summonTrainToPlatform?: (trainId?: string, nearX?: number) => TrainRideState | null;
  setTrainDriver?: (trainId: string | null) => void;
  controlTrain?: (trainId: string, cmd: TrainControlCommand) => void;
  consumeTrainStationEvent?: () => TrainStationStopEvent | null;
  getGroundHeight: (x: number, z: number) => number;
  getDistrictLabel: (x: number, z: number) => string;
  checkPropSmash: (
    x: number,
    y: number,
    z: number,
    impactRadius: number,
    velX: number,
    velZ: number,
    speed: number
  ) => CustomWorldPropSmash;
  updateChunkVisibility: (
    camX: number,
    camZ: number,
    camFwdX: number,
    camFwdZ: number,
    renderDistanceChunks: number
  ) => number;
  update: (
    dt: number,
    elapsed: number,
    nightFactor: number,
    activeGigTargetId: string | null,
    playerPos: THREE.Vector3,
    activeDrivenVehicle: DriveableVehicle | null
  ) => void;
  setRainState: (rainIntensity: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}
