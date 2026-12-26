import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Map as MapIcon, Ruler, XCircle } from 'lucide-react';
import { Modal } from '@/components/common';
import { useDeviceEntities, useHass } from '@/contexts';
import { useTranslation } from '@/hooks';
import { parseCleaningHistory } from './historyUtils';

interface HistoryModalProps {
  opened: boolean;
  onClose: () => void;
  mapEntityId: string;
}

export function HistoryModal({ opened, onClose, mapEntityId }: HistoryModalProps) {
  const hass = useHass();
  const { get } = useDeviceEntities();
  const { t } = useTranslation();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const historyEntityId = get('sensor', 'cleaning_history');
  const historyAttributes = historyEntityId ? hass.states[historyEntityId]?.attributes : undefined;
  const historyPictures = mapEntityId ? hass.states[mapEntityId]?.attributes?.cleaning_history_picture : undefined;

  const entries = useMemo(
    () => parseCleaningHistory(historyAttributes, historyPictures),
    [historyAttributes, historyPictures]
  );

  return (
    <Modal opened={opened} onClose={onClose} className="history-modal-sheet">
      <div className="history-modal">
        <header className="history-modal__header">
          <h2 className="history-modal__title">{t('history.title')}</h2>
          {entries.length > 0 && (
            <p className="history-modal__count">{t('history.count', { count: entries.length })}</p>
          )}
        </header>

        {entries.length === 0 ? (
          <div className="history-modal__empty">
            <p>{t('history.empty')}</p>
          </div>
        ) : (
          <div className="history-modal__list">
            {entries.map((entry) => {
              const isExpanded = expandedId === entry.id;
              return (
                <article key={entry.id} className="history-modal__item">
                  <div className="history-modal__item-top">
                    <div className="history-modal__item-title">
                      <span
                        className={`history-modal__status-icon history-modal__status-icon--${entry.completed ? 'completed' : 'interrupted'}`}
                      >
                        {entry.completed ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                      </span>
                      <span className="history-modal__date">{entry.label}</span>
                    </div>
                    <span
                      className={`history-modal__badge history-modal__badge--${entry.completed ? 'completed' : 'interrupted'}`}
                    >
                      {entry.completed ? t('history.completed') : t('history.interrupted')}
                    </span>
                  </div>

                  <div className="history-modal__meta">
                    <span className="history-modal__meta-item">
                      <Ruler size={13} />
                      {entry.cleanedArea}
                    </span>
                    <span className="history-modal__meta-item">
                      <Clock size={13} />
                      {entry.cleaningTime}
                    </span>
                    {entry.cleanupMethod && <span className="history-modal__method">{entry.cleanupMethod}</span>}
                  </div>

                  {entry.pictureUrl && (
                    <>
                      <button
                        type="button"
                        className="history-modal__map-toggle"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      >
                        <MapIcon size={14} />
                        <span>{isExpanded ? t('history.hide_map') : t('history.show_map')}</span>
                      </button>
                      {isExpanded && (
                        <img
                          src={hass.hassUrl(entry.pictureUrl)}
                          alt={entry.label}
                          className="history-modal__map-image"
                        />
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
