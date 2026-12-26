import { AlertTriangle, Dock, History, Settings, X } from 'lucide-react';
import { getEntityState, useTranslation } from '@/hooks';
import { useAreaUnit, useDeviceEntities, useEntity, useHass, useMachineState } from '@/contexts';
import { resolveSensorStateLabel, resolveStatusLabel } from '@/i18n/integrationTranslations';
import { useIntegrationTranslations } from '@/hooks/useEntityLabel';
import { getAttr, isNumber, selectOptionKey } from '@/utils';
import { classifyDockStatus, CORE_DOCK_STATUSES, getWorstDockStatus } from '@/utils/dockPopup';
import {
  BATTERY_EMPTY_ICON_SVG,
  BATTERY_LOW_ICON_SVG,
  BATTERY_MEDIUM_ICON_SVG,
  BATTERY_FULL_ICON_SVG,
  HISTORY_ICON_SVG,
  AREA_ICON_SVG,
} from '@/constants/icons';

interface HeaderProps {
  deviceName: string;
  onSettingsClick?: () => void;
  onDockClick?: () => void;
  onHistoryClick?: () => void;
}

const IGNORED_ERROR_VALUES = new Set(['', 'no_error', 'none', 'ok', 'normal', 'unknown', 'unavailable']);
const IGNORED_WARNING_VALUES = new Set(['', 'no_warning', 'none', 'ok', 'normal', 'unknown', 'unavailable']);

