import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, Sparkles, X } from "../../components/ui/Icon";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { useLocale } from "../../lib/useLocale";
import { workItemTypeLabel } from "../../lib/workItemTypeLabels";
import { getTodayKey } from "../dailyPlan/dateKeys";
import { emptyProgress, focusCandidates, focusEligible, focusHierarchy, focusStatus, focusTitle, focusWindows, isWaiting, parseProgress, readAgenda, scheduleFocus, type FocusCalendarEvent, type FocusProject, type FocusRole, type FocusStep, type FocusWorkItem, type ProgressSuggestion } from "./model";
import "./startWorking.css";

type Request = (kind: "focus_plan" | "focus_progress", text: string, context: object, signal: AbortSignal) => Promise<unknown>;
export type FocusChange = { kind: "status"; value: ProgressSuggestion["status"] } | { kind: "comment" | "followUp"; value: string };
type Session = { intent: string; minutes: string; steps: FocusStep[]; notes: Record<string, string>; current: string; role: FocusRole; excluded: string[]; source: "ai" | "signals" | "manual" | "" };
const blank: Session = { intent: "", minutes: "60", steps: [], notes: {}, current: "", role: "lead", excluded: [], source: "" };

function readSession(key: string): Session {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved?.notes && Array.isArray(saved.steps) && typeof saved.intent === "string") {
      return { ...blank, ...saved, minutes: saved.minutes || blank.minutes,
        steps: saved.steps.filter((row: FocusStep) => Number.isFinite(row.start) && Number.isFinite(row.end) && Number(row.end) > Date.now()) };
    }
  } catch { /* storage is optional */ }
  return blank;
}

