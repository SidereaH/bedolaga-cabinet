import { beforeEach, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn().mockResolvedValue({ data: {} }));
vi.mock('./client', () => ({ default: { post } }));
import { subscriptionApi } from './subscription';

beforeEach(() => post.mockClear());

it('forwards the Antilopay period in the body and subscription in the query', async () => {
  await subscriptionApi.enableAntilopayRecurring(10, 90);
  expect(post).toHaveBeenCalledWith(
    '/cabinet/subscription/antilopay-recurrent/enable',
    { charge_days: 90 },
    { params: { subscription_id: 10 } },
  );
});

it('keeps the Antilopay enable body empty when using the backend default', async () => {
  await subscriptionApi.enableAntilopayRecurring(10);
  expect(post).toHaveBeenCalledWith(
    '/cabinet/subscription/antilopay-recurrent/enable',
    {},
    { params: { subscription_id: 10 } },
  );
});
