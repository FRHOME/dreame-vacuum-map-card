import { useMemo, memo, useRef } from 'react';
import type { Room } from '@/types/homeassistant';
import { useEntity, useMachineState } from '@/contexts';
import { isRobotBusy } from '@/constants';
import { createRoomPath } from '@/utils/roomParser';
import type { MapTransform } from '@/utils/mapTransform';
import { logger } from '@/utils/logger';

interface RoomSegmentsProps {
  rooms: Room[];
  selectedRooms: Map<number, string>;
  activeSegmentIds?: ReadonlySet<number>;
  onRoomToggle: (roomId: number, roomName: string) => void;
  transform: MapTransform;
  imageWidth: number;
  imageHeight: number;
  interactive?: boolean;
}

interface RoomPathProps {
  room: Room;
  path: string;
  isSelected: boolean;
  isActive: boolean;
  isBusy: boolean;
  onRoomToggle: (roomId: number, roomName: string) => void;
}

const DRAG_THRESHOLD = 10;

function RoomPath({ room, path, isSelected, isActive, isBusy, onRoomToggle }: RoomPathProps) {
  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const clearPointer = (element: SVGElement, pointerId: number) => {
    pointerStartRef.current = null;
    if (element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<SVGPathElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }

    pointerStartRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerUp = (event: React.PointerEvent<SVGPathElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== event.pointerId) {
      return;
    }

    const isTap = Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_THRESHOLD;
    clearPointer(event.currentTarget, event.pointerId);
    if (isTap && !isBusy) {
      logger.debug('RoomSegments', 'Tap on room:', room.id, room.name);
      onRoomToggle(room.id, room.name);
    }
  };

  const handlePointerCancel = (event: React.PointerEvent<SVGPathElement>) => {
    if (pointerStartRef.current?.id === event.pointerId) {
      clearPointer(event.currentTarget, event.pointerId);
    }
  };

  const handleLostPointerCapture = (event: React.PointerEvent<SVGPathElement>) => {
    if (pointerStartRef.current?.id === event.pointerId) {
      pointerStartRef.current = null;
    }
  };

  const className = [
    'vacuum-map__room-segment',
    isSelected ? 'vacuum-map__room-segment--selected' : '',
    isActive ? 'vacuum-map__room-segment--active' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <path
      d={path}
      className={className}
      fill={isSelected || isActive ? 'var(--accent-bg, rgba(212, 175, 55, 0.3))' : 'transparent'}
      fillRule="evenodd"
      clipRule="evenodd"
      stroke={isActive || (!isBusy && isSelected) ? 'var(--accent-color, #D4AF37)' : 'rgba(255, 255, 255, 0.2)'}
      strokeWidth={isActive ? '3' : '2'}
      style={{ cursor: isBusy ? 'default' : 'pointer', pointerEvents: isBusy ? 'none' : 'auto' }}
      data-room-id={room.id}
      data-room-name={room.name}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
    >
      <title>{room.name}</title>
    </path>
  );
}

function RoomSegmentsInner({
  rooms,
  selectedRooms,
  activeSegmentIds,
  onRoomToggle,
  transform,
  imageWidth,
  imageHeight,
  interactive = true,
}: RoomSegmentsProps) {
  const { phase } = useMachineState();
  const entity = useEntity();
  const isBusy = !interactive || isRobotBusy(phase, entity.state);
  logger.debug('RoomSegments', 'Render, selectedRooms:', Array.from(selectedRooms.keys()));

  const selectionOrder = useMemo(() => {
    const map = new Map<number, number>();
    let index = 1;
    for (const roomId of selectedRooms.keys()) {
      map.set(roomId, index);
      index += 1;
    }
    return map;
  }, [selectedRooms]);

  const roomItems = useMemo(() => {
    return rooms
      .filter((room) => room.visibility !== 'Hidden')
      .sort((a, b) => {
        const areaA = Math.abs(((a.x1 ?? 0) - (a.x0 ?? 0)) * ((a.y1 ?? 0) - (a.y0 ?? 0)));
        const areaB = Math.abs(((b.x1 ?? 0) - (b.x0 ?? 0)) * ((b.y1 ?? 0) - (b.y0 ?? 0)));
        return areaB - areaA;
      })
      .map((room) => {
        const hasCenter = room.x !== undefined && room.y !== undefined;
        const hasBounds =
          room.x0 !== undefined && room.y0 !== undefined && room.x1 !== undefined && room.y1 !== undefined;
        const center =
          hasCenter || hasBounds
            ? transform.vacuumToMap({
                x: room.x ?? (room.x0! + room.x1!) / 2,
                y: room.y ?? (room.y0! + room.y1!) / 2,
              })
            : null;
        return {
          room,
          path: createRoomPath(room, transform),
          center,
        };
      });
  }, [rooms, transform]);

  if (!imageWidth || !imageHeight) {
    return null;
  }

  const badgeRadius = Math.max(imageWidth, imageHeight) * 0.02;
  const badgeFontSize = badgeRadius * 1.15;

  return (
    <svg
      className="vacuum-map__room-segments"
      viewBox={`0 0 ${imageWidth} ${imageHeight}`}
      preserveAspectRatio="xMidYMid meet"
    >
      {roomItems.map(({ room, path }) => {
        const isSelected = selectedRooms.has(room.id);
        const isActive = Boolean(activeSegmentIds?.has(room.id));

        if (!path) {
          logger.warn('No path for room:', room.id, room.name);
          return null;
        }

        return (
          <RoomPath
            key={room.id}
            room={room}
            path={path}
            isSelected={isSelected}
            isActive={isActive}
            isBusy={isBusy}
            onRoomToggle={onRoomToggle}
          />
        );
      })}

      {/* Clickable room center badges with selection order numbers (avoids overlapping bbox ambiguity) */}
      {!isBusy &&
        roomItems.map(({ room, center }) => {
          if (!center) return null;
          const order = selectionOrder.get(room.id);
          const isSelected = order !== undefined;

          return (
            <g
              key={`badge-${room.id}`}
              className={`vacuum-map__room-badge${isSelected ? ' vacuum-map__room-badge--selected' : ''}`}
              transform={`translate(${center.x}, ${center.y})`}
              onClick={(e) => {
                e.stopPropagation();
                onRoomToggle(room.id, room.name);
              }}
              style={{ cursor: 'pointer', pointerEvents: 'auto' }}
            >
              <title>{room.name}</title>
              <circle
                r={isSelected ? badgeRadius * 1.15 : badgeRadius * 0.72}
                className="vacuum-map__room-badge-circle"
              />
              {isSelected && (
                <text
                  className="vacuum-map__room-badge-text"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={badgeFontSize}
                >
                  {order}
                </text>
              )}
            </g>
          );
        })}
    </svg>
  );
}

export const RoomSegments = memo(RoomSegmentsInner);
