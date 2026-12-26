import { useState, type FormEvent } from 'react';
import { Check, CloudUpload, Pencil, RotateCcw } from 'lucide-react';
import { DataDrivenSection } from '../EntityRenderers';
import { MAP_SETTINGS_SECTION } from '@/config/entity-ui-mapping';
import { DREAME_SERVICES } from '@/constants';
import { useEntity, useHass } from '@/contexts';
import { useConfirmTap, useTranslation } from '@/hooks';

interface SavedMapEntry {
  id: number;
  name: string;
  custom_name?: string | null;
  recovery_map?: string[];
}

export function MapSettingsSection() {
  const hass = useHass();
  const entity = useEntity();
  const { t } = useTranslation();
  const { armedKey, tap } = useConfirmTap();

  const maps = Array.isArray(entity.attributes.maps) ? (entity.attributes.maps as SavedMapEntry[]) : [];
  const selectedMapId = entity.attributes.selected_map_id;
  const [renamingMapId, setRenamingMapId] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');
  const [selectedRecovery, setSelectedRecovery] = useState<Record<number, number>>({});

  const handleRenameSubmit = async (event: FormEvent, mapId: number) => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setRenamingMapId(null);
      return;
    }
    await hass.callService(DREAME_SERVICES.VACUUM_RENAME_MAP.domain, DREAME_SERVICES.VACUUM_RENAME_MAP.key, {
      entity_id: entity.entity_id,
      map_id: mapId,
      map_name: trimmed,
    });
    setRenamingMapId(null);
  };

  const handleBackup = (mapId: number) => {
    void hass.callService(DREAME_SERVICES.VACUUM_BACKUP_MAP.domain, DREAME_SERVICES.VACUUM_BACKUP_MAP.key, {
      entity_id: entity.entity_id,
      map_id: mapId,
    });
  };

  const handleRestore = (mapId: number, recoveryIndex: number) => {
    void hass.callService(DREAME_SERVICES.VACUUM_RESTORE_MAP.domain, DREAME_SERVICES.VACUUM_RESTORE_MAP.key, {
      entity_id: entity.entity_id,
      map_id: mapId,
      recovery_map_index: recoveryIndex,
    });
  };

  return (
    <>
      <DataDrivenSection section={MAP_SETTINGS_SECTION} className="map-settings-section" />

      {maps.length > 0 && (
        <div className="map-settings-section__saved-maps">
          <h4 className="map-settings-section__subtitle">{t('settings.map.saved_maps')}</h4>
          {maps.map((map) => {
            const displayName = map.custom_name || map.name;
            const isCurrent = map.id === selectedMapId;
            const recoveryList = Array.isArray(map.recovery_map) ? map.recovery_map : [];
            const recoveryIndex = selectedRecovery[map.id] ?? 1;
            const restoreKey = `restore-${map.id}`;
            const armed = armedKey === restoreKey;

            return (
              <div key={map.id} className="map-settings-section__map-card">
                <div className="map-settings-section__map-header">
                  {renamingMapId === map.id ? (
                    <form
                      className="map-settings-section__rename-form"
                      onSubmit={(e) => void handleRenameSubmit(e, map.id)}
                    >
                      <input
                        type="text"
                        className="map-settings-section__rename-input"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        maxLength={60}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="map-settings-section__icon-btn map-settings-section__icon-btn--accent"
                        aria-label={t('common.save')}
                      >
                        <Check size={14} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="map-settings-section__map-name">
                        {displayName}
                        {isCurrent && (
                          <span className="map-settings-section__current-badge">{t('settings.map.active')}</span>
                        )}
                      </span>
                      <div className="map-settings-section__map-actions">
                        <button
                          type="button"
                          className="map-settings-section__icon-btn"
                          onClick={() => {
                            setDraftName(displayName);
                            setRenamingMapId(map.id);
                          }}
                          title={t('shortcuts.rename')}
                          aria-label={t('shortcuts.rename')}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="map-settings-section__icon-btn"
                          onClick={() => handleBackup(map.id)}
                          title={t('settings.map.backup_saved_map')}
                          aria-label={t('settings.map.backup_saved_map')}
                        >
                          <CloudUpload size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {recoveryList.length > 0 && (
                  <div className="map-settings-section__recovery">
                    <select
                      className="map-settings-section__recovery-select"
                      value={recoveryIndex}
                      onChange={(e) =>
                        setSelectedRecovery((prev) => ({
                          ...prev,
                          [map.id]: Number(e.target.value),
                        }))
                      }
                    >
                      {recoveryList.map((label, idx) => (
                        <option key={label} value={idx + 1}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={`map-settings-section__restore-btn${armed ? ' map-settings-section__restore-btn--armed' : ''}`}
                      onClick={() => tap(restoreKey, () => handleRestore(map.id, recoveryIndex))}
                    >
                      <RotateCcw size={13} />
                      <span>{armed ? t('common.confirm_tap') : t('settings.map.restore')}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
