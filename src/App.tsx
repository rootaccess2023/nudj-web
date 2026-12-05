import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'

import { RequireAuth, useAuth } from '@/auth/auth'
import { ToastHost } from '@/components/Toast'
import { LandingPage } from '@/pages/Landing'
import { PrivacyPage, TermsPage } from '@/pages/Legal'
import { SupportPage } from '@/pages/Support'

// Only the landing and legal pages load up front; the rest is fetched when it's opened.
const SignedInApp = lazy(() => import('@/SignedInApp'))
const LoginPage = lazy(() => import('@/pages/Login').then((m) => ({ default: m.LoginPage })))
const SignupPage = lazy(() => import('@/pages/Signup').then((m) => ({ default: m.SignupPage })))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPassword').then((m) => ({ default: m.ForgotPasswordPage })))
const AccountDeletedPage = lazy(() => import('@/features/account/AccountDeletedPage').then((m) => ({ default: m.AccountDeletedPage })))
const ResetPasswordPage = lazy(() => import('@/features/account/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })))

export function App() {
  const { token } = useAuth()

  return (
    <>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/password/reset" element={<ResetPasswordPage />} />
          <Route path="/account-deleted" element={<AccountDeletedPage />} />
          {/* Open signed in or out. */}
          <Route path="/privacy-policy" element={<PrivacyPage />} />
          <Route path="/terms-of-use" element={<TermsPage />} />
          <Route path="/support" element={<SupportPage />} />
          {/* Short addresses, kept working. */}
          <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
          <Route path="/terms" element={<Navigate to="/terms-of-use" replace />} />
          {/* Signed out, / is the landing page; signed in, it's Today. */}
          {!token && <Route index element={<LandingPage />} />}
          <Route path="*" element={<RequireAuth><SignedInApp /></RequireAuth>} />
        </Routes>
      </Suspense>
      <ToastHost />
    </>
  )
}
