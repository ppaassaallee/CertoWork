import { useCallback, useEffect, useMemo, useState } from "react";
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
  buildProjectAdapter,
  type ProjectRow,
} from "./adapters/projectAdapter";
import { t } from "../../lib/i18n";
import {
  projectHealth,
  projectHealthLabel,
  projectStatusLabel,
} from "../../lib/projectPortfolio";
import { deliveryStageLabels } from "../../lib/projectDelivery";
import { CheckCircle2, Circle, Minus, Users, X } from "../../components/ui/Icon";
import {
  collaborationShareGrant,
  withCollaboratorAccess,
} from "../../lib/collaborationAccess";
import { memberPublicLabel } from "../../lib/workspaceCollaboration";
import { isSpanish } from "../../lib/i18n";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { projectLifecycleStatus } from "../../lib/projectVisibility";
import type { RemovedStatus } from "../../lib/itemRemoval";
import { requestedRemovedStatuses } from "../../lib/views/lifecycle";
import { classificationKey, projectClassificationVisibleFields, type ClassifiedProject } from "../../lib/projectClassification";
import { ViewGroupBlock } from "../../components/ui/ViewGroupBlock";
import type { TagLike } from "../../lib/tagging";

type ProjectMember = {
  id: string;
  alias?: string;
  displayName?: string;
  email?: string;
  emailLower?: string;
  publicAlias?: string;
  status?: string;
  userId?: string;
};

function looksLikeOpaqueId(value: string) {
  const text = value.trim();
  return !text.includes(" ") && /^[A-Za-z0-9_-]{18,}$/.test(text);
}

export function projectOwnerDisplay(row: ProjectRow, members: ProjectMember[] = []) {
  const ownerId = String(
    row.projectManagerId || row.ownerId || row.owner || row.contactId || "",
  ).trim();
  const owner = members.find((member) =>
    [member.id, member.userId, member.email, member.emailLower]
      .map((value) => String(value || "").trim().toLowerCase())
      .filter(Boolean)
      .includes(ownerId.toLowerCase()),
  );
  if (owner) {
    return memberPublicLabel({
      ...owner,
      alias: owner.alias || owner.publicAlias,
    });
  }

  const legacyLabel = String(row.projectManager || row.contact || "").trim();
  if (legacyLabel && !looksLikeOpaqueId(legacyLabel)) return legacyLabel;
  if (ownerId && !looksLikeOpaqueId(ownerId) && !ownerId.includes("@")) return ownerId;
  return "—";
}

function groupByProjectId<T extends { projectId?: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = String(row.projectId || "");
    if (!id) continue;
    const list = map.get(id);
    if (list) list.push(row);
    else map.set(id, [row]);
  }
  return map;
}

function projectTitle(project: ProjectRow) {
  return String(project.title || project.name || "Untitled project");
}

function projectMetaLine(project: ProjectRow) {
  const key = String(project.key || project.projectKey || "").trim();
  const client = String(project.clientEntity || project.client || "").trim();
  return [key, client].filter(Boolean).join(" · ");
}

function isClosedStatus(status?: string) {
  return ["done", "completed", "closed", "archived", "cancelled", "canceled", "deleted"].includes(
    String(status || "").toLowerCase(),
  );
}

/**
 * Projects portfolio list — Asana-style rows (like My Work), not the heavy
 * spreadsheet ViewGrid. Row click opens; checkbox selects without opening.
 */
