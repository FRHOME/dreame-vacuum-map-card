import { useTranslation } from '@/hooks/useTranslation';

interface RoomSelectionDisplayProps {
  selectedRooms: Map<number, string>;
}

export function RoomSelectionDisplay({ selectedRooms }: RoomSelectionDisplayProps) {
  const { t } = useTranslation();

  if (selectedRooms.size === 0) {
    return null;
  }

  const rooms = Array.from(selectedRooms.entries());

  return (
    <div className="room-selection-display">
      <span className="room-selection-display__label">{t('room_display.selected_label')}</span>
      <span className="room-selection-display__rooms">
        {rooms.map(([id, name], index) => (
          <span key={id} className="room-selection-display__chip">
            <span className="room-selection-display__order">{index + 1}</span>
            <span>{name}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
