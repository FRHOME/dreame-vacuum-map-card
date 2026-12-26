import { useMemo, useState } from 'react';
import { AlertCircle, EyeOff, Eye, X } from 'lucide-react';
import type { MapObstacle } from '@/types/homeassistant';
import type { MapTransform } from '@/utils/mapTransform';
import { useHass } from '@/contexts';
import { useTranslation } from '@/hooks';

interface ObstacleOverlayProps {
  obstacles: MapObstacle[];
  transform: MapTransform;
  imageWidth: number;
  imageHeight: number;
  onToggleIgnore?: (x: number, y: number, ignored: boolean) => Promise<boolean>;
}

export function ObstacleOverlay({
  obstacles,
  transform,
  imageWidth,
  imageHeight,
  onToggleIgnore,
}: ObstacleOverlayProps) {
  const hass = useHass();
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const projected = useMemo(() => {
    return obstacles.map((obs) => {
      const pos = transform.vacuumToMap({ x: obs.x, y: obs.y });
      return {
        obstacle: obs,
        leftPercent: (pos.x / imageWidth) * 100,
        topPercent: (pos.y / imageHeight) * 100,
      };
    });
  }, [obstacles, transform, imageWidth, imageHeight]);

  const selectedObstacle = useMemo(() => obstacles.find((o) => o.id === selectedId) ?? null, [obstacles, selectedId]);

  const handleToggleIgnore = async () => {
    if (!selectedObstacle || !onToggleIgnore || pending) return;
    setPending(true);
    try {
      await onToggleIgnore(selectedObstacle.x, selectedObstacle.y, !selectedObstacle.ignored);
    } finally {
      setPending(false);
    }
  };

  if (projected.length === 0) return null;

  return (
    <>
      <div className="obstacle-overlay">
        {projected.map(({ obstacle, leftPercent, topPercent }) => (
          <button
            key={obstacle.id}
            type="button"
            className={`obstacle-overlay__pin${obstacle.ignored ? ' obstacle-overlay__pin--ignored' : ''}${selectedId === obstacle.id ? ' obstacle-overlay__pin--selected' : ''}`}
            style={{ left: `${leftPercent}%`, top: `${topPercent}%` }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedId((prev) => (prev === obstacle.id ? null : obstacle.id));
            }}
            title={obstacle.type}
            aria-label={obstacle.type}
          >
            <AlertCircle size={14} />
          </button>
        ))}
      </div>

      {selectedObstacle && (
        <div
          className="obstacle-popover"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label={selectedObstacle.type}
        >
          <div className="obstacle-popover__header">
            <div className="obstacle-popover__title-group">
              <span className="obstacle-popover__title">{selectedObstacle.type}</span>
              {selectedObstacle.possibility !== undefined && selectedObstacle.possibility > 0 && (
                <span className="obstacle-popover__confidence">{selectedObstacle.possibility}%</span>
              )}
            </div>
            <button
              type="button"
              className="obstacle-popover__close"
              onClick={() => setSelectedId(null)}
              aria-label={t('common.cancel')}
            >
              <X size={14} />
            </button>
          </div>

          {selectedObstacle.room && (
            <p className="obstacle-popover__meta">
              {selectedObstacle.room}
              {selectedObstacle.ignoreStatus ? ` · ${selectedObstacle.ignoreStatus}` : ''}
            </p>
          )}

          {selectedObstacle.pictureUrl && (
            <img
              src={hass.hassUrl(selectedObstacle.pictureUrl)}
              alt={selectedObstacle.type}
              className="obstacle-popover__image"
            />
          )}

          {onToggleIgnore && (
            <button
              type="button"
              className="obstacle-popover__action"
              disabled={pending}
              onClick={() => void handleToggleIgnore()}
            >
              {selectedObstacle.ignored ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>{selectedObstacle.ignored ? t('obstacles.unignore') : t('obstacles.ignore')}</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}
