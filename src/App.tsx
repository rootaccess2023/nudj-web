import { Navigate, Route, Routes } from 'react-router'

import { RequireAuth, useAuth } from '@/auth/auth'
import { Shell } from '@/components/Shell'
import { ToastHost } from '@/components/Toast'
import { NotFoundPage } from '@/features/account/NotFoundPage'
import { OnboardingPage } from '@/features/account/OnboardingPage'
import { ResetPasswordPage } from '@/features/account/ResetPasswordPage'
import { ComingSoonPage } from '@/pages/ComingSoon'
import { ForgotPasswordPage } from '@/pages/ForgotPassword'
import { LandingPage } from '@/pages/Landing'
import { PrivacyPage, TermsPage } from '@/pages/Legal'
import { LoginPage } from '@/pages/Login'
import { SignupPage } from '@/pages/Signup'
import { TodayPage } from '@/pages/Today'

/** Sections of the app not on the web yet: their links land on a page that says so. */
const COMING_SOON = ['applications/*', 'messages/*', 'tools/*', 'interviews/*', 'profile/*', 'upgrade']

export function App() {
  const { token } = useAuth()

  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/password/reset" element={<ResetPasswordPage />} />
        <Route path="/onboarding" element={<RequireAuth><OnboardingPage /></RequireAuth>} />
        {/* Open signed in or out. */}
        <Route path="/privacy-policy" element={<PrivacyPage />} />
        <Route path="/terms-of-use" element={<TermsPage />} />
        {/* Short addresses, kept working. */}
        <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
        <Route path="/terms" element={<Navigate to="/terms-of-use" replace />} />
        {/* Signed out, / is the landing page; signed in, it's Today. */}
        {!token && <Route index element={<LandingPage />} />}
        <Route element={<RequireAuth><Shell /></RequireAuth>}>
          <Route index element={<TodayPage />} />
          {COMING_SOON.map((path) => <Route key={path} path={path} element={<ComingSoonPage />} />)}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      <ToastHost />
    </>
  )
}
