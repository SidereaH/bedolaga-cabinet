import type { AntilopayRecurringInfo, PurchaseOptions, Subscription } from '../types';
import { supportsAntilopaySchedule } from './antilopaySchedule';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

export function isAntilopayFeatureDisabledError(error: unknown): boolean {
  if (!isRecord(error) || !isRecord(error.response) || error.response.status !== 403) return false;
  return (
    isRecord(error.response.data) && error.response.data.detail === 'Antilopay recurrent disabled'
  );
}

export type AntilopayUiState = 'hidden' | 'off' | 'pending' | 'active' | 'past_due';

export function antilopayUiState(
  info: AntilopayRecurringInfo | undefined,
  featureDisabled: boolean,
): AntilopayUiState {
  if (featureDisabled) return 'hidden';
  if (!info) return 'off';

  switch (info.status) {
    case 'PENDING':
      return 'pending';
    case 'ACTIVE':
      return 'active';
    case 'PAST_DUE':
      return 'past_due';
    default:
      return 'off';
  }
}

export function antilopayPeriodOptions(
  purchaseOptions: PurchaseOptions | undefined,
  subscription: Subscription,
): number[] {
  if (purchaseOptions?.sales_mode !== 'tariffs') return [];
  const tariff = purchaseOptions.tariffs.find((item) => item.id === subscription.tariff_id);
  if (!tariff || tariff.is_daily || tariff.is_available === false) return [];
  return tariff.periods
    .filter(
      (period) =>
        supportsAntilopaySchedule(period.days) &&
        (period.original_price_kopeks ?? period.price_kopeks) > 0,
    )
    .map((period) => period.days);
}

export function antilopayPeriodLabelKey(chargeDays: number | undefined): string | null {
  switch (chargeDays) {
    case 1:
      return 'subscription.antilopayRecurring.period.day';
    case 7:
      return 'subscription.antilopayRecurring.period.week';
    case 30:
      return 'subscription.antilopayRecurring.period.month';
    case 90:
      return 'subscription.antilopayRecurring.period.quarter';
    case 180:
      return 'subscription.antilopayRecurring.period.halfYear';
    case 365:
      return 'subscription.antilopayRecurring.period.year';
    default:
      return null;
  }
}
