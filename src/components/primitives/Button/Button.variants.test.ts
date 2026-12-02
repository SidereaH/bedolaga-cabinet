import { describe, expect, it } from 'vitest';
import { buttonVariants } from './Button.variants';

describe('цвета кнопок', () => {
  it('success выделяет покупку и оплату зелёным с контрастным текстом', () => {
    const classes = buttonVariants({ variant: 'success' });

    expect(classes).toContain('bg-success-500');
    expect(classes).toContain('text-on-success');
    expect(classes).toContain('focus-visible:ring-success-500/50');
  });

  it('primary остаётся синим для обычных действий и навигации', () => {
    const classes = buttonVariants({ variant: 'primary' });

    expect(classes).toContain('bg-accent-500');
    expect(classes).not.toContain('bg-success-500');
  });
});
