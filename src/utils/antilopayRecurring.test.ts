import { describe, expect, it } from 'vitest';

import type { PurchaseOptions, Subscription } from '../types';
import {
  antilopayErrorKey,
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

describe('antilopayErrorKey', () => {
  it('maps known backend errors to translation keys', () => {
    expect(
      antilopayErrorKey({
        response: {
          data: { detail: 'Выбранный период автопродления недоступен для этого тарифа' },
        },
      }),
    ).toBe('subscription.antilopayRecurring.errors.invalidPeriod');
    expect(
      antilopayErrorKey({
        response: { data: { detail: 'Сумма автопродления меньше минимальной для Antilopay' } },
      }),
    ).toBe('subscription.antilopayRecurring.errors.amountTooLow');
    expect(
      antilopayErrorKey({
        response: { data: { detail: 'Сумма автопродления больше максимальной для Antilopay' } },
      }),
    ).toBe('subscription.antilopayRecurring.errors.amountTooHigh');
    expect(antilopayErrorKey({ response: { data: { detail: 'Other' } } })).toBeNull();
    expect(antilopayErrorKey(null)).toBeNull();
  });
});

describe('antilopayUiState', () => {
  it('maps provider states and hides a disabled feature', () => {
    expect(antilopayUiState({ status: 'ACTIVE' }, true)).toBe('hidden');
    expect(antilopayUiState({ status: 'PENDING' }, false)).toBe('pending');
    expect(antilopayUiState({ status: 'ACTIVE' }, false)).toBe('active');
    expect(antilopayUiState({ status: 'PAST_DUE' }, false)).toBe('past_due');
    expect(antilopayUiState({ status: 'none' }, false)).toBe('off');
    expect(antilopayUiState({ status: 'NEW_STATE' }, false)).toBe('off');
  });
});

describe('Antilopay periods', () => {
  it('labels canonical periods and leaves custom values to the day fallback', () => {
    expect(antilopayPeriodLabelKey(1)).toBe('subscription.antilopayRecurring.period.day');
    expect(antilopayPeriodLabelKey(90)).toBe('subscription.antilopayRecurring.period.quarter');
    expect(antilopayPeriodLabelKey(45)).toBeNull();
  });

  it('uses only priced periods of the current available tariff', () => {
    const options = {
      sales_mode: 'tariffs',
      tariffs: [
        {
          id: 7,
          is_available: true,
          periods: [
            { days: 30, price_kopeks: 30000 },
            { days: 60, price_kopeks: 0 },
            { days: 90, price_kopeks: 90000 },
          ],
        },
      ],
    } as PurchaseOptions;

    expect(antilopayPeriodOptions(options, { tariff_id: 7 } as Subscription)).toEqual([30, 90]);
    expect(antilopayPeriodOptions(options, { tariff_id: 8 } as Subscription)).toEqual([]);
  });

  it('does not offer a selector for daily or unavailable tariffs', () => {
    const base = {
      sales_mode: 'tariffs',
      tariffs: [
        {
          id: 7,
          is_available: true,
          is_daily: true,
          periods: [{ days: 1, price_kopeks: 1000 }],
        },
      ],
    } as PurchaseOptions;

    expect(antilopayPeriodOptions(base, { tariff_id: 7 } as Subscription)).toEqual([]);
    const unavailable = {
      sales_mode: 'tariffs',
      tariffs: [
        {
          id: 7,
          is_available: false,
          is_daily: false,
          periods: [{ days: 30, price_kopeks: 30000 }],
        },
      ],
    } as PurchaseOptions;
    expect(antilopayPeriodOptions(unavailable, { tariff_id: 7 } as Subscription)).toEqual([]);
  });
});
