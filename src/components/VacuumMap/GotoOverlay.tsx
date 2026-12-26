import { useCallback, useRef, useState } from 'react';
import { useTransformContext, useTransformEffect } from 'react-zoom-pan-pinch';
import { Navigation } from 'lucide-react';
import type { Spot } from '@/types/homeassistant';
import { useMachineState } from '@/contexts';

interface GotoOverlayProps {
  target: Spot | null;
  onTargetChange: (target: Spot | null) => void;
  clearLabel: string;
}

export function GotoOverlay({ target, onTargetChange, clearLabel }: GotoOverlayProps) {
  const transformContext = useTransformContext();
  const containerRef = useRef<HTMLDivElement>(null);
  const { phase } = useMachineState();
  const isInCleaningSession = phase === 'cleaning' || phase === 'paused';
  const [scale, setScale] = useState(transformContext.state.scale);

  useTransformEffect(
    useCallback((state) => {
      setScale(state.state.scale);
    }, [])
  );

  const handleContentClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (isInCleaningSession) return;
    event.stopPropagation();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    onTargetChange({
      x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
    });
  };

  const handleClear = (event: React.MouseEvent): void => {
    event.stopPropagation();
    onTargetChange(null);
  };

  const counterScale = 1 / scale;

  return (
    <div ref={containerRef} className="vacuum-map__spot-container" onClick={handleContentClick}>
      {target && (
        <button
          type="button"
          className="vacuum-map__spot vacuum-map__spot--goto"
          style={{
            left: `${target.x}%`,
            top: `${target.y}%`,
            transform: `translate(-50%, -50%) scale(${counterScale})`,
          }}
          onClick={handleClear}
          disabled={isInCleaningSession}
          aria-label={clearLabel}
          title={clearLabel}
        >
          <Navigation size={15} />
        </button>
      )}

      {target && !isInCleaningSession && (
        <button
          type="button"
          className="vacuum-map__spot-clear"
          style={{ transform: `scale(${counterScale})` }}
          onClick={handleClear}
        >
          {clearLabel}
        </button>
      )}
    </div>
  );
}
