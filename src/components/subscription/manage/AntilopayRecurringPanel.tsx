import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { subscriptionApi } from '@/api/subscription';
import { useToast } from '@/components/Toast';
import { useCurrency } from '@/hooks/useCurrency';
import { useTheme } from '@/hooks/useTheme';
import { usePlatform } from '@/platform';
import { useDestructiveConfirm } from '@/platform/hooks/useNativeDialog';
import type { PurchaseOptions, Subscription } from '@/types';
import {
  antilopayErrorKey,
  antilopayPeriodLabelKey,
  antilopayPeriodOptions,
  antilopayUiState,
  isAntilopayFeatureDisabledError,
} from '@/utils/antilopayRecurring';
import { getApiErrorMessage } from '@/utils/api-error';
import { getGlassColors } from '@/utils/glassTheme';
import { openPaymentUrl } from '@/utils/openPaymentUrl';
import { isRecurringFeatureOff } from '@/utils/recurringFeature';
import { uiLocale } from '@/utils/uiLocale';

export function AntilopayRecurringPanel({
  subscription,
  subscriptionId,
  purchaseOptions,
  featureFlagsSettled,
}: {
  subscription: Subscription;
  subscriptionId: number | undefined;
  purchaseOptions: PurchaseOptions | undefined;
  featureFlagsSettled: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { openLink, platform } = usePlatform();
  const destructiveConfirm = useDestructiveConfirm();
  const { showToast } = useToast();
  const { formatAmount } = useCurrency();
  const { isDark } = useTheme();
  const g = getGlassColors(isDark);
  const [chosenDays, setChosenDays] = useState<number>();

  const featureOff = isRecurringFeatureOff(purchaseOptions, 'antilopay_recurrent_enabled');
  const query = useQuery({
    queryKey: ['antilopay-recurring', subscriptionId],
    queryFn: () => subscriptionApi.getAntilopayRecurring(subscriptionId),
    enabled: !subscription.is_trial && featureFlagsSettled && !featureOff,
    retry: false,
    refetchInterval: (current) => (current.state.data?.status === 'PENDING' ? 8000 : false),
  });
  const info = query.data;
  const featureDisabled = featureOff || isAntilopayFeatureDisabledError(query.error);
  const uiState =
    info !== undefined || featureDisabled ? antilopayUiState(info, featureDisabled) : 'hidden';
  const periods = antilopayPeriodOptions(purchaseOptions, subscription);
  const periodDays =
    chosenDays !== undefined && periods.includes(chosenDays) ? chosenDays : periods[0];
  const canConnect = subscription.tariff_id != null && !subscription.requires_tariff_selection;

  const localizedError = (error: unknown, fallback: string) => {
    const key = antilopayErrorKey(error);
    return key ? t(key) : getApiErrorMessage(error, fallback);
  };

  const enable = useMutation({
    mutationFn: () => subscriptionApi.enableAntilopayRecurring(subscriptionId, periodDays),
    onSuccess: (data) => {
      if (data.redirect_url) openPaymentUrl(data.redirect_url, platform, openLink);
      queryClient.invalidateQueries({ queryKey: ['antilopay-recurring', subscriptionId] });
      queryClient.invalidateQueries({ queryKey: ['subscription', subscriptionId] });
      queryClient.invalidateQueries({ queryKey: ['subscriptions-list'] });
    },
    onError: (error: unknown) => {
      showToast({
        type: 'error',
        title: localizedError(error, t('subscription.antilopayRecurring.enableError')),
        message: '',
        duration: 3000,
      });
    },
  });

  const cancel = useMutation({
    mutationFn: () => subscriptionApi.cancelAntilopayRecurring(subscriptionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['antilopay-recurring', subscriptionId] });
      queryClient.invalidateQueries({ queryKey: ['subscription', subscriptionId] });
      queryClient.invalidateQueries({ queryKey: ['subscriptions-list'] });
      showToast({
        type: 'success',
        title: t('subscription.antilopayRecurring.cancelled'),
        message: '',
        duration: 3000,
      });
    },
    onError: (error: unknown) => {
      showToast({
        type: 'error',
        title: localizedError(error, t('subscription.antilopayRecurring.cancelError')),
        message: '',
        duration: 3000,
      });
    },
  });

  const handleCancel = async () => {
    const confirmed = await destructiveConfirm(
      t('subscription.antilopayRecurring.confirmCancel'),
      t('subscription.antilopayRecurring.cancel'),
    );
    if (confirmed) cancel.mutate();
  };

  if (subscription.is_trial || uiState === 'hidden' || (uiState === 'off' && !canConnect)) {
    return null;
  }

  return (
    <section
      className="mt-3 rounded-[14px] p-3.5"
      style={{ background: g.innerBg, border: `1px solid ${g.innerBorder}` }}
      aria-label={t('subscription.antilopayRecurring.title')}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-dark-50">
            {t('subscription.antilopayRecurring.title')}
          </div>
          {uiState === 'off' && (
            <div className="mt-0.5 text-[11px] text-dark-400">
              {t('subscription.antilopayRecurring.autopayHint')}
            </div>
          )}
          {uiState === 'pending' && (
            <div className="mt-0.5 text-[11px] text-dark-400">
              {t('subscription.antilopayRecurring.statusPending')}
            </div>
          )}
          {uiState === 'active' && info && (
            <>
              <div className="mt-0.5 text-[11px] text-dark-400">
                {(() => {
                  const periodKey = antilopayPeriodLabelKey(info.charge_days);
                  const amount = formatAmount((info.amount_kopeks ?? 0) / 100);
                  return periodKey
                    ? t('subscription.antilopayRecurring.amountPerPeriod', {
                        amount,
                        period: t(periodKey),
                      })
                    : t('subscription.antilopayRecurring.amountPerDays', {
                        amount,
                        days: info.charge_days ?? 0,
                      });
                })()}
              </div>
              {info.next_charge_at && (
                <div className="mt-0.5 text-[11px] text-dark-400">
                  {t('subscription.antilopayRecurring.nextCharge', {
                    date: new Date(info.next_charge_at).toLocaleDateString(uiLocale(), {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    }),
                  })}
                </div>
              )}
            </>
          )}
          {uiState === 'past_due' && (
            <div className="mt-0.5 text-[11px] font-medium text-warning-400">
              {t('subscription.antilopayRecurring.statusPastDue')}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          {uiState === 'off' && (
            <button
              type="button"
              onClick={() => enable.mutate()}
              disabled={enable.isPending}
              className="w-full whitespace-nowrap rounded-xl bg-accent-500 px-5 py-2.5 text-sm font-medium text-on-accent transition-opacity disabled:opacity-50 sm:w-auto"
            >
              {enable.isPending ? (
                <span className="mx-auto block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                t('subscription.antilopayRecurring.connect')
              )}
            </button>
          )}

          {uiState === 'pending' && (
            <>
              {info?.redirect_url && (
                <button
                  type="button"
                  onClick={() => {
                    if (info.redirect_url) openPaymentUrl(info.redirect_url, platform, openLink);
                  }}
                  className="w-full whitespace-nowrap rounded-xl bg-accent-500 px-5 py-2.5 text-sm font-medium text-on-accent transition-opacity sm:w-auto"
                >
                  {t('subscription.antilopayRecurring.confirmInBank')}
                </button>
              )}
              <button
                type="button"
                onClick={handleCancel}
                disabled={cancel.isPending}
                className="text-[11px] font-medium transition-colors disabled:opacity-50 sm:text-right"
                style={{ color: 'rgb(var(--color-critical-500))' }}
              >
                {t('subscription.antilopayRecurring.cancel')}
              </button>
            </>
          )}

          {(uiState === 'active' || uiState === 'past_due') && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={cancel.isPending}
              className="w-full whitespace-nowrap rounded-xl border border-error-500/30 bg-error-500/10 px-5 py-2.5 text-sm font-medium text-error-400 transition-colors hover:bg-error-500/20 disabled:opacity-50 sm:w-auto"
            >
              {t('subscription.antilopayRecurring.cancel')}
            </button>
          )}
        </div>
      </div>

      {uiState === 'off' && periods.length > 1 && (
        <fieldset className="mt-3 min-w-0">
          <legend className="mb-2 text-[11px] text-dark-400">
            {t('subscription.antilopayRecurring.periodLabel')}
          </legend>
          <div className="flex flex-wrap gap-2">
            {periods.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={periodDays === days}
                onClick={() => setChosenDays(days)}
                className={
                  periodDays === days
                    ? 'rounded-lg bg-accent-500 px-3 py-1.5 text-xs font-medium text-on-accent'
                    : 'rounded-lg border border-dark-600 px-3 py-1.5 text-xs text-dark-300'
                }
              >
                {t('subscription.days', { count: days })}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  );
}

export default AntilopayRecurringPanel;
