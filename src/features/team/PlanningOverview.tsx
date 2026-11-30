import { NativeSelect } from "../../components/ui/NativeSelect";
import { durationLabel, civilDate, shiftDate, weekDates } from "../time/model";
import { workload } from "./model";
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
    missing,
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
    shownProjects,
    allocationsByCell,
    shownPeople,
    plan,
    setCapacity,
    setCapacityHours,
    setError,
    setCell,
    setDraft,
  } = props;
  return (
    <>
      <header className="tw-heading">
        <div>
          <span className="tw-eyebrow">
            {tr(
              "SPACE TO DO YOUR BEST WORK",
              "ESPACIO PARA HACER TU MEJOR TRABAJO",
            )}
          </span>
          <h1>{tr("Team planning", "Planificación del equipo")}</h1>
          <p>
            {tr(
              "The right work. The right people. Room to breathe.",
              "El trabajo correcto. Las personas correctas. Espacio para imprevistos.",
            )}
          </p>
        </div>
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
      </header>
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
          <span>{tr("Capacity not set", "Capacidad sin configurar")}</span>
          <strong>{loading || (error && !open) ? "—" : missing}</strong>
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
      {!manage && (
        <p className="tw-info">
          {tr(
            "Your plan, read-only. A workspace owner or admin manages allocations. Your timesheets remain private.",
            "Tu plan es de solo lectura. El propietario o administrador gestiona las asignaciones. Tus hojas de horas siguen siendo privadas.",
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
                              minutes: 2400,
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
                              {load.available === null
                                ? tr("Set capacity", "Configurar capacidad")
                                : `${durationLabel(load.available)} h ${tr("available", "disponibles")}`}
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
                        className={`tw-load ${load.remaining !== null && load.remaining < 0 ? "is-over" : ""}`}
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
              "Capacity = working hours − time off − protected reserve. Load includes all projects, even when filtered. Planned hours are not timesheet entries. The focus warning is a product guideline, not a productivity score.",
              "Capacidad = horas laborales − ausencias − reserva protegida. La carga incluye todos los proyectos, incluso al filtrar. Las horas planificadas no son horas registradas. La alerta de 3 proyectos es una pauta del producto, no una puntuación de productividad.",
            )}
          </p>
        </>
      )}
    </>
  );
}
