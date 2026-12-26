import type { MapObstacle } from '@/types/homeassistant';

interface RawObstacle {
  x?: unknown;
  y?: unknown;
  type?: unknown;
  possibility?: unknown;
  ignore_status?: unknown;
  room?: unknown;
  picture_status?: unknown;
}

export function parseObstacles(rawObstacles: unknown, rawPictures?: unknown): MapObstacle[] {
  if (typeof rawObstacles !== 'object' || rawObstacles === null || Array.isArray(rawObstacles)) {
    return [];
  }
  const pictures =
    typeof rawPictures === 'object' && rawPictures !== null && !Array.isArray(rawPictures)
      ? (rawPictures as Record<string, unknown>)
      : {};

  const result: MapObstacle[] = [];
  for (const [id, value] of Object.entries(rawObstacles as Record<string, RawObstacle>)) {
    if (!value || typeof value !== 'object') continue;
    if (typeof value.x !== 'number' || typeof value.y !== 'number') continue;
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y)) continue;

    const ignoreStatus = typeof value.ignore_status === 'string' ? value.ignore_status : undefined;
    const lowerIgnore = ignoreStatus?.toLowerCase() ?? '';
    const ignored = lowerIgnore.includes('ignored') && !lowerIgnore.includes('not ignored');
    const pic = pictures[id];

    result.push({
      id,
      x: value.x,
      y: value.y,
      type: typeof value.type === 'string' && value.type.trim() ? value.type : 'Obstacle',
      possibility:
        typeof value.possibility === 'number' && Number.isFinite(value.possibility) ? value.possibility : undefined,
      ignoreStatus,
      ignored,
      room: typeof value.room === 'string' ? value.room : undefined,
      pictureUrl: typeof pic === 'string' && pic.length > 0 ? pic : undefined,
    });
  }
  return result;
}
