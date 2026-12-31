import { scrollKey } from '@/shared/hooks/scrollKey';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { Logo } from '@/design-system/Logo';
import { ThemeToggle } from '@/design-system/ThemeToggle';

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-sm">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">
        Skip to content
      </a>
      <header className="flex flex-wrap items-center gap-4 border-b border-hairline bg-desk px-4 py-2">
        <Link to="/" aria-label="PlanVista home">
          <Logo />
        </Link>
        <nav aria-label="Application">
          <NavLink
            to="/app"
            end
            className="inline-block p-2 underline-offset-8 aria-[current=page]:font-semibold aria-[current=page]:underline"
          >
            Projects
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link to="/app/new" className={buttonClass()}>
            New project
          </Link>
        </div>
      </header>
      <main id="main" className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <ScrollRestoration getKey={scrollKey} />
    </div>
  );
}
