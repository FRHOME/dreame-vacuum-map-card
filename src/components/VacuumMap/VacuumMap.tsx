import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { TransformWrapper, TransformComponent, useControls } from 'react-zoom-pan-pinch';
import type {
  AreaSelectionMode,
  CleaningSelectionMode,
  Spot,
  Zone,
  RoomViewMode,
  VacuumPosition,
} from '@/types/homeassistant';
import { useTranslation, type MapGeometry } from '@/hooks';
import { useHass, useMachineState, useConfig, useEntity } from '@/contexts';
import { STORAGE_KEY, isRobotBusy, vacuumStorageKey } from '@/constants';
import { containedRect, type PictureRect } from '@/utils/zoneConverter';
import { RoomSegments } from './RoomSegments';
import { MapControls } from './MapControls';
import { RoomListView } from './RoomListView';
import { ZoneOverlay } from './ZoneOverlay';
import { SpotOverlay } from './SpotOverlay';
import { GotoOverlay } from './GotoOverlay';
import { ObstacleOverlay } from './ObstacleOverlay';
import { parseObstacles } from './obstacleUtils';
import { VacuumPositionMarker } from './VacuumPositionMarker';
import { ChargerMarker } from './ChargerMarker';
import { RoomLabels } from './RoomLabels';

interface VacuumMapProps {
  mapEntityId: string;
  geometry: MapGeometry;
  selectedMode: CleaningSelectionMode;
  areaSelectionMode: AreaSelectionMode;
  selectedRooms: Map<number, string>;
  onRoomToggle: (roomId: number, roomName: string) => void;
  zone: Zone[];
  onZoneChange: (zones: Zone[]) => void;
  spots: Spot[];
  onSpotsChange: (spots: Spot[]) => void;
  gotoTarget: Spot | null;
  onGotoTargetChange: (target: Spot | null) => void;
  onToggleObstacleIgnore?: (x: number, y: number, ignored: boolean) => Promise<boolean>;
  onImageDimensionsChange?: (width: number, height: number, imageToken: string) => void;
  onImageError?: (imageToken: string) => void;
  defaultRoomView?: RoomViewMode;
}

function measurePicture(img: HTMLImageElement): PictureRect | null {
  const rect = containedRect(img.offsetWidth, img.offsetHeight, img.naturalWidth, img.naturalHeight);
  return rect && { ...rect, left: img.offsetLeft + rect.left, top: img.offsetTop + rect.top };
}

interface MapControlsWrapperProps {
  showViewToggle: boolean;
  showZoomControls: boolean;
  showObstaclesToggle: boolean;
  obstaclesVisible: boolean;
  onToggleObstacles: () => void;
  viewMode: RoomViewMode;
  onViewToggle: () => void;
  isMapLocked: boolean;
  onToggleLock: () => void;
  onResetTransformReady: (resetFn: () => void) => void;
}

function MapControlsWrapper({
  showViewToggle,
  showZoomControls,
  showObstaclesToggle,
  obstaclesVisible,
  onToggleObstacles,
  viewMode,
  onViewToggle,
  isMapLocked,
  onToggleLock,
  onResetTransformReady,
}: MapControlsWrapperProps) {
  const { zoomIn, zoomOut, resetTransform } = useControls();

  useEffect(() => {
    onResetTransformReady(resetTransform);
  }, [resetTransform, onResetTransformReady]);

  return (
    <MapControls
      showViewToggle={showViewToggle}
      showZoomControls={showZoomControls}
      showObstaclesToggle={showObstaclesToggle}
      obstaclesVisible={obstaclesVisible}
      onToggleObstacles={onToggleObstacles}
      viewMode={viewMode}
      onViewToggle={onViewToggle}
      onZoomIn={() => zoomIn()}
      onZoomOut={() => zoomOut()}
      onZoomReset={() => resetTransform()}
      isMapLocked={isMapLocked}
      onToggleLock={onToggleLock}
    />
  );
}

