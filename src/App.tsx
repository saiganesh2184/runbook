import { lazy } from 'react';
import { createHashRouter, RouterProvider } from 'react-router';
import { Layout } from '@/components/Layout';
import { ToastProvider } from '@/state/toast';
import { TimerProvider } from '@/state/timer';
import Overview from '@/pages/Overview';
import Today from '@/pages/Today';
import { ErrorPage } from '@/pages/ErrorPage';

// The two daily pages ship in the main bundle; everything else loads on first visit.
const Roadmap = lazy(() => import('@/pages/Roadmap'));
const QuizLab = lazy(() => import('@/pages/QuizLab'));
const QuizRun = lazy(() => import('@/pages/QuizRun'));
const Revision = lazy(() => import('@/pages/Revision'));
const Notes = lazy(() => import('@/pages/Notes'));
const Analytics = lazy(() => import('@/pages/Analytics'));
const Settings = lazy(() => import('@/pages/Settings'));
const Planned = lazy(() => import('@/pages/Planned'));

// Hash routing works on static hosting (GitHub Pages) with no server rewrites.
const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Overview /> },
      { path: 'today', element: <Today /> },
      { path: 'roadmap', element: <Roadmap /> },
      { path: 'roadmap/:weekId', element: <Roadmap /> },
      { path: 'quiz', element: <QuizLab /> },
      { path: 'quiz/:attemptId', element: <QuizRun /> },
      { path: 'revision', element: <Revision /> },
      { path: 'notes', element: <Notes /> },
      { path: 'analytics', element: <Analytics /> },
      { path: 'settings', element: <Settings /> },
      { path: 'projects', element: <Planned /> },
      { path: 'arena', element: <Planned /> },
      { path: 'interview', element: <Planned /> },
      { path: '*', element: <ErrorPage notFound /> },
    ],
  },
]);

export default function App() {
  return (
    <ToastProvider>
      <TimerProvider>
        <RouterProvider router={router} />
      </TimerProvider>
    </ToastProvider>
  );
}
