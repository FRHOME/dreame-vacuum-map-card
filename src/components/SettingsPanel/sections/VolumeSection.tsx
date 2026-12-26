import { DataDrivenSection } from '../EntityRenderers';
import { VOLUME_SECTION } from '@/config/entity-ui-mapping';
import { useEntity, useHass } from '@/contexts';
import { useTranslation } from '@/hooks';

export function VolumeSection() {
  const hass = useHass();
  const entity = useEntity();
  const { t } = useTranslation();

  const handleLocate = () => {
    void hass.callService('vacuum', 'locate', { entity_id: entity.entity_id });
  };

  return (
    <>
      <DataDrivenSection section={VOLUME_SECTION} className="volume-section" />
      <div className="entity-item">
        <div className="entity-item__info">
          <span className="entity-item__label">{t('settings.volume.test_sound')}</span>
          <span className="entity-item__description">{t('settings.volume.locate_desc')}</span>
        </div>
        <button className="entity-item__button" type="button" onClick={handleLocate}>
          {t('common.run')}
        </button>
      </div>
    </>
  );
}