export function StartWorkingDialog({ sessionKey, scopeLabel, items, hierarchyItems = items, projects = [], events, calendarConnected, request, onApply, onOpenItem, onClose }: {
  sessionKey: string;
  scopeLabel: string;
  items: FocusWorkItem[];
  hierarchyItems?: FocusWorkItem[];
  projects?: FocusProject[];
  events: readonly FocusCalendarEvent[];
  calendarConnected: boolean;
  request: Request;
  onApply(itemId: string, change: FocusChange): Promise<void>;
  onOpenItem?: (itemId: string) => void;
  onClose(): void;
}) {
  const locale = useLocale();
  const tr = (en: string, es: string) => locale === "es" ? es : en;
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef(document.activeElement);
  const abort = useRef<AbortController | null>(null);
  const applying = useRef(false);
  const [session, setSession] = useState(() => readSession(sessionKey));
  const [editing, setEditing] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [find, setFind] = useState("");
  const [instruction, setInstruction] = useState("");
  const autoPlan = useRef(false);
  const [proposal, setProposal] = useState<ProgressSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const visible = session.steps.flatMap(step => {
    const item = items.find(row => row.id === step.id && ((focusEligible(row) && !isWaiting(row)) || session.current === row.id));
    return item ? [{ ...step, item }] : [];
  });
  const active = visible.find(step => step.id === session.current) || visible[0];
  const projectAndPath = useMemo(() => focusHierarchy(hierarchyItems, projects), [hierarchyItems, projects]);
  const budget = Math.max(0, Math.min(480, Number(session.minutes) || 0));
  const windows = focusWindows(events, calendarConnected, Date.now(), budget);
  const clock = new Intl.DateTimeFormat(locale === "es" ? "es-GT" : "en-US", { hour: "numeric", minute: "2-digit" });
  const timeLabel = (step: FocusStep) => step.start && step.end ? `${clock.format(step.start)} – ${clock.format(step.end)}` : "";
  const getCandidates = (intent: string) => {
    const terms = [...new Set(intent.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [])].slice(0, 28);
    const pool = new Map(items.map(item => [item.id, item]));
    return focusCandidates(items, getTodayKey(), intent, Number.MAX_SAFE_INTEGER).map(row => {
      const path = projectAndPath(pool.get(row.id)!);
      const source = `${path.project} ${path.path.slice(0, -1).map(parent => parent.title).join(" ")}`.toLowerCase();
      return { ...row, score: row.score + terms.reduce((score, term) => score + (source.includes(term) ? 9 : 0), 0) };
    }).filter(row => !session.excluded.includes(row.id)).sort((a, b) => b.score - a.score).slice(0, 16);
  };
  const describe = (item: FocusWorkItem) => {
    const data = projectAndPath(item);
    const project = data.project || (data.hasProject ? tr("Project not available", "Proyecto no disponible") : tr("No project", "Sin proyecto"));
    return <div className="sw-context">
      <strong>{project}</strong>
      <ol aria-label={tr("Item hierarchy", "Jerarquía del ítem")}>{data.path.map((row, index) => <li key={row.id}>
        <span className={index === data.path.length - 1 ? "sw-kind" : undefined}>{workItemTypeLabel(row.kind, locale)}</span>
        {index < data.path.length - 1 && <span>{row.title}</span>}
      </li>)}</ol>
    </div>;
  };
  const fallbackAction = (item: FocusWorkItem) => session.role === "lead"
    ? tr(`Review progress on “${focusTitle(item)}”. Confirm who owns the next step and ask only for the decision or update you need.`,
        `Revisa el avance de «${focusTitle(item)}». Confirma quién tiene el siguiente paso y pide solo la decisión o actualización que necesitas.`)
    : tr(`Open “${focusTitle(item)}” and choose one deliverable you can advance in this block.`,
        `Abre «${focusTitle(item)}» y elige un entregable que puedas avanzar en este bloque.`);

  useEffect(() => {
    const element = dialog.current;
    const previous = opener.current;
    element?.showModal();
    return () => {
      abort.current?.abort();
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch { /* optional */ }
  }, [session, sessionKey]);

  const start = async (refinement = "") => {
    if (busy || budget < 10) return;
    setBusy(true); setError(""); setNotice(""); setProposal(null);
    const controller = new AbortController();
    abort.current = controller;
    const intent = [session.intent, refinement].filter(Boolean).join("\n").slice(0, 1800);
    const candidates = getCandidates(intent);
    try {
      let recommended: FocusStep[] = [];
      if (candidates.length && windows.length) {
        try {
          const allowedItems = new Map(items.map(item => [item.id, item]));
          const suggested = await request("focus_plan", intent || tr("Choose the best use of my time based on my role and the current work.", "Elige el mejor uso de mi tiempo según mi rol y el trabajo pendiente."), {
            language: locale,
            role: session.role,
            budget,
            windows: windows.map(window => ({ start: clock.format(window.start), end: clock.format(window.end) })),
            currentPlan: session.steps.map(step => step.id),
            candidates: candidates.map(candidate => {
              const item = allowedItems.get(candidate.id)!;
              const context = projectAndPath(item);
              return { id: candidate.id, title: candidate.title, minutes: candidate.minutes, due: candidate.due, context: candidate.context.slice(0, 100),
                project: context.project, path: context.path.slice(0, -1).map(row => ({ kind: row.kind, title: row.title.slice(0, 68) })),
                status: focusStatus(item), owner: typeof item.owner === "string" ? item.owner.slice(0, 80) : "" };
            }),
          }, controller.signal);
          const recommendation = suggested as { steps?: unknown[]; noSuitableWork?: boolean };
          if (recommendation.noSuitableWork === true && Array.isArray(recommendation.steps) && recommendation.steps.length === 0) {
            if (!controller.signal.aborted) {
              setSession(current => ({ ...current, intent, steps: [], current: "", source: "ai" }));
              setNotice(tr("No suitable action matched this request. Adjust your instructions or add a work item.", "No encontré una acción adecuada para este pedido. Ajusta las instrucciones o agrega un ítem."));
              setEditing(false); setInstruction(""); setProgressOpen(false);
            }
            return;
          }
          recommended = readAgenda(suggested);
        } catch {
          if (!controller.signal.aborted) setNotice(tr("AI is unavailable. This plan uses your calendar, priorities, and due dates.", "La IA no está disponible. El plan usa tu calendario, prioridades y fechas."));
        }
      }
      if (controller.signal.aborted) return;
      const agenda = scheduleFocus(recommended, candidates, windows, budget);
      if (refinement && !agenda.length && session.steps.length) {
        setNotice(tr("This request didn’t produce a revised agenda. Your plan is unchanged; you can add or remove items below.", "Este pedido no generó una agenda nueva. Tu plan no cambió; puedes agregar o quitar ítems abajo."));
        return;
      }
      const steps = agenda.length ? agenda : scheduleFocus(candidates.map(row => ({ id: row.id, next: "", reason: "" })), candidates, windows, budget);
      setSession(current => ({ ...current, intent, steps, current: steps[0]?.id || "", source: agenda.length ? "ai" : "signals" }));
      setProgressOpen(false);
      setEditing(false);
      setInstruction("");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  useEffect(() => {
    if (autoPlan.current || session.steps.length || session.source === "manual" || !items.length || busy) return;
    autoPlan.current = true;
    void start();
  }, [items, busy, session.steps.length, session.source]);

  const editAgenda = (ids: string[], exclude?: string) => {
    autoPlan.current = true;
    const candidates = focusCandidates(items, getTodayKey(), "", Number.MAX_SAFE_INTEGER);
    const steps = scheduleFocus(ids.map(id => session.steps.find(step => step.id === id) || { id, next: "", reason: "" }), candidates, windows, budget);
    if (ids.length > steps.length) {
      setNotice(tr("There isn’t another free block. Remove an item or increase the time to add one.", "No hay otro bloque libre. Quita un ítem o aumenta el tiempo para agregar otro."));
      return;
    }
    setSession(current => ({ ...current, steps, current: steps[0]?.id || "", source: "manual",
      excluded: exclude ? [...new Set([...current.excluded, exclude])] : current.excluded.filter(id => !ids.includes(id)) }));
    setProgressOpen(false); setProposal(null); setNotice("");
  };

  const queued = visible.filter(step => step.id !== active?.id);
  const choices = focusCandidates(items, getTodayKey(), find, Number.MAX_SAFE_INTEGER).filter(candidate => {
    if (session.steps.some(step => step.id === candidate.id)) return false;
    const item = items.find(row => row.id === candidate.id)!;
    const metadata = projectAndPath(item);
    return !find.trim() || `${candidate.title} ${metadata.project} ${metadata.path.map(row => row.title).join(" ")}`
      .toLowerCase().includes(find.trim().toLowerCase());
  }).slice(0, 8);

  const review = async () => {
    if (!active || busy) return;
    const note = session.notes[active.id]?.trim();
    if (!note) return;
    setBusy(true); setError(""); setNotice(""); setProposal(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const answer = await request("focus_progress", note, { language: locale, item: { title: focusTitle(active.item), status: focusStatus(active.item) } }, controller.signal);
      if (!controller.signal.aborted) setProposal(parseProgress(answer));
    } catch {
      if (!controller.signal.aborted) {
        setProposal(emptyProgress());
        setNotice(tr("AI is unavailable. Your note is still private; you can prepare a change manually.", "La IA no está disponible. Tu nota sigue privada; puedes preparar un cambio manualmente."));
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const apply = async (change: FocusChange) => {
    if (!active || !change.value.trim() || busy || applying.current) return;
    applying.current = true;
    setBusy(true); setError(""); setNotice("");
    try {
      await onApply(active.id, { ...change, value: change.value.trim() } as FocusChange);
      setProposal(current => current && { ...current, [change.kind]: "" });
      setNotice(tr("Change saved to the item.", "Cambio guardado en el ítem."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("Could not save. Review the item before trying again.", "No se pudo guardar. Revisa el ítem antes de reintentar."));
    } finally {
      applying.current = false;
      setBusy(false);
    }
  };

  return createPortal(<dialog aria-labelledby={heading} className="sw-dialog" ref={dialog} onCancel={event => { event.preventDefault(); if (!applying.current) onClose(); }}>
    <header className="sw-header"><div><small>{scopeLabel}</small><h2 id={heading}>{tr("Start working", "Empezar a trabajar")}</h2></div>
      <button autoFocus aria-label={tr("Close", "Cerrar")} className="sw-close" disabled={busy && applying.current} onClick={onClose} type="button"><X size={20} aria-hidden="true" /></button>
    </header>
    <div className="sw-body">
      {notice && <p className="sw-note" role="status">{notice}</p>}
      {error && <p className="sw-note is-error" role="alert">{error}</p>}
      <div className="sw-section-head"><h3>{tr("Your focus agenda", "Tu agenda de enfoque")}</h3>
        <button className="sw-quiet" disabled={busy} onClick={() => setEditing(value => !value)} type="button">{editing ? tr("Close settings", "Cerrar ajustes") : tr("Time & role", "Tiempo y rol")}</button>
      </div>
      <p className="sw-muted sw-budget"><Calendar size={14} aria-hidden="true" /> {calendarConnected
        ? tr(`Fits around calendar events · up to ${budget} min of focus`, `Respeta tus reuniones · hasta ${budget} min de enfoque`)
        : tr(`${budget} min assumed · no connected calendar data`, `${budget} min de referencia · sin datos de calendario conectado`)}
        {session.source === "ai" ? tr(" · AI recommendation", " · Recomendación de IA") : session.source === "manual" ? tr(" · Edited by you", " · Editado por ti") : session.source ? tr(" · Based on work signals", " · Basado en tus pendientes") : ""}</p>
      {editing && <form className="sw-form sw-controls" onSubmit={event => { event.preventDefault(); void start(); }}>
        <label>{tr("What needs your attention?", "¿Qué necesita tu atención?")}
          <textarea maxLength={1200} value={session.intent} onChange={event => setSession(current => ({ ...current, intent: event.target.value }))} placeholder={tr("I need to move the proposal forward, but I’m waiting for the numbers.", "Necesito avanzar con la propuesta, pero todavía espero los números.")} />
        </label>
        <label>{tr("Minutes available", "Minutos disponibles")}
          <input max={480} min={10} required type="number" value={session.minutes} onChange={event => setSession(current => ({ ...current, minutes: event.target.value }))} />
        </label>
        <label>{tr("My role today", "Mi rol hoy")}
          <NativeSelect value={session.role} onChange={event => setSession(current => ({ ...current, role: event.target.value === "hands_on" ? "hands_on" : "lead" }))}>
            <option value="lead">{tr("Lead, decide and unblock", "Liderar, decidir y desbloquear")}</option>
            <option value="hands_on">{tr("Do the work myself", "Ejecutar el trabajo directamente")}</option>
          </NativeSelect>
        </label>
        <button className="sw-primary" disabled={busy || budget < 10} type="submit"><Sparkles size={16} aria-hidden="true" />{tr("Rebuild agenda", "Rehacer agenda")}</button>
      </form>}
      <form className="sw-refine" onSubmit={event => { event.preventDefault(); void start(instruction.trim()); }}>
        <label>{tr("Tell AI what to change", "Dile a la IA qué cambiar")}
          <input value={instruction} maxLength={600} onChange={event => setInstruction(event.target.value)} placeholder={tr("Add a Vanguard follow-up; skip technical work.", "Agrega un seguimiento de Vanguard; quita el trabajo técnico.")} /></label>
        <button className="sw-primary" disabled={busy || !instruction.trim()} type="submit"><Sparkles size={16} aria-hidden="true" />{tr("Revise agenda", "Revisar agenda")}</button>
      </form>
      {busy && !active && <p role="status" className="sw-note">{tr("Reviewing your calendar, projects, and priorities…", "Analizando tu calendario, proyectos y prioridades…")}</p>}
      <>
        {active ? <article className="sw-active">
          <div className="sw-section-head"><small>{visible[0]?.id === active.id ? tr("FIRST RECOMMENDED BLOCK", "PRIMER BLOQUE RECOMENDADO") : tr("SELECTED BLOCK", "BLOQUE SELECCIONADO")} · {timeLabel(active)}</small>
            <button className="sw-quiet" disabled={busy} onClick={() => editAgenda(session.steps.filter(step => step.id !== active.id).map(step => step.id), active.id)} type="button">{tr("Remove from plan", "Quitar del plan")}</button></div>
          {describe(active.item)}
          <h4>{active.next || fallbackAction(active.item)}</h4>
          <p className="sw-muted">{tr("Work item:", "Ítem:")} {focusTitle(active.item)}
            {onOpenItem && <button className="sw-link" type="button" onClick={() => onOpenItem(active.id)}>{tr("Open item", "Abrir ítem")}</button>}</p>
          <p className="sw-muted">{active.reason || tr("Selected using your open work, priorities and available time.", "Seleccionado según tus pendientes, prioridades y el tiempo disponible.")}</p>
          <button className="sw-quiet" aria-expanded={progressOpen} disabled={busy} onClick={() => setProgressOpen(open => !open)} type="button">{progressOpen ? tr("Hide progress", "Ocultar avance") : tr("Record progress", "Registrar avance")}</button>
          {progressOpen && <>
          <label>{tr("What did you do?", "¿Qué avanzaste?")}
            <textarea maxLength={1800} value={session.notes[active.id] || ""} onChange={event => {
              const note = event.target.value;
              setSession(current => ({ ...current, notes: { ...current.notes, [active.id]: note } }));
              setProposal(null);
            }} />
          </label>
          <p className="sw-muted">{tr("Draft saved on this device. Nothing is posted unless you apply a change.", "Borrador guardado en este dispositivo. No se publica nada sin tu confirmación.")}</p>
          <button className="sw-primary" disabled={busy || !session.notes[active.id]?.trim()} onClick={() => void review()} type="button"><Sparkles size={16} aria-hidden="true" />{busy ? tr("Working…", "Procesando…") : tr("Review changes", "Revisar cambios")}</button>
          {proposal && <section aria-label={tr("Proposed changes", "Cambios propuestos")} className="sw-proposal">
            <strong>{tr("Review before applying", "Revisa antes de aplicar")}</strong>
            <div className="sw-change"><label>{tr("Status", "Estado")}
              <NativeSelect value={proposal.status} onChange={event => setProposal({ ...proposal, status: parseProgress({ status: event.target.value }).status })}>
                <option value="">{tr("No change", "Sin cambio")}</option><option value="in_progress">{tr("In progress", "En progreso")}</option>
                <option value="blocked">{tr("Blocked", "Bloqueado")}</option><option value="done">{tr("Done", "Terminado")}</option>
              </NativeSelect></label>
              <button className="sw-quiet" disabled={busy || !proposal.status || proposal.status === focusStatus(active.item)} onClick={() => void apply({ kind: "status", value: proposal.status })} type="button">{proposal.status === "done" ? tr("Confirm completion", "Confirmar que terminé") : tr("Apply status", "Aplicar estado")}</button>
            </div>
            <div className="sw-change"><label>{tr("Follow-up title", "Título del seguimiento")}<input maxLength={160} value={proposal.followUp} onChange={event => setProposal({ ...proposal, followUp: event.target.value })} /></label>
              <button className="sw-quiet" disabled={busy || !proposal.followUp.trim()} onClick={() => void apply({ kind: "followUp", value: proposal.followUp })} type="button">{tr("Create follow-up", "Crear seguimiento")}</button></div>
            <div className="sw-change"><label>{tr("Shared comment", "Comentario compartido")}<textarea maxLength={900} value={proposal.comment} onChange={event => setProposal({ ...proposal, comment: event.target.value })} /></label>
              <button className="sw-quiet" disabled={busy || !proposal.comment.trim()} onClick={() => void apply({ kind: "comment", value: proposal.comment })} type="button">{tr("Post comment", "Publicar comentario")}</button></div>
          </section>}
          </>}
        </article> : !busy && <p className="sw-note">{tr("No block is scheduled. Adjust the time, tell AI what matters, or start from an item.", "No hay un bloque programado. Ajusta el tiempo, dile a la IA qué importa o agrega un ítem.")}</p>}
        {queued.length > 0 && <section className="sw-later"><h3>{tr("Other blocks", "Otros bloques")}</h3>
          {queued.map(step => <div className="sw-agenda-row" key={step.id}>
            <button className="sw-agenda-open" disabled={busy} onClick={() => { setSession(current => ({ ...current, current: step.id })); setProgressOpen(false); setProposal(null); setNotice(""); setError(""); }} type="button">
              <small>{timeLabel(step)}</small>{describe(step.item)}<strong>{step.next || focusTitle(step.item)}</strong>
            </button>
            <button className="sw-quiet" aria-label={`${tr("Remove", "Quitar")} ${focusTitle(step.item)}`} disabled={busy} onClick={() => editAgenda(session.steps.filter(row => row.id !== step.id).map(row => row.id), step.id)} type="button"><X size={15} aria-hidden="true" /></button>
          </div>)}
        </section>}
        <button className="sw-quiet" aria-expanded={addOpen} disabled={busy} onClick={() => setAddOpen(open => !open)} type="button">{tr("Add an existing item", "Agregar un ítem existente")}</button>
        {addOpen && <section className="sw-later" aria-label={tr("Add to plan", "Agregar al plan")}>
          <label>{tr("Find a project or item", "Busca un proyecto o ítem")}<input type="search" value={find} onChange={event => setFind(event.target.value)} /></label>
          {choices.map(candidate => {
            const item = items.find(row => row.id === candidate.id)!;
            return <button className="sw-agenda-open" key={item.id} disabled={busy} onClick={() => editAgenda([...visible.map(row => row.id), item.id])} type="button">{describe(item)}<strong>{focusTitle(item)}</strong></button>;
          })}
          {!choices.length && <p className="sw-muted">{tr("No matching open items.", "No hay ítems pendientes que coincidan.")}</p>}
        </section>}
        {items.some(item => focusEligible(item) && isWaiting(item)) && <details className="sw-later"><summary>{tr("Waiting", "En espera")}</summary><ul>
          {items.filter(item => focusEligible(item) && isWaiting(item)).slice(0, 4).map(item => <li key={item.id}>{describe(item)}{focusTitle(item)}</li>)}
        </ul></details>}
      </>
    </div>
  </dialog>, document.body);
}
