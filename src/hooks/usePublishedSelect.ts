import { useEffect, useState } from 'react';
import { resolvePublishedOptions, sameStringList, type SelectDisplay } from '@/utils/selectDisplay';

const STORAGE_PREFIX = 'dreame-vacuum-card:select_options:';

function loadStoredOptions(storageKey?: string): string[] {
  if (!storageKey) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${storageKey}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveStoredOptions(storageKey: string | undefined, options: readonly string[]): void {
  if (!storageKey || options.length === 0) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${storageKey}`, JSON.stringify(options));
  } catch {
    // localStorage not available
  }
}

export function usePublishedSelect(
  selectOptions: readonly string[],
  attributeList: readonly string[] = [],
  storageKey?: string
): SelectDisplay {
  const [rememberedOptions, setRememberedOptions] = useState<string[]>(() => loadStoredOptions(storageKey));
  const display = resolvePublishedOptions({ selectOptions, attributeList, rememberedOptions });
  if (!sameStringList(rememberedOptions, display.rememberedOptions)) {
    setRememberedOptions(display.rememberedOptions);
  }
  useEffect(() => {
    saveStoredOptions(storageKey, rememberedOptions);
  }, [storageKey, rememberedOptions]);
  return display;
}
