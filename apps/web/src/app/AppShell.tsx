import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { FileText, Home, Plane, Settings, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@resiva/ui';
import { DESKTOP_QUERY, useMediaQuery } from '../lib/useMediaQuery';
import { OverviewPage } from '../features/overview/OverviewPage';
import { ErrorBoundary } from './ErrorBoundary';

/**
 * 应用外壳（frontend-components 2 AppShell）：小于 1024 px 底部导航，达到或超过 1024 px 侧栏。
 * 首屏只加载外壳和总览，其余区域按路由懒加载（performance-design 3）。路由参数只用随机 id（security-design 2）。
 */
const FamilyPage = React.lazy(() =>
  import('../features/family/FamilyPage').then((module) => ({ default: module.FamilyPage })),
);
const PersonFormPage = React.lazy(() =>
  import('../features/family/PersonFormPage').then((module) => ({
    default: module.PersonFormPage,
  })),
);
const TripsPage = React.lazy(() =>
  import('../features/trips/TripsPage').then((module) => ({ default: module.TripsPage })),
);
const ReportsPlaceholder = React.lazy(() =>
  import('../features/reports/ReportsPlaceholder').then((module) => ({
    default: module.ReportsPlaceholder,
  })),
);
const SettingsPage = React.lazy(() =>
  import('../features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

interface NavItem {
  readonly to: string;
  readonly key: 'overview' | 'family' | 'trips' | 'reports' | 'settings';
  readonly icon: LucideIcon;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { to: '/', key: 'overview', icon: Home },
  { to: '/family', key: 'family', icon: Users },
  { to: '/trips', key: 'trips', icon: Plane },
  { to: '/reports', key: 'reports', icon: FileText },
  { to: '/settings', key: 'settings', icon: Settings },
];

export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-md bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      data-testid="skip-link"
    >
      {t('app.skipLink')}
    </a>
  );
}

function NavBar({ isDesktop }: { isDesktop: boolean }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('nav.label')}
      data-testid={isDesktop ? 'nav-sidebar' : 'nav-bottom'}
      className={cn(
        'border-border bg-card',
        isDesktop
          ? 'sticky top-0 h-screen w-56 shrink-0 border-r p-3'
          : 'fixed inset-x-0 bottom-0 z-30 border-t',
      )}
    >
      {isDesktop ? <p className="mb-4 px-3 text-xl font-bold">{t('app.name')}</p> : null}
      <ul className={cn(isDesktop ? 'grid gap-1' : 'grid grid-cols-5')}>
        {NAV_ITEMS.map(({ to, key, icon: Icon }) => (
          <li key={key}>
            <NavLink
              to={to}
              end={to === '/'}
              data-testid={`nav-${key}-link`}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center rounded-md text-sm hover:bg-secondary',
                  isDesktop ? 'gap-3 px-3' : 'flex-col justify-center gap-0.5 py-1 text-xs',
                  isActive && 'bg-secondary font-semibold text-primary',
                )
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {t(`nav.${key}`)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function RouteLoading() {
  const { t } = useTranslation();
  return <p role="status">{t('app.loading')}</p>;
}

export function AppShell() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const location = useLocation();
  return (
    <div className="min-h-screen lg:flex">
      <SkipLink />
      {isDesktop ? <NavBar isDesktop /> : null}
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 p-4 pb-24 focus:outline-none lg:p-8"
      >
        {/* 换路由时重置错误边界，一个区域出错不影响其他区域。 */}
        <ErrorBoundary key={location.pathname}>
          <React.Suspense fallback={<RouteLoading />}>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/family" element={<FamilyPage />} />
              <Route path="/family/new" element={<PersonFormPage />} />
              <Route path="/family/:personId" element={<PersonFormPage />} />
              <Route path="/trips" element={<TripsPage />} />
              <Route path="/reports" element={<ReportsPlaceholder />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </React.Suspense>
        </ErrorBoundary>
      </main>
      {isDesktop ? null : <NavBar isDesktop={false} />}
    </div>
  );
}
