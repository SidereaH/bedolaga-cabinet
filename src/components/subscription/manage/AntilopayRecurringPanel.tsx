import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { subscriptionApi } from '@/api/subscription';
import { useCurrency } from '@/hooks/useCurrency';
import { useTheme } from '@/hooks/useTheme';
import { usePlatform } from '@/platform';
import type { PurchaseOptions, Subscription } from '@/types';
import {
  antilopayPeriodLabelKey,
  antilopayUiState,
  isAntilopayFeatureDisabledError,
} from '@/utils/antilopayRecurring';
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
  const { openLink, platform } = usePlatform();
  const { formatAmount } = useCurrency();
  const { isDark } = useTheme();
  const g = getGlassColors(isDark);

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

  if (subscription.is_trial || uiState === 'hidden') {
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
          <div className="mt-0.5 text-[11px] text-dark-400">
            {t('subscription.antilopayRecurring.managedByAutopay')}
          </div>
        </div>

        {uiState === 'pending' && info?.redirect_url && (
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <button
              type="button"
              onClick={() => {
                if (info.redirect_url) openPaymentUrl(info.redirect_url, platform, openLink);
              }}
              className="w-full whitespace-nowrap rounded-xl bg-accent-500 px-5 py-2.5 text-sm font-medium text-on-accent transition-opacity sm:w-auto"
            >
              {t('subscription.antilopayRecurring.confirmInBank')}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default AntilopayRecurringPanel;
