import { scrollKey } from '@/shared/hooks/scrollKey';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { Logo } from '@/design-system/Logo';
import { ThemeToggle } from '@/design-system/ThemeToggle';

const nav = [
  { to: '/#product', label: 'Product' },
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
];

const footer = [
  { heading: 'Product', links: [...nav, { to: '/#use-cases', label: 'Who it’s for' }] },
  {
    heading: 'Support',
    links: [
      { to: '/support', label: 'Help and feedback' },
      { to: '/about', label: 'About' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { to: '/privacy', label: 'Privacy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
];

const pill =
  'block rounded-full px-3.5 py-2 text-sm font-medium text-ink-muted hover:bg-sand hover:text-ink-strong';

function NavItem({ to, label }: { to: string; label: string }) {
  // A link to a section of a page is never the "current page".
  if (to.includes('#')) {
    return (
      <Link to={to} className={pill}>
        {label}
      </Link>
    );
  }
  return (
    <NavLink
      to={to}
      className={`${pill} aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary-text`}
    >
      {label}
    </NavLink>
  );
}

export function MarketingLayout() {
  const location = useLocation();
  const [openAt, setOpenAt] = useState<string | null>(null);
  // The menu belongs to the page it was opened on, so navigating closes it.
  const open = openAt === location.key;

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setOpenAt(null);
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-hairline bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="PlanVista home" className="mr-4">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex gap-1">
              {nav.map((item) => (
                <li key={item.to}>
                  <NavItem {...item} />
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <span className="hidden lg:block">
              <Link to="/sign-in" className={buttonClass('ghost')}>
                Sign in
              </Link>
            </span>
            <span className="hidden sm:block">
              <Link to="/app/new" className={buttonClass()}>
                Start designing
              </Link>
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpenAt(open ? null : location.key)}
              className={`lg:hidden ${buttonClass('outline')}`}
            >
              Menu
            </button>
          </div>
        </div>
        {open && (
          <nav
            id="mobile-menu"
            aria-label="Menu"
            className="border-t border-hairline bg-background px-4 py-3 lg:hidden"
          >
            <ul className="space-y-1">
              {[...nav, { to: '/sign-in', label: 'Sign in' }].map((item) => (
                <li key={item.to}>
                  <NavItem {...item} />
                </li>
              ))}
            </ul>
            <Link to="/app/new" className={`mt-3 w-full ${buttonClass()}`}>
              Start designing
            </Link>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="bg-background">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="sm:col-span-3 lg:col-span-1">
            <Logo tagline />
          </div>
          {footer.map((group) => (
            <nav key={group.heading} aria-label={`Footer: ${group.heading}`}>
              <h2 className="!font-sans text-sm !font-semibold !tracking-normal">
                {group.heading}
              </h2>
              <ul className="mt-3 space-y-1">
                {group.links.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="inline-block py-1 text-sm text-ink-muted hover:text-primary-text hover:underline"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-hairline">
          <p className="mx-auto max-w-6xl px-6 py-5 text-center text-sm text-ink-muted">
            © {new Date().getFullYear()} PlanVista. All rights reserved.
          </p>
        </div>
      </footer>
      <ScrollRestoration getKey={scrollKey} />
    </div>
  );
}
