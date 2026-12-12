import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getLocale, t, type MessageKey } from "../../../lib/i18n";
import { localize } from "../../../lib/localize";
import { useLocale } from "../../../lib/useLocale";
import {
  ArrowUpDown,
  Bookmark,
  Bug,
  Calendar,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  FileText,
  Filter,
  GitBranch,
  Kanban,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  MoreHorizontal,
  Plus,
  Receipt,
  Sparkles,
  Star,
  Zap,
} from "../../../components/ui/Icon";
import type { WorkItemsViewMode } from "../../../lib/itemViewMemory";
import {
  formatCheckpointLabel,
  taskWorkLane,
} from "../../../lib/projectPortfolio";
import { projectWorkCounts } from "../../../lib/projectWorkCounts";
import { hierarchyKind, type HierarchyKind } from "../../../lib/itemHierarchy";
import { workItemTypeLabel } from "../../../lib/workItemTypeLabels";
import { checklistItems, checklistProgress } from "../../../lib/kanbanFeatures";
import { notionEstimateHours } from "../../../lib/notionProjectTable";
import { isOverviewEnabled } from "../../overview/overviewFlag";
import { StartWorkingButton } from "../../start-working/StartWorkingButton";

export type ProjectViewId =
  | WorkItemsViewMode
  | "docs"
  | "time"
  | "overview"
  | "costs"
  | "tables";

type IconType = ComponentType<{ size?: number }>;

const BASE_VIEW_TABS: Array<{ id: ProjectViewId; label: string; Icon: IconType }> = [
  { id: "list", label: "Tabla", Icon: ListChecks },
  { id: "kanban", label: "Tablero", Icon: Kanban },
  { id: "gantt", label: "Gantt", Icon: CalendarRange },
  { id: "calendar", label: "Calendario", Icon: Calendar },
  { id: "docs", label: "Docs", Icon: FileText },
  { id: "time", label: "Time", Icon: Calendar },
  { id: "tables", label: "Tablas", Icon: LayoutGrid },
];

const COSTS_TAB: { id: ProjectViewId; label: string; Icon: IconType } = {
  id: "costs",
  label: "Costos",
  Icon: Receipt,
};

const OVERVIEW_TAB: { id: ProjectViewId; label: string; Icon: IconType } = {
  id: "overview",
  label: "Resumen",
  Icon: LayoutDashboard,
};

const VIEW_LABEL_KEYS: Record<string, MessageKey> = {
  overview: "project.view.overview",
  list: "project.view.table",
  kanban: "project.view.board",
  gantt: "project.view.gantt",
  calendar: "project.view.calendar",
  docs: "project.view.docs",
  tables: "project.view.tables",
  costs: "project.view.costs",
};

function viewTabs(includeCosts = false, includeTables = false) {
  let base = isOverviewEnabled() ? [OVERVIEW_TAB, ...BASE_VIEW_TABS] : [...BASE_VIEW_TABS];
  if (!includeTables) {
    base = base.filter((tab) => tab.id !== "tables");
  }
  const withCosts = !includeCosts
    ? base
    : (() => {
        const docsIndex = base.findIndex((tab) => tab.id === "docs");
        if (docsIndex < 0) return [...base, COSTS_TAB];
        return [...base.slice(0, docsIndex), COSTS_TAB, ...base.slice(docsIndex)];
      })();
  return withCosts.map((tab) => ({
    ...tab,
    label: tab.id === "time" ? localize(getLocale(), "Time", "Tiempo") : t(VIEW_LABEL_KEYS[tab.id] || "project.view.table"),
  }));
}

