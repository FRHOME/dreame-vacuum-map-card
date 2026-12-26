import { useState, useEffect, type FormEvent } from 'react';
import { CircularButton, Accordion } from '@/components/common';
import { useTranslation, useRoomSettings, getEntityState } from '@/hooks';
import { useIntegrationTranslations } from '@/hooks/useEntityLabel';
import { useHass, useIsRtl, useConfig, useDeviceEntities } from '@/contexts';
import {
  formatSelectOptionLabel,
  getCleaningModeFriendlyName,
  getCleaningModeIcon,
  getCleaningRouteIcon,
  getSuctionLevelFriendlyName,
  getSuctionLevelIcon,
  parseRoomsFromCamera,
  publishedOptionList,
  readLiveMapFloor,
  resolveMapEntityId,
  selectOptionKey,
} from '@/utils';
import { resolveSelectOptionLabel } from '@/i18n/integrationTranslations';
import { Check, Droplets, Eye, EyeOff, Gauge, Pencil, Thermometer } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RoomSetting } from '@/hooks';

const MOP_PRESSURE_ICONS: Record<string, ReactNode> = {
  light: <Gauge size={18} strokeWidth={1.5} />,
  normal: <Gauge size={18} strokeWidth={2.5} />,
};

const MOP_TEMPERATURE_ICONS: Record<string, ReactNode> = {
  normal: <Thermometer size={18} strokeWidth={1.5} />,
  warm: <Thermometer size={18} strokeWidth={2.5} />,
};

function optionLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  group: string,
  value: string
): string {
  const key = `${group}.${selectOptionKey(value)}`;
  const translated = t(key);
  return translated === key ? formatSelectOptionLabel(value) : translated;
}

function selectNotAccepting(state: { unavailable: boolean; attributes: Record<string, unknown> }): boolean {
  return state.unavailable || publishedOptionList(state.attributes.options).length === 0;
}

interface RoomWetnessSliderProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  slightlyDryLabel: string;
  moistLabel: string;
  wetLabel: string;
  disabled?: boolean;
}

