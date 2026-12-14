import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { applyView, viewToQuery } from "../../lib/views/apply";
import { requestedRemovedStatuses } from "../../lib/views/lifecycle";
import type { ActionContext, SavedView, Surface } from "../../lib/views/types";
import { ViewsBar } from "./ViewsBar";
import { ViewCustomizer, type CustomizerSection } from "./ViewCustomizer";
import { buildTaskAdapter, type TaskRow } from "./adapters/taskAdapter";
import { t } from "../../lib/i18n";
import { normalizeTaskView } from "../../lib/views/filterDraft";
import { actorEquivalentMemberIds } from "../../lib/myWorkItems";
import type { WorkspaceMember } from "../../lib/workspaceCollaboration";
import { WorkItemsCenter } from "../../components/WorkItemsCenter";
import type { WorkLane } from "../../lib/projectPortfolio";
import type { WorkItemsViewMode } from "../../lib/itemViewMemory";
import type { SprintRecord } from "../../lib/sprints";
import type { TagLike } from "../../lib/tagging";
import { clearDoneForce, setDoneCandidates, setDoneViewAsks, viewAsksForDone } from "../../lib/doneVisibility";

/** Props for the Asana-style WorkItemsCenter body inside a project. */
export type ProjectItemsListBodyProps = {
  project: Record<string, unknown> & { id: string };
  hierarchyTasks?: unknown[];
  tags?: TagLike[];
  sprints?: SprintRecord[];
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onAsk?: (prompt: string) => void;
  onAskOdysseus?: (item: unknown) => void;
  onAddTask: (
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
  onCreateSprint?: (patch: Record<string, unknown>) => Promise<void> | void;
  onUpdateSprint?: (sprintId: string, patch: Record<string, unknown>) => Promise<void> | void;
  onInviteAssigneeEmail?: (email: string) => Promise<void> | void;
  onOpenFinanceLine?: (financeLineId: string) => void;
  onTimelineModeChange?: (active: boolean) => void;
  onGanttFocusChange?: (focused: boolean) => void;
  /** Board/gantt/calendar chrome owned by the project shell. */
  mode?: WorkItemsViewMode;
  onModeChange?: (mode: WorkItemsViewMode) => void;
};

/**
 * Project Items hybrid:
 * - Views engine chrome (saved views, filters, customizer, applyView)
 * - Asana-like list body via WorkItemsCenter (not NotionProjectTable / ViewGrid)
 */
export function ProjectItemsViewsSurface({
  projectId,
  tasks,
  actorId,
  workspaceId,
  projects = [],
  members = [],
  onUpdateTask,
  onOpenCollab,
  onViewChange,
  listBody,
}: {
  projectId: string;
  tasks: TaskRow[];
  actorId: string;
  workspaceId: string;
  projects?: Array<{ id: string; title?: string; name?: string }>;
  members?: WorkspaceMember[];
  onUpdateTask(taskId: string, patch: Record<string, unknown>): Promise<void> | void;
  onOpenItem?(id: string): void;
  onOpenCollab?(projectId: string): void;
  onViewChange?(view: SavedView): void;
  ctxExtras?: Partial<ActionContext>;
  listBody: ProjectItemsListBodyProps;
}) {
  const surface = `project:${projectId}` as Surface;
  const meMemberIds = useMemo(
    () =>
      actorEquivalentMemberIds(
        {
          userId: actorId,
          memberId: members.find((member) => member.userId === actorId)?.id,
        },
        members,
      ),
    [actorId, members],
  );
  const adapter = useMemo(
    () =>
      buildTaskAdapter({
        actorId,
        workspaceId,
        projects,
        members,
        onUpdateTask,
        onOpenCollab,
      }),
    [actorId, workspaceId, projects, members, onUpdateTask, onOpenCollab],
  );
  const defaultView = useMemo(() => adapter.defaultView(surface), [adapter, surface]);
  const [views, setViews] = useState<SavedView[]>([defaultView]);
  const [activeId, setActiveId] = useState(defaultView.id);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerSection, setCustomizerSection] = useState<CustomizerSection>("customize");
  const [previewView, setPreviewView] = useState<SavedView | null>(null);
  const [viewError, setViewError] = useState("");

  const defaultViewRef = useRef(defaultView);
  defaultViewRef.current = defaultView;
  const refresh = useCallback(async () => {
    try {
      const remote = await listViews(workspaceId, surface, actorId);
      const next = [defaultViewRef.current, ...remote];
      setViews(next);
      const last = getLastUsedViewId(actorId, surface);
      if (last && next.some((view) => view.id === last)) setActiveId(last);
    } catch {
      setViews([defaultViewRef.current]);
    }
  }, [workspaceId, surface, actorId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const active = useMemo(() => normalizeTaskView(previewView || views.find((view) => view.id === activeId) || defaultView), [previewView, views, activeId, defaultView]);
  const mode = listBody.mode || "list";
  const isList = mode === "list";
  // History rows belong to explicit list views, not live execution boards or calendars.
  const viewForMode = useMemo(() => isList ? active : {
    ...active,
    filters: active.filters.filter((rule) => requestedRemovedStatuses([rule]).length === 0),
  }, [active, isList]);

  useEffect(() => {
    onViewChange?.(active);
  }, [active, onViewChange]);

  const appliedRows = useMemo(
    () =>
      applyView(tasks, adapter, viewForMode, {
        userId: actorId,
        memberIds: meMemberIds,
      }).rows,
    [tasks, adapter, viewForMode, actorId, meMemberIds],
  );
  const doneScope = `project:${projectId}`;
  const asksForDone = viewAsksForDone(active);
  useEffect(() => {
    clearDoneForce(doneScope);
    setDoneViewAsks(doneScope, asksForDone);
  }, [asksForDone, active.id, doneScope]);
  useEffect(() => {
    setDoneCandidates(doneScope, appliedRows);
  }, [appliedRows, doneScope]);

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
          setViews((current) => current.map((view) => (view.id === saved.id ? saved : view)));
          setActiveId(saved.id);
          await setLastUsedView(actorId, surface, saved.id);
          return saved;
        }
      }
      const created = await persistDefaultCopy(
        next,
        actorId,
        plan.action === "create" ? plan.name : t("views.myView"),
      );
      setViews((current) => [
        ...current.filter((view) => view.id !== defaultView.id && view.id !== created.id),
        defaultView,
        created,
      ]);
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
        setViews((current) => [...current.filter((view) => view.id !== saved.id), saved]);
        setActiveId(saved.id);
        setPreviewView((current) => current === next ? null : current);
        setViewError("");
      } catch (error) {
        setViewError(`Filters are applied locally. Could not save this view: ${error instanceof Error ? error.message : "Unknown error"}`);
      }
    })();
  };

  return (
    <div
      className={`cw-views-surface is-asana-list${isList ? "" : " is-board-mode"}`}
      data-testid="project-items-views-surface"
    >
      {viewError && <p role="status" className="cw-views-error">{viewError}</p>}
      {isList ? (
        <>
          <ViewsBar
            activeViewId={active.id}
            filterCount={active.filters.length}
            groupLabel={
              active.groupBy
                ? adapter.columns.find((col) => col.id === active.groupBy)?.label
                : undefined
            }
            onCreate={() => {
              void (async () => {
                const { id: _id, isDefault: _d, createdAt: _c, updatedAt: _u, ...rest } =
                  defaultView;
                const created = await createView({
                  ...rest,
                  name: nextPersonalViewName(views.map((view) => view.name), t("views.myView")),
                  scope: "personal",
                  ownerId: actorId,
                });
                setViews((current) => [...current, created]);
                setActiveId(created.id);
                setCustomizerSection("customize");
                setCustomizerOpen(true);
                await setLastUsedView(actorId, surface, created.id);
              })();
            }}
            onOpenCustomizer={(section = "customize") => { setCustomizerSection(section); setCustomizerOpen(true); }}
            onSelect={(viewId) => {
              setPreviewView(null);
              setViewError("");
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
        </>
      ) : null}
      <div
        className={`cw-views-body is-asana-list`}
        data-testid="project-items-asana-list"
      >
        <WorkItemsCenter
          activeProject={listBody.project}
          compact
          externalDoneToggle
          externalFilterBar={isList}
          forceMode={mode}
          hierarchyTasks={listBody.hierarchyTasks || tasks}
          savedView={viewForMode}
          onAddTask={(pid, title, status, patch) =>
            listBody.onAddTask(title, status, { ...patch, projectId: pid })
          }
          onAsk={listBody.onAsk || (() => undefined)}
          onAskOdysseus={listBody.onAskOdysseus as any}
          onCreateControlledOption={listBody.onCreateControlledOption}
          onCreateProject={listBody.onCreateProject}
          onRenameControlledOption={listBody.onRenameControlledOption}
          onRenameWorkCategory={listBody.onRenameWorkCategory}
          onCreateSprint={listBody.onCreateSprint}
          onGanttFocusChange={listBody.onGanttFocusChange}
          onInviteAssigneeEmail={listBody.onInviteAssigneeEmail}
          onOpenCollabProject={onOpenCollab}
          onOpenFinanceLine={listBody.onOpenFinanceLine}
          onOpenProjectConsole={() => undefined}
            onSelectItem={listBody.onSelectItem}
          onTimelineModeChange={listBody.onTimelineModeChange}
          onUpdateSprint={listBody.onUpdateSprint}
          onUpdateTask={onUpdateTask}
          projects={projects}
          selectedItemId={listBody.selectedItemId}
          sprints={listBody.sprints}
          tags={listBody.tags}
          tasks={appliedRows}
          workspaceMembers={members}
        />
        {isList ? (
          <ViewCustomizer
            adapter={adapter}
            onChange={(next) => {
              setPreviewView(next);
              void (async () => {
                try {
                  const saved = await ensurePersisted(next);
                  setViews((current) => [...current.filter((view) => view.id !== saved.id), saved]);
                  setActiveId(saved.id);
                  setPreviewView((current) => current === next ? null : current);
                  setViewError("");
                } catch (error) {
                  setViewError(`Changes are applied locally. Could not save this view: ${error instanceof Error ? error.message : "Unknown error"}`);
                }
              })();
            }}
            onClose={() => setCustomizerOpen(false)}
            onReset={() => {
              setPreviewView(null);
              setViewError("");
              setActiveId(defaultView.id);
              setCustomizerOpen(false);
            }}
            onSaveAsTeam={(draft) => {
              void (async () => {
                const { id: _id, isDefault: _d, createdAt: _c, updatedAt: _u, ...rest } =
                  draft;
                const created = await createView({
                  ...rest,
                  scope: "team",
                  name: `${draft.name} · team`,
                  ownerId: actorId,
                });
                setViews((current) => [...current, created]);
                setActiveId(created.id);
              })();
            }}
            open={customizerOpen}
            section={customizerSection}
            view={active}
          />
        ) : null}
      </div>
    </div>
  );
}

export { viewToQuery };
