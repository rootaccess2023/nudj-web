import { Link } from 'react-router'

import { useTitle } from '@/components/useTitle'
import { APP_STORE_URL } from '@/site'

/** Temporary: a section that's in the app but not on the web yet. */
export function ComingSoonPage() {
  useTitle('Coming soon')
  return (
    <div className="page">
      <h1 className="page-title">Coming to the web soon</h1>
      <p className="page-sub">This part of Nudj is in the app for now. Everything you track there shows up here as it arrives.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/" className="btn btn-primary">Go to Today</Link>
        <a href={APP_STORE_URL} className="btn btn-secondary">Open the app</a>
      </div>
    </div>
  )
}