function RoomWetnessSlider({
  value,
  min,
  max,
  onChange,
  slightlyDryLabel,
  moistLabel,
  wetLabel,
  disabled = false,
}: RoomWetnessSliderProps) {
  const [localValue, setLocalValue] = useState(value);
  const isRtl = useIsRtl();

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  const percent = ((localValue - min) / (max - min)) * 100;
  const thumbWidth = 20;
  const tooltipPosition = `calc(${percent}% + ${thumbWidth / 2 - (percent * thumbWidth) / 100}px)`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!disabled) {
      setLocalValue(parseInt(e.target.value));
    }
  };

  const handleCommit = () => {
    if (!disabled && localValue !== value) {
      onChange(localValue);
    }
  };

  const gradientDirection = isRtl ? 'to left' : 'to right';
  const third = (max - min) / 3;
  const activeLabel = localValue <= min + third ? 'dry' : localValue <= min + third * 2 ? 'moist' : 'wet';

  const labels = [
    { key: 'dry', text: slightlyDryLabel },
    { key: 'moist', text: moistLabel },
    { key: 'wet', text: wetLabel },
  ];

  return (
    <div className={`customize-mode__wetness-slider ${disabled ? 'customize-mode__wetness-slider--disabled' : ''}`}>
      <div className="cleaning-mode-modal__slider-container">
        <div className="cleaning-mode-modal__slider-wrapper">
          <input
            type="range"
            min={min}
            max={max}
            value={localValue}
            onChange={handleChange}
            onMouseUp={handleCommit}
            onTouchEnd={handleCommit}
            disabled={disabled}
            className="cleaning-mode-modal__slider"
            style={{
              background: `linear-gradient(${gradientDirection}, var(--accent-bg-secondary) 0%, var(--accent-bg-secondary) ${percent}%, var(--accent-bg-secondary-hover) ${percent}%, var(--accent-bg-secondary-hover) 100%)`,
            }}
          />
          <div
            className="cleaning-mode-modal__slider-tooltip"
            style={isRtl ? { right: tooltipPosition } : { left: tooltipPosition }}
          >
            {localValue}
          </div>
        </div>
      </div>
      <div className="cleaning-mode-modal__slider-labels">
        {labels.map(({ key, text }) => (
          <span
            key={key}
            className={`cleaning-mode-modal__slider-label cleaning-mode-modal__slider-label--${activeLabel === key ? 'active' : 'inactive'}`}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

interface RoomSettingsContentProps {
  setting: RoomSetting;
  resources: Record<string, string>;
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
  t: (key: string, params?: Record<string, string | number>) => string;
  cleaningModeDisabled?: boolean;
  suctionDisabled?: boolean;
  wetnessDisabled?: boolean;
  cleaningTimesDisabled?: boolean;
  cleaningRouteDisabled?: boolean;
  mopPressureDisabled?: boolean;
  mopTemperatureDisabled?: boolean;
  orderDisabled?: boolean;
  floorMaterialDisabled?: boolean;
  floorMaterialDirectionDisabled?: boolean;
  visibilityDisabled?: boolean;
}

function RoomSettingsContent({
  setting,
  resources,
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
  t,
  cleaningModeDisabled = false,
  suctionDisabled = false,
  wetnessDisabled = false,
  cleaningTimesDisabled = false,
  cleaningRouteDisabled = false,
  mopPressureDisabled = false,
  mopTemperatureDisabled = false,
  orderDisabled = false,
  floorMaterialDisabled = false,
  floorMaterialDirectionDisabled = false,
  visibilityDisabled = false,
}: RoomSettingsContentProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(setting.roomName);
  const [savingName, setSavingName] = useState(false);

  const modeKey = setting.cleaningMode ? selectOptionKey(setting.cleaningMode) : '';
  const isMoppingOnly = modeKey === 'mopping';
  const isSweepingOnly = modeKey === 'sweeping';

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === setting.roomName || savingName) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      await renameRoom(setting.roomId, trimmed);
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="customize-mode__room-settings-content">
      {/* Per-room Cleaning Mode */}
      {setting.cleaningModeOptions.length > 0 && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.cleaning_mode_title')}</span>
          <div className={`customize-mode__options ${cleaningModeDisabled ? 'customize-mode__options--disabled' : ''}`}>
            {setting.cleaningModeOptions.map((mode: string) => (
              <div key={mode} className="customize-mode__option">
                <CircularButton
                  size="small"
                  selected={setting.cleaningMode === mode}
                  onClick={() => !cleaningModeDisabled && setCleaningMode(setting.roomId, mode)}
                  icon={getCleaningModeIcon(mode)}
                  disabled={cleaningModeDisabled}
                />
                <span className="customize-mode__option-label">{getCleaningModeFriendlyName(mode, t)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Suction Power */}
      {setting.suctionLevelOptions.length > 0 && !isMoppingOnly && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.suction_power_title')}</span>
          <div className={`customize-mode__options ${suctionDisabled ? 'customize-mode__options--disabled' : ''}`}>
            {setting.suctionLevelOptions.map((level: string) => (
              <div key={level} className="customize-mode__option">
                <CircularButton
                  size="small"
                  selected={setting.suctionLevel === level}
                  onClick={() => !suctionDisabled && setSuctionLevel(setting.roomId, level)}
                  icon={getSuctionLevelIcon(level)}
                  disabled={suctionDisabled}
                />
                <span className="customize-mode__option-label">{getSuctionLevelFriendlyName(level, t)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Wetness Slider */}
      {setting.wetnessLevel !== null && Number.isFinite(setting.wetnessLevel) && !isSweepingOnly && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.wetness_title')}</span>
          <RoomWetnessSlider
            value={setting.wetnessLevel}
            min={setting.wetnessMin}
            max={setting.wetnessMax}
            onChange={(value) => setWetnessLevel(setting.roomId, value)}
            slightlyDryLabel={t('custom_mode.slightly_dry')}
            moistLabel={t('custom_mode.moist')}
            wetLabel={t('custom_mode.wet')}
            disabled={wetnessDisabled}
          />
        </div>
      )}

      {/* Mop Pressure */}
      {setting.mopPressureOptions.length > 0 && !isSweepingOnly && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.mop_pressure_title')}</span>
          <div className={`customize-mode__options ${mopPressureDisabled ? 'customize-mode__options--disabled' : ''}`}>
            {setting.mopPressureOptions.map((pressure: string) => (
              <div key={pressure} className="customize-mode__option">
                <CircularButton
                  size="small"
                  selected={setting.mopPressure === pressure}
                  onClick={() => !mopPressureDisabled && setMopPressure(setting.roomId, pressure)}
                  icon={MOP_PRESSURE_ICONS[selectOptionKey(pressure)] || <Gauge size={18} />}
                  disabled={mopPressureDisabled}
                />
                <span className="customize-mode__option-label">{optionLabel(t, 'mop_pressure', pressure)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mop Temperature */}
      {setting.mopTemperatureOptions.length > 0 && !isSweepingOnly && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.mop_temperature_title')}</span>
          <div
            className={`customize-mode__options ${mopTemperatureDisabled ? 'customize-mode__options--disabled' : ''}`}
          >
            {setting.mopTemperatureOptions.map((temp: string) => (
              <div key={temp} className="customize-mode__option">
                <CircularButton
                  size="small"
                  selected={setting.mopTemperature === temp}
                  onClick={() => !mopTemperatureDisabled && setMopTemperature(setting.roomId, temp)}
                  icon={MOP_TEMPERATURE_ICONS[selectOptionKey(temp)] || <Thermometer size={18} />}
                  disabled={mopTemperatureDisabled}
                />
                <span className="customize-mode__option-label">{optionLabel(t, 'mop_temperature', temp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-room Cleaning Route */}
      {setting.cleaningRouteOptions.length > 0 && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('custom_mode.route_title')}</span>
          <div
            className={`customize-mode__options ${cleaningRouteDisabled ? 'customize-mode__options--disabled' : ''}`}
          >
            {setting.cleaningRouteOptions.map((route: string) => (
              <div key={route} className="customize-mode__option">
                <CircularButton
                  size="small"
                  selected={setting.cleaningRoute === route}
                  onClick={() => !cleaningRouteDisabled && setCleaningRoute(setting.roomId, route)}
                  icon={getCleaningRouteIcon(route)}
                  disabled={cleaningRouteDisabled}
                />
                <span className="customize-mode__option-label">{optionLabel(t, 'cleaning_routes', route)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cycles */}
      {setting.cleaningTimesOptions.length > 0 && (
        <div className="customize-mode__setting-group">
          <span className="customize-mode__setting-label">{t('customize.cycles')}</span>
          <div
            className={`customize-mode__options customize-mode__options--pills ${cleaningTimesDisabled ? 'customize-mode__options--disabled' : ''}`}
          >
            {setting.cleaningTimesOptions.map((times: string) => (
              <button
                key={times}
                type="button"
                className={`customize-mode__pill customize-mode__pill--cycle ${
                  setting.cleaningTimes === times ? 'customize-mode__pill--selected' : ''
                }`}
                onClick={() => !cleaningTimesDisabled && setCleaningTimes(setting.roomId, times)}
                disabled={cleaningTimesDisabled}
              >
                {times}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Order, Floor Material, Floor Direction, Visibility */}
      {(setting.orderOptions.length > 0 ||
        setting.floorMaterialOptions.length > 0 ||
        setting.floorMaterialDirectionOptions.length > 0 ||
        setting.visibilityOptions.length > 0) && (
        <div className="customize-mode__select-grid">
          {setting.orderOptions.length > 0 && (
            <label className="customize-mode__select-field">
              <span className="customize-mode__setting-label">{t('customize.cleaning_order')}</span>
              <select
                className="customize-mode__select"
                value={setting.order ?? ''}
                disabled={orderDisabled}
                onChange={(e) => setOrder(setting.roomId, e.target.value)}
              >
                {setting.orderOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {resolveSelectOptionLabel(resources, 'order', opt)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {setting.floorMaterialOptions.length > 0 && (
            <label className="customize-mode__select-field">
              <span className="customize-mode__setting-label">{t('customize.floor_material')}</span>
              <select
                className="customize-mode__select"
                value={setting.floorMaterial ?? ''}
                disabled={floorMaterialDisabled}
                onChange={(e) => setFloorMaterial(setting.roomId, e.target.value)}
              >
                {setting.floorMaterialOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {resolveSelectOptionLabel(resources, 'floor_material', opt)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {setting.floorMaterialDirectionOptions.length > 0 && (
            <label className="customize-mode__select-field">
              <span className="customize-mode__setting-label">{t('customize.floor_direction')}</span>
              <select
                className="customize-mode__select"
                value={setting.floorMaterialDirection ?? ''}
                disabled={floorMaterialDirectionDisabled}
                onChange={(e) => setFloorMaterialDirection(setting.roomId, e.target.value)}
              >
                {setting.floorMaterialDirectionOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {resolveSelectOptionLabel(resources, 'floor_material_direction', opt)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {setting.visibilityOptions.length > 0 && (
            <label className="customize-mode__select-field">
              <span className="customize-mode__setting-label">{t('customize.visibility')}</span>
              <select
                className="customize-mode__select"
                value={setting.visibility ?? ''}
                disabled={visibilityDisabled}
                onChange={(e) => setVisibility(setting.roomId, e.target.value)}
              >
                {setting.visibilityOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {resolveSelectOptionLabel(resources, 'visibility', opt)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {/* Room Rename */}
      <div className="customize-mode__rename-row">
        {editingName ? (
          <form className="customize-mode__rename-form" onSubmit={(e) => void handleRenameSubmit(e)}>
            <input
              type="text"
              className="customize-mode__rename-input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={60}
              disabled={savingName}
              autoFocus
            />
            <button type="submit" className="customize-mode__rename-save" disabled={savingName || !draftName.trim()}>
              <Check size={16} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="customize-mode__rename-trigger"
            onClick={() => {
              setDraftName(setting.roomName);
              setEditingName(true);
            }}
          >
            <Pencil size={14} />
            <span>{t('customize.rename_room')}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * CustomizeMode panel shown when "Customize" cleaning mode is selected.
 * Shows accordion-based per-room cleaning settings that read/write to HA entities.
 */
export function CustomizeMode() {
  const { t } = useTranslation();
  const resources = useIntegrationTranslations();
  const hass = useHass();
  const config = useConfig();
  const { get } = useDeviceEntities();
  const [showHidden, setShowHidden] = useState(false);

  const mapEntityId = resolveMapEntityId(config.map_entity, get('camera', 'map'));
  const camera = mapEntityId ? hass.states[mapEntityId] : undefined;
  const mapFloor = readLiveMapFloor(hass.states[config.entity]?.attributes.selected_map_id, camera?.attributes);
  const rooms = mapEntityId && mapFloor.floorReady ? parseRoomsFromCamera(hass, mapEntityId, config.room_names) : [];

  const {
    roomSettings,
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
  } = useRoomSettings({
    hass,
    vacuumEntityId: config.entity,
    rooms: rooms.map((r) => ({ id: r.id, name: r.name })),
  });

  if (rooms.length === 0) {
    return (
      <div className="customize-mode">
        <div className="customize-mode__empty">
          <p>{t('customize.no_rooms')}</p>
        </div>
      </div>
    );
  }

  const roomsWithEntities = rooms.filter((room) => roomSettings.get(room.id)?.hasEntities);
  const visibleRooms = roomsWithEntities.filter((room) => room.visibility !== 'Hidden');
  const hiddenRooms = roomsWithEntities.filter((room) => room.visibility === 'Hidden');
  const displayedRooms = showHidden ? [...visibleRooms, ...hiddenRooms] : visibleRooms;

  if (roomsWithEntities.length === 0) {
    return (
      <div className="customize-mode">
        <div className="customize-mode__empty">
          <p>{t('customize.no_rooms')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="customize-mode">
      <div className="customize-mode__room-accordions">
        {displayedRooms.map((room) => {
          const setting = roomSettings.get(room.id);
          if (!setting) return null;

          const cleaningModeState = getEntityState(hass, setting.cleaningModeEntityId);
          const suctionState = getEntityState(hass, setting.suctionEntityId);
          const wetnessState = getEntityState(hass, setting.wetnessEntityId);
          const cleaningTimesState = getEntityState(hass, setting.cleaningTimesEntityId);
          const cleaningRouteState = getEntityState(hass, setting.cleaningRouteEntityId);
          const mopPressureState = getEntityState(hass, setting.mopPressureEntityId);
          const mopTemperatureState = getEntityState(hass, setting.mopTemperatureEntityId);
          const orderState = getEntityState(hass, setting.orderEntityId);
          const floorMaterialState = getEntityState(hass, setting.floorMaterialEntityId);
          const floorMaterialDirectionState = getEntityState(hass, setting.floorMaterialDirectionEntityId);
          const visibilityState = getEntityState(hass, setting.visibilityEntityId);

          const modeKey = setting.cleaningMode ? selectOptionKey(setting.cleaningMode) : '';
          const isMoppingOnly = modeKey === 'mopping';
          const isSweepingOnly = modeKey === 'sweeping';
          const isHiddenRoom = room.visibility === 'Hidden';

          const badges: ReactNode[] = [];
          if (setting.order && selectOptionKey(setting.order) !== 'not_set') {
            badges.push(
              <span key="order" className="customize-mode__badge customize-mode__badge--order">
                #{setting.order}
              </span>
            );
          }
          if (setting.cleaningMode) {
            badges.push(
              <span key="mode" className="customize-mode__badge customize-mode__badge--icon">
                {getCleaningModeIcon(setting.cleaningMode)}
              </span>
            );
          }
          if (setting.suctionLevel && !isMoppingOnly) {
            badges.push(
              <span key="suction" className="customize-mode__badge">
                {getSuctionLevelFriendlyName(setting.suctionLevel, t)}
              </span>
            );
          }
          if (setting.wetnessLevel !== null && Number.isFinite(setting.wetnessLevel) && !isSweepingOnly) {
            badges.push(
              <span key="wetness" className="customize-mode__badge">
                <Droplets size={11} />
                {setting.wetnessLevel}
              </span>
            );
          }
          if (setting.cleaningTimes) {
            badges.push(
              <span key="times" className="customize-mode__badge">
                {setting.cleaningTimes}
              </span>
            );
          }
          if (isHiddenRoom) {
            badges.push(
              <span key="hidden" className="customize-mode__badge customize-mode__badge--muted">
                <EyeOff size={11} />
              </span>
            );
          }

          return (
            <Accordion key={room.id} title={room.name} icon={<span className="customize-mode__badges">{badges}</span>}>
              <RoomSettingsContent
                setting={setting}
                resources={resources}
                setCleaningMode={setCleaningMode}
                setSuctionLevel={setSuctionLevel}
                setWetnessLevel={setWetnessLevel}
                setCleaningTimes={setCleaningTimes}
                setCleaningRoute={setCleaningRoute}
                setMopPressure={setMopPressure}
                setMopTemperature={setMopTemperature}
                setOrder={setOrder}
                setFloorMaterial={setFloorMaterial}
                setFloorMaterialDirection={setFloorMaterialDirection}
                setVisibility={setVisibility}
                renameRoom={renameRoom}
                t={t}
                cleaningModeDisabled={selectNotAccepting(cleaningModeState)}
                suctionDisabled={selectNotAccepting(suctionState)}
                wetnessDisabled={wetnessState.unavailable}
                cleaningTimesDisabled={selectNotAccepting(cleaningTimesState)}
                cleaningRouteDisabled={selectNotAccepting(cleaningRouteState)}
                mopPressureDisabled={selectNotAccepting(mopPressureState)}
                mopTemperatureDisabled={selectNotAccepting(mopTemperatureState)}
                orderDisabled={selectNotAccepting(orderState)}
                floorMaterialDisabled={selectNotAccepting(floorMaterialState)}
                floorMaterialDirectionDisabled={selectNotAccepting(floorMaterialDirectionState)}
                visibilityDisabled={selectNotAccepting(visibilityState)}
              />
            </Accordion>
          );
        })}
      </div>

      {hiddenRooms.length > 0 && (
        <button type="button" className="customize-mode__hidden-toggle" onClick={() => setShowHidden((prev) => !prev)}>
          {showHidden ? <EyeOff size={14} /> : <Eye size={14} />}
          <span>
            {showHidden
              ? t('customize.hide_hidden_rooms')
              : t('customize.show_hidden_rooms', { count: hiddenRooms.length })}
          </span>
        </button>
      )}
    </div>
  );
}
