import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Hass, HassEntity } from '@/types/homeassistant';
import {
  DREAME_SEGMENT_NUMBERS,
  DREAME_SEGMENT_SELECTS,
  DREAME_SERVICES,
  STORAGE_KEY,
  vacuumStorageKey,
} from '@/constants';
import { useDeviceEntities } from '@/contexts/useVacuumCard';
import { isSelectPlaceholder, publishedOptionList, sameStringList } from '@/utils/selectDisplay';
import { logger } from '@/utils/logger';

export interface ObservedPair {
  code: number;
  option: string;
}

export interface ObservedSelect {
  options: string[];
  pairs: ObservedPair[];
}

type RoomSelectSetting =
  | 'suction'
  | 'cleaningTimes'
  | 'mopPressure'
  | 'mopTemperature'
  | 'cleaningMode'
  | 'cleaningRoute'
  | 'order'
  | 'floorMaterial'
  | 'floorMaterialDirection'
  | 'visibility';

export interface RoomSelectStore {
  version: 1;
  rooms: Record<string, Partial<Record<RoomSelectSetting, ObservedSelect>>>;
}

const EMPTY_STORE: RoomSelectStore = { version: 1, rooms: {} };

export interface RoomSelectReading {
  value: string | null;
  options: string[];
  next: ObservedSelect | undefined;
  changed: boolean;
}

function isPlaceholderState(state: string | null | undefined): boolean {
  return !state || isSelectPlaceholder(state);
}

function numericAttribute(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function isRoomSelectStore(value: unknown): value is RoomSelectStore {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as { version?: unknown; rooms?: unknown };
  return (
    record.version === 1 && typeof record.rooms === 'object' && record.rooms !== null && !Array.isArray(record.rooms)
  );
}

export function readRoomSelectStore(storageKey: string, storage?: Pick<Storage, 'getItem'>): RoomSelectStore {
  let parsed: unknown;
  try {
    const raw = (storage ?? localStorage).getItem(storageKey);
    if (!raw) return EMPTY_STORE;
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_STORE;
  }
  return isRoomSelectStore(parsed) ? parsed : EMPTY_STORE;
}

export function writeRoomSelectStore(
  storageKey: string,
  store: RoomSelectStore,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    (storage ?? localStorage).setItem(storageKey, JSON.stringify(store));
  } catch {
    // localStorage not available
  }
}

export function rememberPair(pairs: readonly ObservedPair[], code: number, option: string): readonly ObservedPair[] {
  const exact = pairs.some((pair) => pair.code === code && pair.option === option);
  const conflict = pairs.some(
    (pair) => (pair.code === code || pair.option === option) && !(pair.code === code && pair.option === option)
  );
  if (exact && !conflict) return pairs;
  return [...pairs.filter((pair) => pair.code !== code && pair.option !== option), { code, option }];
}

function sameObserved(left: ObservedSelect | undefined, right: ObservedSelect): boolean {
  if (!left || !sameStringList(left.options, right.options) || left.pairs.length !== right.pairs.length) return false;
  return left.pairs.every(
    (pair, index) => pair.code === right.pairs[index]?.code && pair.option === right.pairs[index]?.option
  );
}

export function readRoomSelect(
  entity: Pick<HassEntity, 'state' | 'attributes'> | undefined,
  stored: ObservedSelect | undefined
): RoomSelectReading {
  if (!entity) return { value: null, options: [], next: undefined, changed: false };
  const known = stored && Array.isArray(stored.options) && Array.isArray(stored.pairs) ? stored : undefined;

  const published = publishedOptionList(entity.attributes.options);
  const code = numericAttribute(entity.attributes.value);
  const state = isPlaceholderState(entity.state) ? null : entity.state;

  if (published.length > 0) {
    const pairs = state && code !== null ? rememberPair(known?.pairs ?? [], code, state) : (known?.pairs ?? []);
    const next: ObservedSelect = { options: published, pairs: [...pairs] };
    const value = state && published.includes(state) ? state : null;
    return { value, options: published, next, changed: !sameObserved(known, next) };
  }

  const options = known?.options ?? [];
  const match = code === null ? undefined : known?.pairs.find((pair) => pair.code === code);
  const value = match && options.includes(match.option) ? match.option : null;
  return { value, options, next: known, changed: false };
}

export function readWetnessLevel(entity: Pick<HassEntity, 'state'> | undefined): number | null {
  if (!entity || isPlaceholderState(entity.state)) return null;
  const parsed = Number(entity.state);
  return Number.isFinite(parsed) ? parsed : null;
}