export function VacuumMap({
  mapEntityId,
  geometry,
  selectedMode,
  areaSelectionMode,
  selectedRooms,
  onRoomToggle,
  zone,
  onZoneChange,
  spots,
  onSpotsChange,
  gotoTarget,
  onGotoTargetChange,
  onToggleObstacleIgnore,
  onImageDimensionsChange,
  onImageError,
  defaultRoomView = 'map',
}: VacuumMapProps) {
  const { t } = useTranslation();
  const hass = useHass();
  const config = useConfig();
  const { phase } = useMachineState();
  const entity = useEntity();
  const roomSelectionEnabled = !isRobotBusy(phase, entity.state);
  const mapEntity = hass.states[mapEntityId];
  const entityPicture = mapEntity?.attributes?.entity_picture;
  const mapUrl = typeof entityPicture === 'string' ? entityPicture : undefined;
  const mapRef = useRef<HTMLDivElement>(null);
  const resetTransformRef = useRef<(() => void) | null>(null);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [pictureFrame, setPictureFrame] = useState<PictureRect | null>(null);
  const observeImage = useCallback((img: HTMLImageElement | null) => {
    if (!img) return;
    const observer = new ResizeObserver(() => setPictureFrame(measurePicture(img)));
    observer.observe(img);
    return () => observer.disconnect();
  }, []);
  const [roomViewMode, setRoomViewMode] = useState<RoomViewMode>(defaultRoomView);
  const overlays = useMemo(() => config.map_overlays ?? [], [config.map_overlays]);
  const [obstaclesVisible, setObstaclesVisible] = useState(() => overlays.includes('obstacles'));
  const mapLockedKey = vacuumStorageKey(STORAGE_KEY.MAP_LOCKED, config.entity);

  const [isMapLocked, setIsMapLocked] = useState(() => {
    try {
      const stored = localStorage.getItem(mapLockedKey);
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });

  const handleResetTransformReady = useCallback((resetFn: () => void) => {
    resetTransformRef.current = resetFn;
  }, []);

  const handleToggleLock = useCallback(() => {
    const newLocked = !isMapLocked;
    if (newLocked && resetTransformRef.current) {
      resetTransformRef.current();
    }
    setIsMapLocked(newLocked);
    try {
      localStorage.setItem(mapLockedKey, String(newLocked));
    } catch {
      // localStorage not available
    }
  }, [isMapLocked, mapLockedKey]);

  const effectiveRoomViewMode = selectedMode === 'room' ? roomViewMode : defaultRoomView;

  const { rooms: parsedRooms, transform } = geometry;

  const vacuumPosition = mapEntity?.attributes?.vacuum_position as VacuumPosition | undefined;
  const chargerPosition = mapEntity?.attributes?.charger_position as VacuumPosition | undefined;
  const obstacles = useMemo(
    () => parseObstacles(mapEntity?.attributes?.obstacles, mapEntity?.attributes?.obstacle_picture),
    [mapEntity?.attributes?.obstacles, mapEntity?.attributes?.obstacle_picture]
  );

  const activeSegmentIds = useMemo(() => {
    const raw = entity.attributes.active_segments;
    if (!Array.isArray(raw) || (phase !== 'cleaning' && phase !== 'paused')) return new Set<number>();
    return new Set(raw.filter((id): id is number => typeof id === 'number' && Number.isFinite(id)));
  }, [entity.attributes.active_segments, phase]);

  const isCleaning = phase === 'cleaning';

  const hasDimensions = imageDimensions.width > 0 && imageDimensions.height > 0;
  const showVacuumMarker = overlays.includes('vacuum') && vacuumPosition && hasDimensions && transform;
  const showChargerMarker = overlays.includes('charger') && chargerPosition && hasDimensions && transform;
  const showRoomLabels = overlays.includes('room_labels') && hasDimensions && transform;
  const showObstacles = obstaclesVisible && obstacles.length > 0 && hasDimensions && transform && pictureFrame;
  const showActiveSegmentsOverlay = activeSegmentIds.size > 0 && hasDimensions && transform;

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (!mapUrl || !img.naturalWidth || !img.naturalHeight) return;
      setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      setPictureFrame(measurePicture(img));
      onImageDimensionsChange?.(img.naturalWidth, img.naturalHeight, mapUrl);
    },
    [mapUrl, onImageDimensionsChange]
  );

  const handleImageError = useCallback(() => {
    if (mapUrl) onImageError?.(mapUrl);
  }, [mapUrl, onImageError]);

  const isPanningEnabled = !isMapLocked && selectedMode !== 'zone';
  const mapClassName = `vacuum-map${isMapLocked ? ' vacuum-map--locked' : ''}`;

  return (
    <div className={mapClassName} ref={mapRef}>
      {mapEntity && mapUrl ? (
        <TransformWrapper
          initialScale={1}
          minScale={0.5}
          maxScale={4}
          centerOnInit={true}
          centerZoomedOut={false}
          limitToBounds={false}
          wheel={{
            step: 0.05,
            disabled: isMapLocked,
          }}
          pinch={{
            step: 0.5,
            disabled: isMapLocked,
          }}
          panning={{
            disabled: !isPanningEnabled,
            velocityDisabled: true,
          }}
          doubleClick={{ disabled: true }}
        >
          <MapControlsWrapper
            showViewToggle={selectedMode === 'room'}
            showZoomControls={selectedMode !== 'room' || effectiveRoomViewMode === 'map'}
            showObstaclesToggle={obstacles.length > 0}
            obstaclesVisible={obstaclesVisible}
            onToggleObstacles={() => setObstaclesVisible((v) => !v)}
            viewMode={effectiveRoomViewMode}
            onViewToggle={() => setRoomViewMode((v) => (v === 'map' ? 'list' : 'map'))}
            isMapLocked={isMapLocked}
            onToggleLock={handleToggleLock}
            onResetTransformReady={handleResetTransformReady}
          />
          <TransformComponent
            wrapperStyle={{
              width: '100%',
              height: '100%',
            }}
            contentStyle={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div className="vacuum-map__content">
              <img
                ref={observeImage}
                src={hass.hassUrl(mapUrl)}
                alt="Vacuum Map"
                className="vacuum-map__image"
                onLoad={handleImageLoad}
                onError={handleImageError}
                draggable={false}
              />

              {showChargerMarker && (
                <ChargerMarker
                  position={chargerPosition}
                  transform={transform}
                  imageWidth={imageDimensions.width}
                  imageHeight={imageDimensions.height}
                />
              )}

              {showVacuumMarker && (
                <VacuumPositionMarker
                  position={vacuumPosition}
                  transform={transform}
                  imageWidth={imageDimensions.width}
                  imageHeight={imageDimensions.height}
                  isCleaning={isCleaning}
                />
              )}

              {showRoomLabels && (
                <RoomLabels
                  rooms={parsedRooms}
                  transform={transform}
                  imageWidth={imageDimensions.width}
                  imageHeight={imageDimensions.height}
                  scale={config.room_label_scale}
                />
              )}

              {((selectedMode === 'room' && effectiveRoomViewMode === 'map' && roomSelectionEnabled) ||
                showActiveSegmentsOverlay) &&
                hasDimensions &&
                transform && (
                  <RoomSegments
                    rooms={parsedRooms}
                    selectedRooms={selectedRooms}
                    activeSegmentIds={activeSegmentIds}
                    onRoomToggle={onRoomToggle}
                    transform={transform}
                    imageWidth={imageDimensions.width}
                    imageHeight={imageDimensions.height}
                    interactive={selectedMode === 'room' && effectiveRoomViewMode === 'map' && roomSelectionEnabled}
                  />
                )}

              {selectedMode === 'zone' && pictureFrame && (
                <div className="vacuum-map__picture-frame" style={pictureFrame}>
                  {areaSelectionMode === 'zone' ? (
                    <ZoneOverlay
                      zones={zone}
                      onZonesChange={onZoneChange}
                      clearZoneLabel={t('vacuum_map.clear_zone')}
                    />
                  ) : areaSelectionMode === 'spot' ? (
                    <SpotOverlay
                      spots={spots}
                      onSpotsChange={onSpotsChange}
                      clearAllLabel={t('vacuum_map.clear_spots')}
                      removeSpotLabel={t('vacuum_map.remove_spot')}
                    />
                  ) : (
                    <GotoOverlay
                      target={gotoTarget}
                      onTargetChange={onGotoTargetChange}
                      clearLabel={t('vacuum_map.clear_goto')}
                    />
                  )}
                </div>
              )}

              {showObstacles && (
                <div className="vacuum-map__picture-frame vacuum-map__picture-frame--passive" style={pictureFrame}>
                  <ObstacleOverlay
                    obstacles={obstacles}
                    transform={transform}
                    imageWidth={imageDimensions.width}
                    imageHeight={imageDimensions.height}
                    onToggleIgnore={onToggleObstacleIgnore}
                  />
                </div>
              )}
            </div>
          </TransformComponent>
        </TransformWrapper>
      ) : (
        <div className="vacuum-map__placeholder">
          {t('vacuum_map.no_map')}
          <br />
          <small>{t('vacuum_map.looking_for', { entity: mapEntityId })}</small>
        </div>
      )}

      {selectedMode === 'room' && (
        <>
          {effectiveRoomViewMode === 'map' && roomSelectionEnabled && (
            <div className="vacuum-map__overlay">{t('vacuum_map.room_overlay')}</div>
          )}

          {effectiveRoomViewMode === 'list' && roomSelectionEnabled && (
            <RoomListView rooms={parsedRooms} selectedRooms={selectedRooms} onRoomToggle={onRoomToggle} />
          )}
        </>
      )}

      {selectedMode === 'zone' && areaSelectionMode === 'zone' && (
        <div className="vacuum-map__overlay">
          {zone.length > 0 ? t('vacuum_map.zone_overlay_resize') : t('vacuum_map.zone_overlay_create')}
        </div>
      )}

      {selectedMode === 'zone' && areaSelectionMode === 'spot' && (
        <div className="vacuum-map__overlay">
          {spots.length > 0 ? t('vacuum_map.spot_overlay_add') : t('vacuum_map.spot_overlay_create')}
        </div>
      )}

      {selectedMode === 'zone' && areaSelectionMode === 'goto' && (
        <div className="vacuum-map__overlay">
          {gotoTarget ? t('vacuum_map.goto_overlay_ready') : t('vacuum_map.goto_overlay_create')}
        </div>
      )}
    </div>
  );
}
