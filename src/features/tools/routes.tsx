import { Route } from 'react-router';

import { GhostedPage } from './GhostedPage';
import { InterviewsPage } from './InterviewsPage';
import { PrepPage } from './PrepPage';
import { SearchPage } from './SearchPage';
import { ShareJobsPage } from './ShareJobsPage';
import { TidyReviewPage } from './TidyReviewPage';
import { TidyUpPage } from './TidyUpPage';
import { ToolsLayout } from './ui';
import { WeeklyGoalPage } from './WeeklyGoalPage';

/** Tools routes, placed inside the signed-in Shell. Called as a function in App's <Routes>. */
export function toolsRoutes() {
  return (
    <Route element={<ToolsLayout />}>
      <Route path="tools/interviews" element={<InterviewsPage />} />
      <Route path="tools/ghosted" element={<GhostedPage />} />
      <Route path="tools/search" element={<SearchPage />} />
      <Route path="tools/weekly-goal" element={<WeeklyGoalPage />} />
      {/* A past week, over Weekly goal (the app's sheet). */}
      <Route path="tools/week" element={<WeeklyGoalPage />} />
      <Route path="tools/share-jobs" element={<ShareJobsPage />} />
      <Route path="tools/tidy-up" element={<TidyUpPage />} />
      <Route path="tools/tidy-up/review" element={<TidyReviewPage />} />
      <Route path="interviews/:slug/prep" element={<PrepPage />} />
    </Route>
  );
}
