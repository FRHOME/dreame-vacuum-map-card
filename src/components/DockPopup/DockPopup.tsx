import { ArrowDownToLine, Droplets, Sparkles, Sun, Trash2, Waves, type LucideIcon } from 'lucide-react';
import { Modal } from '@/components/common';
import { useDeviceEntities, useEntity, useHass } from '@/contexts';
import { useTranslation } from '@/hooks';
import { useIntegrationTranslations } from '@/hooks/useEntityLabel';
import { getEntityState } from '@/hooks/useEntityState';
import { resolveSensorStateLabel } from '@/i18n/integrationTranslations';
import { getAttr } from '@/utils';
import {
  classifyDockStatus,
  CORE_DOCK_STATUSES,
  DOCK_TASKS,
  EXTRA_DOCK_STATUSES,
  EXTRA_DOCK_TASKS,
} from '@/utils/dockPopup';

type DockTaskKey = (typeof DOCK_TASKS)[number]['key'] | (typeof EXTRA_DOCK_TASKS)[number]['key'];

const TASK_ICONS: Record<DockTaskKey, LucideIcon> = {
  start_auto_empty: Trash2,
  self_clean: Droplets,
  manual_drying: Sun,
  base_station_cleaning: Sparkles,
  water_tank_draining: ArrowDownToLine,
  empty_water_tank: Waves,
};

interface DockPopupProps {
  opened: boolean;
  onClose: () => void;
}

export function DockPopup({ opened, onClose }: DockPopupProps) {
  const hass = useHass();
  const entity = useEntity();
  const { get } = useDeviceEntities();
  const { t } = useTranslation();
  const resources = useIntegrationTranslations();

  const allTasks = [...DOCK_TASKS, ...EXTRA_DOCK_TASKS];
  const tasks = allTasks.flatMap((task) => {
    const entityId = get('button', task.key);
    return entityId ? [{ ...task, entityId, state: getEntityState(hass, entityId) }] : [];
  });

  const extraStatuses = EXTRA_DOCK_STATUSES.filter((status) => Boolean(get('sensor', status.key)));
  const statuses = [...CORE_DOCK_STATUSES, ...extraStatuses];

  const dryingProgress = getAttr(entity.attributes.drying_progress, 0);
  const dryingLeft = getAttr(entity.attributes.drying_left, 0);
  const showDrying = dryingProgress > 0 || dryingLeft > 0;

  const handleTask = (entityId: string): void => {
    void hass.callService('button', 'press', { entity_id: entityId });
    onClose();
  };

  return (
    <Modal opened={opened} onClose={onClose} className="dock-popup-modal">
      <section className="dock-popup">
        <h2 className="dock-popup__title">{t('dock_popup.information')}</h2>

        {showDrying && (
          <div className="dock-popup__drying">
            <Sun size={16} />
            <span>
              {t('dock_popup.drying_status', {
                progress: dryingProgress,
                minutes: dryingLeft,
              })}
            </span>
          </div>
        )}

        <div className="dock-popup__status-grid">
          {statuses.map((status) => {
            const entityId = get('sensor', status.key);
            const state = getEntityState(hass, entityId).state;
            const level = classifyDockStatus(state, status.warnWhenLow);
            const translatedState = state ? resolveSensorStateLabel(resources, status.key, state) : '';

            return (
              <div className="dock-popup__status" key={status.key}>
                <span className={`dock-popup__status-dot dock-popup__status-dot--${level}`} />
                <div>
                  <span className="dock-popup__status-label">{t(status.labelKey)}</span>
                  {level !== 'unknown' && (
                    <span className={`dock-popup__status-value dock-popup__status-value--${level}`}>
                      {translatedState}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {tasks.length > 0 && (
          <>
            <div className="dock-popup__divider" />
            <h2 className="dock-popup__title">{t('dock_popup.tasks')}</h2>
            <div className="dock-popup__tasks">
              {tasks.map((task) => {
                const Icon = TASK_ICONS[task.key];
                return (
                  <button
                    className="dock-popup__task"
                    key={task.key}
                    type="button"
                    disabled={task.state.unavailable}
                    onClick={() => handleTask(task.entityId)}
                  >
                    <Icon className="dock-popup__task-icon" aria-hidden="true" />
                    <span>{t(task.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </Modal>
  );
}
