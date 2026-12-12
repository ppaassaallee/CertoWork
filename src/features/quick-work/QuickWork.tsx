import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocale } from "../../lib/useLocale";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { localize } from "../../lib/localize";
import { localDateKey } from "../../lib/workspaceDisplay";
import type { FocusItem } from "../work-focus/model";
import { orderQuickRows, QUICK_KINDS, quickDate, quickKinds, quickPatch, quickPool, quickTitle, type QuickKind } from "./model";
import "./quick-work.css";

type QuickWorkProps = {
  workspaceId: string;
  items: FocusItem[];
  tags: Array<{ id: string; name: string }>;
  onOpen: (id: string) => void;
  onCreate: (title: string, patch: Record<string, unknown>) => Promise<string | undefined>;
  onUpdate: (id: string, patch: Record<string, unknown>) => Promise<void>;
};

export function QuickWork({ workspaceId, items, tags, onCreate, onUpdate, onOpen }: QuickWorkProps) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const labels = { "two-minutes": tr("2 minutes", "2 minutos"), errand: tr("Errands", "Mandados"), reminder: tr("Reminders", "Recordatorios") };
  const [today, setToday] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    const tick = () => setToday(localDateKey(new Date()));
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  const [filter, setFilter] = useState<QuickKind | "all">("all");
  const [kind, setKind] = useState<QuickKind>("two-minutes");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [editing, setEditing] = useState(false);
  const [existing, setExisting] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showUpcoming, setShowUpcoming] = useState(false);
  const pool = useMemo(() => orderQuickRows(quickPool(items, workspaceId), locale), [items, locale, workspaceId]);
  const tagMap = useMemo(() => new Map(tags.map(tag => [tag.id, tag.name])), [tags]);
  const categorized = useMemo(() => pool.map(item => ({ item, kinds: quickKinds(item, tagMap) })), [pool, tagMap]);
  const matching = categorized.filter(({ kinds }) => filter === "all" ? kinds.length > 0 : kinds.includes(filter));
  const isUpcoming = ({ item, kinds }: typeof matching[number]) => kinds[0] === "reminder" && !!quickDate(item) && quickDate(item) > today;
  const actionable = matching.filter(row => !isUpcoming(row));
  const upcoming = matching.filter(isUpcoming);
  const current = pool.find(item => item.id === existing);
  const options = pool.filter(item => quickTitle(item).toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale))).slice(0, 30);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (editing ? !current : !title.trim()) || (kind === "reminder" && !quickDate({ id: "", dueDate: due }))) return;
    setBusy("form");
    setError("");
    setNotice("");
    try {
      const patch = quickPatch(kind, due);
      if (current && editing) await onUpdate(current.id, patch);
      else if (!await onCreate(title.trim(), patch)) throw new Error("missing-created-item");
      setTitle(""); setDue(""); setSearch(""); setExisting("");
      setFilter("all");
      if (kind === "reminder" && due > today) setShowUpcoming(true);
      setNotice(editing ? tr("Item added to this view.", "Ítem agregado a esta vista.") : tr("Item saved.", "Ítem guardado."));
    } catch {
      setError(tr("Couldn't save the item. Try again.", "No se pudo guardar el ítem. Inténtalo de nuevo."));
    } finally { setBusy(""); }
  }

  async function complete(id: string) {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await onUpdate(id, { status: "done", completedAt: new Date().toISOString() });
    } catch {
      setError(tr("Couldn't mark the item done. It's still on your list.", "No se pudo completar el ítem. Sigue en tu lista."));
    } finally { setBusy(""); }
  }

  function rows(list: typeof matching) {
    return <ul className="qw-list">{list.map(({ item, kinds }) => {
      const title = quickTitle(item);
      const date = quickDate(item);
      const dateLabel = !date ? "" : date === today ? tr("Today", "Hoy") :
        date < today ? tr("Overdue", "Vencido") : new Intl.DateTimeFormat(locale, { month:"short", day:"numeric", timeZone:"UTC" }).format(new Date(`${date}T12:00:00Z`));
      return <li key={item.id}>
        <div className="qw-title">
          <button type="button" onClick={() => onOpen(item.id)}>{title}</button>
          <div>{kinds.map(label => <span key={label}>{labels[label]}</span>)}{dateLabel && <span className={date < today ? "is-late" : ""} title={date}>{dateLabel}</span>}</div>
        </div>
        <button className="cw-btn cw-btn-ghost cw-btn-sm" type="button" disabled={!!busy}
          onClick={() => void complete(item.id)} aria-label={`${tr("Mark done", "Marcar como terminado")}: ${title}`}>
          {tr("Done", "Terminado")}
        </button>
      </li>;
    })}</ul>;
  }

  return <section className="qw-page" data-testid="quick-work">
    <header><h1>{tr("Quick list", "Lista rápida")}</h1><p>{tr("Two-minute tasks, errands, and reminders in one place.", "Tareas de dos minutos, mandados y recordatorios en un solo lugar.")}</p></header>
    <form className="qw-capture" onSubmit={submit}>
      <div className="qw-form-head">
        <h2>{editing ? tr("Add existing item", "Agregar ítem existente") : tr("Quick add", "Agregar rápido")}</h2>
        <button className="cw-btn cw-btn-ghost cw-btn-sm" type="button" onClick={() => { setEditing(!editing); setDue(""); setExisting(""); }} disabled={!!busy}>
          {editing ? tr("Create a new item", "Crear un ítem nuevo") : tr("Use an existing item", "Usar un ítem existente")}
        </button>
      </div>
      <div className="qw-fields">
        {editing ? <>
          <input type="search" aria-label={tr("Find an existing item", "Buscar un ítem existente")} placeholder={tr("Search your items…", "Busca en tus ítems…")}
            value={search} onChange={event => { setSearch(event.target.value); setExisting(""); setDue(""); }} />
          <NativeSelect required value={existing} onChange={event => {
            setExisting(event.target.value); setDue(quickDate(pool.find(item => item.id === event.target.value) || { id:"" }));
          }} aria-label={tr("Existing item", "Ítem existente")}>
            <option value="">{tr("Select an item", "Selecciona un ítem")}</option>
            {options.map(item => <option key={item.id} value={item.id}>{quickTitle(item)}</option>)}
          </NativeSelect>
        </> : <input required maxLength={500} aria-label={tr("Item title", "Título del ítem")} placeholder={tr("What do you need to do?", "¿Qué necesitas hacer?")}
          value={title} onChange={event => setTitle(event.target.value)} />}
        <NativeSelect aria-label={tr("Quick list category", "Categoría de lista rápida")} value={kind} onChange={event => setKind(event.target.value as QuickKind)}>
          {QUICK_KINDS.map(key => <option value={key} key={key}>{labels[key]}</option>)}
        </NativeSelect>
        {kind === "reminder" && <label>{tr("Reminder date", "Fecha del recordatorio")}<input required type="date" value={due} onChange={event => setDue(event.target.value)} /></label>}
        <button className="cw-btn cw-btn-primary cw-btn-sm" type="submit" disabled={!!busy || (editing ? !current : !title.trim()) || (kind === "reminder" && !due)}>
          {tr("Add to list", "Agregar a la lista")}
        </button>
      </div>
      {kind === "reminder" && <p className="qw-hint">{tr("Shows on this list by date. No notification is sent.", "Se muestra en esta lista por fecha. No envía una notificación.")}</p>}
      {editing && kind === "two-minutes" && <p className="qw-hint">{tr("This sets the item's estimate to two minutes.", "Esto fija la estimación del ítem en dos minutos.")}</p>}
    </form>
    {error && <p className="qw-error" role="alert">{error}</p>}
    {notice && <p className="qw-hint" role="status">{notice}</p>}
    <div className="qw-filters" role="group" aria-label={tr("Filter quick list", "Filtrar lista rápida")}>
      <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>{tr("All", "Todo")}</button>
      {QUICK_KINDS.map(key => <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); if (key === "reminder") setShowUpcoming(true); }}>{labels[key]}</button>)}
    </div>
    {actionable.length ? rows(actionable) : <p className="qw-hint">{tr("Nothing pending here.", "No tienes pendientes aquí.")}</p>}
    {upcoming.length > 0 && <details className="qw-upcoming" open={showUpcoming} onToggle={event => setShowUpcoming(event.currentTarget.open)}><summary>{tr("Upcoming reminders", "Próximos recordatorios")} ({upcoming.length})</summary>{rows(upcoming)}</details>}
  </section>;
}
