import { createContext, useContext } from "react";

/**
 * Reloads the daily goal in the header. Pages that stay on one URL while the
 * learner reviews cards or answers questions call it after each saved step, so
 * the ring follows the progress. It reloads only the goal, not the page data:
 * a page keeps the state of its session.
 */
export const RefreshGoalContext = createContext<() => void>(() => undefined);

export const useRefreshShell = (): (() => void) => useContext(RefreshGoalContext);
