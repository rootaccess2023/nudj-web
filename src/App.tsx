import { Navigate, Route, Routes } from 'react-router'

import { LandingPage } from '@/pages/Landing'
import { PrivacyPage, TermsPage } from '@/pages/Legal'

export function App() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="privacy" element={<PrivacyPage />} />
      <Route path="terms" element={<TermsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
