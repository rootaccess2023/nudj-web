import { Route, Routes, useLocation, type Location } from 'react-router'

import { Shell } from '@/components/Shell'
import { NotFoundPage } from '@/features/account/NotFoundPage'
import { OnboardingPage } from '@/features/account/OnboardingPage'
import { applicationsRoutes } from '@/features/applications/routes'
import { messagesRoutes } from '@/features/messages/routes'
import { toolsRoutes } from '@/features/tools/routes'
import { AddApplication } from '@/pages/AddApplication'
import { ApplicationsPage } from '@/pages/Applications'
import { ComingSoonPage } from '@/pages/ComingSoon'
import { MessagesPage } from '@/pages/Messages'
import { TodayPage } from '@/pages/Today'
import { ToolsPage } from '@/pages/Tools'

/** Sections of the app not on the web yet: their links land on a page that says so. */
const COMING_SOON = ['profile/*', 'upgrade']

/**
 * The signed-in app, loaded separately so the landing page doesn't download it.
 * A dialog route (Add application) opened with `state.background` keeps the page behind it rendered;
 * opened directly, it shows over Applications.
 */
export default function SignedInApp() {
  const location = useLocation()
  const background = (location.state as { background?: Location } | null)?.background
  const fallback = location.pathname === '/applications/new' ? ({ ...location, pathname: '/applications' } as Location) : undefined

  return (
    <>
      <Routes location={background ?? fallback ?? location}>
        <Route path="onboarding" element={<OnboardingPage />} />
        <Route element={<Shell />}>
          <Route index element={<TodayPage />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/:slug" element={<ApplicationsPage />} />
          {applicationsRoutes()}
          <Route path="messages" element={<MessagesPage />} />
          {messagesRoutes()}
          <Route path="tools" element={<ToolsPage />} />
          {toolsRoutes()}
          {COMING_SOON.map((path) => <Route key={path} path={path} element={<ComingSoonPage />} />)}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      {location.pathname === '/applications/new' && <AddApplication />}
    </>
  )
}
