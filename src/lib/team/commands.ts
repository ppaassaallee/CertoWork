import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "../firebase";

export type TeamCommand = <T>(input: Record<string, unknown>) => Promise<T>;
export const callTeamWork: TeamCommand = async <T>(input: Record<string, unknown>) => {
  try {
    return (await httpsCallable<Record<string, unknown>, T>(getFunctions(app, "us-central1"), "teamWorkCommand")(input)).data;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/^(plan_conflict|plan_limit|over_capacity|week_empty|week_closed|submission_conflict|submission_limit|reporting_limit)$/.test(message))
      throw new Error(message);
    throw error;
  }
};
