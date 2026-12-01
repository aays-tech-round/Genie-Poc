// Idle sign-out. The time of the user's last click, key press or scroll is kept in localStorage,
// so every open tab shares one idle timer. Background API calls and polling never update it.
const LAST_ACTIVITY_KEY = "genie.lastActivity";

export const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // sign out after 1 hour without activity
export const IDLE_WARNING_MS = 55 * 60 * 1000; // warn 5 minutes before that

export const markActivity = () => localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));

// Milliseconds since the last recorded activity, or null if none is recorded.
export const getIdleTime = () => {
  const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  return last ? Date.now() - last : null;
};
