import { lazy, Suspense, useEffect, useMemo, useState, type Dispatch } from "react";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { useTeamPlanning, type PlanningProps } from "./useTeamPlanning";
import { PlanningOverview } from "./PlanningOverview";
import { PlanningDrawer } from "./PlanningDrawer";
import { WorkspaceViewNav } from "../../components/ui/WorkspacePage";
import { teamCoordination } from "../../lib/team/coordination";
import { reportingStore } from "../../lib/team/reportingStorage";
import type { Person } from "./model";
import type { TimeTarget } from "../time/model";
import { TimeSharing } from "./TimeSharing";
import "./team.css";
const Timesheets = lazy(() => import("../time/TimeWorkspace"));
const WeeklyReporting = lazy(() => import("./WeeklyReporting"));
type Props = PlanningProps & {
  tab: "time" | "planning" | "reporting";
  onTab: Dispatch<"time" | "planning" | "reporting">;
  routeNavigation?: boolean;
  reviewTeamTime?: boolean;
  timeAuthors?: Person[];
  onCreateProject?: (_name: string) => Promise<string>;
  coordinationRepository?: ReturnType<typeof teamCoordination>;
  reportingRepository?: ReturnType<typeof reportingStore>;
};
export default function TeamWork(props: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const [reviewAccess, setReviewAccess] = useState<boolean | null>(null);
  const liveReporting = props.routeNavigation || Boolean(props.reportingRepository);
  useEffect(() => {
    if (!liveReporting || props.tab !== "planning" || props.reviewTeamTime || reviewAccess !== null) return;
    let active = true;
    void (props.reportingRepository || reportingStore(props.workspaceId)).teams(false, props.userId)
      .then(teams => { if (active) setReviewAccess(teams.length > 0); })
      .catch(() => { /* The direct reporting route will present a retry. */ });
    return () => { active = false; };
  }, [liveReporting, props.tab, props.reviewTeamTime, props.reportingRepository, props.workspaceId, props.userId, reviewAccess]);
  const reporting = (variant: "personal" | "team") => <Suspense fallback={<p role="status">{tr("Loading reporting…", "Cargando reportes…")}</p>}>
    <WeeklyReporting key={props.workspaceId + ":" + props.userId + ":" + variant}
      workspaceId={props.workspaceId} userId={props.userId} owner={Boolean(props.reviewTeamTime)}
      people={props.people} projects={props.projects} items={props.items} workspaceName={props.workspaceName}
      repository={props.reportingRepository} variant={variant} onReviewAccess={setReviewAccess} />
  </Suspense>;
  return (
    <section
      className="cw-team-work"
      aria-label={tr("Team Work", "Trabajo en equipo")}
    >
      <WorkspaceViewNav
        active={props.tab}
        className="tw-tabs"
        items={[
          { id: "time", label: props.routeNavigation ? tr("My time", "Mi tiempo") : tr("Timesheets", "Hojas de horas"), ...(props.routeNavigation ? { to: "/team-work" } : { onSelect: () => props.onTab("time") }) },
          { id: "planning", label: tr("Team planning", "Planificación del equipo"), ...(props.routeNavigation ? { to: "/team-work/planning" } : { onSelect: () => props.onTab("planning") }) },
          ...(liveReporting && (props.reviewTeamTime || reviewAccess || props.tab === "reporting") ? [
            { id: "reporting", label: tr("Team reporting", "Reportes del equipo"), ...(props.routeNavigation ? { to: "/team-work/reporting" } : { onSelect: () => props.onTab("reporting") }) },
          ] : []),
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
            weeklyTools={liveReporting && <>
              {reporting("personal")}
              {props.routeNavigation && <TimeSharing workspaceId={props.workspaceId} userId={props.userId} purpose="personal"
                owner={false} people={props.people} authors={props.people} projects={props.projects} />}
            </>}
          />
        </Suspense>
      ) : props.tab === "reporting" ? <>
        {reporting("team")}
        {props.routeNavigation && props.reviewTeamTime && <TimeSharing workspaceId={props.workspaceId} userId={props.userId}
          purpose="review" owner people={props.people} authors={props.timeAuthors || props.people} projects={props.projects} />}
      </> : (
        <PlanningWithRoster {...props} />
      )}
    </section>
  );
}

function PlanningWithRoster(props: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const service = useMemo(() => props.coordinationRepository || teamCoordination(props.workspaceId), [props.workspaceId, props.coordinationRepository]);
  const showTools = props.manage && (!props.repository || Boolean(props.coordinationRepository));
  const [external, setExternal] = useState<Person[]>([]);
  const [created, setCreated] = useState<TimeTarget[]>([]);
  const [kind, setKind] = useState<"person" | "project" | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState(false);
  const [rosterError, setRosterError] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!showTools) return;
    let active = true;
    setRosterError(false);
    void service.loadPeople().then(people => { if (active) setExternal(people); })
      .catch(() => { if (active) setRosterError(true); });
    return () => { active = false; };
  }, [showTools, reload, service]);
  const projects = [...props.projects, ...created.filter(row => !props.projects.some(p => row.id === p.id))];
  const people = props.manage ? [...props.people, ...external] : props.people;
  return <>
    {showTools && <div className="tw-sharing">
      <div className="tw-toolbar">
        <button type="button" disabled={busy || rosterError} onClick={() => { setKind("person"); setName(""); setError(false); }}>{tr("Add external person", "Agregar persona sin cuenta")}</button>
        {props.onCreateProject && <button type="button" disabled={busy} onClick={() => { setKind("project"); setName(""); setError(false); }}>{tr("New project", "Nuevo proyecto")}</button>}
      </div>
      {rosterError && <p role="alert">{tr("Could not load external people.", "No se pudieron cargar las personas sin cuenta.")} <button type="button" onClick={() => setReload(n => n + 1)}>{tr("Retry", "Reintentar")}</button></p>}
      {kind && <form className="tw-toolbar" onSubmit={async event => {
        event.preventDefault();
        const value = name.trim();
        if (!value || busy) return;
        setBusy(true); setError(false);
        try {
          if (kind === "person") {
            const id = "external_" + crypto.randomUUID().replace(/-/g, "");
            await service.addPerson(id, value);
            setExternal(old => [...old, { id, name: value }]);
          } else {
            const id = await props.onCreateProject?.(value);
            if (!id) throw new Error("project_not_created");
            setCreated(old => [...old, { id, title: value }]);
          }
          setKind(null);
        } catch { setError(true); }
        finally { setBusy(false); }
      }}>
        <label>{kind === "person" ? tr("Person’s name", "Nombre de la persona") : tr("Project name", "Nombre del proyecto")}<input autoFocus maxLength={100} value={name} disabled={busy} required onChange={event => setName(event.target.value)} /></label>
        <button type="submit" disabled={busy || !name.trim()}>{busy ? tr("Saving…", "Guardando…") : tr("Add", "Agregar")}</button>
        <button type="button" disabled={busy} onClick={() => setKind(null)}>{tr("Cancel", "Cancelar")}</button>
        {kind === "person" && <small>{tr("For planning only. No account or invitation is created.", "Solo para planificación. No se crea una cuenta ni se envía invitación.")}</small>}
        {error && <p role="alert">{tr("Could not confirm the change. Reload before trying again.", "No se pudo confirmar el cambio. Recarga antes de volver a intentar.")}</p>}
      </form>}
    </div>}
    <TeamPlanning {...props} people={people} projects={projects} />
  </>;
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
