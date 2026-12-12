import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createView,
  getLastUsedViewId,
  listViews,
  nextPersonalViewName,
  persistDefaultCopy,
  setLastUsedView,
  updateView,
} from "../../lib/views/storage";
import { copyOnWritePlan, dedupeViewsForDisplay } from "../../lib/views/displayViews";
import { applyView } from "../../lib/views/apply";
import type { ActionContext, SavedView, Surface } from "../../lib/views/types";
import { ViewsBar } from "./ViewsBar";
import { ViewCustomizer, type CustomizerSection } from "./ViewCustomizer";
import {
  buildMyWorkSystemViews,
  buildTaskAdapter,
  type TaskRow,
} from "./adapters/taskAdapter";
import { t } from "../../lib/i18n";
import { localize } from "../../lib/localize";
import { useLocale } from "../../lib/useLocale";
import { normalizeTaskView } from "../../lib/views/filterDraft";
import { actorEquivalentMemberIds } from "../../lib/myWorkItems";
import { removedLifecycleStatus } from "../../lib/itemRemoval";
import { requestedRemovedStatuses } from "../../lib/views/lifecycle";
import type { WorkspaceMember } from "../../lib/workspaceCollaboration";
import { WorkItemsCenter } from "../../components/WorkItemsCenter";
import type { WorkLane } from "../../lib/projectPortfolio";
import { GroupedItemsList } from "../lists/GroupedItemsList";
import { WorkHistoryTools } from "../../components/WorkHistoryTools";
import { clearDoneForce, isDoneWorkItem, setDoneViewAsks, useRevealDone, viewAsksForDone } from "../../lib/doneVisibility";
import { isClassificationField, makeItemProjectResolver, PROJECT_CLASSIFICATION_FIELDS, type ClassifiedProject } from "../../lib/projectClassification";
import { workStatusLabel } from "../../lib/workStatuses";
import type { TagLike } from "../../lib/tagging";

const LIST_LANG_KEY = "certoListLanguage";

function listLanguageOn() {
  try {
    return localStorage.getItem(LIST_LANG_KEY) === "1";
  } catch {
    return false;
  }
}

/** Props forwarded into the Asana-style list body (WorkItemsCenter). */
export type MyWorkListBodyProps = {
  hierarchyTasks?: unknown[];
  tags?: unknown[];
  sprints?: unknown[];
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onAsk: (prompt: string) => void;
  onAskOdysseus?: (item: unknown) => void;
  onAddTask: (
    projectId: string,
    title: string,
    status: WorkLane,
    patch?: Record<string, unknown>,
  ) => Promise<string | void> | void;
  onCreateControlledOption?: (
    group: "delivery_entity" | "client_entity" | "tag",
    name: string,
  ) => Promise<string | void> | string | void;
  onRenameControlledOption?: (
    group: "delivery_entity" | "client_entity",
    option: { id?: string; name: string },
    name: string,
  ) => Promise<void> | void;
  onRenameWorkCategory?: (previous: string, name: string) => Promise<void> | void;
  onCreateProject?: (name: string) => Promise<string | void> | string | void;
  onOpenProjectConsole: (project: unknown) => void;
  onOpenFinanceLine?: (financeLineId: string) => void;
  onCreateSprint?: (patch: Record<string, unknown>) => Promise<void> | void;
  onUpdateSprint?: (sprintId: string, patch: Record<string, unknown>) => Promise<void> | void;
  onInviteAssigneeEmail?: (email: string) => Promise<void> | void;
  notebookEntries?: unknown[];
  onOpenNote?: (noteId: string) => void;
  workspaceTables?: unknown[];
  workspaceRecords?: unknown[];
  onOpenRecord?: (tableId: string, recordId: string) => void;
  renderRowExtra?: (item: unknown) => ReactNode;
};

/**
 * My Work hybrid:
 * - Views engine chrome (saved views, filters, customizer, applyView)
 * - Asana-like list body via WorkItemsCenter (action buttons, attr icons, hierarchy)
 */
