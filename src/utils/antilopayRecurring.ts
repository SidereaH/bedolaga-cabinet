import type { AntilopayRecurringInfo, PurchaseOptions, Subscription } from '../types';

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

export function antilopayErrorKey(error: unknown): string | null {
  if (!isRecord(error) || !isRecord(error.response) || !isRecord(error.response.data)) return null;
  const detail = error.response.data.detail;
  if (typeof detail !== 'string') return null;
  const keys: Record<string, string> = {
    'Автопродление уже подключено через другой канал — сначала отключите его':
      'subscription.antilopayRecurring.errors.channelMismatch',
    'Чтобы изменить период, сначала отключите текущее автопродление Antilopay':
      'subscription.antilopayRecurring.errors.periodChange',
    'Для суточного тарифа доступен только ежедневный период':
      'subscription.antilopayRecurring.errors.dailyPeriod',
    'Выбранный период автопродления недоступен для этого тарифа':
      'subscription.antilopayRecurring.errors.invalidPeriod',
    'Сумма автопродления меньше минимальной для Antilopay':
      'subscription.antilopayRecurring.errors.amountTooLow',
    'Сумма автопродления больше максимальной для Antilopay':
      'subscription.antilopayRecurring.errors.amountTooHigh',
  };
  return keys[detail] ?? null;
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
        Number.isInteger(period.days) &&
        period.days > 0 &&
        (period.original_price_kopeks ?? period.price_kopeks) > 0,
    )
    .map((period) => period.days);
}
