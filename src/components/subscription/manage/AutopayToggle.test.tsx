// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Subscription } from '@/types';
import { AutopayToggle } from './AutopayToggle';

const api = vi.hoisted(() => ({
  getAntilopayRecurring: vi.fn(),
  getPurchaseOptions: vi.fn(),
  updateAutopay: vi.fn(),
}));

vi.mock('@/api/subscription', () => ({ subscriptionApi: api }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: string | Record<string, unknown>) => {
      if (typeof values === 'string') return values;
      return values?.count !== undefined ? `${key}:${values.count}` : key;
    },
  }),
}));

const dailySubscription = {
  id: 42,
  is_trial: false,
  is_daily: true,
  autopay_enabled: false,
  autopay_days_before: 3,
} as Subscription;

function mount(subscription: Subscription) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AutopayToggle
        subscription={subscription}
        subscriptionId={42}
        accentColor="green"
        offColor="gray"
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.getPurchaseOptions.mockResolvedValue({ antilopay_recurrent_enabled: true });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('shows a daily toggle with the daily subtitle for an active Antilopay binding', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'ACTIVE' });
  mount(dailySubscription);

  const toggle = await screen.findByRole('switch', { name: 'Auto-payment' });
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  expect(api.getAntilopayRecurring).toHaveBeenCalledWith(42);
  expect(screen.getByText('subscription.dailyAutoCharge')).toBeTruthy();
  expect(screen.queryByText('subscription.daysBeforeExpiry:3')).toBeNull();
});

it('keeps the daily toggle visible for a cancelled Antilopay binding', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'CANCELLED' });
  mount(dailySubscription);

  expect(await screen.findByRole('switch', { name: 'Auto-payment' })).toBeTruthy();
  expect(screen.getByText('subscription.dailyAutoCharge')).toBeTruthy();
});

it('hides a daily toggle without autopay when Antilopay status is none', async () => {
  api.getAntilopayRecurring.mockResolvedValue({ status: 'none' });
  const { container } = mount(dailySubscription);

  await waitFor(() => expect(api.getAntilopayRecurring).toHaveBeenCalledWith(42));
  expect(container.firstChild).toBeNull();
  expect(screen.queryByRole('switch')).toBeNull();
});

it('does not probe Antilopay for a daily subscription when the feature is disabled', async () => {
  api.getPurchaseOptions.mockResolvedValue({ antilopay_recurrent_enabled: false });
  const { container } = mount(dailySubscription);

  await waitFor(() => expect(api.getPurchaseOptions).toHaveBeenCalledWith(42));
  expect(api.getAntilopayRecurring).not.toHaveBeenCalled();
  expect(container.firstChild).toBeNull();
});

it('keeps ordinary subscription behavior without querying Antilopay', () => {
  mount({
    ...dailySubscription,
    is_daily: false,
  });

  expect(screen.getByRole('switch', { name: 'Auto-payment' })).toBeTruthy();
  expect(screen.getByText('subscription.daysBeforeExpiry:3')).toBeTruthy();
  expect(screen.queryByText('subscription.dailyAutoCharge')).toBeNull();
  expect(api.getAntilopayRecurring).not.toHaveBeenCalled();
  expect(api.getPurchaseOptions).not.toHaveBeenCalled();
});
