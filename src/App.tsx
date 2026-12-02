import { Navigate, Route, Routes } from 'react-router'

import { LandingPage } from '@/pages/Landing'
import { PrivacyPage, TermsPage } from '@/pages/Legal'

export function App() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="privacy-policy" element={<PrivacyPage />} />
      <Route path="terms-of-use" element={<TermsPage />} />
      {/* Short addresses, kept working. */}
      <Route path="privacy" element={<Navigate to="/privacy-policy" replace />} />
      <Route path="terms" element={<Navigate to="/terms-of-use" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
