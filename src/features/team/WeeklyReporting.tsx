import { useEffect, useMemo, useRef, useState } from "react";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { DestructiveDialog } from "../../components/ui/DestructiveDialog";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { reportingStore, type ReportingAssignment, type ReportingTeam, type WeeklyReceipt } from "../../lib/team/reportingStorage";
import type { TimeTarget } from "../time/model";
import type { Person } from "./model";
import { exportableReportingWeeks, reportingStatus, reportingToday, reportingWeeks, weeklyCompliance, type ReportingWeek } from "./reportingCalendar";
import { exportHours, weeklyPrintHtml, writeWeeklyWorkbook } from "./weeklyExport";

type MonthData = { roster: ReportingAssignment[]; receipts: Map<string, WeeklyReceipt[]> };
type Scope = { own: ReportingAssignment | null; teams: ReportingTeam[] };
type TeamDraft = { id: string; name: string; supervisorId: string };
type Props = {
  workspaceId: string; userId: string; owner: boolean; people: Person[]; projects: TimeTarget[];
  items: TimeTarget[]; workspaceName?: string;
  repository?: ReturnType<typeof reportingStore>;
};

async function monthData(service: ReturnType<typeof reportingStore>, roster: ReportingAssignment[], weeks: ReportingWeek[]): Promise<MonthData> {
  const receipts = new Map<string, WeeklyReceipt[]>();
  if (weeks.length) {
    const eligible = roster.filter(row => row.startMs <= weeks[weeks.length - 1].startMs);
    for (let i = 0; i < eligible.length; i += 8) {
      await Promise.all(eligible.slice(i, i + 8).map(async row => {
        receipts.set(row.id, await service.receipts(row.id, weeks[0].startMs, weeks[weeks.length - 1].startMs));
      }));
    }
  }
  return { roster, receipts };
}

