// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformProvider } from '@/platform/PlatformProvider';
import ruLocale from '@/locales/ru.json';

function resolveRu(key: string): string | undefined {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], ruLocale);
  return typeof value === 'string' ? value : undefined;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      (resolveRu(key) ?? key).replace(/{{(\w+)}}/g, (_match, name) =>
        String(options?.[name] ?? ''),
      ),
    i18n: { language: 'ru', changeLanguage: () => Promise.resolve() },
  }),
  Trans: ({ children }: { children?: unknown }) => children ?? null,
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

const exportCampaignStats = vi.fn();

vi.mock('../api/campaigns', () => ({
  campaignsApi: {
    getCampaigns: () => Promise.resolve({ campaigns: [], total: 0 }),
    getOverview: () =>
      Promise.resolve({
        total: 0,
        active: 0,
        inactive: 0,
        total_registrations: 0,
        total_balance_issued_kopeks: 0,
        total_balance_issued_rubles: 0,
        total_subscription_issued: 0,
        total_tariff_issued: 0,
      }),
    exportCampaignStats,
  },
}));

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

(globalThis as Record<string, unknown>).__APP_VERSION__ ??= '0.0.0-test';

beforeEach(() => {
  exportCampaignStats.mockResolvedValue(new Blob(['csv'], { type: 'text/csv' }));
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:campaign-export');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  exportCampaignStats.mockReset();
});

async function renderPage() {
  const Page = (await import('./AdminCampaigns')).default;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PlatformProvider>
        <MemoryRouter initialEntries={['/admin/campaigns']}>
          <Page />
        </MemoryRouter>
      </PlatformProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('Выгрузка статистики');
}

describe('сводная выгрузка рекламных меток', () => {
  it('передаёт выбранный период и префикс и скачивает CSV', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('С даты'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('По дату'), { target: { value: '2026-11-30' } });
    fireEvent.change(screen.getByLabelText('Префикс меток'), { target: { value: 'tgads01_' } });
    fireEvent.click(screen.getByRole('button', { name: 'Скачать CSV' }));

    await waitFor(() =>
      expect(exportCampaignStats).toHaveBeenCalledWith({
        date_from: '2026-11-01',
        date_to: '2026-11-30',
        prefix: 'tgads01_',
      }),
    );
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:campaign-export');
  });

  it('показывает ошибку вместо молчаливого отказа', async () => {
    exportCampaignStats.mockRejectedValue(new Error('network'));
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Скачать CSV' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Не удалось сформировать выгрузку',
    );
  });
});
