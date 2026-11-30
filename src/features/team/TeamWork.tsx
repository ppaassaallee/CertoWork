import { lazy, Suspense, type Dispatch } from "react";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { useTeamPlanning, type PlanningProps } from "./useTeamPlanning";
import { PlanningOverview } from "./PlanningOverview";
import { PlanningDrawer } from "./PlanningDrawer";
import "./team.css";
const Timesheets = lazy(() => import("../time/TimeWorkspace"));
type Props = PlanningProps & {
  tab: "time" | "planning";
  onTab: Dispatch<"time" | "planning">;
};
export default function TeamWork(props: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  return (
    <section
      className="cw-team-work"
      aria-label={tr("Team Work", "Trabajo en equipo")}
    >
      <nav
        className="tw-tabs"
        aria-label={tr("Team Work views", "Vistas de trabajo en equipo")}
      >
        <button
          type="button"
          aria-current={props.tab === "time" ? "page" : undefined}
          onClick={() => props.onTab("time")}
        >
          {tr("Timesheets", "Hojas de horas")}
        </button>
        <button
          type="button"
          aria-current={props.tab === "planning" ? "page" : undefined}
          onClick={() => props.onTab("planning")}
        >
          {tr("Team planning", "Planificación del equipo")}
        </button>
      </nav>
      {props.tab === "time" ? (
        <Suspense
          fallback={
            <p role="status">{tr("Loading time…", "Cargando horas…")}</p>
          }
        >
          <Timesheets
            workspaceId={props.workspaceId}
            userId={props.userId}
            projects={props.projects}
            items={props.items}
            person={props.person}
            workspaceName={props.workspaceName}
          />
        </Suspense>
      ) : (
        <TeamPlanning {...props} />
      )}
    </section>
  );
}

export function TeamPlanning(props: PlanningProps) {
  const view = useTeamPlanning(props);
  return (
    <div className="tw-planning">
      <PlanningOverview {...view} />
      <PlanningDrawer {...view} />
    </div>
  );
}
