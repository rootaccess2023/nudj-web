import { Route } from 'react-router';

import { AccountDataPage } from './AccountDataPage';
import { DailyReminderPage } from './DailyReminderPage';
import { AddPasswordDialog, EmailDialog, OverProfile, PasswordDialog, PersonalDialog, WeeklyGoalDialog } from './ProfileDialogs';
import { UpgradePage } from './UpgradePage';

/** Account routes inside the signed-in Shell. Called as a function in App's <Routes>. */
export function accountRoutes() {
  return (
    <>
      <Route path="profile/account" element={<AccountDataPage />} />
      {/* The app's sheets: dialogs over Profile. */}
      <Route path="profile/personal" element={<OverProfile><PersonalDialog /></OverProfile>} />
      <Route path="profile/email" element={<OverProfile><EmailDialog /></OverProfile>} />
      <Route path="profile/password" element={<OverProfile><PasswordDialog /></OverProfile>} />
      <Route path="profile/add-password" element={<OverProfile><AddPasswordDialog /></OverProfile>} />
      <Route path="profile/weekly-goal" element={<OverProfile><WeeklyGoalDialog /></OverProfile>} />
      <Route path="profile/daily-reminder" element={<DailyReminderPage />} />
      <Route path="upgrade" element={<UpgradePage />} />
    </>
  );
}