export function MyWorkViewsSurface({
  tasks,
  actorId,
  workspaceId,
  projects = [],
  members = [],
  actorEmail = "",
  actorMemberId = null,
  onUpdateTask,
  onOpenCollab,
  onDuplicate,
  preferredSystemViewId,
  listBody,
  /** Optional escape hatch: spreadsheet ViewGrid instead of Asana list. */
  listRenderer,
  onGroupedListChange,
  /** Hide heavy views chrome (for Daily Plan tray / mobile). */
  compact = false,
}: {
  tasks: TaskRow[];
  actorId: string;
  workspaceId: string;
  projects?: Array<ClassifiedProject & { title?: string; name?: string }>;
  members?: WorkspaceMember[];
  actorEmail?: string;
  actorMemberId?: string | null;
  onUpdateTask(taskId: string, patch: Record<string, unknown>): Promise<void> | void;
  onOpenItem?(id: string): void;
  onOpenCollab?(projectId: string): void;
  onDuplicate?(row: TaskRow): Promise<void> | void;
  ctxExtras?: Partial<ActionContext>;
  preferredSystemViewId?: string | null;
  listBody: MyWorkListBodyProps;
  listRenderer?: (args: {
    rows: TaskRow[];
    view: SavedView;
    memberIds: string[];
  }) => ReactNode;
  compact?: boolean;
  onGroupedListChange?(active: boolean): void;
}) {
  const locale = useLocale();
  const writeError = localize(locale, "Couldn't save the item. Try again.", "No se pudo guardar el ítem. Inténtalo de nuevo.");
  const surface: Surface = "my-work";
  const meMemberIds = useMemo(
    () =>
      actorEquivalentMemberIds(
        { userId: actorId, memberId: actorMemberId, email: actorEmail },
        members,
      ),
    [actorId, actorMemberId, actorEmail, members],
  );
  const adapter = useMemo(
    () =>
      buildTaskAdapter({
        actorId,
        workspaceId,
        projects,
        tagCatalog: listBody.tags as TagLike[] | undefined,
        classificationHierarchy: [...(listBody.hierarchyTasks || []) as TaskRow[], ...tasks],
        translate: (en, es) => localize(locale, en, es),
        members,
        onUpdateTask,
        onOpenCollab,
        onDuplicate,
      }),
    [actorId, workspaceId, projects, members, onUpdateTask, onOpenCollab, onDuplicate, locale, listBody.tags, listBody.hierarchyTasks, tasks],
  );
  const defaultView = useMemo(() => adapter.defaultView(surface), [adapter]);
  const systemViews = useMemo(
    () => buildMyWorkSystemViews(workspaceId, actorId, defaultView),
    [workspaceId, actorId, defaultView],
  );
  const [remoteViews, setRemoteViews] = useState<SavedView[]>([]);
  const [previewView, setPreviewView] = useState<SavedView | null>(null);
  const [groupedLook, setGroupedLook] = useState(() => listLanguageOn());
  const [boardView, setBoardView] = useState(false);
  const [archivedWorkspace, setArchivedWorkspace] = useState("");
  const showArchivedProjects = !!workspaceId && archivedWorkspace === workspaceId;
  const canShowBoard = !listRenderer;
  const [activeId, setActiveId] = useState(defaultView.id);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerSection, setCustomizerSection] = useState<CustomizerSection>("customize");
  const [viewError, setViewError] = useState("");
  const openCustomizer = (section: CustomizerSection = "customize") => {
    setCustomizerSection(section);
    setCustomizerOpen(true);
    setViewError("");
  };

  const views = useMemo(() => {
    const remote = remoteViews.filter(
      (view) => !systemViews.some((sys) => sys.id === view.id),
    );
    return [...systemViews, ...remote];
  }, [systemViews, remoteViews]);

  const viewDefaults = useRef({ systemViews, preferredSystemViewId });
  viewDefaults.current = { systemViews, preferredSystemViewId };
  const refresh = useCallback(async () => {
    try {
      const listed = await listViews(workspaceId, surface, actorId);
      setRemoteViews(listed);
      if (viewDefaults.current.preferredSystemViewId) {
        setActiveId(viewDefaults.current.preferredSystemViewId);
        return;
      }
      const last = getLastUsedViewId(actorId, surface);
      if (
        last &&
        (listed.some((view) => view.id === last) ||
          viewDefaults.current.systemViews.some((view) => view.id === last))
      ) {
        setActiveId(last);
      }
    } catch (error) {
      setViewError(error instanceof Error ? error.message : "Could not load saved views.");
    }
  }, [workspaceId, actorId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (preferredSystemViewId && systemViews.some((view) => view.id === preferredSystemViewId)) {
      setActiveId(preferredSystemViewId);
    }
  }, [preferredSystemViewId, systemViews]);

  const selectedView = views.find((view) => view.id === activeId) || defaultView;
  const active = useMemo(() => normalizeTaskView(previewView?.id === selectedView.id ? previewView : selectedView), [previewView, selectedView]);
  const requestedHistory = useMemo(() => requestedRemovedStatuses(active.filters), [active.filters]);
  const renderBoard = canShowBoard && boardView && requestedHistory.length === 0;
  const hasHierarchyBlocks = isClassificationField(active.groupBy) || ["category", "tags", "client", "delivery", "phase"].includes(active.groupBy || "");
  const renderGroupedList = groupedLook && !listRenderer && !renderBoard && !hasHierarchyBlocks;
  useEffect(() => {
    onGroupedListChange?.(renderGroupedList);
    return () => onGroupedListChange?.(false);
  }, [onGroupedListChange, renderGroupedList]);

  const appliedResult = useMemo(
    () => {
      const hiddenProjects = new Set(projects.filter((project) => {
        const status = removedLifecycleStatus(project);
        return status === "deleted" || (status === "archived" && !showArchivedProjects);
      }).map((project) => project.id));
      const projectForItem = makeItemProjectResolver([...(listBody.hierarchyTasks || []) as TaskRow[], ...tasks], workspaceId);
      const source = hiddenProjects.size ? tasks.filter((task) => {
        if (!hiddenProjects.has(projectForItem(task))) return true;
        const removed = removedLifecycleStatus(task);
        return removed !== null && requestedHistory.includes(removed);
      }) : tasks;
      return applyView(source, adapter, active, {
        userId: actorId,
        memberIds: meMemberIds,
      });
    },
    [tasks, adapter, active, actorId, meMemberIds, projects, workspaceId, listBody.hierarchyTasks, requestedHistory, showArchivedProjects],
  );
  const appliedRows = appliedResult.rows;
  const doneScope = "my-work";
  const revealDone = useRevealDone(doneScope);
  const asksForDone = viewAsksForDone(active);
  useEffect(() => {
    clearDoneForce(doneScope);
    setDoneViewAsks(doneScope, asksForDone);
  }, [asksForDone, active.id]);
  const listedRows = revealDone ? appliedRows : appliedRows.filter((row) => !isDoneWorkItem(row));
  const historyTools = <WorkHistoryTools rows={appliedRows} scope={doneScope} />;
  const toGroupedItem = (row: TaskRow) => {
    const project = projects.find((entry) => entry.id === row.projectId);
    const projectName = project?.title || project?.name;
    const removedProject = removedLifecycleStatus(project);
    return {
      id: row.id,
      title: String(row.title || row.name || "Untitled"),
      status: removedLifecycleStatus(row) || String(row.status || "Backlog"),
      priority: row.priority != null ? String(row.priority) : undefined,
      projectName: projectName && removedProject ? `${projectName} · ${workStatusLabel(removedProject)}` : projectName,
      due: row.dueDate ? String(row.dueDate) : row.due ? String(row.due) : null,
      assignees: Array.isArray(row.assignees)
        ? row.assignees.map((assignee: unknown) => String(assignee))
        : row.assigneeId ? [String(row.assigneeId)] : [],
      monoId: String(row.key || row.id).slice(0, 8),
    };
  };

  const ensurePersisted = async (next: SavedView): Promise<SavedView> => {
    if (next.isDefault || next.id.startsWith("default:") || next.id.startsWith("system:")) {
      const plan = copyOnWritePlan(views, t("views.myView"));
      if (plan.action === "update") {
        const existing = views.find((view) => view.id === plan.id);
        if (existing) {
          const saved = await updateView(
            existing.id,
            { ...next, name: existing.name, scope: "personal", ownerId: actorId },
            { userId: actorId },
            existing,
          );
          setRemoteViews((current) => current.map((view) => (view.id === saved.id ? saved : view)));
          setActiveId(saved.id);
          await setLastUsedView(actorId, surface, saved.id);
          return saved;
        }
      }
      const created = await persistDefaultCopy(
        next,
        actorId,
        plan.action === "create" ? plan.name : nextPersonalViewName(remoteViews.map((view) => view.name), t("views.myView")),
      );
      setRemoteViews((current) => [...current.filter((v) => v.id !== created.id), created]);
      setActiveId(created.id);
      await setLastUsedView(actorId, surface, created.id);
      return created;
    }
    return updateView(next.id, next, { userId: actorId }, next);
  };

  const removeFilter = (index: number) => {
    void (async () => {
      const next = {
        ...active,
        filters: active.filters.filter((_, i) => i !== index),
      };
      setPreviewView(next);
      try {
        const saved = await ensurePersisted(next);
        setRemoteViews((current) =>
          current.map((view) => (view.id === saved.id ? saved : view)),
        );
        setActiveId(saved.id);
        setPreviewView((current) => current === next ? null : current);
        setViewError("");
      } catch (error) {
        setViewError(`Filter active only for this session; it could not be saved: ${error instanceof Error ? error.message : "Unknown error"}`);
      }
    })();
  };

  return (
    <div
      className={`cw-views-surface is-asana-list${compact ? " is-compact" : ""}`}
      data-testid="my-work-views-surface"
    >
      {compact ? (
        <div className="cw-views-bar is-compact" data-testid="views-bar">
          {historyTools}
          <button
            className="cw-views-compact-tool"
            data-testid="views-customize"
            onClick={() => openCustomizer("filter")}
            type="button"
          >
            Filter · Sort
            {active.filters.length ? ` · ${active.filters.length}` : ""}
          </button>
        </div>
      ) : (
      <ViewsBar
        accessory={historyTools}
        activeViewId={active.id}
        filterCount={active.filters.length}
        groupLabel={
          active.groupBy
            ? adapter.columns.find((col) => col.id === active.groupBy)?.label
            : undefined
        }
        onCreate={() => {
          void (async () => {
            try {
              const { id: _id, isDefault: _d, createdAt: _c, updatedAt: _u, ...rest } =
                defaultView;
              const created = await createView({
                ...rest,
                name: nextPersonalViewName(remoteViews.map((view) => view.name), t("views.myView")),
                scope: "personal",
                ownerId: actorId,
              });
              setRemoteViews((current) => [...current, created]);
              setActiveId(created.id);
              setCustomizerSection("customize");
              setCustomizerOpen(true);
              setViewError("");
              await setLastUsedView(actorId, surface, created.id);
            } catch (error) {
              setViewError(error instanceof Error ? error.message : "Could not create the view.");
            }
          })();
        }}
        onOpenCustomizer={openCustomizer}
        onSelect={(viewId) => {
          setPreviewView(null);
          setCustomizerOpen(false);
          setActiveId(viewId);
          void setLastUsedView(actorId, surface, viewId);
        }}
        sortLabel={
          active.sort[0]
            ? adapter.columns.find((col) => col.id === active.sort[0].columnId)?.label
            : undefined
        }
        views={dedupeViewsForDisplay(views, active.id)}
      />
      )}
      {viewError ? <div className="cw-views-error" role="alert">{viewError}</div> : null}
      {active.filters.length ? (
        <div className="cw-views-filter-chips" data-testid="views-filter-chips">
          {active.filters.map((rule, index) => {
            const col = adapter.columns.find((entry) => entry.id === rule.columnId);
            const label = `${col?.label || rule.columnId}: ${rule.op}`;
            return (
              <button
                key={`${rule.columnId}-${rule.op}-${index}`}
                onClick={() => removeFilter(index)}
                type="button"
              >
                {label} ×
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="cw-views-body is-asana-list" data-testid="my-work-asana-list">
        <div className="do-my-work-layout-bar">
          {canShowBoard && <div aria-label={localize(locale, "My Work layout", "Vista de Mi trabajo")} className="do-my-work-layout-switch" role="group">
            <button aria-pressed={!renderBoard} onClick={() => setBoardView(false)} type="button">{localize(locale, "List", "Lista")}</button>
            <button aria-pressed={renderBoard} disabled={requestedHistory.length > 0} onClick={() => setBoardView(true)} type="button">{localize(locale, "Board", "Tablero")}</button>
          </div>}
          {!renderBoard && !hasHierarchyBlocks && <button
            onClick={() => {
              const next = !groupedLook;
              setGroupedLook(next);
              try {
                if (next) localStorage.setItem(LIST_LANG_KEY, "1");
                else localStorage.removeItem(LIST_LANG_KEY);
              } catch {
                /* ignore */
              }
            }}
            style={{
              border: "1px solid var(--c-line, #ECEEF3)",
              borderRadius: 8,
              background: groupedLook ? "rgba(37,71,196,.08)" : "#fff",
              color: "var(--c-blue, #2547C4)",
              fontSize: 12,
              fontWeight: 600,
              padding: "4px 10px",
              cursor: "pointer",
            }}
            type="button"
          >
            {groupedLook ? localize(locale, "Classic list", "Lista clásica") : localize(locale, "Grouped list", "Lista agrupada")}
          </button>}
        </div>
        {projects.some((project) => removedLifecycleStatus(project) === "archived") && (
          <button
            aria-pressed={showArchivedProjects}
            className="cw-btn cw-btn-ghost cw-btn-sm"
            onClick={() => setArchivedWorkspace(showArchivedProjects ? "" : workspaceId)}
            type="button"
          >
            {showArchivedProjects
              ? localize(locale, "Hide archived projects", "Ocultar proyectos archivados")
              : localize(locale, "Show archived projects", "Mostrar proyectos archivados")}
          </button>
        )}
        {renderGroupedList ? (
          <GroupedItemsList
            density={active.density === "compact" ? "compact" : "regular"}
            groupedRows={appliedResult.groups.map((group) => ({ key: group.key, label: group.label, items: group.rows.filter((row) => revealDone || !isDoneWorkItem(row)).map(toGroupedItem) }))}
            items={listedRows.map(toGroupedItem)}
            onComplete={(id) => {
              setViewError("");
              void Promise.resolve(onUpdateTask(id, { status: "done", completedAt: new Date().toISOString() }))
                .catch(() => setViewError(writeError));
            }}
            onDueChange={(id, due) => {
              setViewError("");
              void Promise.resolve(onUpdateTask(id, { dueDate: due || null }))
                .catch(() => setViewError(writeError));
            }}
            onOpen={(id) => listBody.onSelectItem(id)}
          />
        ) : listRenderer ? (
          listRenderer({ rows: appliedRows, view: active, memberIds: meMemberIds })
        ) : (
          <WorkItemsCenter
            activeProject={null}
            externalDoneToggle
            forceMode={renderBoard ? "kanban" : "list"}
            savedView={active}
            hierarchyTasks={listBody.hierarchyTasks}
            notebookEntries={listBody.notebookEntries as any[]}
            onAddTask={listBody.onAddTask as any}
            onAsk={listBody.onAsk}
            onAskOdysseus={listBody.onAskOdysseus as any}
            onCreateControlledOption={listBody.onCreateControlledOption}
            onCreateProject={listBody.onCreateProject}
            onRenameControlledOption={listBody.onRenameControlledOption}
            onRenameWorkCategory={listBody.onRenameWorkCategory}
            onCreateSprint={listBody.onCreateSprint}
            onInviteAssigneeEmail={listBody.onInviteAssigneeEmail}
            onOpenCollabProject={onOpenCollab}
            onOpenFinanceLine={listBody.onOpenFinanceLine}
            onOpenNote={listBody.onOpenNote}
            onOpenProjectConsole={listBody.onOpenProjectConsole as any}
            onOpenRecord={listBody.onOpenRecord}
            onSelectItem={listBody.onSelectItem}
            onUpdateSprint={listBody.onUpdateSprint}
            onUpdateTask={onUpdateTask}
            projects={projects}
            selectedItemId={listBody.selectedItemId}
            sprints={listBody.sprints as any[]}
            tags={listBody.tags as any[]}
            tasks={appliedRows}
            workspaceMembers={members}
            workspaceRecords={listBody.workspaceRecords as any[]}
            workspaceTables={listBody.workspaceTables as any[]}
            renderRowExtra={listBody.renderRowExtra as any}
          />
        )}
        <ViewCustomizer
          adapter={adapter}
          onChange={(next) => {
            setPreviewView(next);
            void (async () => {
              try {
                const saved = await ensurePersisted(next);
                setRemoteViews((current) => {
                  const without = current.filter((view) => view.id !== saved.id);
                  return [...without, saved];
                });
                setActiveId(saved.id);
                setPreviewView((current) => current === next ? null : current);
                setViewError("");
              } catch (error) {
                setViewError(`Changes active only for this session; they could not be saved: ${error instanceof Error ? error.message : "Unknown error"}`);
              }
            })();
          }}
          onClose={() => setCustomizerOpen(false)}
          onReset={() => {
            setPreviewView(null);
            setActiveId(defaultView.id);
            setCustomizerOpen(false);
          }}
          onSaveAsTeam={(draft) => {
            void (async () => {
              try {
                const { id: _id, isDefault: _d, createdAt: _c, updatedAt: _u, ...rest } = draft;
                const created = await createView({
                  ...rest,
                  scope: "team",
                  name: `${draft.name} · team`,
                  ownerId: actorId,
                });
                setRemoteViews((current) => [...current, created]);
                setActiveId(created.id);
                setViewError("");
              } catch (error) {
                setViewError(error instanceof Error ? error.message : "Could not create the team view.");
              }
            })();
          }}
          open={customizerOpen}
          section={customizerSection}
          showQuickActions={false}
          columnIds={["title", "type", "status", "priority", "assignee", "due", "sprint", "project", "tags", "delivery", "client", "category", "phase", "gtd", "action_board", ...PROJECT_CLASSIFICATION_FIELDS]}
          customizeColumnIds={["title", "status", "priority", "assignee", "due", "sprint", "project", "tags", "delivery", "client", "category", "phase", "gtd", "action_board"]}
          view={active}
        />
      </div>
    </div>
  );
}