export interface RoomSetting {
  roomId: number;
  roomName: string;
  // Cleaning mode per room
  cleaningMode: string | null;
  cleaningModeOptions: string[];
  // Suction level
  suctionLevel: string | null;
  suctionLevelOptions: string[];
  // Wetness level (slider)
  wetnessLevel: number | null;
  wetnessMin: number;
  wetnessMax: number;
  // Cleaning times (cycles)
  cleaningTimes: string | null;
  cleaningTimesOptions: string[];
  // Cleaning route per room
  cleaningRoute: string | null;
  cleaningRouteOptions: string[];
  // Mop pressure (Light/Normal)
  mopPressure: string | null;
  mopPressureOptions: string[];
  // Mop temperature (Normal/Warm)
  mopTemperature: string | null;
  mopTemperatureOptions: string[];
  // Cleaning order
  order: string | null;
  orderOptions: string[];
  // Floor material & direction
  floorMaterial: string | null;
  floorMaterialOptions: string[];
  floorMaterialDirection: string | null;
  floorMaterialDirectionOptions: string[];
  // Visibility
  visibility: string | null;
  visibilityOptions: string[];
  // Whether entities exist for this room
  hasEntities: boolean;
  cleaningModeEntityId?: string;
  suctionEntityId?: string;
  wetnessEntityId?: string;
  cleaningTimesEntityId?: string;
  cleaningRouteEntityId?: string;
  mopPressureEntityId?: string;
  mopTemperatureEntityId?: string;
  orderEntityId?: string;
  floorMaterialEntityId?: string;
  floorMaterialDirectionEntityId?: string;
  visibilityEntityId?: string;
}

interface UseRoomSettingsOptions {
  hass: Hass;
  vacuumEntityId: string;
  rooms: Array<{ id: number; name: string }>;
}

interface UseRoomSettingsReturn {
  roomSettings: Map<number, RoomSetting>;
  setCleaningMode: (roomId: number, value: string) => void;
  setSuctionLevel: (roomId: number, value: string) => void;
  setWetnessLevel: (roomId: number, value: number) => void;
  setCleaningTimes: (roomId: number, value: string) => void;
  setCleaningRoute: (roomId: number, value: string) => void;
  setMopPressure: (roomId: number, value: string) => void;
  setMopTemperature: (roomId: number, value: string) => void;
  setOrder: (roomId: number, value: string) => void;
  setFloorMaterial: (roomId: number, value: string) => void;
  setFloorMaterialDirection: (roomId: number, value: string) => void;
  setVisibility: (roomId: number, value: string) => void;
  renameRoom: (roomId: number, name: string) => Promise<void>;
}

function observeRoom(
  store: RoomSelectStore,
  roomId: number,
  readings: Array<[RoomSelectSetting, Pick<HassEntity, 'state' | 'attributes'> | undefined]>
): { readings: RoomSelectReading[]; store: RoomSelectStore } {
  const roomKey = String(roomId);
  const room = store.rooms[roomKey] ?? {};
  let nextRoom = room;
  let changed = false;
  const observed = readings.map(([setting, entity]) => {
    const reading = readRoomSelect(entity, room[setting]);
    if (reading.changed && reading.next) {
      nextRoom = { ...nextRoom, [setting]: reading.next };
      changed = true;
    }
    return reading;
  });
  if (!changed) return { readings: observed, store };
  return { readings: observed, store: { version: 1, rooms: { ...store.rooms, [roomKey]: nextRoom } } };
}

