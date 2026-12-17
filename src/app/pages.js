// Загрузчики страниц кабинета. Их использует router (lazy) и ProfileLayout,
// который скачивает код соседних разделов заранее, пока браузер свободен.

export const loadUserDashboard = () => import("@/pages/profile/UserDashboard");
export const loadAccountPage = () => import("@/pages/profile/AccountPage");
export const loadPracticeSelection = () => import("@/pages/profile/Test");
export const loadLider = () => import("@/pages/profile/Lider");
export const loadPracticeHistory = () => import("@/pages/profile/PracticeHistoryPage");
export const loadJoinTest = () => import("@/pages/auth/register/Regist");

let prefetched = false;

export function prefetchPortalPages() {
  if (prefetched || navigator.connection?.saveData) return;
  prefetched = true;
  const whenIdle = window.requestIdleCallback || ((callback) => setTimeout(callback, 1200));
  whenIdle(() => {
    [loadUserDashboard, loadPracticeSelection, loadPracticeHistory, loadAccountPage, loadLider, loadJoinTest]
      .forEach((load) => load().catch(() => { /* Загрузится при переходе. */ }));
  });
}