export function Header({ deviceName, onSettingsClick, onDockClick, onHistoryClick }: HeaderProps) {
  const { t } = useTranslation();
  const areaUnit = useAreaUnit();
  const hass = useHass();
  const entity = useEntity();
  const { get } = useDeviceEntities();
  const { phase, rawState } = useMachineState();
  const resources = useIntegrationTranslations();
  const statusText = resolveStatusLabel(resources, rawState);
  const cleanedArea = getAttr(entity.attributes.cleaned_area, 0);
  const cleaningTime = getAttr(entity.attributes.cleaning_time, 0);
  const batteryLevel = getAttr(entity.attributes.battery, 0);

  // Current room during active cleaning
  const currentRoomEntityId = get('sensor', 'current_room');
  const currentRoomState = getEntityState(hass, currentRoomEntityId);
  const currentRoom =
    (phase === 'cleaning' || phase === 'paused') &&
    currentRoomState.available &&
    currentRoomState.state &&
    selectOptionKey(currentRoomState.state) !== 'unknown'
      ? currentRoomState.state
      : null;

  // Dock status indicator for permanent dock button
  const hasDockSensors = CORE_DOCK_STATUSES.some((s) => Boolean(get('sensor', s.key)));
  const dockLevel = getWorstDockStatus(
    CORE_DOCK_STATUSES.map((s) => classifyDockStatus(getEntityState(hass, get('sensor', s.key)).state, s.warnWhenLow))
  );

  // History availability
  const hasHistory = Boolean(get('sensor', 'cleaning_history'));

  // Active alerts (error, low water, problem, maintenance)
  const errorEntityId = get('sensor', 'error');
  const errorState = getEntityState(hass, errorEntityId).state;
  const errorText =
    errorState && !IGNORED_ERROR_VALUES.has(selectOptionKey(errorState))
      ? resolveSensorStateLabel(resources, 'error', errorState)
      : null;

  const lowWaterEntityId = get('sensor', 'low_water_warning');
  const lowWaterState = getEntityState(hass, lowWaterEntityId).state;
  const lowWaterText =
    lowWaterState && !IGNORED_WARNING_VALUES.has(selectOptionKey(lowWaterState))
      ? resolveSensorStateLabel(resources, 'low_water_warning', lowWaterState)
      : null;

  const problemOn = getEntityState(hass, get('binary_sensor', 'problem')).isOn;
  const maintenanceOn = getEntityState(hass, get('binary_sensor', 'maintenance')).isOn;
  const clearWarningEntityId = get('button', 'clear_warning');
  const clearWarningState = getEntityState(hass, clearWarningEntityId);

  const alertMessage =
    errorText ??
    lowWaterText ??
    (problemOn ? t('header.alert_problem') : maintenanceOn ? t('header.alert_maintenance') : null);
  const alertSeverity: 'error' | 'warning' = errorText || problemOn ? 'error' : 'warning';

  const handleClearWarning = () => {
    if (!clearWarningEntityId) return;
    void hass.callService('button', 'press', { entity_id: clearWarningEntityId });
  };

  const getBatteryLevelIcon = () => {
    const battery = entity.attributes.battery;
    if (!isNumber(battery)) return null;

    if (battery >= 80) return BATTERY_FULL_ICON_SVG;
    if (battery >= 60) return BATTERY_MEDIUM_ICON_SVG;
    if (battery >= 20) return BATTERY_LOW_ICON_SVG;
    return BATTERY_EMPTY_ICON_SVG;
  };

  const cleaningProgress = getAttr(entity.attributes.cleaning_progress, 0);
  const dryingProgress = getAttr(entity.attributes.drying_progress, 0);
  const dryingLeft = getAttr(entity.attributes.drying_left, 0);
  const isDrying = cleaningProgress === 0 && dryingProgress > 0;
  const progress = cleaningProgress || dryingProgress;

  return (
    <div className="header">
      <div className="header__top">
        <div className="header__actions header__actions--start">
          {onDockClick && hasDockSensors && (
            <button
              className="header__icon-btn"
              onClick={onDockClick}
              type="button"
              aria-label={t('dock_popup.information')}
              title={t('dock_popup.information')}
            >
              <Dock />
              {(dockLevel === 'warning' || dockLevel === 'bad') && (
                <span className={`header__status-dot header__status-dot--${dockLevel}`} />
              )}
            </button>
          )}
        </div>

        <div className="header__title-wrapper">
          <h2 className="header__title">{deviceName}</h2>
          <p className="header__status">
            {statusText}
            {currentRoom ? ` · ${currentRoom}` : ''}
          </p>
        </div>

        <div className="header__actions header__actions--end">
          {onHistoryClick && hasHistory && (
            <button
              className="header__icon-btn"
              onClick={onHistoryClick}
              type="button"
              aria-label={t('history.title')}
              title={t('history.title')}
            >
              <History />
            </button>
          )}
          {onSettingsClick && (
            <button
              className="header__settings-btn"
              onClick={onSettingsClick}
              type="button"
              aria-label={t('settings.title')}
              title={t('settings.title')}
            >
              <Settings />
            </button>
          )}
        </div>
      </div>

      {alertMessage && (
        <div className={`header__alert header__alert--${alertSeverity}`} role="alert">
          <AlertTriangle size={15} className="header__alert-icon" />
          <span className="header__alert-text">{alertMessage}</span>
          {clearWarningEntityId && !clearWarningState.unavailable && (
            <button
              type="button"
              className="header__alert-dismiss"
              onClick={handleClearWarning}
              title={t('settings.station_controls.clear_warning')}
              aria-label={t('settings.station_controls.clear_warning')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {rawState !== 'sleeping' && progress > 0 && (
        <div className="header__progress">
          <div className="header__progress-bar">
            <div className="header__progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="header__progress-text">
            {isDrying && dryingLeft > 0
              ? t('header.drying_progress', { progress, minutes: dryingLeft })
              : `${progress}${t('units.percent')}`}
          </p>
        </div>
      )}

      <div className="header__stats">
        <div className="header__stat">
          <span className="header__stat-icon">{AREA_ICON_SVG}</span>
          <span className="header__stat-value">
            {cleanedArea} {areaUnit}
          </span>
        </div>
        <div className="header__stat">
          <span className="header__stat-icon">{HISTORY_ICON_SVG}</span>
          <span className="header__stat-value--cleaning-time">
            {cleaningTime} {t('units.minutes')}
          </span>
        </div>
        <div className="header__stat">
          <span className="header__stat-icon">{getBatteryLevelIcon()}</span>
          <span className="header__stat-value">
            {batteryLevel} {t('units.percent')}
          </span>
        </div>
      </div>
    </div>
  );
}
