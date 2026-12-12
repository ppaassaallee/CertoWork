import { useEffect, useState } from "react";
import { doc, onSnapshot, runTransaction } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getTodayKey } from "../dailyPlan/dateKeys";
import { nextFocusIds, readFocusIds } from "./model";

export function useWorkFocus(uid: string, workspaceId: string) {
  const [date, setDate] = useState(getTodayKey);
  useEffect(() => {
    const timer = window.setInterval(() => setDate(getTodayKey()), 30_000);
    const onFocus = () => setDate(getTodayKey());
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, []);

  const key = JSON.stringify([uid, workspaceId, date]);
  const [snapshot, setSnapshot] = useState<{ key: string; ids: string[]; failed: boolean }>();
  useEffect(() => {
    return onSnapshot(doc(db, "dayPlanSettings", uid, "focus", workspaceId), snap => {
      setSnapshot({ key, ids: readFocusIds(snap.data(), date), failed: false });
    }, () => setSnapshot({ key, ids: [], failed: true }));
  }, [uid, workspaceId, date, key]);

  async function save(itemId: string, add: boolean) {
    const ref = doc(db, "dayPlanSettings", uid, "focus", workspaceId);
    return runTransaction(db, async tx => {
      const current = await tx.get(ref);
      const ids = readFocusIds(current.data(), date);
      const next = nextFocusIds(ids, itemId, add);
      if (next === null) return false;
      if (next !== ids) tx.set(ref, { date, ids: next });
      return true;
    });
  }

  return { ids: snapshot?.key === key ? snapshot.ids : [], loading: snapshot?.key !== key, failed: snapshot?.key === key && snapshot.failed, save };
}
