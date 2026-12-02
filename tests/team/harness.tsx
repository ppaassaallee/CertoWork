import { useState } from "react";
import { createRoot } from "react-dom/client";
import TeamWork from "../../src/features/team/TeamWork";
import {
  EMPTY_PLAN,
  type Plan,
  type Raci,
} from "../../src/features/team/model";
import { type teamStore } from "../../src/lib/team/storage";
import { setLocale } from "../../src/lib/localeStore";
import { TimeSharing } from "../../src/features/team/TimeSharing";
import {
  type teamCoordination,
  type TimeSubmission,
} from "../../src/lib/team/coordination";
import { civilDate } from "../../src/features/time/model";
import WeeklyReporting from "../../src/features/team/WeeklyReporting";
import { type reportingStore, type ReportingAssignment, type ReportingTeam, type WeeklyReceipt } from "../../src/lib/team/reportingStorage";
import { reportingToday, reportingWeeks } from "../../src/features/team/reportingCalendar";
import "../../src/index.css";
const reportingTeams: ReportingTeam[] = [{ id: "r", name: "Engineering", supervisorId: "claire" }];
const reportingPeople = [{ id: "ana", name: "Ana Martínez" }, { id: "ben", name: "Ben Torres" }, { id: "claire", name: "Claire Chen" }];
const reportingAssignments = new Map<string, ReportingAssignment>();
const reportingReceipts = new Map<string, WeeklyReceipt[]>();
const first = reportingWeeks("2026-12")[0];
reportingAssignments.set("ben", { id: "ben", teamId: "r", startMs: first.startMs });
const reporting: ReturnType<typeof reportingStore> = {
  async teams(owner, uid) { return reportingTeams.filter(team => owner || team.supervisorId === uid); },
  async review(id, firstMs, lastMs) {
    return { members: [...reportingAssignments.values()].filter(row => row.teamId === id).map(row => ({
      id: row.id, periods: [{ startMs: row.startMs, endMs: null }], current: true, canExport: true, rows: [],
      receipts: (reportingReceipts.get(row.id) ?? []).filter(r => r.startMs >= firstMs && r.startMs <= lastMs),
    })) };
  },
  async export(id, firstMs, lastMs, personId) {
    const { members } = await reporting.review(id, firstMs, lastMs);
    return { members: members.filter(row => !personId || row.id === personId).map(row => ({ ...row, rows: [{
      id: "weekly-entry", workspaceId: "test", userId: row.id, sheetId: "default", projectId: "", itemId: "",
      date: reportingToday(), description: "=Sample billable task", minutes: 90, billable: true,
    }] })) };
  },
  async assignment(uid) { return reportingAssignments.get(uid) ?? null; },
  async saveTeam(id, name, supervisorId) {
    const previous = reportingTeams.findIndex(team => team.id === id);
    const row = { id: id || "fixture-new", name, supervisorId };
    if (previous < 0) reportingTeams.push(row);
    else reportingTeams[previous] = row;
    return row.id;
  },
  async assign(uid, teamId) {
    const today = reportingToday();
    const startMs = reportingWeeks(today.slice(0, 7)).find(week => week.to >= today)!.startMs;
    reportingAssignments.set(uid, { id: uid, teamId, startMs });
  },
  async unassign(uid) { reportingAssignments.delete(uid); },
  async receipts(uid, firstMs, lastMs) { return (reportingReceipts.get(uid) ?? []).filter(row => row.startMs >= firstMs && row.startMs <= lastMs); },
  async submit(week, version = 0) {
    const uid = "ben";
    const receipts = reportingReceipts.get(uid) ?? [];
    reportingReceipts.set(uid, [...receipts.filter(r => r.startMs !== week.startMs),
      { startMs: week.startMs, submittedAt: receipts.find(r => r.startMs === week.startMs)?.submittedAt ?? Date.now(), version: version + 1 }]);
  },
};
const weeks = new Map<string, Plan>();
const responsibilities = new Map<string, Raci>();
const repository: ReturnType<typeof teamStore> = {
  async load(week) {
    return structuredClone(weeks.get(week) || EMPTY_PLAN);
  },
  async raci(id) {
    return structuredClone(responsibilities.get(id) || null);
  },
  async save(week, row, raci) {
    if (new URLSearchParams(location.search).has("slow"))
      await new Promise((resolve) => setTimeout(resolve, 1000));
    const plan = weeks.get(week) || structuredClone(EMPTY_PLAN);
    const id = row.id || `${row.personId}_${row.scopeId}_${row.contribution}`;
    const old = plan.allocations.find((a) => a.id === id);
    if ((old?.revision || 0) !== row.revision) throw new Error("plan_conflict");
    const saved = { ...row, id, revision: row.revision + 1 };
    plan.allocations = [...plan.allocations.filter((a) => a.id !== id), saved];
    weeks.set(week, plan);
    responsibilities.set(raci.id, { ...raci, revision: raci.revision + 1 });
    return structuredClone(saved);
  },
  async capacity(week, value) {
    const plan = weeks.get(week) || structuredClone(EMPTY_PLAN);
    plan.capacities = [
      ...plan.capacities.filter((c) => c.id !== value.id),
      { ...value, revision: value.revision + 1 },
    ];
    weeks.set(week, plan);
  },
  async remove(week, value) {
    const plan = weeks.get(week)!;
    plan.allocations = plan.allocations.filter((a) => a.id !== value.id);
  },
};
setLocale("en");
const roster: { id: string; name: string }[] = [];
const reports: (TimeSubmission & { id: string })[] = [];
const coordination: ReturnType<typeof teamCoordination> = {
  async loadPeople() {
    return [...roster];
  },
  async addPerson(id, name) {
    roster.push({ id, name });
  },
  async send(id, report) {
    reports.push({ id, ...report });
  },
  async inbox() {
    return { rows: reports, cursor: undefined, more: false };
  },
};
function App() {
  const [tab, onTab] = useState<"time" | "planning" | "reporting">("planning");
  return (
    <>
      <nav>
        <button onClick={() => setLocale("en")}>English</button>
        <button onClick={() => setLocale("es")}>Español</button>
      </nav>
      {location.search.includes("weekly") ? (
        <WeeklyReporting workspaceId="test" userId={location.search.includes("member") ? "ben" : location.search.includes("supervisor") ? "claire" : "ana"}
          owner={!location.search.includes("member") && !location.search.includes("supervisor")} people={reportingPeople}
          projects={[]} items={[]} repository={reporting} />
      ) : location.search.includes("sharing") ? (
        <TimeSharing
          workspaceId="test"
          userId="ana"
          owner={!location.search.includes("member")}
          people={[{ id: "ben", name: "Ben Torres" }]}
          authors={[{ id: "ben", name: "Ben Torres" }]}
          projects={[]}
          repository={coordination}
          readTime={(_workspaceId, author) => ({
            async sheets() {
              return [];
            },
            async loadWeek() {
              return {
                rows: [
                  {
                    id: "entry",
                    workspaceId: "test",
                    userId: author,
                    sheetId: "default",
                    projectId: "",
                    itemId: "",
                    date: civilDate(),
                    description: author + " fixture work",
                    minutes: 90,
                    billable: true,
                  },
                ],
                cursor: undefined,
                more: false,
              };
            },
          })}
        />
      ) : (
        <TeamWork
          workspaceId="test"
          userId="ana"
          person="Ana"
          people={[
            { id: "ana", name: "Ana Martínez" },
            { id: "ben", name: "Ben Torres" },
            { id: "claire", name: "Claire Chen" },
          ]}
          manage={!location.search.includes("member")}
          projects={[
            { id: "p", title: "Certo platform" },
            { id: "q", title: "Client onboarding" },
          ]}
          items={[
            {
              id: "epic",
              projectId: "p",
              title: "Epic · Platform reliability",
            },
            { id: "task", projectId: "p", title: "Task · Regression checks" },
          ]}
          tab={tab}
          onTab={onTab}
          repository={repository}
          coordinationRepository={coordination}
          reportingRepository={location.search.includes("navigation") ? reporting : undefined}
          reviewTeamTime={location.search.includes("navigation")}
          onCreateProject={async () => "manual-project"}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
