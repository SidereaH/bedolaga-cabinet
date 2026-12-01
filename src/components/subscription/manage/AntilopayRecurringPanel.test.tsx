// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { PurchaseOptions, Subscription } from '@/types';
import { openPaymentUrl } from '@/utils/openPaymentUrl';
import { AntilopayRecurringPanel } from './AntilopayRecurringPanel';

const api = vi.hoisted(() => ({
  getAntilopayRecurring: vi.fn(),
  enableAntilopayRecurring: vi.fn(),
  cancelAntilopayRecurring: vi.fn(),
}));
const confirm = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());

vi.mock('@/api/subscription', () => ({ subscriptionApi: api }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values?.count !== undefined ? `${key}:${values.count}` : key,
  }),
}));
vi.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({ formatAmount: (amount: number) => amount.toFixed(2) }),
}));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
vi.mock('@/platform', () => ({ usePlatform: () => ({ platform: 'browser', openLink: vi.fn() }) }));
vi.mock('@/platform/hooks/useNativeDialog', () => ({ useDestructiveConfirm: () => confirm }));
vi.mock('@/components/Toast', () => ({ useToast: () => ({ showToast }) }));
vi.mock('@/utils/openPaymentUrl', () => ({ openPaymentUrl: vi.fn() }));

const subscription = {
  id: 42,
  tariff_id: 7,
  is_trial: false,
  autopay_enabled: false,
} as Subscription;

const purchaseOptions = {
  sales_mode: 'tariffs',
  antilopay_recurrent_enabled: true,
  tariffs: [
    {
      id: 7,
      is_daily: false,
      is_available: true,
      periods: [
        { days: 30, price_kopeks: 30000 },
        { days: 90, price_kopeks: 90000 },
      ],
    },
  ],
} as PurchaseOptions;

function mount(options: PurchaseOptions = purchaseOptions, sub: Subscription = subscription) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AntilopayRecurringPanel
        subscription={sub}
        subscriptionId={42}
        purchaseOptions={options}
        featureFlagsSettled={true}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('does not query or render when the feature is disabled', () => {
  const { container } = mount({ ...purchaseOptions, antilopay_recurrent_enabled: false });

  expect(api.getAntilopayRecurring).not.toHaveBeenCalled();
  expect(container.firstChild).toBeNull();
});

it('connects the selected period and opens bank confirmation', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'none' });
  api.enableAntilopayRecurring.mockResolvedValue({
    status: 'PENDING',
    redirect_url: 'https://pay.example/bind',
  });
  mount();

  fireEvent.click(await screen.findByRole('button', { name: 'subscription.days:90' }));
  fireEvent.click(screen.getByRole('button', { name: 'subscription.antilopayRecurring.connect' }));

  await waitFor(() => expect(api.enableAntilopayRecurring).toHaveBeenCalledWith(42, 90));
  await waitFor(() =>
    expect(openPaymentUrl).toHaveBeenCalledWith(
      'https://pay.example/bind',
      'browser',
      expect.any(Function),
    ),
  );
});

it('reopens an existing pending confirmation instead of creating another binding', async () => {
  api.getAntilopayRecurring.mockResolvedValue({
    status: 'PENDING',
    redirect_url: 'https://pay.example/existing',
  });
  mount();

  fireEvent.click(
    await screen.findByRole('button', { name: 'subscription.antilopayRecurring.confirmInBank' }),
  );

  expect(openPaymentUrl).toHaveBeenCalledWith(
    'https://pay.example/existing',
    'browser',
    expect.any(Function),
  );
  expect(api.enableAntilopayRecurring).not.toHaveBeenCalled();
});

it('cancels an active binding after confirmation', async () => {
  api.getAntilopayRecurring.mockResolvedValue({
    status: 'ACTIVE',
    charge_days: 30,
    amount_kopeks: 30000,
  });
  api.cancelAntilopayRecurring.mockResolvedValue({ status: 'cancelled' });
  confirm.mockResolvedValue(true);
  mount();

  fireEvent.click(
    await screen.findByRole('button', { name: 'subscription.antilopayRecurring.cancel' }),
  );

  await waitFor(() => expect(api.cancelAntilopayRecurring).toHaveBeenCalledWith(42));
  expect(confirm).toHaveBeenCalled();
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'subscription.antilopayRecurring.cancelled' }),
  );
});

it('uses the backend daily default without a period selector', async () => {
  const dailyOptions = {
    ...purchaseOptions,
    tariffs: [
      {
        id: 7,
        is_daily: true,
        is_available: true,
        periods: [],
      },
    ],
  } as unknown as PurchaseOptions;
  api.getAntilopayRecurring.mockResolvedValue({ status: 'none' });
  api.enableAntilopayRecurring.mockResolvedValue({ status: 'PENDING', redirect_url: null });
  mount(dailyOptions, { ...subscription, is_daily: true });

  fireEvent.click(
    await screen.findByRole('button', { name: 'subscription.antilopayRecurring.connect' }),
  );

  await waitFor(() => expect(api.enableAntilopayRecurring).toHaveBeenCalledWith(42, undefined));
  expect(screen.queryByText('subscription.antilopayRecurring.periodLabel')).toBeNull();
});

it('does not offer a connection for a legacy subscription without a tariff', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'none' });
  const { container } = mount(purchaseOptions, { ...subscription, tariff_id: undefined });

  await waitFor(() => expect(api.getAntilopayRecurring).toHaveBeenCalled());
  expect(container.firstChild).toBeNull();
  expect(api.enableAntilopayRecurring).not.toHaveBeenCalled();
});
