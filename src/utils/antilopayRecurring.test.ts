import { describe, expect, it } from 'vitest';

import type { PurchaseOptions, Subscription } from '../types';
import {
  antilopayPeriodLabelKey,
  antilopayPeriodOptions,
  antilopayUiState,
  isAntilopayFeatureDisabledError,
} from './antilopayRecurring';

describe('isAntilopayFeatureDisabledError', () => {
  it('detects only the exact disabled-feature response', () => {
    expect(
      isAntilopayFeatureDisabledError({
        response: { status: 403, data: { detail: 'Antilopay recurrent disabled' } },
      }),
    ).toBe(true);
    expect(
      isAntilopayFeatureDisabledError({ response: { status: 403, data: { detail: 'Other' } } }),
    ).toBe(false);
    expect(isAntilopayFeatureDisabledError({ response: { status: 500, data: {} } })).toBe(false);
    expect(isAntilopayFeatureDisabledError(null)).toBe(false);
  });
});

describe('antilopayUiState', () => {
  it('offers a new provider schedule when no live binding exists', () => {
    expect(antilopayUiState({ status: 'ACTIVE' }, true)).toBe('hidden');
    expect(antilopayUiState({ status: 'PENDING' }, false)).toBe('pending');
    expect(antilopayUiState({ status: 'ACTIVE' }, false)).toBe('active');
    expect(antilopayUiState({ status: 'PAST_DUE' }, false)).toBe('past_due');
    expect(antilopayUiState({ status: 'none' }, false)).toBe('off');
    expect(antilopayUiState({ status: 'CANCELLED' }, false)).toBe('off');
    expect(antilopayUiState({ status: 'FAILED' }, false)).toBe('off');
    expect(antilopayUiState({ status: 'NEW_STATE' }, false)).toBe('off');
    expect(antilopayUiState(undefined, false)).toBe('off');
  });
});

describe('antilopayPeriodOptions', () => {
  const options = {
    sales_mode: 'tariffs',
    tariffs: [
      {
        id: 7,
        is_daily: false,
        is_available: true,
        periods: [
          { days: 30, price_kopeks: 30000 },
          { days: 90, price_kopeks: 90000 },
          { days: 180, price_kopeks: 150000 },
        ],
      },
    ],
  } as PurchaseOptions;

  it('uses only paid provider-supported periods of the current tariff', () => {
    expect(antilopayPeriodOptions(options, { tariff_id: 7 } as Subscription)).toEqual([30, 90]);
    expect(antilopayPeriodOptions(options, { tariff_id: 999 } as Subscription)).toEqual([]);
  });
});

describe('Antilopay period labels', () => {
  it('labels canonical periods and leaves custom values to the day fallback', () => {
    expect(antilopayPeriodLabelKey(1)).toBe('subscription.antilopayRecurring.period.day');
    expect(antilopayPeriodLabelKey(90)).toBe('subscription.antilopayRecurring.period.quarter');
    expect(antilopayPeriodLabelKey(45)).toBeNull();
  });
});
