import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Logo } from './Logo';

describe('Logo', () => {
  it('offers a named symbol and application icon', () => {
    render(
      <>
        <Logo variant="symbol" />
        <Logo variant="icon" />
      </>,
    );
    expect(screen.getAllByRole('img', { name: 'PlanVista' })).toHaveLength(2);
  });

  it('draws the horizontal logo for light, dark and single-colour use', () => {
    for (const tone of ['light', 'dark', 'mono'] as const) {
      const { container, unmount } = render(<Logo tone={tone} />);
      expect(container).toHaveTextContent('PlanVista');
      expect(container.querySelectorAll('path')).toHaveLength(6);
      unmount();
    }
  });
});
