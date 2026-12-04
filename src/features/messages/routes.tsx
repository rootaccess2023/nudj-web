import { Navigate, Route, useLocation } from 'react-router';

import { DraftPage } from './DraftPage';
import { NewMessagePage } from './NewMessage';
import { WritePage } from './WritePage';

/** The app's Follow-ups tool is the web's Messages page: its link keeps working (with ?item=). */
function FollowUpsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/messages${search}`} replace />;
}

/** Messages routes, placed inside the signed-in Shell. Called as a function in App's <Routes>. */
export function messagesRoutes() {
  return (
    <>
      <Route path="messages/new" element={<NewMessagePage />} />
      <Route path="applications/:slug/write" element={<WritePage />} />
      <Route path="applications/:slug/draft" element={<DraftPage />} />
      <Route path="tools/follow-ups" element={<FollowUpsRedirect />} />
    </>
  );
}
