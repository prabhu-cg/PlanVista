import { scrollKey } from '@/shared/hooks/scrollKey';
import { useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { Button } from '@/design-system/Button';
import { Logo } from '@/design-system/Logo';
import { ThemeToggle } from '@/design-system/ThemeToggle';
import { NewProjectDrawer } from './NewProject';
import type { AppActions } from './app-actions';

export function AppLayout() {
  // The editor is a fixed-height workspace; other screens scroll normally.
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  // The panel belongs to the page it was opened over, so leaving that page closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  // /app/new is how the website links straight to it.
  const linked = pathname === '/app/new';
  const creating = linked || openAt === key;
  const newProject = () => setOpenAt(key);
  const close = () => {
    setOpenAt(null);
    if (linked) void navigate('/app', { replace: true });
  };
  const workspace = pathname.startsWith('/app/editor/') || pathname === '/app/import';
  return (
    <div className={`flex flex-col bg-background text-sm ${workspace ? 'h-dvh' : 'min-h-screen'}`}>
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
          {/* The editor needs the height, so small screens drop this there. */}
          <span className={workspace ? 'hidden sm:block' : ''}>
            <Button onClick={newProject}>New project</Button>
          </span>
        </div>
      </header>
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        <Outlet context={{ newProject } satisfies AppActions} />
      </main>
      {creating && <NewProjectDrawer onClose={close} />}
      <ScrollRestoration getKey={scrollKey} />
    </div>
  );
}
