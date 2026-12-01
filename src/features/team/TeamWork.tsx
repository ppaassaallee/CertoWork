import { lazy, Suspense, type Dispatch } from "react";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { useTeamPlanning, type PlanningProps } from "./useTeamPlanning";
import { PlanningOverview } from "./PlanningOverview";
import { PlanningDrawer } from "./PlanningDrawer";
import { WorkspaceViewNav } from "../../components/ui/WorkspacePage";
import "./team.css";
const Timesheets = lazy(() => import("../time/TimeWorkspace"));
type Props = PlanningProps & {
  tab: "time" | "planning";
  onTab: Dispatch<"time" | "planning">;
  routeNavigation?: boolean;
};
export default function TeamWork(props: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  return (
    <section
      className="cw-team-work"
      aria-label={tr("Team Work", "Trabajo en equipo")}
    >
      <WorkspaceViewNav
        active={props.tab}
        className="tw-tabs"
        items={[
          { id: "time", label: tr("Timesheets", "Hojas de horas"), ...(props.routeNavigation ? { to: "/team-work" } : { onSelect: () => props.onTab("time") }) },
          { id: "planning", label: tr("Team planning", "Planificación del equipo"), ...(props.routeNavigation ? { to: "/team-work/planning" } : { onSelect: () => props.onTab("planning") }) },
        ]}
        label={tr("Team Work views", "Vistas de trabajo en equipo")}
      />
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
