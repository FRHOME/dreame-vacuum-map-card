import { describe, expect, it } from 'vitest';
import { parseAreaSelectionMode } from '../useCardUIState';

describe('parseAreaSelectionMode', () => {
  it('restores spot and goto modes', () => {
    expect(parseAreaSelectionMode('spot')).toBe('spot');
    expect(parseAreaSelectionMode('goto')).toBe('goto');
  });

  it.each([null, '', 'zone', 'invalid'])('falls back to zone for %s', (value) => {
    expect(parseAreaSelectionMode(value)).toBe('zone');
  });
});
