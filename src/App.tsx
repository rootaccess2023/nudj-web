import { Navigate, Route, Routes } from 'react-router'

import { LandingPage } from '@/pages/Landing'

export function App() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