export function ProjectsViewsSurface({
  projects,
  classificationProjects = projects,
  tags,
  tasks = [],
  risks = [],
  actorId,
  workspaceId,
  members = [],
  onUpdateProject,
  onArchiveProject,
  onOpenProject,
  onOpenBrief,
  onOpenSummary,
  selectedIds,
  onSelectionChange,
  ctxExtras: _ctxExtras,
  onRemovedViewChange,
  includeRemovedStatuses,
  onVisibleCountChange,
  onVisibleIdsChange,
}: {
  projects: ProjectRow[];
  classificationProjects?: readonly ClassifiedProject[];
  tags?: TagLike[];
  tasks?: Array<Record<string, unknown> & { id?: string; projectId?: string; status?: string }>;
  risks?: Array<Record<string, unknown> & { projectId?: string }>;
  actorId: string;
  workspaceId: string;
  members?: ProjectMember[];
  onUpdateProject(projectId: string, patch: Record<string, unknown>): Promise<void> | void;
  onArchiveProject(project: ProjectRow): Promise<void> | void;
  onOpenProject(project: ProjectRow): void;
  onOpenBrief?(project: ProjectRow): void;
  onOpenSummary?(project: ProjectRow): void;
  selectedIds?: string[];
  onSelectionChange?(ids: string[]): void;
  ctxExtras?: Partial<ActionContext>;
  onRemovedViewChange?: (requested: RemovedStatus[]) => void;
  includeRemovedStatuses?: readonly RemovedStatus[];
  onVisibleCountChange?: (count: number) => void;
  onVisibleIdsChange?: (ids: string[]) => void;
}) {
  const surface: Surface = "projects-list";
  const tasksByProject = useMemo(() => groupByProjectId(tasks), [tasks]);
  const risksByProject = useMemo(() => groupByProjectId(risks), [risks]);
  const locale = useLocale();
  const spanish = isSpanish(locale);
  const tr = (en: string, es: string) => localize(locale, en, es);
  const shareableMembers = useMemo(
    () => members.filter((member) => {
      const status = String(member.status || "active").toLowerCase();
      return !["removed", "rejected", "revoked"].includes(status) &&
        Boolean(member.userId || member.email || member.emailLower);
    }),
    [members],
  );

  const adapter = useMemo(
    () =>
      buildProjectAdapter({
        actorId,
        workspaceId,
        tagCatalog: tags,
        tasksByProject,
        risksByProject,
        classificationProjects,
        translate: (en, es) => localize(locale, en, es),
        onUpdateProject,
        onArchiveProject,
        onOpenProject,
        onOpenBrief,
        onOpenSummary,
      }),
    [
      actorId,
      workspaceId,
      tags,
      tasksByProject,
      risksByProject,
      classificationProjects,
      locale,
      onUpdateProject,
      onArchiveProject,
      onOpenProject,
      onOpenBrief,
      onOpenSummary,
    ],
  );
  const defaultView = useMemo(() => adapter.defaultView(surface), [adapter]);
  const [views, setViews] = useState<SavedView[]>([defaultView]);
  const [activeId, setActiveId] = useState(defaultView.id);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerSection, setCustomizerSection] = useState<CustomizerSection>("customize");
  const [previewView, setPreviewView] = useState<SavedView | null>(null);
  const [viewNotice, setViewNotice] = useState("");
  const [sharingProjectId, setSharingProjectId] = useState("");
  const [shareMemberId, setShareMemberId] = useState("");
  const [sharingBusy, setSharingBusy] = useState(false);
  const [shareNotice, setShareNotice] = useState("");

  const refresh = useCallback(async () => {
    try {
      const remote = await listViews(workspaceId, surface, actorId);
      // Prefer list layout — migrate old table defaults in memory only.
      const normalized = remote.map((view) =>
        view.layout === "table" ? { ...view, layout: "list" as const } : view,
      );
      const next = normalized.length ? [defaultView, ...normalized] : [defaultView];
      setViews(next);
      const last = getLastUsedViewId(actorId, surface);
      if (last && next.some((view) => view.id === last)) setActiveId(last);
      else setActiveId(defaultView.id);
    } catch {
      setViews([defaultView]);
      setActiveId(defaultView.id);
    }
  }, [workspaceId, actorId, defaultView]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const active = (previewView?.workspaceId === workspaceId ? previewView : null)
    || views.find((view) => view.id === activeId) || defaultView;
  // Force list layout even if a saved table view was last used.
  const listView: SavedView =
    active.layout === "table" ? { ...active, layout: "list" } : active;

  const applied = useMemo(
    () => applyView(projects, adapter, listView, { userId: actorId, includeRemovedStatuses }),
    [projects, adapter, listView, actorId, includeRemovedStatuses],
  );
  const requested = useMemo(() => requestedRemovedStatuses(active.filters), [active.filters]);
  const classificationFields = projectClassificationVisibleFields(listView.columns);
  const classificationLabels = new Map(classificationFields.map((field) => [
    field, new Map(adapter.columns.find((col) => col.id === field)?.options?.().map((option) => [option.id, option.label]) || []),
  ]));
  const renderGroups = Boolean(listView.groupBy && adapter.columns.some((column) => column.id === listView.groupBy && column.groupable));
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(() => new Set());
  const blockScope = JSON.stringify([workspaceId, actorId, listView.id, listView.groupBy]);
  useEffect(() => { onRemovedViewChange?.(requested); }, [requested, onRemovedViewChange]);
  useEffect(() => { onVisibleCountChange?.(applied.rows.length); }, [applied.rows.length, onVisibleCountChange]);

  const selected = useMemo(() => new Set(selectedIds || []), [selectedIds]);
  const visibleIds = useMemo(
    () => (renderGroups
      ? applied.groups.filter((group) => !collapsedBlocks.has(JSON.stringify([blockScope, group.key]))).flatMap((group) => group.rows)
      : applied.rows).map((row) => String(row.id)),
    [applied.groups, applied.rows, blockScope, collapsedBlocks, renderGroups],
  );
  useEffect(() => { onVisibleIdsChange?.(visibleIds); }, [onVisibleIdsChange, visibleIds]);
  const allSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const someSelected = visibleIds.some((id) => selected.has(id));

  const toggleAll = () => {
    if (allSelected) {
      onSelectionChange?.((selectedIds || []).filter((id) => !visibleIds.includes(id)));
      return;
    }
    const next = new Set(selectedIds || []);
    for (const id of visibleIds) next.add(id);
    onSelectionChange?.([...next]);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds || []);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange?.([...next]);
  };

  const ensurePersisted = async (next: SavedView): Promise<SavedView> => {
    const withList = { ...next, layout: "list" as const };
    if (withList.isDefault || withList.id.startsWith("default:") || withList.id.startsWith("system:")) {
      const plan = copyOnWritePlan(views, t("views.myView"));
      if (plan.action === "update") {
        const existing = views.find((view) => view.id === plan.id);
        if (existing) {
          const saved = await updateView(
            existing.id,
            { ...withList, name: existing.name, scope: "personal", ownerId: actorId },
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
        withList,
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
    return updateView(withList.id, withList, { userId: actorId }, withList);
  };

  const shareProject = async (project: ProjectRow) => {
    const member = shareableMembers.find((entry) => entry.id === shareMemberId);
    if (!member) return;
    setSharingBusy(true);
    setShareNotice("");
    try {
      await onUpdateProject(
        String(project.id),
        withCollaboratorAccess(
          project as ProjectRow & {
            visibleToUserIds?: unknown;
            visibleToEmails?: unknown;
            sharedWithUserIds?: unknown;
          },
          collaborationShareGrant(member),
        ),
      );
      setShareNotice(
        spanish
          ? `Compartido con ${memberPublicLabel({ ...member, alias: member.alias || member.publicAlias })}.`
          : `Shared with ${memberPublicLabel({ ...member, alias: member.alias || member.publicAlias })}.`,
      );
      setShareMemberId("");
      setSharingProjectId("");
    } catch {
      setShareNotice(
        spanish
          ? "No se pudo compartir el proyecto. Intenta de nuevo."
          : "The project could not be shared. Try again.",
      );
    } finally {
      setSharingBusy(false);
    }
  };

  return (
    <div
      className="cw-views-surface is-asana-list"
      data-testid="projects-views-surface"
    >
      <ViewsBar
        activeViewId={listView.id}
        filterCount={listView.filters.length}
        groupLabel={
          listView.groupBy
            ? adapter.columns.find((col) => col.id === listView.groupBy)?.label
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
              layout: "list",
            });
            setViews((current) => [...current, created]);
            setActiveId(created.id);
            await setLastUsedView(actorId, surface, created.id);
          })();
        }}
        onOpenCustomizer={(section = "customize") => { setCustomizerSection(section); setCustomizerOpen(true); }}
        onSelect={(viewId) => {
          setPreviewView(null);
          setViewNotice("");
          setActiveId(viewId);
          void setLastUsedView(actorId, surface, viewId);
        }}
        sortLabel={
          listView.sort[0]
            ? adapter.columns.find((col) => col.id === listView.sort[0].columnId)?.label
            : undefined
        }
        views={dedupeViewsForDisplay(views, listView.id)}
      />
      {viewNotice && <p className="cw-views-error" role="alert">{viewNotice}</p>}
      <div className="cw-views-body is-asana-list" data-testid="projects-asana-list">
        <div className="do-projects-asana-list">
          <div className="do-projects-asana-head" role="row">
            <button
              aria-label={allSelected ? tr("Deselect all", "Deseleccionar todo") : tr("Select all visible projects", "Seleccionar todos los proyectos visibles")}
              className={`do-command-select-all ${allSelected ? "is-selected" : ""} ${
                someSelected && !allSelected ? "is-partial" : ""
              }`}
              data-testid="projects-select-all-header"
              disabled={visibleIds.length === 0}
              onClick={toggleAll}
              type="button"
            >
              {allSelected ? (
                <CheckCircle2 size={14} />
              ) : someSelected ? (
                <Minus size={14} />
              ) : (
                <Circle size={14} />
              )}
            </button>
            <span>{tr("Project", "Proyecto")}</span>
            <span>{tr("Status", "Estado")}</span>
            <span>{tr("Health", "Salud")}</span>
            <span>{tr("Stage", "Etapa")}</span>
            <span>{tr("Owner", "Responsable")}</span>
            <span>{tr("Due", "Entrega")}</span>
            <span>{tr("Open", "Abiertos")}</span>
            <span aria-hidden="true" />
          </div>
          {applied.rows.length === 0 ? (
            <div className="do-projects-asana-empty" role="status">
              {tr("No projects are visible in this view.", "No hay proyectos visibles en esta vista.")}
              {listView.filters.length > 0 && (
                <button className="do-button" type="button" onClick={() => {
                  setCustomizerSection("filter");
                  setCustomizerOpen(true);
                }}>{tr("Review filters", "Revisar filtros")}</button>
              )}
            </div>
          ) : (
            (renderGroups ? applied.groups : [{ key: "all", label: "", rows: applied.rows }]).map((group) => {
              const key = JSON.stringify([blockScope, group.key]);
              const open = !collapsedBlocks.has(key);
              const rows = open ? group.rows.map((project) => {
              const id = String(project.id);
              const name = projectTitle(project);
              const projectTasks = tasksByProject.get(id) || [];
              const projectRisks = risksByProject.get(id) || [];
              const health =
                String(project.healthOverride || "") ||
                projectHealth(project, projectTasks, projectRisks);
              const openCount = projectTasks.filter((task) => !isClosedStatus(String(task.status))).length;
              const stage = String(project.deliveryStage || project.stage || "");
              const due = String(
                project.revisedDueDate || project.dueDate || project.targetDate || "",
              ).slice(0, 10);
              const selectedRow = selected.has(id);
              return (
                <article
                  className={`do-projects-asana-row do-command-project-block ${
                    selectedRow ? "is-selected" : ""
                  } ${project.demo ? "is-demo" : ""}`}
                  data-testid="projects-asana-row"
                  key={id}
                  onClick={() => onOpenProject(project)}
                >
                  <button
                    aria-label={selectedRow ? "Deselect project" : "Select project"}
                    className={`do-command-select-all ${selectedRow ? "is-selected" : ""}`}
                    data-testid="projects-row-select"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleOne(id);
                    }}
                    type="button"
                  >
                    {selectedRow ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  </button>
                  <div className="do-command-project-name">
                    <span className="do-command-project-title">
                      <button
                        aria-label={`Open ${name}`}
                        className="do-command-project-title-open"
                        data-testid="project-title-open"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenProject(project);
                        }}
                        title="Open project"
                        type="button"
                      >
                        {name}
                      </button>
                      <small>{projectMetaLine(project)}</small>
                      {classificationFields.length > 0 && <span className="do-project-classification-chips">
                        {classificationFields.map((field) => {
                          const label = adapter.columns.find((column) => column.id === field)?.label;
                          const value = classificationLabels.get(field)?.get(classificationKey(project, field));
                          return value && <span key={field} title={`${label}: ${value}`} aria-label={`${label}: ${value}`}>{value}</span>;
                        })}
                      </span>}
                    </span>
                  </div>
                  <span className="do-projects-asana-pill">
                    {projectStatusLabel(projectLifecycleStatus(project))}
                  </span>
                  <span
                    className={`do-projects-asana-health is-${String(health).replace(/_/g, "-")}`}
                  >
                    {projectHealthLabel(health as any)}
                  </span>
                  <span>
                    {(deliveryStageLabels as Record<string, string>)[stage] || stage || "—"}
                  </span>
                  <span className="do-projects-asana-owner" title={projectOwnerDisplay(project, members)}>
                    {projectOwnerDisplay(project, members)}
                  </span>
                  <span className="do-projects-asana-due">{due || "—"}</span>
                  <span className="do-projects-asana-open tabular-nums">{openCount}</span>
                  <div
                    className="do-projects-share-cell"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <button
                      aria-expanded={sharingProjectId === id}
                      aria-label={spanish ? `Compartir ${name}` : `Share ${name}`}
                      className="do-projects-share-trigger"
                      onClick={() => {
                        setShareNotice("");
                        setSharingProjectId((current) => current === id ? "" : id);
                      }}
                      title={spanish ? "Compartir proyecto" : "Share project"}
                      type="button"
                    >
                      <Users size={15} />
                    </button>
                    {sharingProjectId === id ? (
                      <div className="do-projects-share-popover" role="dialog" aria-label={spanish ? "Compartir proyecto" : "Share project"}>
                        <div className="do-projects-share-popover-head">
                          <strong>{spanish ? "Compartir proyecto" : "Share project"}</strong>
                          <button aria-label={spanish ? "Cerrar" : "Close"} onClick={() => setSharingProjectId("")} type="button">
                            <X size={14} />
                          </button>
                        </div>
                        <p>{spanish ? "Da acceso a una persona de este workspace." : "Give access to a person in this workspace."}</p>
                        <div className="do-projects-share-people" aria-label={spanish ? "Persona" : "Person"} role="listbox">
                          {shareableMembers.map((member) => (
                            <button
                              aria-selected={shareMemberId === member.id}
                              className={shareMemberId === member.id ? "is-selected" : ""}
                              key={member.id}
                              onClick={() => setShareMemberId(member.id)}
                              role="option"
                              type="button"
                            >
                              {memberPublicLabel({ ...member, alias: member.alias || member.publicAlias })}
                            </button>
                          ))}
                          {!shareableMembers.length ? <span>{spanish ? "No hay personas disponibles." : "No people available."}</span> : null}
                        </div>
                        <button className="do-projects-share-confirm" disabled={!shareMemberId || sharingBusy} onClick={() => void shareProject(project)} type="button">
                          {sharingBusy ? (spanish ? "Compartiendo…" : "Sharing…") : (spanish ? "Dar acceso" : "Grant access")}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
              }) : null;
              return renderGroups ? (
                <ViewGroupBlock key={key}
                  label={listView.groupBy === "owner"
                    ? projectOwnerDisplay(group.rows[0], members)
                    : group.key === "__none__"
                      ? listView.groupBy === "tags" ? tr("No tag", "Sin etiqueta") : tr("Not set", "Sin definir")
                      : group.label}
                  summary={tr(
                    `${group.rows.length} ${group.rows.length === 1 ? "project" : "projects"}`,
                    `${group.rows.length} ${group.rows.length === 1 ? "proyecto" : "proyectos"}`,
                  )}
                  open={open}
                  onToggle={(expanded) => {
                    setCollapsedBlocks((current) => {
                      const next = new Set(current);
                      if (expanded) next.delete(key);
                      else next.add(key);
                      return next;
                    });
                    if (!expanded && selectedIds?.length) {
                      const collapsing = new Set(group.rows.map((project) => project.id));
                      onSelectionChange?.(selectedIds.filter((id) => !collapsing.has(id)));
                    }
                  }}>
                  {rows}
                </ViewGroupBlock>
              ) : <div key={key}>{rows}</div>;
            })
          )}
        </div>
      </div>
      {shareNotice ? <div className="do-projects-share-notice" role="status">{shareNotice}</div> : null}
      <ViewCustomizer
        adapter={adapter}
        onChange={(next) => {
          setPreviewView(next);
          setViewNotice("");
          void (async () => {
            try {
              const saved = await ensurePersisted(next);
              setViews((current) =>
                current.map((view) => (view.id === saved.id ? saved : view)),
              );
              setActiveId(saved.id);
              setPreviewView(current => current === next ? null : current);
            } catch {
              setViewNotice(tr("Changes applied here, but the saved view could not be updated.", "Los cambios se aplicaron aquí, pero no se pudo actualizar la vista guardada."));
            }
          })();
        }}
        onClose={() => setCustomizerOpen(false)}
        onReset={() => {
          setPreviewView(null);
          setViewNotice("");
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
              layout: "list",
            });
            setViews((current) => [...current, created]);
            setActiveId(created.id);
          })();
        }}
        open={customizerOpen}
        section={customizerSection}
        view={listView}
      />
    </div>
  );
}