function shortDate(value: unknown) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const date = new Date(`${raw.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return raw.slice(0, 10);
  return date.toLocaleDateString(localize(getLocale(), "en-US", "es-GT"), { month: "short", day: "numeric", year: "numeric" });
}

/** Display name without trailing `(PROJECT-KEY)`. Key renders as its own badge. */
export function projectDisplayName(project: any) {
  const raw = String(project?.title || project?.name || "").trim();
  const key = String(project?.projectKey || project?.key || "").trim();
  if (!raw) return "Untitled project";
  if (key) {
    const stripped = raw
      .replace(new RegExp(`\\s*\\(${escapeRegExp(key)}\\)\\s*$`, "i"), "")
      .trim();
    if (stripped) return stripped;
  }
  return raw.replace(/\s*\([A-Z0-9][A-Z0-9_-]{6,}\)\s*$/, "").trim() || raw;
}

export function projectKeyBadge(project: any) {
  return String(project?.projectKey || project?.key || "").trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function projectKpis(tasks: any[]) {
  let open = 0;
  let inProgress = 0;
  let done = 0;
  for (const task of tasks) {
    const lane = taskWorkLane(task);
    if (lane === "done") done += 1;
    else if (lane === "in_progress" || lane === "blocked") inProgress += 1;
    else open += 1;
  }
  return { open, inProgress, done };
}

export function projectDateRangeLabel(project: any, tasks: any[]) {
  const candidates = [
    project?.startDate,
    project?.targetDate,
    project?.dueDate,
    project?.endDate,
    ...tasks.map((task) => task?.startDate || task?.dueDate || task?.targetDate),
  ]
    .map((value) => String(value || "").slice(0, 10))
    .filter(Boolean)
    .sort();
  if (!candidates.length) return "";
  const start = shortDate(candidates[0]);
  const end = shortDate(candidates[candidates.length - 1]);
  if (start === end) return start;
  return `${start} – ${end}`;
}

export function projectDueIso(project: any) {
  return (
    String(
      project?.revisedDueDate ||
        project?.dueDate ||
        project?.targetDate ||
        project?.originalDueDate ||
        project?.endDate ||
        "",
    ).slice(0, 10) || ""
  );
}

export function projectSummaryStats(project: any, tasks: any[]) {
  const items = Array.isArray(tasks) ? tasks : [];
  const counts = projectWorkCounts(items);
  const blocked = counts.blockedItems;
  const liveCount = counts.items + counts.subtasks;
  const done = counts.doneItems + counts.doneSubtasks;
  let progress = liveCount ? Math.round((done / liveCount) * 100) : 0;
  if (items.length) {
    const checklistPercents = items.map(
      (task) => checklistProgress(checklistItems(task)).percent,
    );
    if (checklistPercents.some((value) => value > 0)) {
      progress = Math.round(
        checklistPercents.reduce((sum, value) => sum + value, 0) / items.length,
      );
    }
  }
  const planned = items.reduce((sum, task) => sum + notionEstimateHours(task), 0);
  const used = items.reduce(
    (sum, task) => sum + (Number(task?.loggedHours || task?.actualHours || 0) || 0),
    0,
  );
  const dueIso = projectDueIso(project);
  const due = dueIso ? formatCheckpointLabel(dueIso) : null;
  const owner = String(
    project?.projectManager || project?.owner || project?.scrumMaster || "",
  ).trim();
  return {
    progress,
    dueIso,
    dueLabel: due?.text || "—",
    dueOverdue: Boolean(due?.overdue),
    owner: owner || "—",
    hoursLabel:
      planned > 0 || used > 0
        ? `${Math.round(used)} / ${planned > 0 ? Math.round(planned) : "—"} h`
        : "— / —",
    itemCount: counts.items + counts.subtasks,
    openItems: counts.openItems,
    doneItems: counts.doneItems,
    subtasks: counts.subtasks,
    blockedCount: blocked,
  };
}

export function workItemTypeIcon(kind: HierarchyKind | string) {
  const value = String(kind || "pbi").toLowerCase();
  const label = workItemTypeLabel(value);
  if (value === "epic") return { Icon: Zap, color: "#7F77DD", label };
  if (value === "feature") return { Icon: Star, color: "#0F7B6C", label };
  if (value === "story" || value === "pbi" || value === "task") {
    return { Icon: value === "task" ? CheckSquare : Bookmark, color: value === "task" ? "#378ADD" : "#639922", label };
  }
  if (value === "bug") return { Icon: Bug, color: "#E24B4A", label };
  if (value === "subtask") return { Icon: CornerDownRight, color: "#888780", label };
  if (value === "issue" || value === "ticket") return { Icon: GitBranch, color: "#888780", label };
  if (value === "idea") return { Icon: Star, color: "#C2A336", label };
  if (value === "note") return { Icon: Layers, color: "#888780", label };
  return { Icon: Layers, color: "#888780", label: "Item" };
}

type ProjectPageHeaderProps = {
  project: any;
  healthLabel: string;
  healthTone: string;
  description?: string;
  moreOpen: boolean;
  onToggleMore: () => void;
  moreMenu: ReactNode;
  titleEditor: ReactNode;
  onOpenRoutine?: () => void;
  onStartWorking?: () => void;
};

export function ProjectPageHeader({
  project,
  healthLabel,
  healthTone,
  description,
  moreOpen,
  onToggleMore,
  moreMenu,
  titleEditor,
  onOpenRoutine,
  onStartWorking,
}: ProjectPageHeaderProps) {
  const locale = useLocale();
  const [descExpanded, setDescExpanded] = useState(false);
  const [descTruncated, setDescTruncated] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const desc = String(description || "").trim();
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  useEffect(() => {
    if (!moreOpen) {
      setMenuPos(null);
      return undefined;
    }
    const place = () => {
      const rect = moreButtonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuPos({
        top: rect.bottom + 4,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [moreOpen, moreMenu]);
  useEffect(() => {
    setDescExpanded(false);
  }, [project.id]);
  useEffect(() => {
    const paragraph = descriptionRef.current;
    if (!paragraph) return;
    const measure = () => setDescTruncated(paragraph.scrollHeight > paragraph.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [desc]);
  useEffect(() => {
    if (!descExpanded) return undefined;
    const dismiss = (event: PointerEvent) => {
      if (!briefRef.current?.contains(event.target as Node)) setDescExpanded(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDescExpanded(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onKey);
    };
  }, [descExpanded]);
  const initial = projectDisplayName(project).charAt(0).toUpperCase() || "P";
  const key = projectKeyBadge(project);

  return (
    <header className="do-project-page-header" data-testid="project-page-header">
      <div className="do-project-page-header-main">
        <div className="do-project-page-icon" aria-hidden="true">
          <span>{initial}</span>
        </div>
        <div className="do-project-page-identity">
          <div className="do-project-page-title-row">
            {titleEditor}
            {key ? <code className="do-project-key-badge">{key}</code> : null}
          </div>
          {desc ? (
            <div className="do-project-page-description" ref={briefRef}>
              <p className="do-project-page-desc" ref={descriptionRef}>{desc}</p>
              {(descTruncated || descExpanded) && <button
                aria-controls="project-brief-panel"
                aria-expanded={descExpanded}
                className="do-project-desc-more"
                onClick={() => setDescExpanded((open) => !open)}
                type="button"
              >
                {descExpanded ? t("project.closeBrief") : t("project.readBrief")}
              </button>}
              {descExpanded ? (
                <div className="do-project-brief-panel" id="project-brief-panel" role="dialog" aria-label={t("project.brief")}>
                  <div className="do-project-brief-panel-heading">
                    <strong>{t("project.brief")}</strong>
                    <button onClick={() => setDescExpanded(false)} type="button">{t("project.closeBrief")}</button>
                  </div>
                  <div className="do-project-brief-panel-content">{desc}</div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="do-project-page-desc is-empty">{localize(locale, "Add a one-line outcome for this project", "Añade un resultado breve para este proyecto")}</p>
          )}
        </div>
      </div>

      <div className="do-project-page-header-aside">
        {onStartWorking && <StartWorkingButton onClick={onStartWorking} />}
        <span className={`do-project-health-chip is-${healthTone}`}>{localize(locale, healthLabel, ({ "On track": "En curso", "At risk": "En riesgo", "Blocked": "Bloqueado" } as Record<string, string>)[healthLabel] || healthLabel)}</span>
        {onOpenRoutine ? (
          <button
            aria-label={t("project.routine")}
            className="do-project-routine-btn"
            data-testid="project-routine-button"
            onClick={onOpenRoutine}
            title={t("project.routine")}
            type="button"
          >
            <Sparkles size={14} />
            <span>{t("project.routine")}</span>
          </button>
        ) : null}
        <div className="do-console-more">
          <button
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            aria-label={localize(locale, "More", "Más")}
            className="do-project-icon-btn"
            data-testid="notion-more-button"
            onClick={onToggleMore}
            ref={moreButtonRef}
            title={localize(locale, "More", "Más")}
            type="button"
          >
            <MoreHorizontal size={16} />
          </button>
          {moreOpen && menuPos && moreMenu && typeof document !== "undefined"
            ? createPortal(
                <div className="do-project-menu-portal" style={{ top: menuPos.top, right: menuPos.right }}>
                  {moreMenu}
                </div>,
                document.body,
              )
            : null}
        </div>
      </div>
    </header>
  );
}

type ProjectSummaryStripProps = {
  project: any;
  tasks: any[];
  stageControl: ReactNode;
};

export function ProjectSummaryStrip({
  project,
  tasks,
  stageControl,
}: ProjectSummaryStripProps) {
  const locale = useLocale();
  const stats = useMemo(() => projectSummaryStats(project, tasks), [project, tasks]);

  return (
    <div className="do-project-summary-strip" data-testid="project-summary-strip">
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Progress", "Progreso")}</span>
        <b>
          {stats.progress}%
          <span className="do-project-mini-bar" aria-hidden="true">
            <i style={{ width: `${Math.max(0, Math.min(100, stats.progress))}%` }} />
          </span>
        </b>
      </div>
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Due", "Entrega")}</span>
        <b className={stats.dueOverdue ? "is-overdue" : ""}>{stats.dueLabel}</b>
      </div>
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Stage", "Etapa")}</span>
        <b className="do-project-summary-stage">
          {stageControl}
          <ChevronDown size={11} aria-hidden="true" />
        </b>
      </div>
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Owner", "Responsable")}</span>
        <b>{stats.owner}</b>
      </div>
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Hours", "Horas")}</span>
        <b>{stats.hoursLabel}</b>
      </div>
      <div className="do-project-summary-stat">
        <span>{localize(locale, "Items", "Ítems")}</span>
        <b>
          {stats.openItems}
          <span className="do-project-summary-muted"> {localize(locale, "open", "abiertos")}</span>
          {stats.doneItems > 0 ? (
            <span className="do-project-summary-muted"> · {stats.doneItems} {localize(locale, "done", "terminados")}</span>
          ) : null}
          {stats.subtasks > 0 ? (
            <span className="do-project-summary-muted"> · {stats.subtasks} {localize(locale, "subtasks", "subtareas")}</span>
          ) : null}
          {stats.blockedCount > 0 ? (
            <span className="do-project-summary-muted">
              {" "}
              · {stats.blockedCount} {localize(locale, "blocked", `bloqueado${stats.blockedCount === 1 ? "" : "s"}`)}
            </span>
          ) : null}
        </b>
      </div>
    </div>
  );
}

type ProjectViewTabsProps = {
  activeView: ProjectViewId;
  onChangeView: (view: ProjectViewId) => void;
  filterOpen: boolean;
  sortOpen: boolean;
  onToggleFilter: () => void;
  onToggleSort: () => void;
  onAddTask: () => void;
  showActions?: boolean;
  showFilterSort?: boolean;
  showCosts?: boolean;
  showTables?: boolean;
  historyTools?: ReactNode;
};

const WORK_HISTORY_VIEWS = new Set<ProjectViewId>(["list", "kanban", "gantt", "calendar", "flow", "epics"]);

export function ProjectViewTabs({
  activeView,
  onChangeView,
  filterOpen,
  sortOpen,
  onToggleFilter,
  onToggleSort,
  onAddTask,
  showActions = true,
  showFilterSort = false,
  showCosts = false,
  showTables = false,
  historyTools = null,
}: ProjectViewTabsProps) {
  useLocale();
  const tabs = viewTabs(showCosts, showTables);
  const showHistory = WORK_HISTORY_VIEWS.has(activeView) && historyTools;
  const showItemActions = showActions && activeView !== "costs" && activeView !== "tables" && activeView !== "gantt";
  return (
    <div className="do-project-page-tabs" data-testid="project-page-tabs" aria-label="Project views">
      <div className="do-project-page-tablist" role="tablist">
        {tabs.map(({ id, label, Icon }) => (
          <button
            aria-selected={activeView === id}
            className={`do-project-page-tab${activeView === id ? " is-active" : ""}`}
            data-testid={
              id === "costs"
                ? "project-costs-tab"
                : id === "tables"
                  ? "project-tables-tab"
                  : undefined
            }
            key={id}
            onClick={() => onChangeView(id)}
            role="tab"
            type="button"
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      {showHistory || showItemActions ? (
      <div className="do-project-page-tab-actions">
        {showHistory ? historyTools : null}
        {showItemActions ? (
        <>
        <span className="do-project-group-label">{t("project.view.groupEpic")}</span>
        {showFilterSort ? (
        <>
        <button
          aria-label="Filter"
          className={`do-project-quiet-btn${filterOpen ? " is-active" : ""}`}
          data-testid="notion-filter-button"
          onClick={onToggleFilter}
          type="button"
        >
          <Filter size={15} />
        </button>
        <button
          aria-label="Sort"
          className={`do-project-quiet-btn${sortOpen ? " is-active" : ""}`}
          data-testid="notion-sort-button"
          onClick={onToggleSort}
          type="button"
        >
          <ArrowUpDown size={15} />
        </button>
        </>
        ) : null}
        <button className="do-project-primary-btn" onClick={onAddTask} type="button">
          <Plus size={15} />
          {t("project.view.new")}
        </button>
        </>
        ) : null}
      </div>
      ) : null}
    </div>
  );
}

export function WorkItemTypeGlyph({
  item,
  size = 14,
}: {
  item: any;
  size?: number;
}) {
  const kind = hierarchyKind(item);
  const { Icon, color, label } = workItemTypeIcon(kind);
  return (
    <span
      aria-label={label}
      className="do-work-type-glyph"
      style={{ color }}
      title={label}
    >
      <Icon size={size} />
    </span>
  );
}

export function HierarchyChevron({
  expanded,
  onToggle,
}: {
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      aria-expanded={expanded}
      aria-label={expanded ? "Collapse" : "Expand"}
      className="do-hierarchy-chevron"
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      type="button"
    >
      {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
    </button>
  );
}
