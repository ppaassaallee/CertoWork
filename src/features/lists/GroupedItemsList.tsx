import { useMemo, type ReactNode } from "react";
import { DAvatarStack, DPill } from "../../desktop/ui";
import { localize } from "../../lib/localize";
import { useLocale } from "../../lib/useLocale";
import "../../desktop/ui/desktop-ui.css";
import "./groupedItemsList.css";

export type GroupedListItem = {
  id: string;
  title: string;
  status: string;
  priority?: string;
  projectName?: string;
  due?: string | null;
  assignees?: string[];
  monoId?: string;
};

const STATUS_TINT: Record<string, string> = {
  backlog: "is-backlog",
  "in progress": "is-progress",
  progress: "is-progress",
  review: "is-review",
  done: "is-done",
  completed: "is-done",
};

function priorityTone(p?: string) {
  const v = (p || "").toLowerCase();
  if (v === "high" || v === "critical") return "overdue";
  if (v === "medium") return "pending";
  if (v === "low") return "ok";
  return "neutral";
}

export function GroupedItemsList({
  items,
  groupedRows,
  density = "regular",
  onOpen,
  onComplete,
  onAddInStatus,
  onDueChange,
}: {
  items: GroupedListItem[];
  groupedRows?: Array<{ key: string; label: string; items: GroupedListItem[] }>;
  density?: "compact" | "regular";
  onOpen: (id: string) => void;
  onComplete?: (id: string) => void;
  onAddInStatus?: (status: string) => void;
  onDueChange?: (id: string, due: string) => void;
}) {
  const groups = useMemo(() => {
    if (groupedRows) return groupedRows.filter(group => group.items.length > 0)
      .map((group) => [group.key, group.label, group.items] as const);
    const map = new Map<string, GroupedListItem[]>();
    for (const it of items) {
      const key = it.status || "Backlog";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return [...map.entries()].map(([status, rows]) => [status, status, rows] as const);
  }, [groupedRows, items]);

  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);

  return (
    <div className={`grouped-lists d-root is-${density}`} data-testid="grouped-items-list">
      {groups.map(([key, label, rows]) => {
        const status = label || tr("Items", "Ítems");
        const tint =
          STATUS_TINT[status.toLowerCase()] ||
          (status.toLowerCase().includes("progress") ? "is-progress" : "is-backlog");
        return (
          <section className={`d-list-group ${tint}`} key={key} style={{ marginBottom: 14 }}>
            <div className="d-list-group-head">
              <span className="dot" style={{ width: 8, height: 8, borderRadius: 99, background: "currentColor" }} />
              <span className="mono">{status}</span>
              <span className="cnt">{rows.length}</span>
              {onAddInStatus && <button aria-label={`${tr("Add in", "Agregar en")} ${status}`} onClick={() => onAddInStatus(status)} type="button">+</button>}
            </div>
            <div className="grouped-cols" aria-hidden="true">
              <span>{tr("Name", "Nombre")}</span>
              <span>{tr("Priority", "Prioridad")}</span>
              <span>{tr("Project", "Proyecto")}</span>
              <span>{tr("Due", "Vence")}</span>
              <span>{tr("Assignee", "Asignado")}</span>
            </div>
            {rows.map((row) => (
              <div className="grouped-row" key={row.id}>
                <button className="grouped-item-title" onClick={() => onOpen(row.id)} type="button">
                  {row.monoId && <span className="mono">{row.monoId} </span>}{row.title}
                </button>
                <DPill tone={priorityTone(row.priority)}>{row.priority || tr("Not set", "Sin prioridad")}</DPill>
                <span className="grouped-project">{row.projectName || "—"}</span>
                {onDueChange ? <input aria-label={`${tr("Due date", "Fecha de entrega")}: ${row.title}`} type="date"
                  value={row.due?.slice(0, 10) || ""} onChange={event => onDueChange(row.id, event.target.value)} /> : <span>{row.due || "—"}</span>}
                <DAvatarStack labels={row.assignees || []} />
                {onComplete && !["done", "completed", "closed", "archived", "cancelled", "deleted"].includes(row.status.toLowerCase()) &&
                  <button className="cw-btn cw-btn-ghost cw-btn-sm grouped-done" type="button"
                    aria-label={`${tr("Mark done", "Marcar como terminado")}: ${row.title}`} onClick={() => onComplete(row.id)}>{tr("Done", "Terminar")}</button>}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function GroupedListShell({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}
