import { beforeEach, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());

vi.mock('./client', () => ({
  default: { post },
}));

import { subscriptionApi } from './subscription';

beforeEach(() => {
  post.mockReset();
});

it('creates a provider-scheduled purchase with exact tariff and period', async () => {
  post.mockResolvedValue({
    data: {
      status: 'PENDING',
      redirect_url: 'https://pay.example/scheduled',
      subscription_id: 42,
      charge_days: 90,
      amount_kopeks: 90000,
    },
  });

  const result = await subscriptionApi.purchaseWithAntilopayRecurring(7, 90);

  expect(post).toHaveBeenCalledWith(
    '/cabinet/subscription/antilopay-recurrent/purchase',
    {},
    { params: { tariff_id: 7, charge_days: 90 } },
  );
  expect(result).toEqual({
    status: 'PENDING',
    redirect_url: 'https://pay.example/scheduled',
    subscription_id: 42,
    charge_days: 90,
    amount_kopeks: 90000,
  });
});

it('starts a provider schedule for an existing subscription and selected period', async () => {
  post.mockResolvedValue({
    data: { status: 'PENDING', redirect_url: 'https://pay.example/existing' },
  });

  await subscriptionApi.enableAntilopayRecurring(42, 90);

  expect(post).toHaveBeenCalledWith(
    '/cabinet/subscription/antilopay-recurrent/enable',
    { charge_days: 90 },
    { params: { subscription_id: 42 } },
  );
});

it('passes the complete classic selection to the server', async () => {
  post.mockResolvedValue({
    data: {
      status: 'PENDING',
      redirect_url: 'https://pay.example/classic',
      subscription_id: 42,
      charge_days: 30,
      amount_kopeks: 76303,
    },
  });
  const selection = {
    period_id: 'days:30',
    period_days: 30,
    traffic_value: 0,
    servers: ['s1'],
    devices: 5,
  };

  await subscriptionApi.purchaseClassicWithAntilopayRecurring(selection);

  expect(post).toHaveBeenCalledWith('/cabinet/subscription/antilopay-recurrent/purchase-classic', {
    selection,
  });
});
