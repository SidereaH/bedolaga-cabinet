// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { PurchaseOptions, Subscription } from '@/types';
import { openPaymentUrl } from '@/utils/openPaymentUrl';
import { AntilopayRecurringPanel } from './AntilopayRecurringPanel';
import { RecurringPanels } from './RecurringPanels';

const api = vi.hoisted(() => ({
  getAntilopayRecurring: vi.fn(),
  enableAntilopayRecurring: vi.fn(),
  getPurchaseOptions: vi.fn(),
}));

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
vi.mock('@/platform/hooks/useNativeDialog', () => ({ useDestructiveConfirm: () => vi.fn() }));
vi.mock('@/components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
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

function createClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function mount(options: PurchaseOptions = purchaseOptions, sub: Subscription = subscription) {
  return render(
    <QueryClientProvider client={createClient()}>
      <AntilopayRecurringPanel
        subscription={sub}
        subscriptionId={42}
        purchaseOptions={options}
        featureFlagsSettled={true}
      />
    </QueryClientProvider>,
  );
}

function mountMainPanel() {
  return render(
    <QueryClientProvider client={createClient()}>
      <RecurringPanels subscription={subscription} subscriptionId={42} />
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

it.each(['none', 'CANCELLED', 'FAILED'])(
  'offers a provider-scheduled payment when status is %s',
  async (status) => {
    api.getAntilopayRecurring.mockResolvedValue({ status });
    api.enableAntilopayRecurring.mockResolvedValue({
      status: 'PENDING',
      redirect_url: 'https://pay.example/new-schedule',
    });
    mount();

    const period90 = await screen.findByRole('button', { name: 'subscription.days:90' });
    fireEvent.click(period90);
    fireEvent.click(
      screen.getByRole('button', { name: 'subscription.antilopayRecurring.purchaseButton' }),
    );

    await waitFor(() => expect(api.enableAntilopayRecurring).toHaveBeenCalledWith(42, 90));
    expect(openPaymentUrl).toHaveBeenCalledWith(
      'https://pay.example/new-schedule',
      'browser',
      expect.any(Function),
    );
  },
);

it('reopens an existing pending confirmation without cancel or connect actions', async () => {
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
  expect(screen.getByText('subscription.antilopayRecurring.statusPending')).toBeTruthy();
  expect(screen.getByText('subscription.antilopayRecurring.managedByAutopay')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.cancel' }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.purchaseButton' }),
  ).toBeNull();
});

it('shows the active amount without a cancel action', async () => {
  api.getAntilopayRecurring.mockResolvedValue({
    status: 'ACTIVE',
    charge_days: 30,
    amount_kopeks: 30000,
  });
  mount();

  expect(await screen.findByText('subscription.antilopayRecurring.amountPerPeriod')).toBeTruthy();
  expect(screen.getByText('subscription.antilopayRecurring.managedByAutopay')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.cancel' }),
  ).toBeNull();
});

it('shows the past-due status without a cancel action', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'PAST_DUE' });
  mount();

  expect(await screen.findByText('subscription.antilopayRecurring.statusPastDue')).toBeTruthy();
  expect(screen.getByText('subscription.antilopayRecurring.managedByAutopay')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.cancel' }),
  ).toBeNull();
});

it('exposes no enable or cancel buttons for active Antilopay in the main recurring panel', async () => {
  api.getPurchaseOptions.mockResolvedValue({
    ...purchaseOptions,
    platega_recurrent_enabled: false,
    lava_recurrent_enabled: false,
    cashera_recurrent_enabled: false,
  });
  api.getAntilopayRecurring.mockResolvedValue({
    status: 'ACTIVE',
    charge_days: 30,
    amount_kopeks: 30000,
  });
  mountMainPanel();

  expect(await screen.findByText('subscription.antilopayRecurring.title')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.purchaseButton' }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'subscription.antilopayRecurring.cancel' }),
  ).toBeNull();
});
