export interface CleaningHistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  cleaningTime: string;
  cleanedArea: string;
  status: string;
  completed: boolean;
  cleanupMethod?: string;
  pictureUrl?: string;
}

interface RawHistoryRecord {
  timestamp?: unknown;
  cleaning_time?: unknown;
  cleaned_area?: unknown;
  status?: unknown;
  completed?: unknown;
  cleanup_method?: unknown;
}

export function parseCleaningHistory(
  sensorAttributes: Record<string, unknown> | undefined,
  historyPictures: unknown
): CleaningHistoryEntry[] {
  if (!sensorAttributes) return [];

  const pictures =
    typeof historyPictures === 'object' && historyPictures !== null && !Array.isArray(historyPictures)
      ? Object.entries(historyPictures as Record<string, unknown>).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0
        )
      : [];

  const entries: CleaningHistoryEntry[] = [];
  for (const [key, raw] of Object.entries(sensorAttributes)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const record = raw as RawHistoryRecord;
    if (typeof record.timestamp !== 'number' || !Number.isFinite(record.timestamp)) continue;

    const tsStr = String(Math.trunc(record.timestamp));
    const matchedPic = pictures.find(([, url]) => url.includes(`v=${tsStr}`))?.[1];

    entries.push({
      id: `${key}-${tsStr}`,
      label: key,
      timestamp: record.timestamp,
      cleaningTime: typeof record.cleaning_time === 'string' ? record.cleaning_time : '-',
      cleanedArea: typeof record.cleaned_area === 'string' ? record.cleaned_area : '-',
      status: typeof record.status === 'string' ? record.status : '',
      completed: record.completed === true,
      cleanupMethod: typeof record.cleanup_method === 'string' ? record.cleanup_method : undefined,
      pictureUrl: matchedPic,
    });
  }

  return entries.sort((a, b) => b.timestamp - a.timestamp);
}
