import { describe, expect, it } from 'vitest';

import {
  antilopayPeriodLabelKey,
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
  it('maps provider states and hides disabled, missing, and unknown states', () => {
    expect(antilopayUiState({ status: 'ACTIVE' }, true)).toBe('hidden');
    expect(antilopayUiState({ status: 'PENDING' }, false)).toBe('pending');
    expect(antilopayUiState({ status: 'ACTIVE' }, false)).toBe('active');
    expect(antilopayUiState({ status: 'PAST_DUE' }, false)).toBe('past_due');
    expect(antilopayUiState({ status: 'none' }, false)).toBe('hidden');
    expect(antilopayUiState({ status: 'NEW_STATE' }, false)).toBe('hidden');
    expect(antilopayUiState(undefined, false)).toBe('hidden');
  });
});

describe('Antilopay period labels', () => {
  it('labels canonical periods and leaves custom values to the day fallback', () => {
    expect(antilopayPeriodLabelKey(1)).toBe('subscription.antilopayRecurring.period.day');
    expect(antilopayPeriodLabelKey(90)).toBe('subscription.antilopayRecurring.period.quarter');
    expect(antilopayPeriodLabelKey(45)).toBeNull();
  });
});
