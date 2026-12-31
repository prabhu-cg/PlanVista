import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { NotificationProvider } from '@/shared/notifications/NotificationProvider';
import { listProjects } from '@/storage/project-repository';
import { routes } from './routes';

const open = (path: string) =>
  render(
    <NotificationProvider>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </NotificationProvider>,
  );

const wait = { timeout: 5000 };

describe('application', () => {
  it('validates the new project form, then creates and opens the project', async () => {
    const user = userEvent.setup();
    open('/app/new');
    await user.click(await screen.findByRole('button', { name: 'Create project' }, wait));
    expect(screen.getByLabelText('Project name')).toHaveAccessibleDescription(
      'Enter a project name.',
    );

    await user.type(screen.getByLabelText('Project name'), 'Cottage');
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(await screen.findByRole('heading', { name: 'Cottage' }, wait)).toBeInTheDocument();
    expect((await listProjects()).projects).toHaveLength(1);
  });

  it('explains when a project does not exist', async () => {
    open('/app/editor/nope');
    expect(
      await screen.findByText('This project isn’t saved in this browser.', {}, wait),
    ).toBeInTheDocument();
  });
});