export default function WeeklyReporting({ workspaceId, userId, owner, people, projects, items, workspaceName, repository }: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const service = useMemo(() => repository || reportingStore(workspaceId), [workspaceId, repository]);
  const [now, setNow] = useState(Date.now);
  const current = reportingToday(now).slice(0, 7);
  const [pickedMonth, setMonth] = useState("");
  const [monthInput, editMonth] = useState<string | null>(null);
  const month = pickedMonth || current;
  const weeks = useMemo(() => reportingWeeks(month), [month]);
  const exportWeeks = useMemo(() => exportableReportingWeeks(month).filter(week => week.from.slice(0, 7) <= current), [month, current]);
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<Scope | null>(null);
  const [team, selectTeam] = useState("");
  const [draft, setDraft] = useState<TeamDraft | null>(null);
  const [person, setPerson] = useState("");
  const [removing, setRemoving] = useState<ReportingAssignment | null>(null);
  const [own, storeOwn] = useState<{ month: string; data: MonthData } | null>(null);
  const [review, storeReview] = useState<{ key: string; data: MonthData } | null>(null);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const [exportChoice, setExportChoice] = useState({ from: "", to: "", uid: "" });
  const teamRow = scope?.teams.find(row => row.id === team) || scope?.teams[0];
  const teamId = teamRow?.id || "";
  const reviewKey = month + ":" + teamId;
  const reviewData = review?.key === reviewKey ? review.data : null;
  const ownReceipts = own?.month === month ? own.data.receipts.get(userId) || [] : [];
  const assignedStart = scope?.own?.startMs;
  const ownWeeks = assignedStart === undefined ? [] : weeks.filter(week => week.startMs >= assignedStart);
  const rosterPeople = useMemo(() => [...new Map(people.map(p => [p.id, p])).values()].sort((a, b) => a.name.localeCompare(b.name)), [people]);
  const name = (id: string) => rosterPeople.find(row => row.id === id)?.name || tr("Former member", "Exmiembro");
  const displayDate = (date: string) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
  const weekLabel = (week: ReportingWeek) => displayDate(week.from) + " – " + displayDate(week.to);
  const statusLabel = (status: ReturnType<typeof reportingStatus> | "unassigned") => ({
    submitted: tr("Submitted", "Enviada"), late: tr("Submitted late", "Enviada tarde"),
    closed: tr("Missed", "No enviada"), overdue: tr("Overdue", "Atrasada"),
    open: tr("Open", "Abierta"), upcoming: tr("Upcoming", "Próxima"),
    unassigned: tr("Not assigned", "Sin asignar"),
  })[status];
  const refresh = () => { storeReview(null); storeOwn(null); setReload(n => n + 1); };
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    setLoadError("");
    void Promise.all([service.assignment(userId), service.teams(owner, userId)]).then(([own, teams]) => {
      if (active) setScope({ own, teams: teams.sort((a, b) => a.name.localeCompare(b.name)) });
    }).catch(() => { if (active) setLoadError("scope"); });
    return () => { active = false; };
  }, [service, userId, owner, reload]);
  useEffect(() => {
    if (assignedStart === undefined) return;
    let active = true;
    void monthData(service, [{ id: userId, teamId: "", startMs: assignedStart }], weeks)
      .then(data => { if (active) storeOwn({ month, data }); })
      .catch(() => { if (active) setLoadError("own"); });
    return () => { active = false; };
  }, [service, userId, assignedStart, weeks, month, reload]);
  useEffect(() => {
    if (!open || !teamId || !weeks.length) return;
    let active = true;
    setReviewError("");
    void service.members(teamId).then(roster => monthData(service, roster, weeks))
      .then(data => { if (active) storeReview({ key: reviewKey, data }); })
      .catch(() => { if (active) setReviewError("review"); });
    return () => { active = false; };
  }, [service, teamId, weeks, reviewKey, open, reload]);
  const pending = month === current && own?.month === month ? ownWeeks.find(week => {
    const s = reportingStatus(week, ownReceipts.find(row => row.startMs === week.startMs)?.submittedAt, now);
    return s === "open" || s === "overdue";
  }) : undefined;
  const reviewRows = [...(reviewData?.roster || [])].sort((a, b) => name(a.id).localeCompare(name(b.id)));
  const receiptAt = (uid: string, week: ReportingWeek) => reviewData?.receipts.get(uid)?.find(row => row.startMs === week.startMs)?.submittedAt;
  const reportStatus = (row: ReportingAssignment, week: ReportingWeek) => week.startMs < row.startMs ? "unassigned" : reportingStatus(week, receiptAt(row.id, week), now);
  const compliance = weeklyCompliance(reviewRows.flatMap(row => weeks.filter(week => week.startMs >= row.startMs)
    .map(week => ({ week, submittedAt: receiptAt(row.id, week) }))), now);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setNotice("");
    try { await action(); }
    catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNotice(message === "week_empty" ? tr("Log at least one time entry for this week before submitting.", "Registra al menos una entrada de horas en esta semana antes de enviarla.")
        : message === "reporting_limit" ? tr("This report has too many entries. Choose fewer people or weeks.", "El informe tiene demasiados registros. Elige menos personas o semanas.")
        : tr("Could not confirm the action. Refresh before trying again.", "No se pudo confirmar la acción. Actualiza antes de reintentar."));
    } finally { setBusy(false); }
  };
  const changeScope = () => { setPreview(""); setNotice(""); setExportChoice({ from: "", to: "", uid: "" }); };
  const firstDate = exportChoice.from || weeks[0]?.from || "";
  const lastDate = exportChoice.to || weeks[weeks.length - 1]?.from || "";
  const exportReport = (format: "pdf" | "xlsx") => run(async () => {
    setPreview("");
    const range = exportWeeks.filter(week => week.from >= firstDate && week.from <= lastDate);
    if (!reviewData || !range.length) return;
    const from = range[0].from;
    const to = range[range.length - 1].to;
    const selected = reviewRows.filter(row => !exportChoice.uid || row.id === exportChoice.uid);
    const exportReceipts = range.every(week => month === week.from.slice(0, 7))
      ? reviewData.receipts : (await monthData(service, selected, range)).receipts;
    const submittedAt = (uid: string, week: ReportingWeek) => exportReceipts.get(uid)?.find(receipt => receipt.startMs === week.startMs)?.submittedAt;
    const hours: (string | number)[][] = [];
    const totals: (string | number)[][] = [];
    for (const row of selected) {
      const entries = await service.hours(row.id, from, to);
      if (hours.length + entries.length > 2000) throw new Error("reporting_limit");
      const metric = weeklyCompliance(range.filter(week => week.startMs >= row.startMs)
        .map(week => ({ week, submittedAt: submittedAt(row.id, week) })), now);
      totals.push([name(row.id), exportHours(entries.reduce((total, entry) => total + entry.minutes, 0)),
        exportHours(entries.reduce((total, entry) => total + (entry.billable ? entry.minutes : 0), 0)),
        metric.submitted, metric.due, metric.rate === null ? "—" : metric.rate + "%"]);
      for (const entry of entries) {
        const project = projects.find(target => target.id === entry.projectId);
        const item = items.find(target => target.id === entry.itemId);
        hours.push([name(row.id), entry.date, entry.description, project?.title || project?.name || "",
          item?.title || item?.name || "", entry.minutes, exportHours(entry.minutes), entry.billable ? tr("Yes", "Sí") : tr("No", "No")]);
      }
    }
    const sections = [
      {
        title: tr("Hours summary", "Resumen de horas"),
        columns: [tr("Person", "Persona"), tr("Total hours", "Horas totales"), tr("Billable hours", "Horas facturables"),
          tr("Submitted weeks", "Semanas enviadas"), tr("Due weeks", "Semanas vencidas"), tr("Compliance", "Cumplimiento")],
        rows: totals,
      }, {
        title: tr("Compliance", "Cumplimiento"),
        columns: [tr("Person", "Persona"), tr("Week starts", "Inicio de semana"), tr("Week ends", "Fin de semana"), tr("Status", "Estado")],
        rows: selected.flatMap(row => range.map(week => [name(row.id), week.from, week.to,
          statusLabel(week.startMs < row.startMs ? "unassigned" : reportingStatus(week, submittedAt(row.id, week), now))])),
      },
      {
        title: tr("Time entries", "Registros de horas"),
        columns: [tr("Person", "Persona"), tr("Date", "Fecha"), tr("Work", "Trabajo"), tr("Project", "Proyecto"),
          tr("Item", "Ítem"), tr("Minutes", "Minutos"), tr("Hours", "Horas"), tr("Billable", "Facturable")],
        rows: hours,
      },
    ];
    if (format === "xlsx") await writeWeeklyWorkbook("certo-timesheets-" + from + "-" + to + ".xlsx", sections);
    else setPreview(weeklyPrintHtml(tr("Weekly timesheets", "Hojas de horas semanales"), [workspaceName, teamRow?.name, from + " – " + to].filter(Boolean).join(" · "), locale, sections));
  });
  if (!open && !owner && scope && !scope.own && !scope.teams.length && !loadError) return null;
  return <section className="tw-sharing tw-reporting" aria-label={tr("Weekly reporting", "Reporte semanal")}>
    <header className="tw-reporting-header">
      <div><strong>{tr("Weekly timesheets", "Hojas de horas semanales")}</strong>
        {pending && <p role="status">{tr("Submit hours for", "Envía las horas del")} {weekLabel(pending)}.</p>}
      </div>
      <button type="button" aria-expanded={open} disabled={busy} onClick={() => { setOpen(!open); setMonth(""); editMonth(null); storeReview(null); changeScope(); }}>
        {open ? tr("Hide weekly reporting", "Ocultar reporte semanal") : tr("Open weekly reporting", "Abrir reporte semanal")}
      </button>
    </header>
    {open && <div className="tw-reporting-body">
      <div className="tw-toolbar">
        <label>{tr("Reporting month", "Mes del reporte")}<input type="month" min="2000-01" max={current} disabled={busy} value={monthInput ?? month}
          placeholder={tr("YYYY-MM", "AAAA-MM")} onBlur={() => editMonth(null)} onChange={event => {
            const value = event.target.value;
            editMonth(value);
            if (reportingWeeks(value).length && value <= current) { setMonth(value); changeScope(); }
          }} /></label>
        <button type="button" disabled={busy} onClick={() => { changeScope(); refresh(); }}>{tr("Refresh", "Actualizar")}</button>
        <span>{tr("Hours are due Sunday night. Late submissions are accepted until the end of the last day of the month (Guatemala time).",
          "Las horas vencen el domingo por la noche. Se aceptan envíos atrasados hasta el cierre del último día del mes (hora de Guatemala).")}</span>
      </div>
      {(loadError || reviewError) && <p role="alert">{tr("Could not load weekly reporting.", "No se pudo cargar el reporte semanal.")} <button type="button" onClick={refresh}>{tr("Retry", "Reintentar")}</button></p>}
      {notice && <p role="status">{notice}</p>}
      {assignedStart !== undefined && <section aria-label={tr("My weekly checklist", "Mis envíos semanales")}>
        <h3>{tr("My weekly checklist", "Mis envíos semanales")}</h3>
        {own?.month !== month && !loadError ? <p role="status">{tr("Checking submissions…", "Consultando envíos…")}</p> :
          !ownWeeks.length ? <p>{tr("No assigned weeks this month.", "No tienes semanas asignadas este mes.")}</p> :
          <ul className="tw-week-checklist">{ownWeeks.map(week => {
            const status = reportingStatus(week, ownReceipts.find(row => row.startMs === week.startMs)?.submittedAt, now);
            return <li key={week.startMs}><strong>{weekLabel(week)}</strong><span className="tw-week-state" data-state={status}>{statusLabel(status)}</span>
              {(status === "open" || status === "overdue") && <button type="button" disabled={busy || own?.month !== month}
                onClick={() => void run(async () => { await service.submit(userId, week); refresh(); setNotice(tr("Weekly timesheet submitted.", "Hoja semanal enviada.")); })}>
                {tr("Submit week", "Enviar semana")}
              </button>}
            </li>;
          })}</ul>}
        <p className="tw-reporting-hint">{tr("Submission records when you reported. Your saved time entries remain editable.",
          "El envío registra cuándo reportaste. Los registros de horas guardados siguen siendo editables.")}</p>
      </section>}
      {(owner || Boolean(teamRow)) && <section aria-label={tr("Team review", "Revisión de equipo")}>
        <div className="tw-toolbar">
          {teamRow && <label>{tr("Reporting team", "Equipo de reporte")}<NativeSelect value={teamId} disabled={busy} onChange={event => {
            selectTeam(event.target.value); setDraft(null); setPerson(""); changeScope();
          }}>{scope?.teams.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</NativeSelect></label>}
          {owner && <button type="button" disabled={busy || !scope} onClick={() => setDraft({ id: "", name: "", supervisorId: "" })}>{tr("New reporting team", "Nuevo equipo de reporte")}</button>}
          {owner && teamRow && <button type="button" disabled={busy} onClick={() => setDraft(teamRow)}>{tr("Edit team", "Editar equipo")}</button>}
        </div>
        {draft && <form className="tw-toolbar tw-reporting-form" onSubmit={event => {
          event.preventDefault(); const next = draft;
          if (busy || !next.name.trim() || !next.supervisorId) return;
          void run(async () => {
            const id = await service.saveTeam(next.id, next.name.trim(), next.supervisorId);
            selectTeam(id); setDraft(null); changeScope(); refresh();
          });
        }}>
          <label>{tr("Team name", "Nombre del equipo")}<input maxLength={100} value={draft.name} required disabled={busy} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          <label>{tr("Direct supervisor", "Supervisor directo")}<NativeSelect value={draft.supervisorId} required disabled={busy} onChange={event => setDraft({ ...draft, supervisorId: event.target.value })}>
            <option value="">{tr("Choose a supervisor", "Elige un supervisor")}</option>
            {rosterPeople.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
          </NativeSelect></label>
          <button type="submit" disabled={busy || !draft.name.trim() || !draft.supervisorId}>{tr("Save team", "Guardar equipo")}</button>
          <button type="button" disabled={busy} onClick={() => setDraft(null)}>{tr("Cancel", "Cancelar")}</button>
        </form>}
        {owner && scope && !teamRow && <p>{tr("Create a team and choose its supervisor to start collecting weekly submissions.", "Crea un equipo y elige a su supervisor para empezar a recibir envíos semanales.")}</p>}
        {teamRow && <p className="tw-reporting-hint">{tr("Supervisor", "Supervisor")}: <strong>{name(teamRow.supervisorId)}</strong></p>}
        {owner && teamRow && reviewData && <form className="tw-toolbar tw-reporting-form" onSubmit={event => {
          event.preventDefault();
          if (!person || busy) return;
          void run(async () => {
            const existing = await service.assignment(person);
            const today = reportingToday();
            const activeWeek = reportingWeeks(today.slice(0, 7)).find(week => week.to >= today);
            if (!activeWeek) throw new Error("report_week");
            await service.assign(person, teamId, existing?.startMs ?? activeWeek.startMs);
            setPerson(""); changeScope(); refresh();
          });
        }}>
          <label>{tr("Workspace member", "Miembro del espacio")}<NativeSelect value={person} required disabled={busy} onChange={event => setPerson(event.target.value)}>
            <option value="">{tr("Choose a member", "Elige un miembro")}</option>
            {rosterPeople.filter(p => !reviewRows.some(row => row.id === p.id)).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
          </NativeSelect></label>
          <button type="submit" disabled={!person || busy}>{tr("Assign or move to this team", "Asignar o mover a este equipo")}</button>
          <small>{tr("One reporting team per person. Moving someone changes who can review their hours.", "Cada persona tiene un solo equipo. Al moverla cambia quién puede revisar sus horas.")}</small>
        </form>}
        {teamRow && !reviewData && !reviewError && <p role="status">{tr("Loading team compliance…", "Cargando cumplimiento del equipo…")}</p>}
        {reviewData && (!reviewRows.length ? <p>{tr("No members assigned to this team yet.", "Aún no hay miembros asignados a este equipo.")}</p> : <>
          <div className="tw-reporting-metrics">
            <div><strong>{compliance.rate === null ? "—" : compliance.rate + "%"}</strong><span>{tr("Submission compliance", "Cumplimiento de envíos")}</span></div>
            <div><strong>{compliance.submitted} / {compliance.due}</strong><span>{tr("Submitted / due", "Enviadas / vencidas")}</span></div>
            <div><strong>{compliance.due - compliance.submitted}</strong><span>{tr("Missing weeks", "Semanas sin enviar")}</span></div>
          </div>
          <div className="tw-matrix-scroll tw-reporting-matrix" tabIndex={0} role="region" aria-label={tr("Team compliance by week", "Cumplimiento del equipo por semana")}>
            <table className="tw-matrix">
              <thead><tr><th scope="col">{tr("Member", "Miembro")}</th>{weeks.map(week => <th scope="col" key={week.startMs}>{weekLabel(week)}</th>)}
                <th scope="col">{tr("Compliance", "Cumplimiento")}</th>{owner && <th scope="col">{tr("Team access", "Acceso del equipo")}</th>}</tr></thead>
              <tbody>{reviewRows.map(row => <tr key={row.id}><th scope="row">{name(row.id)}</th>
                {weeks.map(week => {
                  const status = reportStatus(row, week);
                  return <td key={week.startMs}><span className="tw-week-state" data-state={status}>{statusLabel(status)}</span></td>;
                })}
                <td>{(() => {
                  const metric = weeklyCompliance(weeks.filter(week => week.startMs >= row.startMs).map(week => ({ week, submittedAt: receiptAt(row.id, week) })), now);
                  return metric.rate === null ? "—" : metric.rate + "%";
                })()}</td>
                {owner && <td><button type="button" disabled={busy} aria-label={tr("Remove", "Quitar") + " " + name(row.id)}
                  onClick={() => setRemoving(row)}>{tr("Remove", "Quitar")}</button></td>}
              </tr>)}</tbody>
              <tfoot><tr><th scope="row">{tr("Missing", "Sin enviar")}</th>{weeks.map(week => <td key={week.startMs}>
                {week.dueAt > now ? "—" : reviewRows.filter(row => week.startMs >= row.startMs && receiptAt(row.id, week) === undefined).length}
              </td>)}<td>{compliance.due - compliance.submitted}</td>{owner && <td />}</tr></tfoot>
            </table>
          </div>
          <div className="tw-toolbar tw-reporting-form" aria-label={tr("Export timesheets", "Exportar hojas de horas")}>
            <label>{tr("From week", "Desde la semana")}<NativeSelect value={firstDate} disabled={busy} onChange={event => {
              const from = event.target.value; setPreview(""); setExportChoice({ ...exportChoice, from, to: lastDate < from ? from : lastDate });
            }}>{exportWeeks.map(week => <option key={week.startMs} value={week.from}>{weekLabel(week)}</option>)}</NativeSelect></label>
            <label>{tr("Through week", "Hasta la semana")}<NativeSelect value={lastDate} disabled={busy} onChange={event => {
              setPreview(""); setExportChoice({ ...exportChoice, to: event.target.value });
            }}>{exportWeeks.map(week => <option key={week.startMs} value={week.from} disabled={week.from < firstDate}>{weekLabel(week)}</option>)}</NativeSelect></label>
            <label>{tr("People", "Personas")}<NativeSelect value={exportChoice.uid} disabled={busy} onChange={event => {
              setPreview(""); setExportChoice({ ...exportChoice, uid: event.target.value });
            }}><option value="">{tr("Whole team", "Todo el equipo")}</option>
              {reviewRows.map(row => <option key={row.id} value={row.id}>{name(row.id)}</option>)}</NativeSelect></label>
            <button type="button" disabled={busy} onClick={() => void exportReport("xlsx")}>{tr("Download Excel", "Descargar Excel")}</button>
            <button type="button" disabled={busy} onClick={() => void exportReport("pdf")}>{tr("Prepare PDF", "Preparar PDF")}</button>
            {busy && <span role="status">{tr("Working…", "Procesando…")}</span>}
          </div>
          {preview && <div className="tw-reporting-print">
            <button type="button" onClick={() => frame.current?.contentWindow?.print()}>{tr("Print / save PDF", "Imprimir / guardar PDF")}</button>
            <iframe ref={frame} sandbox="allow-same-origin allow-modals" title={tr("Weekly timesheet report preview", "Vista previa del reporte semanal")} srcDoc={preview} />
          </div>}
        </>)}
      </section>}
    </div>}
    <DestructiveDialog open={Boolean(removing)} entityName={removing ? name(removing.id) : ""}
      verb={tr("Remove from reporting team", "Quitar del equipo de reporte")}
      description={removing ? name(removing.id) : ""}
      impact={[tr("Stops weekly requests and removes the supervisor’s access. Saved hours and receipts are kept.",
        "Detiene las solicitudes semanales y retira el acceso del supervisor. Las horas y los envíos se conservan.")]}
      confirmLabel={tr("Remove assignment", "Quitar asignación")} cancelLabel={tr("Cancel", "Cancelar")}
      closeLabel={tr("Close", "Cerrar")} busyLabel={tr("Working…", "Procesando…")}
      busy={busy} onCancel={() => setRemoving(null)} onConfirm={() => {
        if (removing) return run(async () => { await service.unassign(removing.id); setRemoving(null); changeScope(); refresh(); });
      }} />
  </section>;
}
