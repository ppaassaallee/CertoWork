import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X } from "../../components/ui/Icon";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { useLocale } from "../../lib/useLocale";
import { getTodayKey } from "../dailyPlan/dateKeys";
import { calendarBudget, emptyProgress, focusCandidates, focusEligible, focusStatus, focusTitle, isWaiting, makeFocusPlan, parseProgress, type FocusStep, type FocusWorkItem, type ProgressSuggestion } from "./model";
import "./startWorking.css";

type Request = (kind: "focus_plan" | "focus_progress", text: string, context: object, signal: AbortSignal) => Promise<unknown>;
export type FocusChange = { kind: "status"; value: ProgressSuggestion["status"] } | { kind: "comment" | "followUp"; value: string };
type Session = { intent: string; minutes: string; steps: FocusStep[]; notes: Record<string, string>; current: string };
const blank: Session = { intent: "", minutes: "", steps: [], notes: {}, current: "" };

function readSession(key: string): Session {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved?.notes && Array.isArray(saved.steps) && typeof saved.intent === "string") return { ...blank, ...saved };
  } catch { /* storage is optional */ }
  return blank;
}

export function StartWorkingDialog({ sessionKey, scopeLabel, items, events, calendarConnected, request, onApply, onClose }: {
  sessionKey: string;
  scopeLabel: string;
  items: FocusWorkItem[];
  events: readonly { start: string; end?: string; allDay?: boolean; status?: string }[];
  calendarConnected: boolean;
  request: Request;
  onApply(itemId: string, change: FocusChange): Promise<void>;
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
  const [editing, setEditing] = useState(!session.steps.length);
  const [proposal, setProposal] = useState<ProgressSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const visible = session.steps.flatMap(step => {
    const item = items.find(row => row.id === step.id && ((focusEligible(row) && !isWaiting(row)) || session.current === row.id));
    return item ? [{ ...step, item }] : [];
  });
  const active = visible.find(step => step.id === session.current) || visible[0];
  const budget = calendarBudget(Number(session.minutes), events, Date.now());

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

  const start = async () => {
    if (busy || !session.minutes || budget <= 0) return;
    setBusy(true); setError(""); setNotice(""); setProposal(null);
    const controller = new AbortController();
    abort.current = controller;
    const candidates = focusCandidates(items, getTodayKey(), session.intent);
    try {
      let suggested: unknown;
      if (candidates.some(item => item.minutes <= budget)) {
        try {
          suggested = await request("focus_plan", session.intent.trim() || tr("Choose the next best action.", "Elige la mejor acción siguiente."), { language: locale, budget, candidates }, controller.signal);
        } catch {
          if (!controller.signal.aborted) setNotice(tr("AI is unavailable. This plan uses your priorities and due dates.", "La IA no está disponible. El plan usa tus prioridades y fechas."));
        }
      }
      if (controller.signal.aborted) return;
      const steps = makeFocusPlan(candidates, budget, suggested);
      setSession(current => ({ ...current, steps, current: steps[0]?.id || "" }));
      setEditing(false);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };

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
      {editing ? <form className="sw-form" onSubmit={event => { event.preventDefault(); void start(); }}>
        <label>{tr("What needs your attention?", "¿Qué necesita tu atención?")}
          <textarea maxLength={1200} value={session.intent} onChange={event => setSession(current => ({ ...current, intent: event.target.value }))} placeholder={tr("I need to move the proposal forward, but I’m waiting for the numbers.", "Necesito avanzar con la propuesta, pero todavía espero los números.")} />
        </label>
        <label>{tr("Minutes available", "Minutos disponibles")}
          <input max={480} min={1} required type="number" value={session.minutes} onChange={event => setSession(current => ({ ...current, minutes: event.target.value }))} />
        </label>
        <p className="sw-muted">{calendarConnected
          ? tr(`Up to ${budget} min within the calendar data available.`, `Hasta ${budget} min según el calendario disponible.`)
          : tr("No connected calendar data. We’ll use the time you enter.", "No hay datos de calendario conectado. Usaremos el tiempo que indiques.")}</p>
        <button className="sw-primary" disabled={busy || !session.minutes || budget <= 0} type="submit"><Sparkles size={16} aria-hidden="true" />{busy ? tr("Planning…", "Preparando…") : tr("Build my focus", "Preparar mi enfoque")}</button>
      </form> : <>
        <div className="sw-section-head"><h3>{tr("Today’s focus", "Enfoque de hoy")}</h3><button className="sw-quiet" disabled={busy} onClick={() => { setEditing(true); setProposal(null); }} type="button">{tr("Adjust plan", "Ajustar plan")}</button></div>
        {active ? <article className="sw-active">
          <small>{tr("NOW", "AHORA")}</small><h4>{focusTitle(active.item)}</h4>
          <p>{active.next || tr("Take the next concrete step on this item.", "Avanza con el siguiente paso concreto de este ítem.")}</p>
          {active.reason && <p className="sw-muted">{active.reason}</p>}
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
        </article> : <p className="sw-note">{tr("No open next action fits this block. Adjust the time or work scope.", "Ninguna acción pendiente cabe en este bloque. Ajusta el tiempo o el alcance.")}</p>}
        {visible.some(step => step.id !== active?.id) && <section className="sw-later"><h3>{tr("Next", "Después")}</h3>
          {visible.filter(step => step.id !== active?.id).map(step => <button className="sw-quiet" disabled={busy} key={step.id} onClick={() => { setSession(current => ({ ...current, current: step.id })); setProposal(null); setNotice(""); setError(""); }} type="button">{focusTitle(step.item)}</button>)}
        </section>}
        {items.some(item => focusEligible(item) && isWaiting(item)) && <section className="sw-later"><h3>{tr("Waiting", "En espera")}</h3><ul>
          {items.filter(item => focusEligible(item) && isWaiting(item)).slice(0, 4).map(item => <li key={item.id}>{focusTitle(item)}</li>)}
        </ul></section>}
      </>}
    </div>
  </dialog>, document.body);
}
