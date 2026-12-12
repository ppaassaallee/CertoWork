import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { focusBreadcrumb, focusItems, FOCUS_LIMIT, isFocusDone, kindOf, titleOf, type FocusItem } from "./model";
import { useWorkFocus } from "./useWorkFocus";
import "./work-focus.css";

type WorkFocusProps = {
  workspaceId: string;
  items: FocusItem[];
  mine: FocusItem[];
  projects: { id: string; name?: string; title?: string }[];
  onOpenItem: (id: string) => void;
};

export function WorkFocus({ uid, ...props }: WorkFocusProps & { uid: string }) {
  return <WorkFocusView {...props} focus={useWorkFocus(uid, props.workspaceId)} />;
}

export function WorkFocusView({ workspaceId, items, mine, projects, onOpenItem, focus }: WorkFocusProps & { focus: ReturnType<typeof useWorkFocus> }) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const [scope, setScope] = useState<"mine" | "visible">("mine");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(24);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const rows = useMemo(() => focusItems(items, workspaceId), [items, workspaceId]);
  const byId = useMemo(() => new Map(rows.map(item => [item.id, item])), [rows]);
  const projectTitles = useMemo(() => new Map(projects.map(p => [p.id, p.title || p.name || p.id])), [projects]);
  const myIds = useMemo(() => new Set(mine.map(item => item.id)), [mine]);
  const focusIds = new Set(focus.ids);
  const search = query.trim().toLocaleLowerCase(locale);
  const matches = rows.filter(item => {
    if (isFocusDone(item) || focusIds.has(item.id) || (scope === "mine" && !myIds.has(item.id))) return false;
    if (!search) return true;
    return [titleOf(item), typeLabel(item), ...focusBreadcrumb(item, byId, projectTitles)]
      .join(" ").toLocaleLowerCase(locale).includes(search);
  });

  function typeLabel(item: FocusItem) {
    switch (kindOf(item)) {
      case "epic": return tr("Epic", "Épica");
      case "feature": return tr("Feature", "Funcionalidad");
      case "subtask": return tr("Subtask", "Subtarea");
      case "bug": return tr("Bug", "Error");
      case "task": return tr("Task", "Tarea");
      case "story": return tr("Story", "Historia");
      case "ticket": return tr("Request", "Solicitud");
      case "issue": return tr("Issue", "Incidencia");
      default: return "PBI";
    }
  }

  async function setFocus(id: string, add: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const saved = await focus.save(id, add);
      if (!saved) setMessage(tr("You already have three priorities. Remove one before adding another.", "Ya tienes tres prioridades. Quita una antes de agregar otra."));
    } catch {
      setMessage(tr("Couldn’t save your priorities. Try again.", "No se pudieron guardar tus prioridades. Inténtalo de nuevo."));
    } finally {
      setBusy(false);
    }
  }

  function renderItem(id: string, pinned: boolean) {
    const item = byId.get(id);
    const title = item ? titleOf(item) : tr("Item no longer available in this view", "Ítem ya no disponible en esta vista");
    const path = item ? focusBreadcrumb(item, byId, projectTitles).join(" › ") : "";
    return (
      <li className="wf-row" key={id}>
        <div className="wf-details">
          {item ? <button className="wf-title" type="button" onClick={() => onOpenItem(id)}>{title}</button> : <span>{title}</span>}
          {item && <small><span className="wf-type">{typeLabel(item)}</span>{path && <span>{path}</span>}</small>}
        </div>
        {pinned && item && isFocusDone(item) && <span className="wf-done">{tr("Done", "Terminado")}</span>}
        <button
          className="cw-btn cw-btn-ghost cw-btn-sm"
          type="button"
          disabled={focus.loading || focus.failed || busy || (!pinned && focus.ids.length >= FOCUS_LIMIT)}
          onClick={() => void setFocus(id, !pinned)}
          aria-label={pinned ? `${tr("Remove priority", "Quitar prioridad")}: ${title}` : `${tr("Focus on", "Priorizar")}: ${title}`}
        >
          {pinned ? tr("Remove", "Quitar") : tr("Prioritize", "Priorizar")}
        </button>
      </li>
    );
  }

  return (
    <div className="wf-page" data-testid="work-focus">
      <header className="wf-header">
        <div><h1>{tr("Focus", "Enfoque")}</h1><p>{tr("Decide what matters today without losing sight of the rest.", "Decide qué importa hoy sin perder de vista el resto.")}</p></div>
        <Link to="/my-work/quick">{tr("Quick list", "Lista rápida")}</Link>
        <Link to="/my-work/focus?history=today">{tr("Previous Run views", "Vistas anteriores de Run")}</Link>
      </header>
      <div className="wf-grid">
        <section className="wf-card" aria-labelledby="wf-priorities">
          <header className="wf-section-head"><h2 id="wf-priorities">{tr("Today’s priorities", "Prioridades de hoy")}</h2><span aria-live="polite">{focus.ids.length} / {FOCUS_LIMIT}</span></header>
          <p>{tr("Private to you. This does not change the item, its due date, or its owner.", "Solo para ti. No cambia el ítem, su fecha ni su responsable.")}</p>
          {focus.loading && <p role="status">{tr("Loading priorities…", "Cargando prioridades…")}</p>}
          {message && <p role="alert">{message}</p>}
          {focus.failed && <p role="alert">{tr("Couldn’t load your saved priorities. Refresh to try again.", "No se pudieron cargar tus prioridades. Actualiza para volver a intentar.")}</p>}
          {!focus.loading && !focus.failed && !focus.ids.length && <p>{tr("Choose up to three items from the work list.", "Elige hasta tres ítems de la lista de trabajo.")}</p>}
          {focus.ids.length > 0 && <ol className="wf-list">{focus.ids.map(id => renderItem(id, true))}</ol>}
          <div className="wf-links">
            <Link to="/my-work/focus?history=queue&queue=decide">{tr("Decisions", "Decisiones")}</Link>
            <Link to="/my-work/focus?history=queue&queue=owed">{tr("Follow-ups", "Seguimientos")}</Link>
            <Link to="/my-work/waiting">{tr("Waiting", "En espera")}</Link>
            <Link to="/my-work/week">{tr("Calendar", "Calendario")}</Link>
            <Link to="/my-work/focus?history=close">{tr("Close the day", "Cerrar el día")}</Link>
          </div>
        </section>
        <section className="wf-card" aria-labelledby="wf-work">
          <header className="wf-section-head"><h2 id="wf-work">{tr("Work in this space", "Trabajo en este espacio")}</h2><span>{matches.length}</span></header>
          <div className="wf-filters">
            <div className="wf-segments" role="group" aria-label={tr("Work scope", "Alcance del trabajo")}>
              <button type="button" aria-pressed={scope === "mine"} onClick={() => { setScope("mine"); setShow(24); }}>{tr("My items", "Mis ítems")}</button>
              <button type="button" aria-pressed={scope === "visible"} onClick={() => { setScope("visible"); setShow(24); }}>{tr("All visible work", "Todo lo visible")}</button>
            </div>
            <input type="search" aria-label={tr("Find work", "Buscar ítems")} placeholder={tr("Search title, type or project…", "Buscar por título, tipo o proyecto…")}
              value={query} onChange={event => { setQuery(event.target.value); setShow(24); }} />
          </div>
          {matches.length ? <ul className="wf-list">{matches.slice(0, show).map(item => renderItem(item.id, false))}</ul> : <p>{tr("No open items match this view.", "No hay ítems abiertos que coincidan.")}</p>}
          {matches.length > show && <button className="cw-btn cw-btn-ghost cw-btn-sm" type="button" onClick={() => setShow(n => n + 24)}>{tr("Show more", "Mostrar más")}</button>}
        </section>
      </div>
    </div>
  );
}
