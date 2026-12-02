import { expect, it } from 'vitest';

import { supportsAntilopaySchedule } from './antilopaySchedule';

it('allows only periods supported by the Antilopay schedule', () => {
  for (const days of [7, 30, 90, 365]) {
    expect(supportsAntilopaySchedule(days)).toBe(true);
  }
  for (const days of [1, 14, 60, 180, 0, -1]) {
    expect(supportsAntilopaySchedule(days)).toBe(false);
  }
});
