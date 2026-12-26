import { describe, expect, it } from 'vitest';
import { parseObstacles } from '@/components/VacuumMap/obstacleUtils';
import { parseCleaningHistory } from '@/components/HistoryModal';
import { buildGotoPayload } from '@/utils/zoneConverter';
import { fitAffine } from '@/utils/mapTransform';
import { getWorstDockStatus } from '@/utils/dockPopup';
import { resolveSelectOptionLabel, resolveSensorStateLabel } from '@/i18n/integrationTranslations';

describe('parseObstacles', () => {
  it('parses obstacle records and matches obstacle pictures', () => {
    const obstacles = parseObstacles(
      {
        '1': {
          x: -3890,
          y: -1930,
          type: 'Multiprise',
          possibility: 52,
          ignore_status: 'Automatically Ignored',
          room: 'Living Room',
        },
        '2': {
          x: -3600,
          y: 210,
          type: 'Textiles',
          possibility: 78,
          ignore_status: 'Not Ignored',
          room: 'Living Room',
        },
      },
      { '2': '/api/camera_obstacle_proxy/camera.map?id=2' }
    );

    expect(obstacles).toHaveLength(2);
    expect(obstacles[0]).toMatchObject({ id: '1', type: 'Multiprise', ignored: true, possibility: 52 });
    expect(obstacles[1]).toMatchObject({
      id: '2',
      type: 'Textiles',
      ignored: false,
      pictureUrl: '/api/camera_obstacle_proxy/camera.map?id=2',
    });
  });

  it('ignores invalid entries', () => {
    expect(parseObstacles(null)).toEqual([]);
    expect(parseObstacles({ bad: { x: 'nope', y: 1 } })).toEqual([]);
  });
});

describe('parseCleaningHistory', () => {
  it('sorts history entries newest first and attaches map picture URLs', () => {
    const entries = parseCleaningHistory(
      {
        '12-24 10:00': {
          timestamp: 1700000000,
          cleaning_time: '15 min',
          cleaned_area: '20 m²',
          status: 'Cleaning',
          completed: true,
          cleanup_method: 'Custom',
        },
        '12-25 12:04': {
          timestamp: 1798196681,
          cleaning_time: '7 min',
          cleaned_area: '10 m²',
          status: 'Room cleaning',
          completed: false,
          cleanup_method: 'Cleangenius',
        },
        device_class: 'timestamp',
      },
      {
        '1: 12/25 12:04': '/api/camera_history_map_proxy/camera.map?token=abc&index=1&v=1798196681',
      }
    );

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      label: '12-25 12:04',
      completed: false,
      pictureUrl: '/api/camera_history_map_proxy/camera.map?token=abc&index=1&v=1798196681',
    });
    expect(entries[1]).toMatchObject({ label: '12-24 10:00', completed: true, pictureUrl: undefined });
  });
});

describe('buildGotoPayload', () => {
  it('converts a UI percentage point into vacuum coordinates', () => {
    const transform = fitAffine([
      { vacuum: { x: 0, y: 0 }, map: { x: 100, y: 100 } },
      { vacuum: { x: 1000, y: 0 }, map: { x: 200, y: 100 } },
      { vacuum: { x: 0, y: 1000 }, map: { x: 100, y: 0 } },
    ]);

    const result = buildGotoPayload({ x: 50, y: 50 }, transform, 200, 200);
    expect(result).toEqual({ ok: true, x: 0, y: 0 });
  });
});

describe('getWorstDockStatus', () => {
  it('prioritizes bad > warning > good > unknown', () => {
    expect(getWorstDockStatus(['good', 'warning', 'bad'])).toBe('bad');
    expect(getWorstDockStatus(['good', 'warning', 'unknown'])).toBe('warning');
    expect(getWorstDockStatus(['good', 'unknown'])).toBe('good');
    expect(getWorstDockStatus(['unknown'])).toBe('unknown');
  });
});

describe('integration state translations', () => {
  const resources = {
    'component.dreame_vacuum.entity.select.auto_empty_mode.state.high_frequency': 'Haute fréquence',
    'component.dreame_vacuum.entity.sensor.clean_water_tank_status.state.installed': 'Installé',
  };

  it('uses HA integration translations when present and formats fallback otherwise', () => {
    expect(resolveSelectOptionLabel(resources, 'auto_empty_mode', 'high_frequency')).toBe('Haute fréquence');
    expect(resolveSelectOptionLabel(resources, 'auto_empty_mode', 'low_frequency')).toBe('Low Frequency');
    expect(resolveSensorStateLabel(resources, 'clean_water_tank_status', 'installed')).toBe('Installé');
    expect(resolveSensorStateLabel(resources, 'clean_water_tank_status', 'not_installed')).toBe('Not Installed');
  });
});
