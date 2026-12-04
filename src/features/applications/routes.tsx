import type { ReactNode } from 'react';
import { Route } from 'react-router';

import { ApplicationsPage } from '@/pages/Applications';
import { ArchivePage, ClosedPage } from './ClosedPages';
import { EditDialog } from './EditDialog';
import { EventDialog } from './EventDialog';
import { JobPostPage } from './JobPostPage';
import { PersonDialog } from './PersonDialog';
import { ReminderDialog } from './ReminderDialog';
import { StatusDialog } from './StatusDialog';
import { UpdateDialog } from './UpdateDialog';

/** A short form: a dialog over the list and the application it's about (the app's sheets). */
const over = (dialog: ReactNode) => (
  <>
    <ApplicationsPage />
    {dialog}
  </>
);

/** Applications routes, placed inside the signed-in Shell. Called as a function in App's <Routes>. */
export function applicationsRoutes() {
  return (
    <>
      {/* Closed, Archive and a job post open in the pane beside the list, like an application. */}
      <Route path="applications/archive" element={<ApplicationsPage pane={<ArchivePage />} />} />
      <Route path="applications/closed" element={<ApplicationsPage pane={<ClosedPage />} />} />
      <Route path="applications/:slug/edit" element={over(<EditDialog />)} />
      <Route path="applications/:slug/status" element={over(<StatusDialog />)} />
      <Route path="applications/:slug/update" element={over(<UpdateDialog />)} />
      <Route path="applications/:slug/events/:event" element={over(<EventDialog />)} />
      <Route path="applications/:slug/reminder" element={over(<ReminderDialog />)} />
      <Route path="applications/:slug/person" element={over(<PersonDialog />)} />
      <Route path="applications/:slug/job-post" element={<ApplicationsPage pane={<JobPostPage />} />} />
    </>
  );
}
