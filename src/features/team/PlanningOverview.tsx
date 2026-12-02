import { NativeSelect } from "../../components/ui/NativeSelect";
import { WorkspacePageHeader } from "../../components/ui/WorkspacePage";
import { durationLabel, civilDate, shiftDate, weekDates } from "../time/model";
import { orderMatrix, WEEKLY_PRODUCTIVE_MINUTES, workload } from "./model";
import { MatrixAxisOptions, useMatrixLayout } from "./MatrixViewOptions";
import type { PlanningView } from "./useTeamPlanning";
export function PlanningOverview(props: PlanningView) {
  const {
    tr,
    busy,
    loading,
    setWeek,
    week,
    totalHours,
    over,
    totalAvailable,
    search,
    setSearch,
    filter,
    setFilter,
    projects,
    load,
    manage,
    notice,
    error,
    open,
    errorText,
    formatWeek,
    shownProjects: filteredProjects,
    allocationsByCell,
    shownPeople: filteredPeople,
    plan,
    setCapacity,
    setCapacityHours,
    setError,
    setCell,
    setDraft,
  } = props;
  const [projectLayout, updateProjects] = useMatrixLayout(props.matrixPreferenceKey + ":projects");
  const [peopleLayout, updatePeople] = useMatrixLayout(props.matrixPreferenceKey + ":people");
  const shownProjects = orderMatrix(filteredProjects.filter(row => !projectLayout.hidden.includes(row.id)), projectLayout);
  const shownPeople = orderMatrix(filteredPeople.filter(row => !peopleLayout.hidden.includes(row.id)), peopleLayout);
  const visibleMinutes = shownPeople.reduce((sum, person) => sum + workload(person.id, plan).planned, 0);
  const visibleCapacity = shownPeople.reduce((sum, person) => sum + workload(person.id, plan).available, 0);
  return (
    <>
      <WorkspacePageHeader
        description={manage
          ? tr("Plan workloads against your team's weekly capacity.", "Distribuye el trabajo según la capacidad semanal del equipo.")
          : tr("See what has been planned for you this week.", "Consulta el trabajo que se planificó para ti esta semana.")}
        title={tr("Team planning", "Planificación del equipo")}
        actions={
        <div className="tw-week">
          <button
            aria-label={tr("Previous week", "Semana anterior")}
            disabled={busy || loading}
            onClick={() => setWeek(shiftDate(week, -7))}
          >
            ←
          </button>
          <label>
            {tr("Week of", "Semana del")}
            <input
              type="date"
              value={week}
              disabled={busy || loading}
              onChange={(e) => {
                if (e.target.value) setWeek(weekDates(e.target.value)[0]);
              }}
            />
          </label>
          <button
            aria-label={tr("Next week", "Semana siguiente")}
            disabled={busy || loading}
            onClick={() => setWeek(shiftDate(week, 7))}
          >
            →
          </button>
          <button
            disabled={busy || loading}
            onClick={() => setWeek(weekDates(civilDate())[0])}
          >
            {tr("This week", "Esta semana")}
          </button>
        </div>
        }
      />
      <div
        className="tw-stats"
        aria-label={tr(
          "Whole team totals; unaffected by project filter",
          "Totales del equipo; no cambian con el filtro de proyecto",
        )}
      >
        <div>
          <span>{tr("Planned", "Planificado")}</span>
          <strong>
            {loading || (error && !open) ? "—" : durationLabel(totalHours)}
            <small> h</small>
          </strong>
        </div>
        <div>
          <span>{tr("People over capacity", "Personas con sobrecarga")}</span>
          <strong className={over ? "tw-danger" : ""}>
            {loading || (error && !open) ? "—" : over}
          </strong>
        </div>
        <div>
          <span>{tr("Available weekly capacity", "Capacidad semanal disponible")}</span>
          <strong>{loading || (error && !open) ? "—" : durationLabel(totalAvailable)} h</strong>
        </div>
        <div className="tw-summary-note">
          {tr(
            "Direct + indirect work count toward capacity. RACI roles never create hours or grant project access.",
            "El aporte directo e indirecto cuentan como carga. Los roles RACI no crean horas ni conceden acceso al proyecto.",
          )}
        </div>
      </div>
      <div className="tw-toolbar">
        <label className="tw-search">
          {tr("People", "Personas")}
          <input
            type="search"
            placeholder={tr("Find a person…", "Buscar una persona…")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          {tr("Project", "Proyecto")}
          <NativeSelect
            aria-label={tr("Project filter", "Filtro de proyecto")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">
              {tr("All projects", "Todos los proyectos")}
            </option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title || p.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <button disabled={busy || loading} onClick={() => void load()}>
          {tr("Refresh", "Actualizar")}
        </button>
        <span>
          {tr(
            "Select a cell to plan • Hours per week",
            "Selecciona una celda • Horas por semana",
          )}
        </span>
      </div>
      <details className="tw-matrix-options">
        <summary>{tr("Organize matrix", "Organizar matriz")}</summary>
        <p>{tr("Hide or move rows and columns in your view. The plan and its assignments are unchanged.", "Oculta o mueve filas y columnas de tu vista. El plan y sus asignaciones no cambian.")}</p>
        <MatrixAxisOptions label={tr("Project columns", "Columnas de proyectos")} rows={projects} layout={projectLayout} update={updateProjects} tr={tr} />
        {manage && <MatrixAxisOptions label={tr("People rows", "Filas de personas")} rows={props.availablePeople} layout={peopleLayout} update={updatePeople} tr={tr} />}
      </details>
      {!manage && (
        <p className="tw-info">
          {tr(
            "Your plan is read-only. A workspace owner or admin manages allocations. Recorded hours are separate.",
            "Tu plan es de solo lectura. El propietario o administrador gestiona las asignaciones. Las horas registradas se consultan por separado.",
          )}
        </p>
      )}
      {notice && (
        <p role="status" className="tw-saved">
          ✓ {notice}
        </p>
      )}
      {error && !open && (
        <p role="alert" className="tw-error">
          {errorText}
        </p>
      )}
      {loading ? (
        <p role="status">
          {tr("Loading this week's plan…", "Cargando el plan semanal…")}
        </p>
      ) : error && !open ? null : (
        <>
          <div
            className="tw-matrix-scroll"
            tabIndex={0}
            aria-label={tr(
              "Allocation matrix; scroll horizontally for more projects",
              "Matriz de asignación; desplázate horizontalmente para ver más proyectos",
            )}
          >
            <table className="tw-matrix">
              <caption>
                {tr("Weekly allocations", "Asignaciones semanales")} ·{" "}
                {formatWeek.format(new Date(`${week}T12:00:00`))} –{" "}
                {formatWeek.format(new Date(`${shiftDate(week, 6)}T12:00:00`))}
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    {tr("Person / capacity", "Persona / capacidad")}
                  </th>
                  {shownProjects.map((p) => (
                    <th scope="col" key={p.id}>
                      {p.title || p.name}
                    </th>
                  ))}
                  <th scope="col">{tr("Total load", "Carga total")}</th>
                </tr>
              </thead>
              <tbody>
                {shownPeople.map((p) => {
                  const load = workload(p.id, plan);
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        <button
                          className="tw-person"
                          disabled={!manage}
                          onClick={() => {
                            const c = plan.capacities.find(
                              (c) => c.id === p.id,
                            ) || {
                              id: p.id,
                              minutes: WEEKLY_PRODUCTIVE_MINUTES,
                              unavailable: 0,
                              reserve: 0,
                              revision: 0,
                            };
                            setCapacity(c);
                            setCapacityHours({
                              minutes: String(c.minutes / 60),
                              unavailable: String(c.unavailable / 60),
                              reserve: String(c.reserve / 60),
                            });
                            setError("");
                          }}
                        >
                          <span className="tw-avatar" aria-hidden="true">
                            {p.name.slice(0, 2).toLocaleUpperCase()}
                          </span>
                          <span>
                            <strong>{p.name}</strong>
                            <small>
                              {`${durationLabel(load.available)} h ${tr("available", "disponibles")}`}
                            </small>
                          </span>
                        </button>
                      </th>
                      {shownProjects.map((project) => {
                        const rows =
                          allocationsByCell.get(
                            JSON.stringify([p.id, project.id]),
                          ) || [];
                        const minutes = rows.reduce((n, a) => n + a.minutes, 0);
                        return (
                          <td key={project.id}>
                            <button
                              className={`tw-cell ${rows.length ? "is-planned" : ""}`}
                              aria-label={`${p.name} · ${project.title || project.name}: ${durationLabel(minutes)} h`}
                              onClick={() => {
                                setCell({
                                  personId: p.id,
                                  projectId: project.id,
                                });
                                setError("");
                                setDraft(null);
                              }}
                            >
                              <strong>
                                {rows.length ? durationLabel(minutes) : "+"}
                              </strong>
                              {rows.length > 0 && (
                                <small>
                                  {rows.length}{" "}
                                  {rows.length === 1
                                    ? tr("activity", "actividad")
                                    : tr("activities", "actividades")}
                                </small>
                              )}
                            </button>
                          </td>
                        );
                      })}
                      <td
                        className={`tw-load ${load.remaining < 0 ? "is-over" : load.ratio >= 0.9 ? "is-near" : ""}`}
                      >
                        <strong>
                          {durationLabel(load.planned)} h
                          {load.ratio !== null && (
                            <small>
                              {" "}
                              ·{" "}
                              {Number.isFinite(load.ratio)
                                ? Math.round(load.ratio * 100)
                                : "∞"}
                              %
                            </small>
                          )}
                        </strong>
                        <div className="tw-meter">
                          <span
                            style={{
                              width: `${load.ratio === null ? 0 : Math.min(100, load.ratio * 100)}%`,
                            }}
                          />
                        </div>
                        <small>
                          {load.remaining === null
                            ? tr("Capacity unknown", "Capacidad desconocida")
                            : load.remaining < 0
                              ? `${durationLabel(-load.remaining)} h ${tr("over", "de sobrecarga")}`
                              : `${durationLabel(load.remaining)} h ${tr("unallocated", "sin asignar")}`}
                        </small>
                        {load.projects > 3 && (
                          <small>
                            {tr(
                              "Focus risk: more than 3 projects",
                              "Riesgo de dispersión: más de 3 proyectos",
                            )}
                          </small>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{tr("Total · visible people", "Total · personas visibles")}</th>
                  {shownProjects.map(project => (
                    <td key={project.id}>{durationLabel(shownPeople.reduce((sum, person) => sum +
                      (allocationsByCell.get(JSON.stringify([person.id, project.id])) || []).reduce((n, row) => n + row.minutes, 0), 0))} h</td>
                  ))}
                  <td className={visibleMinutes > visibleCapacity ? "tw-danger" : undefined}>
                    <strong>{durationLabel(visibleMinutes)} / {durationLabel(visibleCapacity)} h</strong>
                    <small>{tr("All projects", "Todos los proyectos")}</small>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {!shownPeople.length && (
            <p className="tw-info">
              {tr(
                "No active people match this search.",
                "No hay personas activas que coincidan.",
              )}
            </p>
          )}
          {!projects.length && (
            <p className="tw-info">
              {tr(
                "Create or join a project to start planning. No demo allocations are added.",
                "Crea o únete a un proyecto para planificar. No se agregan asignaciones de ejemplo.",
              )}
            </p>
          )}
          <p className="tw-footnote">
            {tr(
              "Default: 44 productive hours per person, less absences and reserve. Row load includes hidden projects. The footer totals visible people; cards show the whole team. Planned hours are separate from recorded time.",
              "Base: 44 horas productivas por persona, menos ausencias y reserva. La carga por fila incluye proyectos ocultos. Abajo se totalizan las personas visibles; los indicadores de arriba muestran todo el equipo. Las horas planificadas no son horas registradas.",
            )}
          </p>
        </>
      )}
    </>
  );
}
