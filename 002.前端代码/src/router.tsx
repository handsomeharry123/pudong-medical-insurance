import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ModulePlaceholder, platformModules } from './layouts/PlatformNavigation';
import InstitutionProfiles from './pages/analysis/InstitutionProfiles';
import InstitutionDetail from './pages/analysis/InstitutionDetail';
import CheckProfile from './pages/analysis/CheckProfile';
import CareImports, { NewImport } from './pages/care/CareImports';
import CareReview, { CareDetail } from './pages/care/CareReview';
import CareSupervision from './pages/care/supervision/CareSupervision';
import CareWarning from './pages/care/CareWarning';
import { CareTheme } from './pages/care/CareUI';
import BasicLayout from './layouts/BasicLayout';
import Portal, { PersonalCenter } from './pages/portal/Portal';
import Login from './pages/portal/Login';
import HomePage from './pages/home';
import Dashboard from './pages/home/Dashboard';
import AutoTaskForm from './pages/home/AutoTaskForm';
import AutoTaskTemplateList from './pages/home/AutoTaskTemplateList';

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <Login /> },
  { path: '/portal', element: <BasicLayout />, children: [{ index: true, element: <Portal /> }] },
  { path: '/profile', element: <BasicLayout />, children: [{ index: true, element: <PersonalCenter /> }] },
  {
    path: '/app', element: <BasicLayout />, children: [
      { index: true, element: <Navigate to="/app/home/overview" replace /> },
      { path: 'home', element: <Navigate to="/app/home/overview" replace /> },
      { path: 'modules/analysis', element: <Navigate to="/app/modules/analysis/institution-profiles" replace /> },
      { path: 'modules/analysis/institution-profiles', element: <InstitutionProfiles /> },
      { path: 'modules/analysis/institution-profiles/:code', element: <InstitutionDetail /> },
      { path: 'modules/analysis/institution-profiles/:code/checks/:batch', element: <CheckProfile /> },
      { path: 'modules/care', element: <Navigate to="/app/modules/care/review" replace /> },
      { path: 'modules/care/imports', element: <CareTheme><CareImports /></CareTheme> },
      { path: 'modules/care/imports/new', element: <CareTheme><NewImport /></CareTheme> },
      { path: 'modules/care/review', element: <CareTheme><CareReview /></CareTheme> },
      { path: 'modules/care/review/:id', element: <CareTheme><CareDetail /></CareTheme> },
      { path: 'modules/care/institutions/:code?/:worker?', element: <CareTheme><CareSupervision /></CareTheme> },
      { path: 'modules/care/warning', element: <CareTheme><CareWarning /></CareTheme> },
      ...platformModules.filter(module => !['analysis','care'].includes(module.key)).map(module => ({ path: `modules/${module.key}`, element: <ModulePlaceholder /> })),
      { path: 'home/dashboard', element: <Dashboard /> },
      ...['overview', 'connector', 'skill', 'skill/manage', 'auto-tasks'].map(path => ({
        path: `home/${path}`, element: <HomePage />,
      })),
      { path: 'home/auto-tasks/templates', element: <AutoTaskTemplateList /> },
      { path: 'home/auto-tasks/new', element: <AutoTaskForm /> },
      { path: '*', element: <Navigate to="/app/home/overview" replace /> },
    ],
  },
  { path: '*', element: <Navigate to="/login" replace /> },
]);
export default router;
