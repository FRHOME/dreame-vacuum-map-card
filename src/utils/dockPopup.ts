import type { VacuumPhase } from '@/constants';

export type DockStatusLevel = 'good' | 'warning' | 'bad' | 'unknown';

export const DOCK_TASKS = [
  { key: 'start_auto_empty', labelKey: 'settings.station_controls.start_auto_empty' },
  { key: 'self_clean', labelKey: 'settings.station_controls.self_clean' },
  { key: 'manual_drying', labelKey: 'settings.station_controls.manual_drying' },
] as const;

export const EXTRA_DOCK_TASKS = [
  { key: 'base_station_cleaning', labelKey: 'settings.station_controls.base_station_cleaning' },
  { key: 'water_tank_draining', labelKey: 'settings.station_controls.water_tank_draining' },
  { key: 'empty_water_tank', labelKey: 'settings.station_controls.empty_water_tank' },
] as const;

export const CORE_DOCK_STATUSES = [
  { key: 'clean_water_tank_status', labelKey: 'dock_popup.clean_water_tank', warnWhenLow: true },
  { key: 'dirty_water_tank_status', labelKey: 'dock_popup.used_water_tank', warnWhenLow: false },
  { key: 'dust_bag_status', labelKey: 'dock_popup.dust_bag', warnWhenLow: false },
  { key: 'detergent_status', labelKey: 'dock_popup.detergent', warnWhenLow: false },
] as const;

export const EXTRA_DOCK_STATUSES = [
  { key: 'hot_water_status', labelKey: 'dock_popup.hot_water', warnWhenLow: false },
  { key: 'self_wash_base_status', labelKey: 'dock_popup.base_status', warnWhenLow: false },
  { key: 'drainage_status', labelKey: 'dock_popup.drainage', warnWhenLow: false },
] as const;

const BAD_STATUS_VALUES = [
  'not installed',
  'not_installed',
  'missing',
  'empty',
  'full',
  'error',
  'fault',
  'off',
  'false',
  '0',
  'max water level',
  'warning',
  'abnormal',
];
const LOW_WATER_VALUES = ['low', 'low water', 'water low', 'low level'];
const GOOD_STATUS_VALUES = [
  'normal',
  'ok',
  'on',
  'true',
  'installed',
  'available',
  'ready',
  'good',
  'present',
  'standard',
  'medium',
  'high',
  'enabled',
  'idle',
  'washing',
  'drying',
];

/**
 * The dock popup is only useful when the robot is actually at the dock. Otherwise the
 * Dock button must send it home (e.g. when it is stopped away from the dock).
 */
export function shouldOpenDockPopup(phase: VacuumPhase, vacuumState: string | undefined): boolean {
  return vacuumState === 'docked' && phase !== 'cleaning' && phase !== 'paused';
}

export function classifyDockStatus(value: unknown, warnWhenLow = false): DockStatusLevel {
  if (value === null || value === undefined) return 'unknown';
  if (typeof value === 'boolean') return value ? 'good' : 'bad';
  if (typeof value === 'number') return value > 0 ? 'good' : 'bad';

  const normalized = String(value).trim().toLowerCase();
  if (!normalized || normalized === 'unavailable' || normalized === 'unknown') return 'unknown';
  if (BAD_STATUS_VALUES.some((status) => normalized.includes(status))) return 'bad';
  if (warnWhenLow && LOW_WATER_VALUES.some((status) => normalized.includes(status))) return 'warning';
  if (GOOD_STATUS_VALUES.some((status) => normalized.includes(status))) return 'good';

  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) return numeric > 0 ? 'good' : 'bad';
  return 'good';
}

export function getWorstDockStatus(levels: readonly DockStatusLevel[]): DockStatusLevel {
  if (levels.includes('bad')) return 'bad';
  if (levels.includes('warning')) return 'warning';
  if (levels.includes('good')) return 'good';
  return 'unknown';
}
