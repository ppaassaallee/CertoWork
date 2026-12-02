import { useEffect, useState } from "react";

/** Session-only, scoped to the signed-in person and workspace; never stores entries or drafts. */
export function useTeamViewPreference(workspaceId: string, userId: string, field: string, fallback: string | (() => string)) {
  const key = "certo:team-view:" + JSON.stringify([workspaceId, userId, field]);
  const read = () => {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved !== null) return saved;
    } catch { /* Session storage is optional. */ }
    return typeof fallback === "function" ? fallback() : fallback;
  };
  const [state, setState] = useState(() => ({ key, value: read() }));
  const value = state.key === key ? state.value : read();
  useEffect(() => {
    try { sessionStorage.setItem(key, value); } catch { /* Session storage is optional. */ }
  }, [key, value]);
  return [value, (next: string) => setState({ key, value: next })] as const;
}