export function useRoomSettings({ hass, vacuumEntityId, rooms }: UseRoomSettingsOptions): UseRoomSettingsReturn {
  const { getRoom } = useDeviceEntities();
  const storageKey = vacuumStorageKey(STORAGE_KEY.ROOM_SELECTS, vacuumEntityId);
  const [store, setStore] = useState(() => readRoomSelectStore(storageKey));

  const roomEntityIds = useMemo(() => {
    return rooms.map((room) => ({
      roomId: room.id,
      roomName: room.name,
      cleaningModeEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.CLEANING_MODE.key),
      suctionEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.SUCTION_LEVEL.key),
      wetnessEntityId: getRoom(room.id, 'number', DREAME_SEGMENT_NUMBERS.WETNESS_LEVEL.key),
      cleaningTimesEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.CLEANING_TIMES.key),
      cleaningRouteEntityId:
        getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.CLEANING_ROUTE.key) ??
        getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.CUSTOM_MOPPING_ROUTE.key),
      mopPressureEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.MOP_PRESSURE.key),
      mopTemperatureEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.MOP_TEMPERATURE.key),
      orderEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.ORDER.key),
      floorMaterialEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.FLOOR_MATERIAL.key),
      floorMaterialDirectionEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.FLOOR_MATERIAL_DIRECTION.key),
      visibilityEntityId: getRoom(room.id, 'select', DREAME_SEGMENT_SELECTS.VISIBILITY.key),
    }));
  }, [getRoom, rooms]);

  const observed = useMemo(() => {
    let nextStore = store;
    const settings = new Map<number, RoomSetting>();

    for (const entityIds of roomEntityIds) {
      const cleaningModeEntity = entityIds.cleaningModeEntityId
        ? hass.states[entityIds.cleaningModeEntityId]
        : undefined;
      const suctionEntity = entityIds.suctionEntityId ? hass.states[entityIds.suctionEntityId] : undefined;
      const wetnessEntity = entityIds.wetnessEntityId ? hass.states[entityIds.wetnessEntityId] : undefined;
      const cleaningTimesEntity = entityIds.cleaningTimesEntityId
        ? hass.states[entityIds.cleaningTimesEntityId]
        : undefined;
      const cleaningRouteEntity = entityIds.cleaningRouteEntityId
        ? hass.states[entityIds.cleaningRouteEntityId]
        : undefined;
      const mopPressureEntity = entityIds.mopPressureEntityId ? hass.states[entityIds.mopPressureEntityId] : undefined;
      const mopTemperatureEntity = entityIds.mopTemperatureEntityId
        ? hass.states[entityIds.mopTemperatureEntityId]
        : undefined;
      const orderEntity = entityIds.orderEntityId ? hass.states[entityIds.orderEntityId] : undefined;
      const floorMaterialEntity = entityIds.floorMaterialEntityId
        ? hass.states[entityIds.floorMaterialEntityId]
        : undefined;
      const floorMaterialDirectionEntity = entityIds.floorMaterialDirectionEntityId
        ? hass.states[entityIds.floorMaterialDirectionEntityId]
        : undefined;
      const visibilityEntity = entityIds.visibilityEntityId ? hass.states[entityIds.visibilityEntityId] : undefined;

      const hasEntities = !!(
        cleaningModeEntity ||
        suctionEntity ||
        wetnessEntity ||
        cleaningTimesEntity ||
        cleaningRouteEntity ||
        mopPressureEntity ||
        mopTemperatureEntity ||
        orderEntity ||
        floorMaterialEntity ||
        floorMaterialDirectionEntity ||
        visibilityEntity
      );

      const room = observeRoom(nextStore, entityIds.roomId, [
        ['suction', suctionEntity],
        ['cleaningTimes', cleaningTimesEntity],
        ['mopPressure', mopPressureEntity],
        ['mopTemperature', mopTemperatureEntity],
        ['cleaningMode', cleaningModeEntity],
        ['cleaningRoute', cleaningRouteEntity],
        ['order', orderEntity],
        ['floorMaterial', floorMaterialEntity],
        ['floorMaterialDirection', floorMaterialDirectionEntity],
        ['visibility', visibilityEntity],
      ]);
      nextStore = room.store;
      const [
        suction,
        cleaningTimes,
        mopPressure,
        mopTemperature,
        cleaningMode,
        cleaningRoute,
        order,
        floorMaterial,
        floorMaterialDirection,
        visibility,
      ] = room.readings;

      settings.set(entityIds.roomId, {
        roomId: entityIds.roomId,
        roomName: entityIds.roomName,
        cleaningMode: cleaningMode?.value ?? null,
        cleaningModeOptions: cleaningMode?.options ?? [],
        suctionLevel: suction?.value ?? null,
        suctionLevelOptions: suction?.options ?? [],
        wetnessLevel: readWetnessLevel(wetnessEntity),
        wetnessMin: finiteOr(wetnessEntity?.attributes?.min, 1),
        wetnessMax: finiteOr(wetnessEntity?.attributes?.max, 32),
        cleaningTimes: cleaningTimes?.value ?? null,
        cleaningTimesOptions: cleaningTimes?.options ?? [],
        cleaningRoute: cleaningRoute?.value ?? null,
        cleaningRouteOptions: cleaningRoute?.options ?? [],
        mopPressure: mopPressure?.value ?? null,
        mopPressureOptions: mopPressure?.options ?? [],
        mopTemperature: mopTemperature?.value ?? null,
        mopTemperatureOptions: mopTemperature?.options ?? [],
        order: order?.value ?? null,
        orderOptions: order?.options ?? [],
        floorMaterial: floorMaterial?.value ?? null,
        floorMaterialOptions: floorMaterial?.options ?? [],
        floorMaterialDirection: floorMaterialDirection?.value ?? null,
        floorMaterialDirectionOptions: floorMaterialDirection?.options ?? [],
        visibility: visibility?.value ?? null,
        visibilityOptions: visibility?.options ?? [],
        hasEntities,
        cleaningModeEntityId: entityIds.cleaningModeEntityId,
        suctionEntityId: entityIds.suctionEntityId,
        wetnessEntityId: entityIds.wetnessEntityId,
        cleaningTimesEntityId: entityIds.cleaningTimesEntityId,
        cleaningRouteEntityId: entityIds.cleaningRouteEntityId,
        mopPressureEntityId: entityIds.mopPressureEntityId,
        mopTemperatureEntityId: entityIds.mopTemperatureEntityId,
        orderEntityId: entityIds.orderEntityId,
        floorMaterialEntityId: entityIds.floorMaterialEntityId,
        floorMaterialDirectionEntityId: entityIds.floorMaterialDirectionEntityId,
        visibilityEntityId: entityIds.visibilityEntityId,
      });
    }

    return { settings, store: nextStore };
  }, [hass.states, roomEntityIds, store]);

  if (observed.store !== store) {
    setStore(observed.store);
  }

  useEffect(() => {
    writeRoomSelectStore(storageKey, store);
  }, [storageKey, store]);

  const selectRoomOption = useCallback(
    (roomId: number, key: string, value: string, fallbackKey?: string) => {
      const entityId =
        getRoom(roomId, 'select', key) ?? (fallbackKey ? getRoom(roomId, 'select', fallbackKey) : undefined);
      if (!entityId) return;
      logger.debug('RoomSettings', `Setting ${key}:`, { roomId, value, entityId });
      hass.callService('select', 'select_option', { entity_id: entityId, option: value });
    },
    [getRoom, hass]
  );

  const setCleaningMode = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.CLEANING_MODE.key, value),
    [selectRoomOption]
  );

  const setSuctionLevel = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.SUCTION_LEVEL.key, value),
    [selectRoomOption]
  );

  const setWetnessLevel = useCallback(
    (roomId: number, value: number) => {
      const entityId = getRoom(roomId, 'number', DREAME_SEGMENT_NUMBERS.WETNESS_LEVEL.key);
      if (!entityId) return;
      logger.debug('RoomSettings', 'Setting wetness level:', { roomId, value, entityId });
      hass.callService('number', 'set_value', { entity_id: entityId, value });
    },
    [getRoom, hass]
  );

  const setCleaningTimes = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.CLEANING_TIMES.key, value),
    [selectRoomOption]
  );

  const setCleaningRoute = useCallback(
    (roomId: number, value: string) =>
      selectRoomOption(
        roomId,
        DREAME_SEGMENT_SELECTS.CLEANING_ROUTE.key,
        value,
        DREAME_SEGMENT_SELECTS.CUSTOM_MOPPING_ROUTE.key
      ),
    [selectRoomOption]
  );

  const setMopPressure = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.MOP_PRESSURE.key, value),
    [selectRoomOption]
  );

  const setMopTemperature = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.MOP_TEMPERATURE.key, value),
    [selectRoomOption]
  );

  const setOrder = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.ORDER.key, value),
    [selectRoomOption]
  );

  const setFloorMaterial = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.FLOOR_MATERIAL.key, value),
    [selectRoomOption]
  );

  const setFloorMaterialDirection = useCallback(
    (roomId: number, value: string) =>
      selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.FLOOR_MATERIAL_DIRECTION.key, value),
    [selectRoomOption]
  );

  const setVisibility = useCallback(
    (roomId: number, value: string) => selectRoomOption(roomId, DREAME_SEGMENT_SELECTS.VISIBILITY.key, value),
    [selectRoomOption]
  );

  const renameRoom = useCallback(
    async (roomId: number, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      logger.debug('RoomSettings', 'Renaming segment:', { roomId, name: trimmed });
      await hass.callService(DREAME_SERVICES.VACUUM_RENAME_SEGMENT.domain, DREAME_SERVICES.VACUUM_RENAME_SEGMENT.key, {
        entity_id: vacuumEntityId,
        segment_id: roomId,
        segment_name: trimmed,
      });
    },
    [hass, vacuumEntityId]
  );

  return {
    roomSettings: observed.settings,
    setCleaningMode,
    setSuctionLevel,
    setWetnessLevel,
    setCleaningTimes,
    setCleaningRoute,
    setMopPressure,
    setMopTemperature,
    setOrder,
    setFloorMaterial,
    setFloorMaterialDirection,
    setVisibility,
    renameRoom,
  };
}
