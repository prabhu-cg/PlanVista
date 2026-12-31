import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { NotificationProvider } from '@/shared/notifications/NotificationProvider';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <NotificationProvider>
      <RouterProvider router={router} />
    </NotificationProvider>
  );
}
