import { SegmentedControl } from '@/components/common';
import { useTranslation, getEntityState, readSelectEntity } from '@/hooks';
import { useEntityLabel, useIntegrationTranslations } from '@/hooks/useEntityLabel';
import { useDeviceEntities, useEntity, useHass } from '@/contexts';
import type { EntityDefinition } from '@/config/entity-ui-mapping';
import { resolveSelectOptionLabel } from '@/i18n/integrationTranslations';

interface EntitySelectProps {
  definition: EntityDefinition;
  isChild?: boolean;
  label?: string;
}

export function EntitySelect({ definition, isChild = false, label }: EntitySelectProps) {
  const { t } = useTranslation();
  const entityLabel = useEntityLabel(definition, label);
  const resources = useIntegrationTranslations();
  const hass = useHass();
  const vacuumEntity = useEntity();
  const { get } = useDeviceEntities();
  const entityId = get(definition.platform, definition.key);
  const selectState = getEntityState(hass, entityId);
  const { value, options } = readSelectEntity(selectState.entity);

  function handleChange(nextValue: string): void {
    if (!entityId) return;
    hass.callService('select', 'select_option', {
      entity_id: entityId,
      option: nextValue,
    });
  }

  if (!entityId || selectState.disabled) return null;

  const fallbackAttr = vacuumEntity.attributes[definition.key];
  const fallbackValue =
    typeof fallbackAttr === 'string' && fallbackAttr.trim().length > 0
      ? fallbackAttr
      : typeof fallbackAttr === 'number' && Number.isFinite(fallbackAttr)
        ? String(fallbackAttr)
        : '';

  const effectiveOptions = options.length > 0 ? options : fallbackValue ? [fallbackValue] : [];
  if (effectiveOptions.length === 0) return null;

  const currentValue = value ?? fallbackValue;
  const isDisabled = selectState.unavailable || options.length === 0;

  if (definition.useSegmentedControl) {
    const segmentOptions = effectiveOptions.map((option) => ({
      value: option,
      label: resolveSelectOptionLabel(resources, definition.key, option),
    }));

    return (
      <div className={`entity-item entity-item--segmented ${isChild ? 'entity-item--child' : ''}`}>
        <div className="entity-item__info">
          <span className="entity-item__label">{entityLabel}</span>
          {definition.descriptionKey && (
            <span className="entity-item__description">{t(definition.descriptionKey)}</span>
          )}
        </div>
        <SegmentedControl options={segmentOptions} value={currentValue} onChange={handleChange} disabled={isDisabled} />
      </div>
    );
  }

  return (
    <div className={`entity-item entity-item--select ${isChild ? 'entity-item--child' : ''}`}>
      <div className="entity-item__info">
        <span className="entity-item__label">{entityLabel}</span>
        {definition.descriptionKey && <span className="entity-item__description">{t(definition.descriptionKey)}</span>}
      </div>
      <select
        className="entity-item__select"
        value={currentValue}
        disabled={isDisabled}
        onChange={(e) => handleChange(e.target.value)}
      >
        {effectiveOptions.map((option) => (
          <option key={option} value={option}>
            {resolveSelectOptionLabel(resources, definition.key, option)}
          </option>
        ))}
      </select>
    </div>
  );
}
