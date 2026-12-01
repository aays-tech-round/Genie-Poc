import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useMsal } from "@azure/msal-react";
import Modal from "@/components/ui/Modal";
import { dialogButton } from "@/components/ui/classes";
import { cn } from "@/lib/utils";
import { getIdleTime, IDLE_TIMEOUT_MS, IDLE_WARNING_MS, markActivity } from "./idleSession";

// Only these count as activity. scroll is caught in the capture phase because it does not bubble.
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];
const SAVE_EVERY_MS = 5000; // at most one localStorage write per 5s while the user is active

const formatCountdown = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// Signs the user out after IDLE_TIMEOUT_MS without activity in any tab, warning them first.
// Render it only for a signed-in user.
export default function IdleLogout() {
  const { instance } = useMsal();
  const [secondsLeft, setSecondsLeft] = useState(null); // set while the warning is shown
  const signingOut = useRef(false);
  const warning = secondsLeft !== null;

  const signOut = useEffectEvent(async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    try {
      await instance.logoutRedirect({ account: instance.getActiveAccount() ?? undefined });
    } catch (err) {
      // e.g. another sign-in window is open: still end the session in this browser.
      console.error("Idle sign-out failed, clearing the local session instead", err);
      await instance.clearCache();
      window.location.replace("/login");
    }
  });

  const check = useEffectEvent(() => {
    const idle = getIdleTime();
    if (idle === null) {
      markActivity();
      setSecondsLeft(null);
    } else if (idle >= IDLE_TIMEOUT_MS) {
      signOut();
    } else if (idle >= IDLE_WARNING_MS) {
      setSecondsLeft(Math.ceil((IDLE_TIMEOUT_MS - idle) / 1000));
    } else {
      setSecondsLeft(null);
    }
  });

  // While the warning is open only "Stay signed in" keeps the session, not stray clicks or keys.
  const onActivity = useEffectEvent((lastSave) => {
    if (warning || Date.now() - lastSave.current < SAVE_EVERY_MS) return;
    lastSave.current = Date.now();
    markActivity();
  });

  // Checks every second, and at once when the tab is shown again (timers slow down in hidden tabs).
  useEffect(() => {
    const run = () => check();
    run();
    const id = setInterval(run, 1000);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);

  useEffect(() => {
    const lastSave = { current: 0 };
    const listener = () => onActivity(lastSave);
    const options = { capture: true, passive: true };
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, listener, options));
    return () => ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, listener, options));
  }, []);

  if (!warning) return null;

  const staySignedIn = () => {
    markActivity();
    setSecondsLeft(null);
  };

  return (
    <Modal
      onClose={staySignedIn}
      label="Session about to expire"
      overlayClassName="items-center p-4 backdrop-blur-[2px]"
      className="w-[400px] p-6"
    >
      <h2 className="mb-2 text-[1.1rem] font-semibold">Are you still there?</h2>
      <p className="mb-6 text-[0.9rem] text-secondary">
        You&apos;ll be signed out in <span className="font-medium text-primary tabular-nums">{formatCountdown(secondsLeft)}</span>{" "}
        because of inactivity.
      </p>
      <div className="flex justify-end">
        <button type="button" className={cn(dialogButton, "bg-accent text-main hover:opacity-90")} onClick={staySignedIn}>
          Stay signed in
        </button>
      </div>
    </Modal>
  );
}
