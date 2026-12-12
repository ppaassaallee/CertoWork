import { memo, useEffect, useId, useMemo, useRef, useState, Fragment, type CSSProperties, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { indexKanbanHierarchy } from "../lib/kanbanHierarchy";
import "./kanbanCards.css";
import { createPortal } from "react-dom";
import { DragDropContext, Draggable, Droppable, type DragStart, type DropResult } from "@hello-pangea/dnd";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Bookmark,
  Briefcase,
  Bug,
  Calendar,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronDown,
  Circle,
  CircleDot,
  Clipboard,
  Clock,
  Compass,
  CornerDownRight,
  Eye,
  FileText,
  Flag,
  Folder,
  Gem,
  GitBranch,
  Globe,
  GripVertical,
  Inbox,
  Layers,
  ListChecks,
  ListTodo,
  Kanban,
  MoreHorizontal,
  Minus,
  PenLine,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Square,
  Tag,
  Target,
  Timer,
  Trash,
  User,
  MessageSquare,
  X,
} from "./ui/Icon";
import { TIME_SECTOR_MODEL, normalizeTimeSector } from "../lib/operatingModel";
import { type WorkLane } from "../lib/projectPortfolio";
import { dedupeTagsByName, matchesTag, primaryTagLabel, tagFilterOptions, tagIds, tagLabels, toggleTagWithCatalog, type TagLike } from "../lib/tagging";
import { ViewGroupBlock } from "./ui/ViewGroupBlock";
import { consumeDeleteGesture, isRemovedWorkItem, removedLifecycleStatus, restoreItemPatch, softDeletePatch, type RemovedStatus } from "../lib/itemRemoval";
import { requestedRemovedStatuses } from "../lib/views/lifecycle";
import { blockDoneWithOpenChildren, isMovingToDone, unfinishedDescendants } from "../lib/closeGuard";
import { getTasksSnapshot } from "../data/selectors";
import { describeItemEdit, pushEdit } from "../lib/editHistory";
import { toggleDoneVisibility, useRevealDone } from "../lib/doneVisibility";
import { findWorkItemById, retainFocusForOpen } from "../lib/openWorkItem";
import { shouldCloseItemOnProjectChange } from "../lib/projectViewUrl";
import { controlledOptionNames } from "../lib/controlledLists";
import {
  NO_PROJECT_SECTION,
  compareManualOrder,
  groupMyWorkSections,
  orderSections,
  placeItemBefore,
  readMyWorkSectionOrder,
  reorderIds,
  sectionIdForProject,
  subtreeIds,
  writeMyWorkSectionOrder,
} from "../lib/myWorkSectionOrder";
import { itemGroupForView, rowActionsForView } from "../lib/myWorkSavedView";
import {
  classificationKey, classificationOptions, isClassificationField, makeItemProjectResolver,
  CLASSIFICATION_NO_PROJECT, CLASSIFICATION_UNAVAILABLE,
} from "../lib/projectClassification";
import type { SavedView } from "../lib/views/types";
import { PRODUCT_PHASES, WORK_CATEGORIES, productPhase, workCategory } from "../lib/workClassification";
import {
  CREATE_QUICK_ACTION_LABELS,
  CREATE_QUICK_ACTIONS,
  MY_WORK_CREATE_ACTIONS_KEY,
  MY_WORK_ROW_ACTIONS_KEY,
  ROW_QUICK_ACTION_LABELS,
  ROW_QUICK_ACTIONS,
  addQuickAction,
  hiddenQuickActions,
  moveQuickAction,
  readQuickActions,
  removeQuickAction,
  writeQuickActions,
  type CreateQuickAction,
  type RowQuickAction,
} from "../lib/quickActions";
import { InfoTip, MultiAssigneePicker, memberName } from "./ProjectControls";
import { QuickAttrChoices, QuickAttrCreate, QuickAttrMenu } from "./QuickAttrMenu";
import { AgentActivityChip } from "../features/agents/AgentActivityChip";
import { isAgentsJobsEnabled } from "../features/agents/agentJobsFlag";
import {
  listActiveRunsForItem,
  publishedAgentsAsMembers,
  startRunOnAgentAssign,
  startRunsOnAgentMention,
} from "../lib/agent-platform";
import { activeDirectoryMembers, looksLikeEmail } from "../lib/workspaceCollaboration";
import { assignmentFieldsFromMembers, itemCollaboratorMemberIds } from "../lib/taskAssignment";
import {
  collaborationShareGrant,
  withCollaboratorAccess,
} from "../lib/collaborationAccess";
import {
  financeLineIdFromTask,
  isFinanceLineTask,
} from "../lib/financeBillingStatuses";
import { AiRewriteButton } from "./AiRewriteButton";
import { ControlledSelect } from "./ControlledSelect";
import { ItemModal, isItemModalV2Enabled } from "../features/items/ItemModal";
import { KANBAN_COLUMNS, clampKanbanColumnWidth, columnOrderAfterDrop, DEFAULT_KANBAN_COLUMN_WIDTH, kanbanColumnForStatus, laneForKanbanColumn, statusForKanbanColumn, visibleBoardColumns } from "../lib/kanbanBoard";
import { WORK_STATUS_KEYS, canonicalWorkStatus, passesStatusView, workStatusLabel } from "../lib/workStatuses";
import { workItemChipLabel } from "../lib/workItemKey";
import {
  KANBAN_SWIMLANES,
  activityThread,
  appendStatusHistory,
  applyKanbanAutomations,
  averageDuration,
  calendarMonthDays,
  calendarMonthLabel,
  calendarWeekDays,
  CALENDAR_WEEKDAY_LABELS,
  canAcceptWipDrop,
  checklistCaption,
  checklistItems,
  checklistProgress,
  commentMentionsViewer,
  cumulativeFlowSeries,
  cycleTimeMs,
  dateKey,
  encodeKanbanDroppable,
  extractUrls,
  formatDurationLong,
  itemDueKey,
  itemMentionsViewer,
  leadTimeMs,
  mentionNames,
  mentionSegments,
  newChecklistItem,
  parseKanbanDroppable,
  stackedAreaLayers,
  swimlaneKeyFor,
  swimlaneMovePatch,
  uniqueSwimlanes,
  wipCaption,
  wipTone,
  type KanbanAutomationRule,
  type KanbanComment,
  type KanbanSwimlaneBy,
} from "../lib/kanbanFeatures";
import { heartbeatKanbanPresence, listenKanbanPresence, type KanbanPresence } from "../lib/kanbanPresence";
import { KANBAN_PRESENCE_HEARTBEAT_MS } from "../lib/firestoreListenDiet";
import { getNextOccurrence } from "../lib/recurrence-utils";
import type { RecurrenceType } from "../types";
import { itemMatchesSprint, type SprintRecord } from "../lib/sprints";
import { CompactTagPicker } from "./CompactTagPicker";
import { RoutineLaunchButton } from "./routines/RoutineHost";
import { emitDomainEvent } from "../lib/routines";
import { NotionProjectTable } from "./NotionProjectTable";
import { ProjectTimeline } from "./ProjectTimeline";
import { countBulkPasteItems, parseBulkPasteItems, type BulkPasteNode } from "../lib/bulkPasteItems";
import {
  ancestorCandidateIds,
  allowedChildKinds,
  canBeStandalone,
  allowedParentItems,
  allowedParentKinds,
  compareHierarchySiblings,
  effectiveInheritedField,
  effectivePriority,
  applyTreeLevel,
  defaultExpandedTreeKeys,
  hierarchyChildren,
  hierarchyRoot,
  hierarchyRoots,
  isTreeNodeCollapsedState,
  normalizeItemId,
  readTreeExpandMemory,
  writeTreeExpandMemory,
  type TreeExpandLevel,
  parentLinkPatch,
  sortHierarchyForest,
  sortHierarchySiblings,
  treeNodeKey,
  wouldCreateHierarchyCycle,
} from "../lib/itemHierarchy";
import {
  joinWorkItemTypeLabels,
  uniqueWorkItemTypes,
  workItemTypeLabel,
  WORK_ITEM_CREATE_TYPES,
} from "../lib/workItemTypeLabels";
import {
  dateInputValue,
  dueBucket,
  dateRangeError,
  dueDateLabel,
  dueDateTimingPatch,
  dueDateTone,
  timingMarksForItem,
  todayTimingPatch,
  weekTimingPatch,
} from "../lib/itemTiming";
import { dueEdgeTone } from "../lib/dueEdgeTone";
import { filterPointerKeepsOpen, shouldDismissFilterOnEscape } from "../lib/filterPopover";
import { getLocale, t } from "../lib/i18n";
import { localize } from "../lib/localize";
import { useLocale } from "../lib/useLocale";
import { useNavigate } from "react-router-dom";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useMobileCore } from "../hooks/useMobileCore";
import { useAuth } from "../lib/AuthContext";
import { db } from "../lib/firebase";
import { useCalendarEvents } from "../features/calendar/useCalendarEvents";
import {
  CalendarEventChip,
  CalendarEventPopover,
} from "../features/calendar/CalendarEventChip";
import {
  itemViewSurface,
  normalizeItemViewFilters,
  pullRemoteItemViewMemory,
  pushRemoteItemViewMemory,
  readLastItemSession,
  readLastItemSessions,
  readNamedItemViews,
  resolveWorkItemsViewMode,
  shouldApplySessionMode,
  upsertNamedItemView,
  writeLastItemSession,
  writeNamedItemViews,
  type ItemColumnKey,
  type ItemGroupBy,
  type ItemSavedView,
  type ItemSortBy,
  type ItemViewFilters,
  type ItemViewSession,
  type WorkItemsViewMode,
} from "../lib/itemViewMemory";

type WorkItemKind = "epic" | "feature" | "pbi" | "story" | "task" | "bug" | "subtask" | "ticket" | "issue";
type GroupBy = ItemGroupBy;
type SortBy = ItemSortBy;

type Props = {
  activeProject: any | null;
  projects: any[];
  /** Items shown in the list (My Work may pass a filtered subset). */
  tasks: any[];
  /** Full item pool for parent assignment. Defaults to `tasks`. */
  hierarchyTasks?: any[];
  tags?: TagLike[];
  workspaceMembers?: Array<{ id: string; displayName?: string; email?: string; emailLower?: string; status?: string; userId?: string }>;
  sprints?: SprintRecord[];
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  onAsk: (prompt: string) => void;
  /** Opens Odysseus panel anchored to the selected item when provided. */
  onAskOdysseus?: (item: any) => void;
  onAddTask: (projectId: string, title: string, status: WorkLane, patch?: Record<string, unknown>) => Promise<string | void> | void;
  onUpdateTask: (taskId: string, patch: Record<string, unknown>) => Promise<void> | void;
  onCreateControlledOption?: (group: "delivery_entity" | "client_entity" | "tag", name: string) => Promise<string | void> | string | void;
  onRenameControlledOption?: (
    group: "delivery_entity" | "client_entity",
    option: { id?: string; name: string },
    name: string,
  ) => Promise<void> | void;
  onRenameWorkCategory?: (previous: string, name: string) => Promise<void> | void;
  onCreateProject?: (name: string) => Promise<string | void> | string | void;
  onOpenProjectConsole: (project: any) => void;
  onOpenFinanceLine?: (financeLineId: string) => void;
  onOpenCollabProject?: (projectId: string) => void;
  onCreateSprint?: (patch: Record<string, unknown>) => Promise<void> | void;
  onUpdateSprint?: (sprintId: string, patch: Record<string, unknown>) => Promise<void> | void;
  onInviteAssigneeEmail?: (email: string) => Promise<void> | void;
  compact?: boolean;
  forceMode?: WorkItemsViewMode;
  /** Canonical My Work view; outer Filter/Sort/Group/Customize own these settings. */
  savedView?: Pick<SavedView, "id" | "columns" | "sort" | "groupBy" | "density" | "showSubtasks" | "filters"> &
    Partial<Pick<SavedView, "isDefault">>;
  /** The saved-views bar already owns filter, sort, and group. */
  externalFilterBar?: boolean;
  /** Parent chrome owns the show/hide done control. */
  externalDoneToggle?: boolean;
  /** Notion-style project surface: dense table + parent owns chrome. */
  notionSurface?: boolean;
  notionMode?: WorkItemsViewMode;
  onNotionModeChange?: (mode: WorkItemsViewMode) => void;
  notionSearchOpen?: boolean;
  notionFilterOpen?: boolean;
  onNotionFilterOpenChange?: (open: boolean) => void;
  notionSortOpen?: boolean;
  onNotionSortOpenChange?: (open: boolean) => void;
  /** Fired when Gantt/Epics timeline mode is active (for dense project chrome). */
  onTimelineModeChange?: (active: boolean) => void;
  /** Fired when the user enters/exits Gantt focus (fullscreen) mode. */
  onGanttFocusChange?: (focused: boolean) => void;
  notebookEntries?: any[];
  onOpenNote?: (noteId: string) => void;
  workspaceTables?: any[];
  workspaceRecords?: any[];
  onOpenRecord?: (tableId: string, recordId: string) => void;
  /** Optional trailing control per row (Daily Plan + Today). Undefined = no layout change. */
  renderRowExtra?: (item: any) => ReactNode;
};

const workTypes: WorkItemKind[] = [
  "epic",
  "feature",
  "pbi",
  "story",
  "bug",
  "task",
  "subtask",
  "ticket",
  "issue",
];
const createWorkTypes: WorkItemKind[] = [...WORK_ITEM_CREATE_TYPES];
const pickerWorkTypes = (current?: WorkItemKind | string | null): WorkItemKind[] => {
  const base = uniqueWorkItemTypes(createWorkTypes);
  const kind = String(current || "").toLowerCase() as WorkItemKind;
  if (kind && workTypes.includes(kind) && !base.includes(kind)) {
    return [...base, kind];
  }
  return base;
};
const priorities = ["1", "2", "3", "N/A"];
const actionBoardBuckets = ["Overdue", "Today", "This week", "Next week", "This month", "Next month", "Later", "Next action", "Waiting", "Someday", "Reference", "No sector"];
const gtdActionTypes = [
  { value: "", label: "GTD: N/A" },
  { value: "next_action", label: "Next action" },
  { value: "waiting_for", label: "Waiting for" },
  { value: "someday", label: "Someday" },
  { value: "reference", label: "Reference" },
  { value: "decision", label: "Decision" },
  { value: "delegated", label: "Delegated" },
  { value: "follow_up", label: "Follow-up" },
];
const dueBucketLabels: Record<string, string> = {
  overdue: "Overdue",
  today: "Today",
  this_week: "This week",
  next_week: "Next week",
  this_month: "This month",
  next_month: "Next month",
  later: "Later",
  unscheduled: "No sector",
};
const dueFilterOptions = ["overdue", "today", "this_week", "next_week", "this_month", "next_month", "later", "unscheduled"];
const sortOptions: Array<{ value: SortBy; label: string }> = [
  { value: "rank", label: "Manual order" },
  { value: "project", label: "Project" },
  { value: "delivery_entity", label: "Delivery Entity" },
  { value: "client_entity", label: "Client Entity" },
  { value: "work_category", label: "Work Category" },
  { value: "product_phase", label: "Product Phase" },
  { value: "priority", label: "Priority" },
  { value: "due", label: "Timeline (date)" },
  { value: "status", label: "Status" },
  { value: "owner", label: "Owner" },
  { value: "type", label: "Type" },
  { value: "title", label: "Title" },
];

const defaultItemColumns: ItemColumnKey[] = [
  "title",
  "project",
  "delivery_entity",
  "client_entity",
  "tags",
  "work_category",
  "product_phase",
  "status",
  "priority",
  "gtd",
  "bucket",
  "assignees",
  "due",
  "sprint",
];

const itemColumnLabels: Record<ItemColumnKey, string> = {
  title: "Item",
  project: "Project",
  delivery_entity: "Delivery Entity",
  client_entity: "Client Entity",
  tags: "Tags",
  work_category: "Work Category",
  product_phase: "Product Phase",
  status: "Status",
  priority: "Priority",
  gtd: "GTD",
  bucket: "Action Board",
  assignees: "Assignee",
  due: "Due",
  sprint: "Sprint",
};

const ATTR_ICONS: Record<Exclude<ItemColumnKey, "title">, typeof Folder> = {
  project: Folder,
  delivery_entity: Globe,
  client_entity: Briefcase,
  tags: Tag,
  work_category: Layers,
  product_phase: Compass,
  status: CircleDot,
  priority: Flag,
  gtd: ListTodo,
  bucket: Clock,
  assignees: User,
  due: Calendar,
  sprint: Timer,
};

function itemAttributePresent(
  item: any,
  column: Exclude<ItemColumnKey, "title">,
  projects: any[],
  tags: TagLike[],
  allItems: any[] = [],
) {
  if (column === "project") return Boolean(item?.projectId);
  if (column === "delivery_entity") {
    const value = String(effectiveInheritedField(item, allItems, "deliveryEntity") || deliveryEntity(item, projects));
    return Boolean(value) && value !== "Internal";
  }
  if (column === "client_entity") {
    const value = String(effectiveInheritedField(item, allItems, "clientEntity") || clientEntity(item, projects));
    return Boolean(value) && value !== "Internal";
  }
  if (column === "tags") return tagLabels(item, tags).length > 0;
  if (column === "work_category") {
    return Boolean(String(effectiveInheritedField(item, allItems, "workCategory") || item?.workCategory || "").trim());
  }
  if (column === "product_phase") {
    return Boolean(String(effectiveInheritedField(item, allItems, "productPhase") || item?.productPhase || "").trim());
  }
  if (column === "status") return Boolean(canonicalStatus(item));
  if (column === "priority") return priorityValue(effectivePriority(item, allItems)) !== "N/A";
  if (column === "gtd") return Boolean(gtdActionValue(item));
  if (column === "bucket") return displayDueBucket(item) !== "No sector";
  if (column === "assignees") {
    const inherited = effectiveInheritedField(item, allItems, "owner");
    const names = Array.isArray(item?.assignees) ? item.assignees : [item?.owner || item?.assignee || inherited];
    return names.some((name: unknown) => String(name || "").trim());
  }
  if (column === "due") return Boolean(dateInputValue(item?.dueDate || item?.targetDate));
  if (column === "sprint") return Boolean(item?.sprintId);
  return false;
}

function itemAttributeCaption(
  item: any,
  column: Exclude<ItemColumnKey, "title">,
  projects: any[],
  tags: TagLike[],
  sprints: SprintRecord[],
  allItems: any[] = [],
) {
  if (column === "project") return itemProjectTitle(item, projects);
  if (column === "delivery_entity") {
    return String(effectiveInheritedField(item, allItems, "deliveryEntity") || deliveryEntity(item, projects));
  }
  if (column === "client_entity") {
    return String(effectiveInheritedField(item, allItems, "clientEntity") || clientEntity(item, projects));
  }
  if (column === "tags") return tagLabels(item, tags).join(", ") || "No tags";
  if (column === "work_category") {
    const raw = String(effectiveInheritedField(item, allItems, "workCategory") || itemWorkCategory(item, projects));
    return displayWorkCategory(raw, tags);
  }
  if (column === "product_phase") {
    return String(effectiveInheritedField(item, allItems, "productPhase") || itemProductPhase(item, projects));
  }
  if (column === "status") return displayStatus(canonicalStatus(item));
  if (column === "priority") return priorityValue(effectivePriority(item, allItems));
  if (column === "gtd") return gtdActionTypes.find((type) => type.value === gtdActionValue(item))?.label || "GTD: N/A";
  if (column === "bucket") return displayDueBucket(item);
  if (column === "assignees") {
    const inherited = effectiveInheritedField(item, allItems, "owner");
    const names = Array.isArray(item?.assignees) && item.assignees.length
      ? item.assignees
      : [item?.owner || item?.assignee || inherited];
    return names.filter(Boolean).join(", ") || "Unassigned";
  }
  if (column === "due") return dateInputValue(item?.dueDate || item?.targetDate) || "No date";
  if (column === "sprint") {
    const sprint = sprints.find((entry) => entry.id === item?.sprintId);
    return sprint?.name || "No sprint";
  }
  return itemColumnLabels[column];
}

const itemColumnWidths: Record<ItemColumnKey, string> = {
  title: "minmax(210px, 1.25fr)",
  project: "minmax(150px, .8fr)",
  delivery_entity: "minmax(145px, .75fr)",
  client_entity: "minmax(145px, .75fr)",
  tags: "minmax(130px, .7fr)",
  work_category: "minmax(140px, .75fr)",
  product_phase: "minmax(110px, .6fr)",
  status: "94px",
  priority: "64px",
  gtd: "104px",
  bucket: "92px",
  assignees: "minmax(112px, .75fr)",
  due: "112px",
  sprint: "minmax(120px, .7fr)",
};

function widthFromTemplate(value: string) {
  const match = value.match(/(\d+)px/);
  return match ? Number(match[1]) : 120;
}

const defaultItemColumnPixels = Object.fromEntries(
  Object.entries(itemColumnWidths).map(([key, value]) => [
    key,
    widthFromTemplate(value),
  ]),
) as Record<ItemColumnKey, number>;

function clampColumnWidth(value: number) {
  return Math.max(56, Math.min(720, Math.round(value)));
}

function selectableItemColumns() {
  return defaultItemColumns.filter((column) => column !== "title");
}

function selectedItemColumns(value: ItemColumnKey[] | null) {
  const current = value?.length ? [...value] : [...defaultItemColumns];
  (["work_category", "product_phase"] as ItemColumnKey[]).forEach((column) => {
    if (!current.includes(column)) current.push(column);
  });
  return defaultItemColumns.filter((column) => current.includes(column));
}

function title(item: any) {
  return item?.title || item?.name || "Untitled";
}

function projectTitle(project: any) {
  return project?.title || project?.name || "Untitled project";
}

const NO_PROJECT_LABEL = "No Project";

function itemProjectTitle(item: any, projects: any[]) {
  const project = projects.find((project) => project.id === item?.projectId);
  if (!project) return NO_PROJECT_LABEL;
  const removed = removedLifecycleStatus(project);
  return removed ? `${projectTitle(project)} · ${workStatusLabel(removed)}` : projectTitle(project);
}

function itemProject(item: any, projects: any[]) {
  return projects.find((project) => project.id === item?.projectId);
}

function deliveryEntity(item: any, projects: any[]) {
  const project = itemProject(item, projects);
  return String(
    item?.deliveryEntity ||
      item?.bpo ||
      project?.deliveryEntity ||
      project?.bpo ||
      "Internal",
  );
}

function clientEntity(item: any, projects: any[]) {
  const project = itemProject(item, projects);
  return String(
    item?.clientEntity ||
      item?.client ||
      project?.clientEntity ||
      project?.client ||
      "Internal",
  );
}

function itemWorkCategory(item: any, projects: any[]) {
  return workCategory(item, itemProject(item, projects));
}

function workCategoryAliases(tags: Array<{ group?: string; name?: string }>) {
  const replaced = new Map<string, string>();
  const custom: string[] = [];
  for (const tag of tags) {
    const group = String(tag.group || "");
    const name = String(tag.name || "").trim();
    if (!name) continue;
    if (group.startsWith("work_category:")) replaced.set(group.slice("work_category:".length), name);
    else if (group === "work_category") custom.push(name);
  }
  return { replaced, custom };
}

function displayWorkCategory(value: string, tags: Array<{ group?: string; name?: string }>) {
  return workCategoryAliases(tags).replaced.get(value) || value;
}

function listedWorkCategories(
  tags: Array<{ group?: string; name?: string }>,
  tasks: any[],
  projects: any[],
) {
  const { replaced, custom } = workCategoryAliases(tags);
  const names = WORK_CATEGORIES.map((category) => replaced.get(category) || category);
  for (const record of [...tasks, ...projects]) {
    const value = String(record?.workCategory || "").trim();
    if (!value) continue;
    const shown = replaced.get(value) || value;
    if (!names.includes(shown)) names.push(shown);
  }
  for (const name of custom) {
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

function itemProductPhase(item: any, projects: any[]) {
  return productPhase(item, itemProject(item, projects));
}

function workItemKind(item: any): WorkItemKind {
  const structuralValue = String(item?.workItemType || item?.taskType || item?.issueType || item?.kind || item?.type || "").toLowerCase();
  const legacyItemType = String(item?.itemType || "").toLowerCase();
  const value = structuralValue || (workTypes.includes(legacyItemType as WorkItemKind) ? legacyItemType : "");
  if (value.includes("epic")) return "epic";
  if (value.includes("feature")) return "feature";
  if (value.includes("subtask") || value.includes("sub_task")) return "subtask";
  if (value.includes("ticket")) return "ticket";
  if (value === "issue" || value.includes("issue")) return "issue";
  if (value.includes("story")) return "story";
  if (value.includes("bug")) return "bug";
  if (value === "task" || value.includes("project_task")) return "task";
  return "pbi";
}

function workItemLabel(kind: WorkItemKind | string) {
  return workItemTypeLabel(kind);
}

const WORK_ITEM_TYPE_ICONS: Record<WorkItemKind, typeof Gem> = {
  epic: Gem,
  feature: Layers,
  story: Bookmark,
  pbi: Target,
  task: CheckSquare,
  bug: Bug,
  subtask: CornerDownRight,
  ticket: Inbox,
  issue: AlertCircle,
};

function parentId(item: any) {
  return String(item?.parentId || item?.featureId || item?.epicId || "");
}

function priorityValue(value: any) {
  const normalized = String(value || "").toUpperCase();
  if (["1", "P1", "HIGH", "URGENT", "CRITICAL"].includes(normalized)) return "1";
  if (["2", "P2", "MEDIUM"].includes(normalized)) return "2";
  if (["3", "P3", "LOW"].includes(normalized)) return "3";
  return "N/A";
}

function canonicalStatus(item: any) {
  return removedLifecycleStatus(item) || canonicalWorkStatus(item);
}

function matchesStatusFilter(item: any, statusFilter: string, showCompleted: boolean, requested: readonly RemovedStatus[]) {
  const removed = removedLifecycleStatus(item);
  if (removed) return removed === statusFilter || (["all", "open"].includes(statusFilter) && requested.includes(removed));
  return passesStatusView(item, statusFilter, showCompleted);
}

function actionBoardBucket(item: any) {
  const globalStage = String(item?.globalStageId || "").toLowerCase();
  const bucket = dueBucket(item.dueDate || item.targetDate);
  if (bucket !== "unscheduled") return dueBucketLabels[bucket] || "No sector";
  const actionType = gtdActionValue(item);
  if (globalStage === "waiting" || actionType === "waiting_for") return "Waiting";
  if (globalStage === "someday" || actionType === "someday") return "Someday";
  if (actionType === "reference") return "Reference";
  if (actionType === "next_action") return "Next action";

  const explicitSector = normalizeTimeSector(item?.timeSector || item?.proposed?.timeSector);
  if (explicitSector) {
    return TIME_SECTOR_MODEL.find((sector) => sector.id === explicitSector)?.label || "No sector";
  }

  return "No sector";
}

function gtdActionValue(item: any) {
  const value = String(item?.gtdActionType || item?.actionType || "").toLowerCase();
  if (gtdActionTypes.some((type) => type.value === value)) return value;
  const legacy = String(item?.itemType || item?.globalStageId || "").toLowerCase();
  if (gtdActionTypes.some((type) => type.value === legacy)) return legacy;
  if (legacy === "waiting") return "waiting_for";
  return "";
}

function gtdActionPatch(value: string) {
  return {
    actionType: value || null,
    gtdActionType: value || null,
    globalStageId: value === "someday" ? "someday" : value === "waiting_for" ? "waiting" : null,
  };
}

function displayDueBucket(item: any) {
  return actionBoardBucket(item);
}

function groupSortIndex(groupBy: GroupBy, label: string) {
  if (groupBy === "actionBoard") {
    const index = actionBoardBuckets.indexOf(label);
    return index === -1 ? 999 : index;
  }
  if (groupBy === "priority") {
    const index = priorities.indexOf(label);
    return index === -1 ? 999 : index;
  }
  if (groupBy === "status") {
    const index = WORK_STATUS_KEYS.indexOf(label as (typeof WORK_STATUS_KEYS)[number]);
    return index === -1 ? 999 : index;
  }
  if (groupBy === "due") {
    const key = Object.entries(dueBucketLabels).find(([, value]) => value === label)?.[0] || label;
    const index = dueFilterOptions.indexOf(key);
    return index === -1 ? 999 : index;
  }
  if (groupBy === "project") {
    return label === NO_PROJECT_LABEL ? 10_000 : 0;
  }
  return 999;
}

function itemOrder(item: any, fallback = 0) {
  const value = Number(item?.order ?? item?.rank ?? item?.position);
  return Number.isFinite(value) ? value : fallback;
}

const FAMILY_GROUP_BY = new Set<GroupBy>([
  "actionBoard",
  "priority",
  "project",
  "owner",
  "work_category",
  "product_phase",
  "due",
  "tag",
  "sprint",
  "delivery_entity",
  "client_entity",
  "gtd",
]);

function sortValue(item: any, sortBy: SortBy, projects: any[], allItems: any[] = []) {
  if (sortBy === "project") return itemProjectTitle(item, projects).toLowerCase();
  if (sortBy === "delivery_entity") {
    return String(effectiveInheritedField(item, allItems, "deliveryEntity") || deliveryEntity(item, projects)).toLowerCase();
  }
  if (sortBy === "client_entity") {
    return String(effectiveInheritedField(item, allItems, "clientEntity") || clientEntity(item, projects)).toLowerCase();
  }
  if (sortBy === "work_category") {
    return String(effectiveInheritedField(item, allItems, "workCategory") || itemWorkCategory(item, projects)).toLowerCase();
  }
  if (sortBy === "product_phase") {
    return String(effectiveInheritedField(item, allItems, "productPhase") || itemProductPhase(item, projects)).toLowerCase();
  }
  if (sortBy === "priority") {
    const priority = priorityValue(effectivePriority(item, allItems));
    return priority === "N/A" ? "9" : priority;
  }
  if (sortBy === "due") return dateInputValue(item.dueDate || item.targetDate) || "9999-12-31";
  if (sortBy === "status") return canonicalStatus(item);
  if (sortBy === "owner") {
    return String(effectiveInheritedField(item, allItems, "owner") || item.owner || item.assignee || "zz unassigned").toLowerCase();
  }
  if (sortBy === "type") return workItemKind(item);
  if (sortBy === "title") return title(item).toLowerCase();
  return String(itemOrder(item)).padStart(8, "0");
}

function compareItems(left: any, right: any, primary: SortBy, secondary: SortBy, projects: any[], allItems: any[] = []) {
  const first = sortValue(left, primary, projects, allItems).localeCompare(sortValue(right, primary, projects, allItems));
  if (first) return first;
  const second = primary === secondary
    ? 0
    : sortValue(left, secondary, projects, allItems).localeCompare(sortValue(right, secondary, projects, allItems));
  if (second) return second;
  return compareHierarchySiblings(left, right);
}

function sortItems(items: any[], primary: SortBy, secondary: SortBy, projects: any[], allItems: any[] = items) {
  return sortHierarchyForest(items, (left, right) => compareItems(left, right, primary, secondary, projects, allItems));
}

function displayStatus(status: string) {
  return workStatusLabel(status);
}

function dateLabel(date: Date) {
  return date.toLocaleDateString(getLocale() === "es" ? "es-GT" : "en-US", { month: "short", day: "numeric" });
}

function InlineText({
  ariaLabel,
  value,
  onCommit,
  onEnter,
  autoFocus = false,
}: {
  ariaLabel: string;
  value?: string;
  onCommit: (value: string) => void;
  onEnter?: () => void;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value || "");
  useEffect(() => setDraft(value || ""), [value]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);
  return (
    <input
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      onBlur={() => draft.trim() !== String(value || "").trim() && onCommit(draft.trim())}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        if (draft.trim() !== String(value || "").trim()) onCommit(draft.trim());
        if (onEnter) onEnter();
        else event.currentTarget.blur();
      }}
      ref={inputRef}
      value={draft}
    />
  );
}

function ItemTitleField({
  label,
  onOpen,
  onRename,
  onEnter,
}: {
  label: string;
  onOpen: () => void;
  onRename: (next: string) => void;
  onEnter?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  if (editing) {
    return (
      <InlineText
        ariaLabel={`Title for ${label}`}
        autoFocus
        onCommit={(next) => {
          setEditing(false);
          if (next && next !== label) onRename(next);
        }}
        onEnter={onEnter}
        value={label}
      />
    );
  }
  return (
    <>
      <button
        className="do-items-title-open"
        data-testid="item-title-open"
        onClick={() => {
          if (timer.current) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => onOpen(), 220);
        }}
        onDoubleClick={(event) => {
          event.preventDefault();
          if (timer.current) window.clearTimeout(timer.current);
          setEditing(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "F2") {
            event.preventDefault();
            setEditing(true);
          }
        }}
        type="button"
      >
        {label}
      </button>
      <button
        aria-label={`Rename ${label}`}
        className="do-items-title-rename"
        onClick={(event) => {
          event.stopPropagation();
          setEditing(true);
        }}
        type="button"
      >
        <PenLine size={12} />
      </button>
    </>
  );
}

export const WorkItemsCenter = memo(function WorkItemsCenter({
  activeProject,
  projects,
  tasks,
  hierarchyTasks,
  tags = [],
  workspaceMembers = [],
  sprints = [],
  selectedItemId,
  onSelectItem,
  onAsk,
  onAskOdysseus,
  onAddTask,
  onUpdateTask,
  onCreateControlledOption,
  onRenameControlledOption,
  onRenameWorkCategory,
  onCreateProject,
  onOpenProjectConsole,
  onOpenFinanceLine,
  onOpenCollabProject,
  onCreateSprint,
  onUpdateSprint: _onUpdateSprint,
  onInviteAssigneeEmail,
  compact = false,
  externalDoneToggle = false,
  forceMode,
  savedView,
  externalFilterBar = false,
  notionSurface = false,
  notionMode,
  onNotionModeChange: _onNotionModeChange,
  notionSearchOpen = false,
  notionFilterOpen = false,
  onNotionFilterOpenChange,
  notionSortOpen = false,
  onNotionSortOpenChange,
  onTimelineModeChange,
  onGanttFocusChange,
  notebookEntries = [],
  onOpenNote,
  workspaceTables = [],
  workspaceRecords = [],
  onOpenRecord,
  renderRowExtra,
}: Props) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const mobileCore = useMobileCore();
  const { user, workspace } = useAuth();
  const navigate = useNavigate();
  const { events: calendarEvents, accountColor: calendarAccountColor } = useCalendarEvents();
  const viewerId = user?.uid || "";
  const workspaceId = workspace?.id || "";
  const surface = itemViewSurface(activeProject?.id);
  const isMyWork = !activeProject;
  const viewHydrated = useRef(false);
  const skipPersist = useRef(true);
  const remotePushTimer = useRef<number | null>(null);
  /** Once the user picks a view, session hydrate must not yank it back. */
  const userChoseMode = useRef(false);
  const [localMode, setLocalMode] = useState<WorkItemsViewMode>("list");
  const setMode = (next: WorkItemsViewMode | ((current: WorkItemsViewMode) => WorkItemsViewMode)) => {
    userChoseMode.current = true;
    setLocalMode(next);
  };
  // Parent tabs (notion) / forceMode own the visible mode — never echo local
  // mode back up or view-memory will fight the user's click.
  const mode = resolveWorkItemsViewMode({
    localMode,
    forceMode,
    notionSurface,
    notionMode,
  });
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(activeProject?.id || "all");
  const [statusFilter, setStatusFilter] = useState(savedView ? "all" : "open");
  const doneScope = activeProject?.id ? `project:${String(activeProject.id)}` : "my-work";
  const showCompleted = useRevealDone(doneScope);
  const [completionAnimationIds, setCompletionAnimationIds] = useState<string[]>([]);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [workCategoryFilter, setWorkCategoryFilter] = useState("all");
  const [productPhaseFilter, setProductPhaseFilter] = useState("all");
  const [groupBy, setGroupByState] = useState<GroupBy>(isMyWork ? "project" : "hierarchy");
  const setGroupBy = (next: GroupBy | ((current: GroupBy) => GroupBy)) => {
    setGroupByState((current) => {
      const resolved = typeof next === "function" ? next(current) : next;
      // My Work always sections by project; keep epic/PBI/subtask forest inside each section.
      return isMyWork && !savedView ? "project" : resolved;
    });
  };
  const [primarySort, setPrimarySort] = useState<SortBy>(savedView ? "rank" : "project");
  const [secondarySort, setSecondarySort] = useState<SortBy>("priority");
  const [newType, setNewType] = useState<WorkItemKind>("pbi");
  const [newProjectId, setNewProjectId] = useState(activeProject?.id || "");
  const [newParentId, setNewParentId] = useState("");
  const [createdParent, setCreatedParent] = useState<any | null>(null);
  const [createdProject, setCreatedProject] = useState<{ id: string; title: string } | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newAssigneeIds, setNewAssigneeIds] = useState<string[]>([]);
  const [newPriority, setNewPriority] = useState("N/A");
  const [newDeliveryEntity, setNewDeliveryEntity] = useState("");
  const [inlineAddDrafts, setInlineAddDrafts] = useState<Record<string, string>>({});
  const [inlineAddOpen, setInlineAddOpen] = useState<Record<string, boolean>>({});
  const inlineAddRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  /** Open parents. Restored from local memory; epics start open only when that memory is missing. */
  const [expandedTreeNodes, setExpandedTreeNodes] = useState<string[]>([]);
  const [treeLevel, setTreeLevel] = useState<TreeExpandLevel>("epic");
  const treeScopeSeeded = useRef("");
  const treeMemoryReady = useRef(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const dragRef = useRef<{ kind: "item" | "section"; id: string } | null>(null);
  const [bulkStatus, setBulkStatus] = useState("in_progress");
  const [bulkPriority, setBulkPriority] = useState("2");
  const [bulkDueDate, setBulkDueDate] = useState("");
  const [bulkAssigneeId, setBulkAssigneeId] = useState("");
  const [bulkSprintId, setBulkSprintId] = useState("");
  const [bulkProjectId, setBulkProjectId] = useState("");
  const [bulkShareId, setBulkShareId] = useState("");
  const [bulkShareNotice, setBulkShareNotice] = useState("");
  const [bulkProgress, setBulkProgress] = useState<{ label: string; completed: number; total: number } | null>(null);
  const [bulkFeedback, setBulkFeedback] = useState("");
  const [sprintFilter, setSprintFilter] = useState("all");
  const [ganttScale, setGanttScale] = useState<"day" | "week" | "month" | "quarter">("week");
  const [ganttFocus, setGanttFocus] = useState(false);
  const [sprintName, setSprintName] = useState("");
  const [kanbanError, setKanbanError] = useState("");
  const [detailDescription, setDetailDescription] = useState("");
  const [itemViewName, setItemViewName] = useState("");
  const [viewSaveError, setViewSaveError] = useState("");
  const [viewSaveNotice, setViewSaveNotice] = useState("");
  const [chromeCollapsed, setChromeCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("certo-items-focus-list") === "true";
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addSprintOpen, setAddSprintOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteSaving, setPasteSaving] = useState(false);
  const [pasteError, setPasteError] = useState("");
  const [filterDraft, setFilterDraft] = useState("status");
  const [savedItemViews, setSavedItemViews] = useState<ItemSavedView[]>([]);
  const [visibleItemColumns, setVisibleItemColumns] = useState<ItemColumnKey[]>(defaultItemColumns);
  const [itemColumnPixels, setItemColumnPixels] = useState<Record<ItemColumnKey, number>>(defaultItemColumnPixels);
  const [kanbanColumnPixels, setKanbanColumnPixels] = useState<Record<string, number>>({});
  const [kanbanDraftColumn, setKanbanDraftColumn] = useState<string | null>(null);
  const [kanbanDraftTitle, setKanbanDraftTitle] = useState("");
  const [kanbanSwimlane, setKanbanSwimlane] = useState<KanbanSwimlaneBy>("none");
  const [kanbanWipLimits, setKanbanWipLimits] = useState<Record<string, number>>({});
  const [kanbanColumnLabels, setKanbanColumnLabels] = useState<Record<string, string>>({});
  const [kanbanAutomations, setKanbanAutomations] = useState<KanbanAutomationRule[]>([]);
  const [boardSettingsOpen, setBoardSettingsOpen] = useState(false);
  const [calendarAnchor, setCalendarAnchor] = useState(() => new Date());
  const [calendarScale, setCalendarScale] = useState<"week" | "month">("month");
  const [selectedCalendarEventId, setSelectedCalendarEventId] = useState<string | null>(null);
  const [checklistDraft, setChecklistDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const [commentMentionOpen, setCommentMentionOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const bounceTimer = useRef<number | null>(null);
  const [boardViewers, setBoardViewers] = useState<KanbanPresence[]>([]);
  const [openAttr, setOpenAttr] = useState<string | null>(null);
  const [expandedFieldRow, setExpandedFieldRow] = useState<string | null>(null);
  const [attrAnchor, setAttrAnchor] = useState<{ top: number; right: number; bottom: number } | null>(null);
  const [createAttr, setCreateAttr] = useState<string | null>(null);
  const [myWorkRowActions, setMyWorkRowActions] = useState<RowQuickAction[]>(() =>
    readQuickActions(typeof window === "undefined" ? null : window.localStorage, MY_WORK_ROW_ACTIONS_KEY, ROW_QUICK_ACTIONS),
  );
  const savedViewColumnIds = savedView?.columns.map((column) => column.id).join("|") || "";
  useEffect(() => {
    if (!isMyWork || !savedView) return;
    setGroupByState(itemGroupForView(savedView.groupBy) as GroupBy);
    setMyWorkRowActions((current) => rowActionsForView(savedView.columns, current));
  }, [isMyWork, savedView?.id, savedView?.groupBy, savedViewColumnIds]);
  useEffect(() => {
    if (!isMyWork || !savedView) return;
    setProjectFilter("all");
    setStatusFilter("all");
    setPriorityFilter("all");
    setTypeFilter("all");
    setOwnerFilter("all");
    setDateFilter("all");
    setTagFilter("all");
    setWorkCategoryFilter("all");
    setProductPhaseFilter("all");
    setSprintFilter("all");
    setPrimarySort("rank");
  }, [isMyWork, savedView?.id]);
  const [createQuickActions, setCreateQuickActions] = useState<CreateQuickAction[]>(() =>
    readQuickActions(typeof window === "undefined" ? null : window.localStorage, MY_WORK_CREATE_ACTIONS_KEY, CREATE_QUICK_ACTIONS),
  );
  const directoryMembers = useMemo(
    () => activeDirectoryMembers(workspaceMembers as any),
    [workspaceMembers],
  );
  const [actionMenu, setActionMenu] = useState<null | {
    scope: "row" | "create";
    key: string;
    x: number;
    y: number;
    submenu: null | "add" | "move";
  }>(null);
  const hiddenRowActions = useMemo(
    () => hiddenQuickActions(myWorkRowActions, ROW_QUICK_ACTIONS),
    [myWorkRowActions],
  );
  const hiddenCreateActions = useMemo(
    () => hiddenQuickActions(createQuickActions, CREATE_QUICK_ACTIONS),
    [createQuickActions],
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    writeQuickActions(window.localStorage, MY_WORK_ROW_ACTIONS_KEY, myWorkRowActions);
  }, [myWorkRowActions]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    writeQuickActions(window.localStorage, MY_WORK_CREATE_ACTIONS_KEY, createQuickActions);
  }, [createQuickActions]);
  useEffect(() => {
    if (!actionMenu) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActionMenu(null);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".do-quick-action-menu")) return;
      setActionMenu(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [actionMenu]);
  const [parentSearch, setParentSearch] = useState("");
  const itemColumnSet = new Set(
    mobileCore ? (["title", "status", "priority", "due"] as ItemColumnKey[]) : visibleItemColumns,
  );
  /** Project Tabla always exposes the full icon quick-actions (entity, parent, etc.). */
  const notionQuickAttrColumns: Array<Exclude<ItemColumnKey, "title">> = [
    "delivery_entity",
    "client_entity",
    "tags",
    "work_category",
    "product_phase",
    "status",
    "priority",
    "assignees",
    "due",
    "sprint",
  ];
  const attributeColumns = notionSurface
    ? notionQuickAttrColumns
    : [...itemColumnSet].filter((column): column is Exclude<ItemColumnKey, "title"> => column !== "title");
  const itemGridStyle = {
    gridTemplateColumns: isMyWork
      ? "20px 20px 28px minmax(160px, 1fr) auto 28px"
      : "20px 20px 28px minmax(160px, 1fr) auto 28px",
  };
  const pinnedLabelColumns = new Set(["project", "due"]);
  const projectItemRequired = new Set(["delivery_entity", "client_entity", "work_category", "assignees"]);
  const rowAttributeColumns = (isMyWork ? myWorkRowActions : ROW_QUICK_ACTIONS).flatMap((key) => {
    if (!(key in ATTR_ICONS) || pinnedLabelColumns.has(key)) return [];
    const column = key as Exclude<ItemColumnKey, "title">;
    if (isMyWork || attributeColumns.includes(column) || projectItemRequired.has(column)) return [column];
    return [];
  });
  const currentItemViewFilters: ItemViewFilters = {
    mode,
    projectFilter,
    statusFilter,
    priorityFilter,
    typeFilter,
    ownerFilter,
    dateFilter,
    tagFilter,
    workCategoryFilter,
    productPhaseFilter,
    groupBy,
    primarySort,
    secondarySort,
    query,
    sprintFilter,
  };

  const applyViewSession = (session: ItemViewSession | null) => {
    const filters = normalizeItemViewFilters(session?.filters, activeProject?.id);
    setVisibleItemColumns(selectedItemColumns(session?.columns?.length ? session.columns : defaultItemColumns));
    setItemColumnPixels({ ...defaultItemColumnPixels, ...(session?.widths || {}) });
    if (shouldApplySessionMode({ forceMode, notionSurface })) {
      setLocalMode(filters.mode);
    } else if (forceMode) {
      setLocalMode(forceMode);
    } else if (notionSurface && notionMode) {
      setLocalMode(notionMode);
    }
    setProjectFilter(savedView ? "all" : activeProject?.id || filters.projectFilter || "all");
    setStatusFilter(savedView ? "all" : filters.statusFilter);
    setPriorityFilter(savedView ? "all" : filters.priorityFilter);
    setTypeFilter(savedView ? "all" : filters.typeFilter);
    setOwnerFilter(savedView ? "all" : filters.ownerFilter);
    setDateFilter(savedView ? "all" : filters.dateFilter);
    setTagFilter(savedView ? "all" : filters.tagFilter);
    setWorkCategoryFilter(savedView ? "all" : filters.workCategoryFilter);
    setProductPhaseFilter(savedView ? "all" : filters.productPhaseFilter);
    setGroupBy(savedView ? itemGroupForView(savedView.groupBy) as GroupBy : filters.groupBy);
    setPrimarySort(savedView ? "rank" : filters.primarySort);
    setSecondarySort(filters.secondarySort);
    setSprintFilter(savedView ? "all" : filters.sprintFilter || "all");
    setKanbanColumnPixels(session?.kanbanWidths || {});
    setKanbanSwimlane(session?.kanbanSwimlane || "none");
    setKanbanWipLimits(session?.kanbanWipLimits || {});
    setKanbanColumnLabels(session?.kanbanColumnLabels || {});
    setKanbanAutomations(session?.kanbanAutomations || []);
  };

  const persistRemoteMemory = (views: ItemSavedView[], sessions: Record<string, ItemViewSession>) => {
    if (!viewerId || !workspaceId) return;
    if (remotePushTimer.current) window.clearTimeout(remotePushTimer.current);
    remotePushTimer.current = window.setTimeout(() => {
      pushRemoteItemViewMemory(viewerId, workspaceId, { views, sessions }).catch(() => undefined);
    }, 500);
  };

  const updateItemColumnWidth = (column: ItemColumnKey, value: number) => {
    setItemColumnPixels((current) => ({ ...current, [column]: clampColumnWidth(value) }));
  };

  const resetItemColumnWidths = () => {
    setItemColumnPixels(defaultItemColumnPixels);
  };

  const updateKanbanColumnWidth = (columnKey: string, value: number) => {
    setKanbanColumnPixels((current) => ({ ...current, [columnKey]: clampKanbanColumnWidth(value) }));
  };

  const toggleItemColumn = (column: ItemColumnKey) => {
    if (column === "title") return;
    setVisibleItemColumns((current) => (
      current.includes(column)
        ? current.filter((candidate) => candidate !== column)
        : defaultItemColumns.filter((candidate) =>
            [...current, column].includes(candidate),
          )
    ));
  };
  const saveItemView = () => {
    const name = itemViewName.trim();
    if (!name) {
      setViewSaveError("Name this view first");
      setViewSaveNotice("");
      return false;
    }
    if (!viewerId) {
      setViewSaveError("Sign in to save views for your user");
      setViewSaveNotice("");
      return false;
    }
    const nextView: ItemSavedView = {
      name,
      columns: visibleItemColumns,
      widths: itemColumnPixels,
      kanbanWidths: kanbanColumnPixels,
      kanbanSwimlane,
      kanbanWipLimits,
      kanbanColumnLabels,
      kanbanAutomations,
      filters: currentItemViewFilters,
    };
    const next = upsertNamedItemView(savedItemViews, nextView);
    setSavedItemViews(next);
    writeNamedItemViews(viewerId, next);
    persistRemoteMemory(next, writeLastItemSession(viewerId, surface, {
      columns: visibleItemColumns,
      widths: itemColumnPixels,
      kanbanWidths: kanbanColumnPixels,
      kanbanSwimlane,
      kanbanWipLimits,
      kanbanColumnLabels,
      kanbanAutomations,
      filters: currentItemViewFilters,
    }));
    setItemViewName("");
    setViewSaveError("");
    setViewSaveNotice(`Saved “${name}”`);
    return true;
  };
  const applyItemView = (name: string) => {
    const saved = savedItemViews.find((candidate) => candidate.name === name);
    if (!saved) return;
    userChoseMode.current = true;
    applyViewSession({
      columns: saved.columns,
      widths: saved.widths,
      kanbanWidths: saved.kanbanWidths,
      kanbanSwimlane: saved.kanbanSwimlane,
      kanbanWipLimits: saved.kanbanWipLimits,
      kanbanColumnLabels: saved.kanbanColumnLabels,
      kanbanAutomations: saved.kanbanAutomations,
      filters: normalizeItemViewFilters(saved.filters, activeProject?.id),
    });
    setViewsOpen(false);
  };
  const deleteItemView = (name: string) => {
    const next = savedItemViews.filter((candidate) => candidate.name !== name);
    setSavedItemViews(next);
    if (viewerId) {
      writeNamedItemViews(viewerId, next);
      persistRemoteMemory(next, readLastItemSessions(viewerId));
    }
  };

  const openItemProjectId = useRef(String(activeProject?.id || ""));
  useEffect(() => {
    const next = String(activeProject?.id || "");
    const previous = openItemProjectId.current;
    openItemProjectId.current = next;
    setNewProjectId(next);
    if (shouldCloseItemOnProjectChange(previous, next)) onSelectItem(null);
  }, [activeProject?.id, onSelectItem]);

  useEffect(() => {
    skipPersist.current = true;
    viewHydrated.current = false;
    userChoseMode.current = false;
    if (!viewerId) return;
    const localViews = readNamedItemViews(viewerId);
    setSavedItemViews(localViews);
    applyViewSession(readLastItemSession(viewerId, surface));
    viewHydrated.current = true;
    let cancelled = false;
    if (!workspaceId) return;
    pullRemoteItemViewMemory(viewerId, workspaceId)
      .then((remote) => {
        if (cancelled || !remote) return;
        const mergedViews = [...localViews];
        for (const view of remote.views) {
          if (!mergedViews.some((candidate) => candidate.name === view.name)) mergedViews.push(view);
        }
        if (mergedViews.length !== localViews.length) {
          setSavedItemViews(mergedViews);
          writeNamedItemViews(viewerId, mergedViews);
        }
        if (!readLastItemSession(viewerId, surface) && remote.sessions[surface] && !userChoseMode.current) {
          skipPersist.current = true;
          applyViewSession(remote.sessions[surface]);
          writeLastItemSession(viewerId, surface, remote.sessions[surface]);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [viewerId, workspaceId, surface]);

  useEffect(() => {
    if (!viewerId || !viewHydrated.current) return;
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    const session: ItemViewSession = {
      columns: visibleItemColumns,
      widths: itemColumnPixels,
      kanbanWidths: kanbanColumnPixels,
      kanbanSwimlane,
      kanbanWipLimits,
      kanbanColumnLabels,
      kanbanAutomations,
      filters: {
        ...currentItemViewFilters,
        query: "",
      },
    };
    persistRemoteMemory(savedItemViews, writeLastItemSession(viewerId, surface, session));
  }, [
    viewerId,
    surface,
    visibleItemColumns,
    itemColumnPixels,
    kanbanColumnPixels,
    kanbanSwimlane,
    kanbanWipLimits,
    kanbanColumnLabels,
    kanbanAutomations,
    mode,
    projectFilter,
    statusFilter,
    priorityFilter,
    typeFilter,
    ownerFilter,
    dateFilter,
    tagFilter,
    workCategoryFilter,
    productPhaseFilter,
    groupBy,
    primarySort,
    secondarySort,
    sprintFilter,
    savedItemViews,
  ]);

  useEffect(() => () => {
    if (remotePushTimer.current) window.clearTimeout(remotePushTimer.current);
  }, []);

  useEffect(() => {
    setInlineAddOpen({});
  }, [groupBy, primarySort, secondarySort, projectFilter, statusFilter, priorityFilter, typeFilter, ownerFilter, dateFilter, tagFilter, workCategoryFilter, productPhaseFilter, query]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("certo-items-focus-list", String(chromeCollapsed));
  }, [chromeCollapsed]);

  const timelineMode = mode === "gantt" || mode === "epics";
  useEffect(() => {
    onTimelineModeChange?.(timelineMode);
  }, [timelineMode, onTimelineModeChange]);

  useEffect(() => {
    onGanttFocusChange?.(ganttFocus && timelineMode);
    if (!timelineMode && ganttFocus) setGanttFocus(false);
  }, [ganttFocus, timelineMode, onGanttFocusChange]);

  useEffect(() => {
    if (!timelineMode || !compact) return;
    setChromeCollapsed(true);
  }, [timelineMode, compact]);

  useEffect(() => {
    if (!timelineMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "f" || event.key === "F") {
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
          return;
        }
        event.preventDefault();
        setGanttFocus((current) => !current);
      }
      if (event.key === "Escape" && ganttFocus) setGanttFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [timelineMode, ganttFocus]);

  useEffect(() => {
    if (forceMode && localMode !== forceMode) setLocalMode(forceMode);
    else if (!forceMode && !notionSurface && mobileCore && localMode !== "list") setLocalMode("list");
  }, [forceMode, mobileCore, localMode, notionSurface]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "j" && event.key !== "k" && event.key !== "Enter") return;
      const rows = [...document.querySelectorAll<HTMLElement>("[data-item-id]")];
      if (!rows.length) return;
      const current = rows.findIndex((row) => row.classList.contains("is-kbd-current"));
      if (event.key === "Enter") {
        if (current < 0) return;
        event.preventDefault();
        rows[current].querySelector<HTMLButtonElement>("[data-testid='item-type-flag']")?.click();
        return;
      }
      event.preventDefault();
      const next = event.key === "j"
        ? Math.min(rows.length - 1, current < 0 ? 0 : current + 1)
        : Math.max(0, current < 0 ? 0 : current - 1);
      rows.forEach((row) => row.classList.remove("is-kbd-current"));
      rows[next]?.classList.add("is-kbd-current");
      rows[next]?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!filterOpen && !sortOpen && !notionFilterOpen && !notionSortOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (!shouldDismissFilterOnEscape(event.key)) return;
      setFilterOpen(false);
      setSortOpen(false);
      onNotionFilterOpenChange?.(false);
      onNotionSortOpenChange?.(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filterOpen, sortOpen, notionFilterOpen, notionSortOpen, onNotionFilterOpenChange, onNotionSortOpenChange]);

  useEffect(() => {
    if (!notionSurface) return undefined;
    if (!notionFilterOpen && !notionSortOpen && !notionSearchOpen) return undefined;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-testid='notion-tools-panel']")) return;
      if (target?.closest(".do-notion-views")) return;
      if (target?.closest("select")) return;
      if (filterPointerKeepsOpen(target?.tagName || "", document.activeElement?.tagName || "")) return;
      onNotionFilterOpenChange?.(false);
      onNotionSortOpenChange?.(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onNotionFilterOpenChange?.(false);
        onNotionSortOpenChange?.(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [
    notionSurface,
    notionFilterOpen,
    notionSortOpen,
    notionSearchOpen,
    onNotionFilterOpenChange,
    onNotionSortOpenChange,
  ]);

  const filterPanelOpen = notionSurface ? notionFilterOpen : filterOpen;
  const sortPanelOpen = notionSurface ? notionSortOpen : sortOpen;
  const effectiveGroupBy: GroupBy = isMyWork && !savedView ? "project" : groupBy;

  const owners = useMemo(
    () => [...new Set([
      ...workspaceMembers
        .filter((member) => String(member.status || "active") !== "removed")
        .map((member) => memberName(member))
        .filter((name) => name && name !== "Needs alias" && !looksLikeEmail(name)),
      ...tasks.map((item) => String(item.owner || item.assignee || "").trim()).filter((name) => name && !looksLikeEmail(name)),
    ])].sort(),
    [tasks, workspaceMembers],
  );
  const deliveryEntityOptions = useMemo(
    () =>
      controlledOptionNames(tags, "delivery_entity", [
        ...projects.map((project) => project.deliveryEntity || project.bpo),
        ...tasks.map((item) => item.deliveryEntity || item.bpo),
      ]),
    [projects, tags, tasks],
  );
  const clientEntityOptions = useMemo(
    () =>
      controlledOptionNames(tags, "client_entity", [
        ...projects.map((project) => project.clientEntity || project.client),
        ...tasks.map((item) => item.clientEntity || item.client),
      ]),
    [projects, tags, tasks],
  );
  const baseProjectId = projectFilter !== "all" && projectFilter !== "no_project" ? projectFilter : activeProject?.id || "";
  const parentPool = hierarchyTasks?.length ? hierarchyTasks : tasks;
  const requestedHistory = useMemo(() => requestedRemovedStatuses(savedView?.filters || []), [savedView?.filters]);
  const boardHierarchy = useMemo(
    () => mode === "kanban" ? indexKanbanHierarchy(parentPool.filter((item) => !isRemovedWorkItem(item)), workspaceId) : null,
    [mode, parentPool, workspaceId],
  );
  const boardCardPrefix = useId();
  const [expandedBoardCards, setExpandedBoardCards] = useState<Set<string>>(() => new Set());
  useEffect(() => setExpandedBoardCards(new Set()), [workspaceId, surface]);
  const treeScope = `${workspaceId || "local"}:${surface}`;
  const sectionOrderScope = workspaceId || "local";
  useEffect(() => {
    if (typeof window === "undefined") return;
    setSectionOrder(readMyWorkSectionOrder(window.localStorage, sectionOrderScope));
  }, [sectionOrderScope]);
  useEffect(() => {
    if (treeScopeSeeded.current === treeScope) return;
    const saved = typeof window === "undefined" ? null : readTreeExpandMemory(window.localStorage, treeScope);
    if (!saved && parentPool.length === 0) return;
    treeMemoryReady.current = false;
    treeScopeSeeded.current = treeScope;
    if (saved) {
      setExpandedTreeNodes(saved.expanded);
      setCollapsedGroups(saved.collapsedGroups);
      return;
    }
    setExpandedTreeNodes(defaultExpandedTreeKeys(parentPool));
    setCollapsedGroups([]);
  }, [parentPool, treeScope]);
  useEffect(() => {
    if (treeScopeSeeded.current !== treeScope) return;
    if (!treeMemoryReady.current) {
      treeMemoryReady.current = true;
      return;
    }
    writeTreeExpandMemory(window.localStorage, treeScope, {
      expanded: expandedTreeNodes,
      collapsedGroups,
    });
  }, [collapsedGroups, expandedTreeNodes, treeScope]);
  const findPoolItem = (id: string) => {
    const key = normalizeItemId(id);
    return parentPool.find((candidate) => normalizeItemId(candidate?.id) === key)
      || (normalizeItemId(createdParent?.id) === key ? createdParent : null);
  };
  const parentOptions = useMemo(() => {
    return allowedParentItems(
      { id: "__new__", workItemType: newType, projectId: newProjectId || baseProjectId },
      createdParent && !parentPool.some((item) => item.id === createdParent.id)
        ? [...parentPool, createdParent]
        : parentPool,
    );
  }, [baseProjectId, createdParent, newProjectId, newType, parentPool]);

  useEffect(() => {
    if (newParentId && !parentOptions.some((item) => item.id === newParentId)) {
      setNewParentId("");
    }
  }, [newParentId, parentOptions]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const pool = hierarchyTasks?.length ? hierarchyTasks : tasks;
    const visible = tasks.filter((item) => {
      if (savedView?.showSubtasks === false && ancestorCandidateIds(item).length > 0) return false;
      const matchesProject = projectFilter === "all" ||
        (projectFilter === "no_project" ? !item.projectId : item.projectId === projectFilter);
      const matchesStatus = matchesStatusFilter(item, statusFilter, showCompleted, requestedHistory);
      const matchesPriority = priorityFilter === "all" || priorityValue(effectivePriority(item, pool)) === priorityFilter;
      const itemKind = workItemKind(item);
      const matchesType = typeFilter === "all" || itemKind === typeFilter;
      const matchesOwner = ownerFilter === "all" || String(effectiveInheritedField(item, pool, "owner") || item.owner || item.assignee || "") === ownerFilter;
      const matchesDate = dateFilter === "all" || dueBucket(item.dueDate || item.targetDate) === dateFilter;
      const matchesItemTag = matchesTag(item, tagFilter, tags);
      const matchesWorkCategory = workCategoryFilter === "all" || String(effectiveInheritedField(item, pool, "workCategory") || itemWorkCategory(item, projects)) === workCategoryFilter;
      const matchesProductPhase = productPhaseFilter === "all" || String(effectiveInheritedField(item, pool, "productPhase") || itemProductPhase(item, projects)) === productPhaseFilter;
      const matchesSprint = itemMatchesSprint(item, sprintFilter);
      const searchable = `${title(item)} ${item.description || ""} ${item.key || ""} ${itemProjectTitle(item, projects)} ${deliveryEntity(item, projects)} ${clientEntity(item, projects)} ${itemWorkCategory(item, projects)} ${itemProductPhase(item, projects)} ${tagLabels(item, tags).join(" ")}`.toLowerCase();
      return matchesProject && matchesStatus && matchesPriority && matchesType && matchesOwner && matchesDate && matchesItemTag && matchesWorkCategory && matchesProductPhase && matchesSprint && (!needle || searchable.includes(needle));
    });
    // applyView already sorted the incoming rows. A second project/priority sort
    // previously erased the user's selected view sort before painting the list.
    return savedView?.sort.length ? visible : sortItems(visible, primarySort, secondarySort, projects, pool);
  }, [dateFilter, hierarchyTasks, ownerFilter, priorityFilter, productPhaseFilter, projectFilter, projects, query, primarySort, secondarySort, requestedHistory, savedView, showCompleted, sprintFilter, statusFilter, tagFilter, tags, tasks, typeFilter, workCategoryFilter]);

  const columnCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of filtered) {
      const key = kanbanColumnForStatus(canonicalStatus(item));
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [filtered]);
  const draggingColumn = draggingId
    ? kanbanColumnForStatus(canonicalStatus(tasks.find((item) => item.id === draggingId)))
    : "";
  const viewerAliases = useMemo(() => {
    const self = workspaceMembers.find((member) => member.userId === viewerId || member.id === viewerId);
    return [self ? memberName(self) : "", user?.displayName, user?.email]
      .map((value) => String(value || "").trim())
      .filter(Boolean);
  }, [user?.displayName, user?.email, viewerId, workspaceMembers]);
  const mentionAlertItem = useMemo(
    () => filtered.find((item) => itemMentionsViewer(item, viewerAliases)) || null,
    [filtered, viewerAliases],
  );

  useEffect(() => {
    if (!openAttr && !createAttr) return undefined;
    const onDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".do-item-attr, .do-quick-attr-menu, .cw-multi-assignee-menu")) return;
      setOpenAttr(null);
      setAttrAnchor(null);
      setCreateAttr(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenAttr(null);
        setAttrAnchor(null);
        setCreateAttr(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [openAttr, createAttr]);

  const bounceCard = (id: string) => {
    setBouncingId(id);
    if (bounceTimer.current) window.clearTimeout(bounceTimer.current);
    bounceTimer.current = window.setTimeout(() => setBouncingId(null), 480);
  };

  const rejectWipMove = (item: any, destColumn: string) => {
    const sourceColumn = kanbanColumnForStatus(canonicalStatus(item));
    if (canAcceptWipDrop(sourceColumn, destColumn, columnCounts[destColumn] || 0, kanbanWipLimits[destColumn])) {
      return false;
    }
    bounceCard(item.id);
    const deliveryColumn = KANBAN_COLUMNS.find((column) => column.key === destColumn);
    setKanbanError(`${kanbanColumnLabels[destColumn] || deliveryColumn?.label || destColumn} is at its WIP limit (${kanbanWipLimits[destColumn]}).`);
    return true;
  };

  const presenceMember = workspaceMembers.find((member) => member.userId === viewerId || member.id === viewerId);
  const presenceDisplayName = presenceMember ? memberName(presenceMember) : "You";
  useEffect(() => {
    if (!workspaceId || !viewerId) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      heartbeatKanbanPresence({ workspaceId, userId: viewerId, surface, displayName: presenceDisplayName }).catch(() => undefined);
    };
    const timer = window.setInterval(beat, KANBAN_PRESENCE_HEARTBEAT_MS);
    let stop: (() => void) | null = null;
    const updateVisibility = () => {
      if (document.visibilityState !== "visible") { stop?.(); stop = null; return; }
      if (!stop) stop = listenKanbanPresence(workspaceId, surface, setBoardViewers);
      beat();
    };
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", updateVisibility);
      stop?.();
    };
  }, [surface, viewerId, workspaceId, presenceDisplayName]);

  const selectedItem = findWorkItemById([tasks, hierarchyTasks], selectedItemId);
  const currentProject = projects.find((project) => project.id === (selectedItem?.projectId || newProjectId || baseProjectId));
  const projectCreateBlocked =
    String(activeProject?.status || "").toLowerCase() === "deleted";
  const validCreateParent = newParentId && parentOptions.some((item) => item.id === newParentId);
  const canCreate = Boolean(newTitle.trim()) && !projectCreateBlocked && (canBeStandalone(newType) || Boolean(validCreateParent));
  const pasteTree = useMemo(() => parseBulkPasteItems(pasteText), [pasteText]);
  const pasteCounts = useMemo(() => countBulkPasteItems(pasteTree), [pasteTree]);

  useEffect(() => {
    setDetailDescription(
      String(selectedItem?.description || selectedItem?.definitionOfDone || ""),
    );
  }, [selectedItem?.id, selectedItem?.description, selectedItem?.definitionOfDone]);

  useEffect(() => {
    if (!selectedItemId) return undefined;
    const onKey = (event: { key: string }) => {
      if (event.key === "Escape") onSelectItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelectItem, selectedItemId]);

  const addFormWasOpen = useRef(false);
  useEffect(() => {
    if (addItemOpen && !addFormWasOpen.current && !activeProject) {
      setNewProjectId((current: string) => current || baseProjectId || "");
    }
    addFormWasOpen.current = addItemOpen;
  }, [addItemOpen, activeProject, baseProjectId]);

  const createItem = async () => {
    const projectId = activeProject?.id || newProjectId || "";
    if (!newTitle.trim()) return;
    if (projectCreateBlocked || !canCreate) return;
    const project = projects.find((candidate) => candidate.id === projectId);
    const inheritedDeliveryEntity = String(
      newDeliveryEntity || project?.deliveryEntity || project?.bpo || "",
    );
    const inheritedClientEntity = String(
      project?.clientEntity || project?.client || "",
    );
    const parent = newType === "epic" ? null : findPoolItem(newParentId);
    const links = parentLinkPatch(parent);
    const assigneeMembers = newAssigneeIds
      .map((id) => workspaceMembers.find((member) => member.id === id || member.userId === id))
      .filter((member): member is NonNullable<typeof member> => Boolean(member));
    await onAddTask(projectId, newTitle.trim(), "backlog", {
      workItemType: newType,
      itemType: newType,
      taskType: newType,
      ...links,
      deliveryEntity: inheritedDeliveryEntity,
      bpo: inheritedDeliveryEntity,
      clientEntity: inheritedClientEntity,
      client: inheritedClientEntity,
      workCategory: project ? workCategory(project) : "Personal / Errand",
      productPhase: project ? productPhase(project) : "Explore",
      priority: newPriority === "N/A" ? null : newPriority,
      dueDate: newDueDate || null,
      ...(assigneeMembers.length ? assignmentFieldsFromMembers(assigneeMembers as any) : {}),
      order: tasks.filter((item) => projectId ? item.projectId === projectId : !item.projectId).length,
      rank: tasks.filter((item) => projectId ? item.projectId === projectId : !item.projectId).length,
    });
    setNewTitle("");
    setNewParentId("");
    setNewDueDate("");
    setNewAssigneeIds([]);
    setNewPriority("N/A");
    setNewDeliveryEntity("");
  };

  const createInlineChild = async (parent: any) => {
    const childKinds = allowedChildKinds(workItemKind(parent));
    if (!childKinds.length) return;
    const text = String(inlineAddDrafts[parent.id] || "").trim();
    if (!text) return;
    const kind = childKinds[0];
    const projectId = parent.projectId || newProjectId || baseProjectId || "";
    const links = parentLinkPatch(parent);
    const project = projects.find((candidate) => candidate.id === projectId);
    const inheritedDeliveryEntity = String(project?.deliveryEntity || project?.bpo || "");
    const inheritedClientEntity = String(project?.clientEntity || project?.client || "");
    await onAddTask(projectId, text, "backlog", {
      workItemType: kind,
      itemType: kind,
      taskType: kind,
      ...links,
      deliveryEntity: inheritedDeliveryEntity,
      bpo: inheritedDeliveryEntity,
      clientEntity: inheritedClientEntity,
      client: inheritedClientEntity,
      workCategory: project ? workCategory(project) : "Personal / Errand",
      productPhase: project ? productPhase(project) : "Explore",
      priority: null,
      order: tasks.filter((item) => (projectId ? item.projectId === projectId : !item.projectId)).length,
      rank: tasks.filter((item) => (projectId ? item.projectId === projectId : !item.projectId)).length,
    });
    setInlineAddDrafts((current) => ({ ...current, [parent.id]: "" }));
    window.setTimeout(() => inlineAddRefs.current[parent.id]?.focus(), 0);
  };

  const changeItemType = (item: any, kind: WorkItemKind) => {
    const allowed = allowedParentKinds(kind);
    const currentParent = findPoolItem(parentId(item));
    const parentOk = Boolean(currentParent && allowed.includes(workItemKind(currentParent)));
    if (!parentOk && !canBeStandalone(kind)) {
      setKanbanError(`A ${workItemLabel(kind)} needs a ${joinWorkItemTypeLabels(allowed)} parent. Choose the parent before changing its type.`);
      return;
    }
    onUpdateTask(item.id, {
      workItemType: kind,
      itemType: kind,
      taskType: kind,
      ...parentLinkPatch(parentOk ? currentParent : null),
    });
  };

  const createKanbanItem = async (columnKey: string) => {
    const projectId = newProjectId || baseProjectId;
    const text = kanbanDraftTitle.trim();
    if (!text) {
      setKanbanDraftColumn(null);
      return;
    }
    // The one-line board composer has no parent picker; create a standalone PBI.
    const kind: WorkItemKind = canBeStandalone(newType) ? newType : "pbi";
    const project = projects.find((candidate) => candidate.id === projectId);
    const inheritedDeliveryEntity = String(project?.deliveryEntity || project?.bpo || "");
    const inheritedClientEntity = String(project?.clientEntity || project?.client || "");
    await onAddTask(projectId, text, laneForKanbanColumn(columnKey), {
      workItemType: kind,
      itemType: kind,
      taskType: kind,
      parentId: null,
      deliveryEntity: inheritedDeliveryEntity,
      bpo: inheritedDeliveryEntity,
      clientEntity: inheritedClientEntity,
      client: inheritedClientEntity,
      workCategory: project ? workCategory(project) : "Personal / Errand",
      productPhase: project ? productPhase(project) : "Explore",
      priority: null,
      order: tasks.filter((item) => (projectId ? item.projectId === projectId : !item.projectId)).length,
      rank: tasks.filter((item) => (projectId ? item.projectId === projectId : !item.projectId)).length,
    });
    setKanbanDraftTitle("");
    setKanbanDraftColumn(null);
  };

  const createBulkNodes = async (
    nodes: BulkPasteNode[],
    projectId: string,
    parentId: string,
    parentKind: WorkItemKind | null,
    startOrder: number,
  ) => {
    let order = startOrder;
    for (const node of nodes) {
      const kind = parentId ? "subtask" : "pbi";
      const createdId = await onAddTask(projectId, node.title, "backlog", {
        workItemType: kind,
        itemType: kind,
        taskType: kind,
        parentId: parentId || null,
        epicId: parentKind === "epic" ? parentId : null,
        featureId: parentKind === "feature" ? parentId : null,
        source: "bulk_paste",
        priority: null,
        order,
        rank: order,
      });
      order += 1;
      if (node.children.length && createdId) {
        order = await createBulkNodes(node.children, projectId, createdId, kind, order);
      }
    }
    return order;
  };

  const createBulkItems = async () => {
    const nodes = parseBulkPasteItems(pasteText);
    if (!nodes.length || pasteSaving) return;
    if (nodes.some((node) => node.children.some((child) => child.children.length > 0))) {
      setPasteError("Subtasks must sit directly under a PBI. Remove the extra indentation before pasting.");
      return;
    }
    const projectId = newProjectId || baseProjectId;
    setPasteSaving(true);
    setPasteError("");
    try {
      const startOrder = tasks.filter((item) => projectId ? item.projectId === projectId : !item.projectId).length;
      await createBulkNodes(nodes, projectId, "", null, startOrder);
      setPasteText("");
      setPasteOpen(false);
    } catch (reason) {
      setPasteError(reason instanceof Error ? reason.message : "Could not paste those items.");
    } finally {
      setPasteSaving(false);
    }
  };

  const reorderItem = async (
    draggedId: string | null,
    targetId: string,
    peers: any[],
    compare: (left: any, right: any) => number = compareHierarchySiblings,
  ) => {
    if (!draggedId || draggedId === targetId) return;
    const ordered = [...peers].sort(compare);
    const from = ordered.findIndex((candidate) => candidate.id === draggedId);
    const to = ordered.findIndex((candidate) => candidate.id === targetId);
    if (from === -1 || to === -1) return;
    const ids = placeItemBefore(ordered.map((candidate) => String(candidate.id)), draggedId, targetId);
    await Promise.all(
      ids.map((id, index) => {
        const candidate = ordered.find((item) => String(item.id) === id);
        if (!candidate) return Promise.resolve();
        const hasSavedOrder = candidate.order != null || candidate.rank != null || candidate.position != null;
        if (hasSavedOrder && itemOrder(candidate) === index) return Promise.resolve();
        return onUpdateTask(candidate.id, { order: index, rank: index });
      }),
    );
  };

  const moveItemBeforeSibling = async (draggedId: string, target: any, peers: any[]) => {
    const dragged = findPoolItem(draggedId);
    if (!dragged) throw new Error("That item is no longer available. Refresh My Work and try again.");
    if (wouldCreateHierarchyCycle(dragged, target, parentPool)) {
      throw new Error("A parent cannot be moved beneath one of its children.");
    }
    const nextParent = findPoolItem(parentId(target));
    if (nextParent && wouldCreateHierarchyCycle(dragged, nextParent, parentPool)) {
      throw new Error("A parent cannot be moved beneath one of its children.");
    }
    if (nextParent && !allowedParentKinds(workItemKind(dragged)).includes(workItemKind(nextParent))) {
      throw new Error(`A ${workItemLabel(workItemKind(dragged))} cannot be placed under this parent. Drop it on the project heading instead.`);
    }
    if (!nextParent && !canBeStandalone(workItemKind(dragged))) {
      throw new Error(`A ${workItemLabel(workItemKind(dragged))} needs a parent and cannot become a standalone item.`);
    }
    const ordered = [...peers].sort(compareVisibleSiblings);
    const ids = placeItemBefore(ordered.map((item) => String(item.id)), draggedId, String(target.id));
    await Promise.all(ids.map((id, index) => {
      if (id === draggedId) return onUpdateTask(id, { ...parentLinkPatch(nextParent), order: index, rank: index });
      const candidate = ordered.find((item) => String(item.id) === id);
      if (candidate && itemOrder(candidate, index) === index && candidate.order != null) return Promise.resolve();
      return onUpdateTask(id, { order: index, rank: index });
    }));
  };

  const clearItemDrag = () => {
    dragRef.current = null;
    setDraggedItemId(null);
    setDragOverItemId(null);
    setDragOverSectionId(null);
  };

  const endItemDrag = () => {
    window.setTimeout(clearItemDrag, 0);
  };

  const dragFromEvent = (event: { dataTransfer: DataTransfer | null }) => {
    const raw = event.dataTransfer?.getData("text/plain") || "";
    if (raw.startsWith("item:")) return { kind: "item" as const, id: raw.slice(5) };
    if (raw.startsWith("section:")) return { kind: "section" as const, id: raw.slice(8) };
    return dragRef.current;
  };

  const relocateItemToProject = async (
    draggedId: string,
    projectId: string | null,
    roots: any[],
    beforeId: string | null,
  ) => {
    const movingItem = findPoolItem(draggedId);
    if (movingItem && !canBeStandalone(workItemKind(movingItem))) {
      throw new Error(`A ${workItemLabel(workItemKind(movingItem))} needs a parent. Move its parent project instead.`);
    }
    const moving = subtreeIds(draggedId, (id) => hierarchyChildren(parentPool, id).map((child) => String(child.id)));
    const movingSet = new Set(moving);
    const rootIds = roots.map((item) => String(item.id)).filter((id) => !movingSet.has(id));
    const placed = placeItemBefore(rootIds, draggedId, beforeId && rootIds.includes(beforeId) ? beforeId : null);
    const projectPatch = { projectId: projectId || null };
    await Promise.all([
      ...moving.map((id) => {
        const order = placed.indexOf(id);
        const patch: Record<string, unknown> = { ...projectPatch };
        if (id === draggedId) {
          Object.assign(patch, parentLinkPatch(null));
          if (order >= 0) {
            patch.order = order;
            patch.rank = order;
          }
        }
        return onUpdateTask(id, patch);
      }),
      ...placed.filter((id) => id !== draggedId).map((id) => {
        const order = placed.indexOf(id);
        const current = roots.find((item) => item.id === id);
        if (current && itemOrder(current, order) === order) return Promise.resolve();
        return onUpdateTask(id, { order, rank: order });
      }),
    ]);
  };

  const saveSectionOrder = (ids: string[]) => {
    setSectionOrder(ids);
    if (typeof window === "undefined") return;
    writeMyWorkSectionOrder(window.localStorage, sectionOrderScope, ids);
  };

  const commitTaskPatch = (
    item: { id: string; startDate?: unknown; dueDate?: unknown; targetDate?: unknown },
    patch: Record<string, unknown>,
  ) => {
    const start = "startDate" in patch ? patch.startDate : item?.startDate;
    const end = "dueDate" in patch ? patch.dueDate : item?.dueDate || item?.targetDate;
    const error = dateRangeError(start, end);
    if (error) {
      setKanbanError(error);
      return;
    }
    setKanbanError("");
    void onUpdateTask(item.id, patch);
  };

  const runBulkAction = async (
    label: string,
    operation: (id: string) => Promise<void> | void,
  ) => {
    if (bulkProgress || selectedBulkIds.length === 0) return false;
    const ids = [...selectedBulkIds];
    const failed: string[] = [];
    let cursor = 0;
    let completed = 0;
    setBulkFeedback("");
    setBulkShareNotice("");
    setKanbanError("");
    setBulkProgress({ label, completed: 0, total: ids.length });

    const worker = async () => {
      while (cursor < ids.length) {
        const id = ids[cursor++];
        try {
          await operation(id);
        } catch {
          failed.push(id);
        } finally {
          completed += 1;
          setBulkProgress({ label, completed, total: ids.length });
        }
      }
    };

    // Firestore updates can also add project access and send assignment notices.
    // A small concurrency limit prevents large selections from creating quota spikes.
    await Promise.all(Array.from({ length: Math.min(4, ids.length) }, () => worker()));
    setBulkProgress(null);
    if (failed.length) {
      setSelectedBulkIds(failed);
      const succeeded = ids.length - failed.length;
      setBulkFeedback(`${succeeded} updated · ${failed.length} need retry`);
      setKanbanError(`${failed.length} item${failed.length === 1 ? "" : "s"} could not be updated. Only those items remain selected.`);
      return false;
    }
    setSelectedBulkIds([]);
    setBulkFeedback(`${ids.length} item${ids.length === 1 ? "" : "s"} updated`);
    return true;
  };

  const updateBulk = async (patch: Record<string, unknown>, label = "Updating") => {
    if ("dueDate" in patch || "startDate" in patch) {
      const invalid = tasks.some((item) => {
        if (!selectedBulkIds.includes(item.id)) return false;
        const start = "startDate" in patch ? patch.startDate : item.startDate;
        const end = "dueDate" in patch ? patch.dueDate : item.dueDate || item.targetDate;
        return Boolean(dateRangeError(start, end));
      });
      if (invalid) {
        setKanbanError("End date must be on or after the start date.");
        return;
      }
    }
    if (isMovingToDone({ status: "backlog" }, patch)) {
      const pool = getTasksSnapshot();
      const source = pool.length ? pool : tasks;
      const blocked = selectedBulkIds
        .map((id) => source.find((item) => String(item?.id || "") === id))
        .filter((item) => item && isMovingToDone(item, patch) && unfinishedDescendants(item, source).length > 0);
      if (blocked.length) {
        blockDoneWithOpenChildren(blocked[0], source);
        const allowed = selectedBulkIds.filter((id) => !blocked.some((item) => String(item?.id || "") === id));
        if (!allowed.length) return;
        await runBulkAction(label, (id) => (allowed.includes(id) ? onUpdateTask(id, patch) : undefined));
        setBulkFeedback(`${allowed.length} updated · ${blocked.length} still have open items inside`);
        setKanbanError("");
        return;
      }
    }
    await runBulkAction(label, (id) => onUpdateTask(id, patch));
  };

  const shareBulkItems = async () => {
    const member = directoryMembers.find((candidate) => candidate.id === bulkShareId);
    if (!member) return;
    const count = selectedBulkIds.length;
    const shared = await runBulkAction(`Sharing with ${memberName(member)}`, (id) => {
      const item = tasks.find((task) => task.id === id);
      if (!item) return;
      return onUpdateTask(id, withCollaboratorAccess(item, collaborationShareGrant(member)));
    });
    if (shared) {
      setBulkShareNotice(`${count} item${count === 1 ? "" : "s"} shared with ${memberName(member)}.`);
      setBulkShareId("");
    }
  };

  const projectSprints = sprints.filter((sprint) => !activeProject || sprint.projectId === activeProject.id);

  const persistKanbanMove = async (result: DropResult) => {
    if (!result.destination) return;
    const item = tasks.find((candidate) => candidate.id === result.draggableId);
    if (!item) return;
    const previous = {
      status: item.status,
      order: item.order,
      rank: item.rank,
      dueDate: item.dueDate || null,
      assignee: item.assignee || "",
      owner: item.owner || "",
      assignees: item.assignees || [],
      priority: item.priority ?? null,
      projectId: item.projectId || null,
      completedAt: item.completedAt || null,
      statusHistory: item.statusHistory || [],
    };
    const parsed = parseKanbanDroppable(result.destination.droppableId);
    const deliveryColumn = KANBAN_COLUMNS.find((column) => column.key === parsed.columnKey);
    if (deliveryColumn && rejectWipMove(item, parsed.columnKey)) return;
    const patch: Record<string, unknown> = {
      order: result.destination.index,
      rank: result.destination.index,
    };
    if (parsed.columnKey === "calendar") {
      patch.dueDate = parsed.swimlaneKey === "unscheduled" ? null : parsed.swimlaneKey;
    } else {
      if (deliveryColumn) {
        const nextStatus = statusForKanbanColumn(parsed.columnKey, item.status);
        patch.status = nextStatus;
        patch.statusHistory = appendStatusHistory(item, nextStatus, parsed.columnKey);
        if (nextStatus === "done" || nextStatus === "cancelled") {
          patch.completedAt = item.completedAt || new Date().toISOString();
        } else if (canonicalStatus(item) === "done") {
          patch.completedAt = null;
        }
        Object.assign(
          patch,
          applyKanbanAutomations(item, parsed.columnKey, kanbanAutomations, workspaceMembers),
        );
      }
      Object.assign(
        patch,
        swimlaneMovePatch(kanbanSwimlane, parsed.swimlaneKey, projects, workspaceMembers),
      );
    }
    const destKey = deliveryColumn?.key || "";
    const orders = destKey
      ? columnOrderAfterDrop(
          tasks.filter(
            (candidate) =>
              candidate.id !== item.id &&
              kanbanColumnForStatus(canonicalStatus(candidate)) === destKey,
          ),
          item.id,
          result.destination.index,
        )
      : [];
    const moved = orders.find((row) => row.id === item.id);
    if (moved) {
      patch.order = moved.order;
      patch.rank = moved.rank;
    }
    if (isMovingToDone(item, patch)) {
      const pool = getTasksSnapshot();
      const source = pool.length ? pool : tasks;
      if (blockDoneWithOpenChildren(item, source)) return;
    }
    try {
      await onUpdateTask(item.id, patch);
      await Promise.all(
        orders
          .filter((row) => row.id !== item.id)
          .map((row) => onUpdateTask(row.id, { order: row.order, rank: row.rank })),
      );
      setKanbanError("");
    } catch (reason) {
      await onUpdateTask(item.id, previous);
      setKanbanError(reason instanceof Error ? reason.message : "The card could not be moved.");
    }
  };

  const toggleBulk = (id: string) => {
    setSelectedBulkIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const visibleBulkIds = filtered.map((item) => item.id);
  const allVisibleSelected = visibleBulkIds.length > 0 && visibleBulkIds.every((id) => selectedBulkIds.includes(id));
  const someVisibleSelected = visibleBulkIds.some((id) => selectedBulkIds.includes(id));
  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedBulkIds((current) => current.filter((id) => !visibleBulkIds.includes(id)));
      return;
    }
    setSelectedBulkIds((current) => [...new Set([...current, ...visibleBulkIds])]);
  };

  const renderBulkSelect = (item: any) => (
    <button
      aria-label={`Select ${title(item)} for bulk editing`}
      className={`do-items-select ${selectedBulkIds.includes(item.id) ? "is-selected" : ""}`}
      data-testid="item-bulk-select"
      onClick={() => toggleBulk(item.id)}
      title="Select for bulk editing"
      type="button"
    >
      {selectedBulkIds.includes(item.id) ? <Check size={11} /> : <Square size={11} />}
    </button>
  );

  const selectAllClass = `do-items-select do-items-select-all ${allVisibleSelected ? "is-selected" : ""} ${someVisibleSelected && !allVisibleSelected ? "is-partial" : ""}`;
  const selectAllIcon = allVisibleSelected ? <Check size={11} /> : someVisibleSelected ? <Minus size={11} /> : <Square size={11} />;
  const renderSelectAll = (testId = "items-select-all") => (
    <button
      aria-checked={allVisibleSelected}
      aria-label={allVisibleSelected ? "Deselect all visible items" : "Select all visible items"}
      className={selectAllClass}
      data-testid={testId}
      disabled={visibleBulkIds.length === 0}
      onClick={toggleSelectAllVisible}
      role="checkbox"
      title={allVisibleSelected ? "Deselect all" : "Select all visible items"}
      type="button"
    >
      {selectAllIcon}
    </button>
  );

  const completionInFlight = useRef(new Set<string>());
  const [pendingCompletions, setPendingCompletions] = useState<string[]>([]);
  useEffect(() => {
    if (!pendingCompletions.length) return;
    const timer = window.setTimeout(() => setKanbanError("Status change is still waiting for server confirmation. Do not repeat the action; check Firestore usage if the quota warning is shown."), 10000);
    return () => window.clearTimeout(timer);
  }, [pendingCompletions]);

  const toggleDone = async (item: any) => {
    if (completionInFlight.current.has(item.id)) return;
    if (canonicalStatus(item) !== "done") {
      const pool = getTasksSnapshot();
      const source = pool.length ? pool : (hierarchyTasks || tasks);
      if (blockDoneWithOpenChildren(item, source)) return;
    }
    completionInFlight.current.add(item.id);
    setPendingCompletions([...completionInFlight.current]);
    setKanbanError("");
    let statusSaved = false;
    try {
      const isDone = canonicalStatus(item) === "done";
      const nextStatus = isDone ? "backlog" : "done";
      if (!isDone) {
        setCompletionAnimationIds((current) => current.includes(item.id) ? current : [...current, item.id]);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 260));
        const pool = getTasksSnapshot();
        const source = pool.length ? pool : (hierarchyTasks || tasks);
        if (blockDoneWithOpenChildren(item, source)) return;
      }
      await onUpdateTask(item.id, {
        status: nextStatus,
        completedAt: isDone ? null : new Date().toISOString(),
        statusHistory: appendStatusHistory(item, nextStatus, isDone ? "backlog" : "done"),
      });
      statusSaved = true;
      setKanbanError("");
      if (isDone) return;
      const recurrenceType = (item.recurrenceType || item.recurrence || "none") as RecurrenceType;
      if (!recurrenceType || recurrenceType === "none") return;
      const due = dateInputValue(item.dueDate || item.targetDate) || new Date().toISOString().slice(0, 10);
      const nextDue = getNextOccurrence(
        item.recurrenceAnchorDate || due,
        item.occurrenceDate || due,
        new Date(),
        {
          type: recurrenceType,
          interval: item.recurrenceInterval || 1,
          unit: item.recurrenceUnit || "days",
        },
      );
      if (!nextDue) return;
      await onAddTask(item.projectId || "", title(item), "backlog", {
        workItemType: workItemKind(item),
        itemType: item.itemType,
        parentId: item.parentId || null,
        recurrenceType,
        recurrenceInterval: item.recurrenceInterval || 1,
        recurrenceUnit: item.recurrenceUnit || "days",
        recurrenceAnchorDate: item.recurrenceAnchorDate || due,
        recurrenceStatus: "active",
        isRoutineTask: true,
        recurringSeriesId: item.recurringSeriesId || item.id,
        dueDate: nextDue,
        occurrenceDate: nextDue,
        priority: item.priority ?? null,
        assigneeIds: item.assigneeIds || [],
        assignees: item.assignees || [],
        owner: item.owner || item.assignee || "",
      });
    } catch (error) {
      setKanbanError(`${statusSaved ? "Status saved, but the next recurring item could not be created" : "Status was not saved"}: ${error instanceof Error ? error.message : "Please try again"}`);
    } finally {
      setCompletionAnimationIds((current) => current.filter((id) => id !== item.id));
      completionInFlight.current.delete(item.id);
      setPendingCompletions([...completionInFlight.current]);
    }
  };

  const [pendingRemoval, setPendingRemoval] = useState<any | null>(null);

  const childItemsOf = (item: any) => {
    const id = String(item?.id || "");
    if (!id) return [];
    return tasks.filter((candidate) => String(candidate?.parentId || candidate?.featureId || candidate?.epicId || "") === id);
  };

  const softDeleteItems = (items: any[]) => {
    const unique = items.filter((item, index, list) => item?.id && list.findIndex((candidate) => candidate.id === item.id) === index);
    for (const item of unique) {
      if (selectedItemId === item.id) onSelectItem(null);
    }
    setSelectedBulkIds((current) => current.filter((id) => !unique.some((item) => item.id === id)));
    void Promise.all(unique.map(async (item) => {
      const previous = item.status;
      await onUpdateTask(item.id, softDeletePatch(previous));
      // The writer skips history for a delete. This is the one undo step, and it restores the status the row had.
      pushEdit({
        label: describeItemEdit({ title: title(item) }, { status: "deleted" }),
        undo: () => onUpdateTask(item.id, restoreItemPatch(previous)),
        redo: () => onUpdateTask(item.id, softDeletePatch(previous)),
      });
    }));
  };

  const requestDelete = (item: any) => {
    if (!consumeDeleteGesture()) return;
    const children = childItemsOf(item).filter((child) => !isRemovedWorkItem(child));
    if (children.length) {
      setPendingRemoval(item);
      return;
    }
    softDeleteItems([item]);
  };

  const archiveItem = (item: any) => {
    requestDelete(item);
  };

  const duplicateItem = async (item: {
    projectId?: string;
    itemType?: string;
    workItemType?: string;
    description?: string;
    priority?: string | number | null;
    parentId?: string | null;
    title?: string;
    name?: string;
  }) => {
    const createdId = await onAddTask(String(item.projectId || ""), `Copy of ${title(item)}`, "backlog", {
      workItemType: workItemKind(item),
      itemType: item.itemType,
      description: item.description || "",
      priority: item.priority ?? null,
      parentId: item.parentId || null,
    });
    if (createdId) onSelectItem(String(createdId));
  };

  const renderDeleteButton = (item: any) => (
    <button
      aria-label={`Delete ${title(item)}`}
      className="do-items-delete"
      data-testid="item-delete"
      onClick={(event) => {
        event.stopPropagation();
        requestDelete(item);
      }}
      onPointerDown={(event) => event.stopPropagation()}
      title={`Delete ${title(item)}`}
      type="button"
    >
      <Trash size={14} />
    </button>
  );

  const renderTitleCell = (
    item: any,
    kind: WorkItemKind,
    childCount: number,
    tree?: { depth: number; childCount: number; collapsed: boolean; onToggle: () => void; showToggle?: boolean; onEnterAddChild?: () => void },
  ) => (
    itemColumnSet.has("title") ? (
      <div
        className={`do-items-title${tree?.depth ? " is-nested" : ""}`}
        style={tree ? { "--tree-indent": `${tree.depth * 24}px`, paddingLeft: tree.depth * 24 } as CSSProperties : undefined}
      >
        {tree?.showToggle !== false && tree && (tree.childCount > 0 || Boolean(tree.onEnterAddChild)) ? (
          <button
            aria-expanded={!tree.collapsed}
            aria-label={`${tree.collapsed ? "Expand" : "Collapse"} ${title(item)}`}
            className={`do-items-section-toggle${tree.collapsed ? " is-collapsed" : ""}`}
            data-testid="item-tree-toggle"
            onClick={(event) => {
              event.stopPropagation();
              tree.onToggle();
            }}
            type="button"
          >
            <ChevronDown size={14} />
          </button>
        ) : tree ? <span className="do-items-tree-spacer" /> : null}
        <button
          aria-label={`${workItemLabel(kind)} ${title(item)}`}
          className={`do-items-type-flag is-icon is-${kind}`}
          data-testid="item-type-flag"
          data-tip={workItemLabel(kind)}
          onClick={() => onSelectItem(item.id)}
          onMouseDown={retainFocusForOpen}
          type="button"
        >
          {(() => {
            const TypeIcon = WORK_ITEM_TYPE_ICONS[kind] || Target;
            return <TypeIcon aria-hidden="true" size={13} />;
          })()}
        </button>
        <ItemTitleField
          label={title(item)}
          onEnter={tree?.onEnterAddChild}
          onOpen={() => onSelectItem(item.id)}
          onRename={(next) => onUpdateTask(item.id, { title: next })}
        />
        {childCount ? <small>{childCount}</small> : null}
      </div>
    ) : null
  );

  const closeQuickAttr = (keepOpen = false) => {
    if (keepOpen) return;
    setOpenAttr(null);
    setAttrAnchor(null);
  };

  const renderQuickAttrChoices = (item: any, column: Exclude<ItemColumnKey, "title">) => {
    const pick = (patch: Record<string, unknown>, keepOpen = false) => {
      onUpdateTask(item.id, patch);
      closeQuickAttr(keepOpen);
    };
    if (column === "project") {
      return (
        <>
          <QuickAttrChoices
            ariaLabel={`Project for ${title(item)}`}
            onPick={(id) => {
              const next = id || null;
              if (String(item.projectId || "") === String(next || "")) {
                closeQuickAttr();
                return;
              }
              const destinationRoots = hierarchyRoots(
                parentPool.filter((candidate) => String(candidate.projectId || "") === String(next || "")),
              );
              void relocateItemToProject(item.id, next, destinationRoots, null).then(() => {
                if (primarySort !== "rank") setPrimarySort("rank");
              });
              closeQuickAttr();
            }}
            options={[
              { id: "", label: "No project" },
              ...projects
                .filter((project) => String(project.status || "").toLowerCase() !== "deleted")
                .map((project) => ({ id: String(project.id), label: projectTitle(project) })),
            ]}
            value={item.projectId || ""}
          />
          {onCreateProject ? (
            <QuickAttrCreate
              onCreate={async (name) => {
                const id = String(await onCreateProject(name) || "").trim();
                if (!id) throw new Error("Could not create the project.");
                await relocateItemToProject(item.id, id, [], null);
                if (primarySort !== "rank") setPrimarySort("rank");
                closeQuickAttr();
              }}
              placeholder="Create project"
            />
          ) : null}
        </>
      );
    }
    if (column === "delivery_entity" || column === "client_entity") {
      const delivery = column === "delivery_entity";
      const group = delivery ? "delivery_entity" : "client_entity";
      const options = (delivery ? deliveryEntityOptions : clientEntityOptions).map((name) => ({ id: name, label: name }));
      const current = delivery ? deliveryEntity(item, projects) : clientEntity(item, projects);
      return (
        <>
          <QuickAttrChoices
            onPick={(id) => pick(delivery
              ? { deliveryEntity: id || "Internal", bpo: id || "Internal" }
              : { clientEntity: id || "Internal", client: id || "Internal" })}
            onRename={onRenameControlledOption
              ? (currentName, next) => {
                  const match = tags.find(
                    (tag) => String((tag as { group?: string }).group || "") === group && String(tag.name || "").trim() === currentName,
                  );
                  void onRenameControlledOption(group, { id: match?.id, name: currentName }, next);
                }
              : undefined}
            options={options}
            value={current}
          />
          <QuickAttrCreate
            onCreate={(name) => {
              void onCreateControlledOption?.(group, name);
              pick(delivery
                ? { deliveryEntity: name, bpo: name }
                : { clientEntity: name, client: name });
            }}
            placeholder={delivery ? "Add delivery entity" : "Add client entity"}
          />
        </>
      );
    }
    if (column === "tags") {
      return (
        <>
          <QuickAttrChoices
            empty="No tags yet"
            multi
            onPick={(id) => pick(toggleTagWithCatalog(item, id, tags), true)}
            options={dedupeTagsByName(tags)
              .filter((tag) => !String((tag as { group?: string }).group || "").startsWith("work_category"))
              .map((tag) => ({ id: tag.id, label: tag.name || tag.id }))}
            value={tagIds(item)}
          />
          <QuickAttrCreate
            onCreate={(name) => {
              Promise.resolve(onCreateControlledOption?.("tag", name)).then((createdId) => {
                const id = String(createdId || name).trim();
                if (id) onUpdateTask(item.id, toggleTagWithCatalog(item, id, tags));
              });
            }}
            placeholder="Create tag"
          />
        </>
      );
    }
    if (column === "work_category") {
      const current = displayWorkCategory(itemWorkCategory(item, projects), tags);
      return (
        <QuickAttrChoices
          onPick={(id) => pick({ workCategory: id })}
          onRename={onRenameWorkCategory
            ? (previous, next) => {
                void onRenameWorkCategory(previous, next);
              }
            : undefined}
          options={listedWorkCategories(tags, tasks, projects).map((category) => ({ id: category, label: category }))}
          value={current}
        />
      );
    }
    if (column === "product_phase") {
      return (
        <QuickAttrChoices
          onPick={(id) => pick({ productPhase: id })}
          options={PRODUCT_PHASES.map((phase) => ({ id: phase, label: phase }))}
          value={itemProductPhase(item, projects)}
        />
      );
    }
    if (column === "status") {
      return (
        <QuickAttrChoices
          onPick={(id) => pick({ status: id })}
          options={WORK_STATUS_KEYS.map((status) => ({ id: status, label: displayStatus(status) }))}
          value={canonicalStatus(item)}
        />
      );
    }
    if (column === "priority") {
      return (
        <QuickAttrChoices
          onPick={(id) => pick({ priority: id === "N/A" ? null : id })}
          options={priorities.map((priority) => ({ id: priority, label: priority }))}
          value={priorityValue(item.priority)}
        />
      );
    }
    if (column === "gtd") {
      return (
        <QuickAttrChoices
          onPick={(id) => pick(gtdActionPatch(id === "none" ? "" : id))}
          options={gtdActionTypes.map((type) => ({ id: type.value || "none", label: type.label }))}
          value={gtdActionValue(item) || "none"}
        />
      );
    }
    if (column === "bucket" || column === "due") {
      return (
        <>
          <QuickAttrChoices
            onPick={(id) => {
              if (id === "clear") pick(dueDateTimingPatch(null));
              else if (id === "today") pick(todayTimingPatch());
              else pick(weekTimingPatch());
            }}
            options={[
              { id: "today", label: tr("Today", "Hoy") },
              { id: "week", label: tr("This week", "Esta semana") },
              { id: "clear", label: tr("No date", "Sin fecha") },
            ]}
            value={timingMarksForItem(item).markedToday ? "today" : timingMarksForItem(item).markedWeek ? "week" : ""}
          />
          <label className="do-quick-attr-date">
            {tr("Due date", "Fecha de entrega")}
            <input
              aria-label={`Due date for ${title(item)}`}
              defaultValue={dateInputValue(item.dueDate || item.targetDate)}
              onChange={(event) => pick(dueDateTimingPatch(event.target.value || null))}
              type="date"
            />
          </label>
        </>
      );
    }
    const sprintOptions = [
      { id: "", label: "No sprint" },
      ...sprints
        .filter((sprint) => !item.projectId || sprint.projectId === item.projectId)
        .map((sprint) => ({ id: sprint.id, label: sprint.name || "Sprint" })),
    ];
    return (
      <>
        <QuickAttrChoices
          ariaLabel={`Sprint for ${title(item)}`}
          onPick={(id) => pick({ sprintId: id || null })}
          options={sprintOptions}
          value={item.sprintId || ""}
        />
        {onCreateSprint && item.projectId ? (
          <QuickAttrCreate
            onCreate={(name) => {
              void onCreateSprint({ name, projectId: item.projectId, status: "planning" });
            }}
            placeholder="Create sprint"
          />
        ) : null}
      </>
    );
  };

  const assignParent = (item: any, nextId: string) => {
    const parent = nextId ? findPoolItem(nextId) : null;
    const allowed = allowedParentKinds(workItemKind(item));
    if (nextId && parent && !allowed.includes(workItemKind(parent))) return;
    if (nextId && !parent) return;
    if (!parent && !canBeStandalone(workItemKind(item))) return;
    onUpdateTask(item.id, parentLinkPatch(parent));
    setOpenAttr(null);
    setParentSearch("");
  };

  const renderParentEditor = (item: any) => {
    const kind = workItemKind(item);
    const allowed = allowedParentKinds(kind);
    if (allowed.length === 0) {
      return <span className="do-parent-hint">{kind === "ticket" ? "Requests are separate from the planning hierarchy." : "Epics sit at the top of the tree."}</span>;
    }
    const candidates = allowedParentItems(item, parentPool);
    const current = parentId(item);
    const currentItem = current ? findPoolItem(current) : null;
    const options = currentItem && !candidates.some((candidate) => candidate.id === currentItem.id)
      ? [currentItem, ...candidates]
      : candidates;
    const needle = parentSearch.trim().toLowerCase();
    const visible = (needle
      ? options.filter((candidate) => `${workItemLabel(workItemKind(candidate))} ${title(candidate)}`.toLowerCase().includes(needle))
      : options
    ).slice(0, 40);
    const labels = joinWorkItemTypeLabels(allowed);
    return (
      <div className="do-parent-picker" data-testid="item-parent-field">
        <input
          aria-label={`Search ${labels} parent`}
          onChange={(event) => setParentSearch(event.target.value)}
          placeholder={`Search ${labels}…`}
          type="text"
          value={parentSearch}
        />
        <div className="do-parent-options" role="listbox" aria-label={`${labels} parents`}>
          {canBeStandalone(kind) ? <button
            className={!current ? "is-active" : ""}
            onClick={() => assignParent(item, "")}
            type="button"
          >
            <span className="do-parent-title">No parent</span>
          </button> : null}
          {visible.map((candidate) => (
            <button
              aria-selected={candidate.id === current}
              className={candidate.id === current ? "is-active" : ""}
              key={candidate.id}
              onClick={() => assignParent(item, candidate.id)}
              role="option"
              type="button"
            >
              <span className="do-parent-kind">{workItemLabel(workItemKind(candidate))}</span>
              <span className="do-parent-title">{title(candidate)}</span>
            </button>
          ))}
        </div>
        {options.length === 0 && (
          <small>{canBeStandalone(allowed[0]) ? `No ${labels} yet. Add one below.` : "Create a Feature under an Epic first."}</small>
        )}
        {options.length > 0 && visible.length === 0 && (
          <small>No matching {labels}. Try another name.</small>
        )}
        {options.length > visible.length && needle === "" && (
          <small>Showing {visible.length} of {options.length}. Type to find the rest.</small>
        )}
        {canBeStandalone(allowed[0]) ? <QuickAttrCreate
          onCreate={(name) => {
            const kind = allowed[0];
            Promise.resolve(onAddTask(String(item.projectId || ""), name, "backlog", {
              workItemType: kind,
              itemType: kind,
              taskType: kind,
              type: kind,
            })).then((createdId) => {
              const id = String(createdId || "").trim();
              if (!id) return;
              onUpdateTask(item.id, parentLinkPatch({ id, workItemType: kind }));
              setOpenAttr(null);
              setAttrAnchor(null);
              setParentSearch("");
            });
          }}
          placeholder={`Create ${workItemLabel(allowed[0])}`}
        /> : null}
      </div>
    );
  };

  const openCreateMenu = (key: CreateQuickAction, event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setActionMenu({ scope: "create", key, x: event.clientX, y: event.clientY, submenu: null });
  };

  const rowMenu = (key: RowQuickAction): { onContextMenu?: (event: ReactMouseEvent<HTMLDivElement>) => void; style?: CSSProperties } => {
    if (!isMyWork) return {};
    return {
      style: { order: Math.max(0, myWorkRowActions.indexOf(key)) },
      onContextMenu: (event) => {
        event.preventDefault();
        event.stopPropagation();
        setActionMenu({ scope: "row", key, x: event.clientX, y: event.clientY, submenu: null });
      },
    };
  };

  const openPinnedAttr = (item: any, column: "project" | "due", event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const key = `${item.id}:${column}`;
    if (openAttr === key) {
      setOpenAttr(null);
      setAttrAnchor(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setAttrAnchor({ top: rect.top, right: rect.right, bottom: rect.bottom });
    setOpenAttr(key);
  };

  const renderPinnedLabels = (item: any) => {
    const projectKey = `${item.id}:project`;
    const dueKey = `${item.id}:due`;
    const projectCaption = itemAttributeCaption(item, "project", projects, tags, sprints, parentPool);
    const dueRaw = item?.dueDate || item?.targetDate;
    const dueCaption = dueDateLabel(dueRaw);
    const dueTone = dueDateTone(dueRaw);
    const projectOpen = openAttr === projectKey;
    const dueOpen = openAttr === dueKey;
    return (
      <>
        <div className={`do-item-attr is-meta ${item?.projectId ? "is-on" : "is-off"} ${projectOpen ? "is-open" : ""}`} {...rowMenu("project")}>
          <button
            aria-expanded={projectOpen}
            aria-label={`Project for ${title(item)}: ${projectCaption}`}
            className={`do-item-meta-label is-project ${item?.projectId ? "" : "is-empty"}`}
            data-testid="item-project-label"
            onClick={(event) => openPinnedAttr(item, "project", event)}
            title={projectCaption}
            type="button"
          >
            {projectCaption}
          </button>
          {projectOpen && attrAnchor && (
            <QuickAttrMenu anchor={attrAnchor} mode="single" title="Project">
              {renderQuickAttrChoices(item, "project")}
            </QuickAttrMenu>
          )}
        </div>
        <div className={`do-item-attr is-meta ${dueTone === "empty" ? "is-off" : "is-on"} ${dueOpen ? "is-open" : ""}`} {...rowMenu("due")}>
          <button
            aria-expanded={dueOpen}
            aria-label={`Due date for ${title(item)}: ${dueCaption}`}
            className={`do-item-meta-label is-due is-${dueTone}`}
            data-testid="item-due-label"
            onClick={(event) => openPinnedAttr(item, "due", event)}
            title={dueCaption}
            type="button"
          >
            {dueCaption}
          </button>
          {dueOpen && attrAnchor && (
            <QuickAttrMenu anchor={attrAnchor} mode="single" title={tr("Due date", "Fecha de entrega")}>
              {renderQuickAttrChoices(item, "due")}
            </QuickAttrMenu>
          )}
        </div>
      </>
    );
  };

  const renderAttributeIcons = (item: any) => {
    const compactProjectFields = !isMyWork && savedView?.isDefault === true &&
      visibleItemColumns.length === defaultItemColumns.length &&
      defaultItemColumns.every((column, index) => visibleItemColumns[index] === column);
    const fieldsExpanded = expandedFieldRow === String(item.id);
    const visibleAttributes = compactProjectFields && !fieldsExpanded
      ? rowAttributeColumns.filter((column) => column === "status" || column === "assignees" || column === "priority")
      : rowAttributeColumns;
    return (
    <div className={`do-item-attrs${compactProjectFields && fieldsExpanded ? " is-expanded" : ""}`} data-testid="item-attr-icons">
      {renderPinnedLabels(item)}
      {compactProjectFields && (
        <button
          aria-expanded={fieldsExpanded}
          aria-label={`${fieldsExpanded ? tr("Hide extra fields for", "Ocultar campos adicionales de") : tr("Edit more fields for", "Editar más campos de")} ${title(item)}`}
          className="do-item-attr-btn do-item-fields-toggle"
          onClick={() => {
            setOpenAttr(null);
            setAttrAnchor(null);
            setExpandedFieldRow(fieldsExpanded ? null : String(item.id));
          }}
          title={fieldsExpanded ? tr("Hide extra fields", "Ocultar campos adicionales") : tr("Edit more fields", "Editar más campos")}
          type="button"
        >
          <MoreHorizontal aria-hidden size={15} />
        </button>
      )}
      {Array.isArray(item?.linkedDocumentIds) && item.linkedDocumentIds.length > 0 ? (
        <div className="do-item-attr is-on" key="notes" title="Linked notes">
          <span
            aria-hidden
            className="do-item-attr-btn"
            data-testid="item-attr-notes"
            style={{ color: "var(--text-muted)", pointerEvents: "none" }}
          >
            <FileText size={12} />
          </span>
        </div>
      ) : null}
      {(() => {
        if (isMyWork && !myWorkRowActions.includes("collab")) return null;
        const comments = Array.isArray(item?.comments) ? item.comments : [];
        const mentioned = itemMentionsViewer(item, viewerAliases);
        if (compactProjectFields && !fieldsExpanded && !comments.length && !mentioned) return null;
        return (
          <div
            className={`do-item-attr is-collab ${comments.length || mentioned ? "is-on" : "is-off"} ${mentioned ? "is-mention" : ""}`}
            key="collab"
            {...rowMenu("collab")}
          >
            <button
              aria-label={
                mentioned
                  ? `You were mentioned in comments on ${title(item)}`
                  : comments.length
                    ? `${comments.length} comment${comments.length === 1 ? "" : "s"} on ${title(item)}`
                    : `Ask a teammate about ${title(item)}`
              }
              className="do-item-attr-btn"
              data-testid="item-attr-collab"
              onClick={(event) => {
                event.stopPropagation();
                onSelectItem(item.id);
              }}
              title={
                mentioned
                  ? "Collab: you were @mentioned — open to reply"
                  : comments.length
                    ? `Collab activity · ${comments.length} comment${comments.length === 1 ? "" : "s"}`
                    : "Ask with @ or open Collab chat"
              }
              type="button"
            >
              <MessageSquare size={13} />
              {comments.length > 0 && (
                <em className="do-item-attr-count">{comments.length > 9 ? "9+" : comments.length}</em>
              )}
            </button>
          </div>
        );
      })()}
      {(() => {
        if (isMyWork && !myWorkRowActions.includes("parent")) return null;
        if (compactProjectFields && !fieldsExpanded) return null;
        const filled = Boolean(parentId(item));
        const parentItem = parentId(item) ? findPoolItem(parentId(item)) : null;
        const caption = parentItem ? title(parentItem) : "No parent";
        const key = `${item.id}:parent`;
        const open = openAttr === key;
        const allowed = allowedParentKinds(workItemKind(item));
        if (allowed.length === 0) return null;
        return (
          <div className={`do-item-attr is-parent ${filled ? "is-on" : "is-off"} ${open ? "is-open" : ""}`} key="parent" {...rowMenu("parent")}>
            <button
              aria-expanded={open}
              aria-label={`Parent for ${title(item)}${filled ? `: ${caption}` : " (not set)"}`}
              className="do-item-attr-btn"
              data-testid="item-attr-parent"
              onClick={(event) => {
                event.stopPropagation();
                if (open) {
                  setOpenAttr(null);
                  setAttrAnchor(null);
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                setAttrAnchor({ top: rect.top, right: rect.right, bottom: rect.bottom });
                setParentSearch("");
                setOpenAttr(key);
              }}
              title={allowed.length === 0 ? "Epics have no parent" : `Parent: ${caption}`}
              type="button"
            >
              <GitBranch size={13} />
            </button>
            {open && attrAnchor && (
              <QuickAttrMenu anchor={attrAnchor} mode="single" title="Parent">
                {renderParentEditor(item)}
              </QuickAttrMenu>
            )}
          </div>
        );
      })()}
      {visibleAttributes.map((column) => {
        const filled = itemAttributePresent(item, column, projects, tags, parentPool);
        const caption = itemAttributeCaption(item, column, projects, tags, sprints, parentPool);
        const Icon = ATTR_ICONS[column];
        const key = `${item.id}:${column}`;
        const open = openAttr === key;
        if (column === "assignees") {
          return (
            <div
              className={`do-item-attr is-assignees ${filled ? "is-on" : "is-off"}`}
              key={column}
              {...rowMenu(column)}
            >
              <MultiAssigneePicker
                compact
                helperText="Choose the one person accountable for finishing this work."
                label="Assignee"
                maxSelections={1}
                members={directoryMembers}
                onInviteEmail={onInviteAssigneeEmail}
                onChange={(assigneeIds, assignees) =>
                  onUpdateTask(item.id, {
                    assigneeIds,
                    assignees,
                    owner: assignees[0] || "",
                    assignee: assignees[0] || "",
                    assigneeId: assigneeIds[0] || "",
                  })
                }
                selectedIds={Array.isArray(item.assigneeIds) ? item.assigneeIds : []}
                selectedNames={
                  Array.isArray(item.assignees) && item.assignees.length
                    ? item.assignees
                    : [item.owner || item.assignee].filter(Boolean)
                }
                triggerTestId={`item-attr-assignees-${item.id}`}
              />
            </div>
          );
        }
        return (
          <div className={`do-item-attr ${filled ? "is-on" : "is-off"} ${open ? "is-open" : ""}`} key={column} {...rowMenu(column)}>
            <button
              aria-expanded={open}
              aria-label={`${itemColumnLabels[column]} for ${title(item)}${filled ? `: ${caption}` : " (not set)"}`}
              className="do-item-attr-btn"
              data-testid={`item-attr-${column}`}
              onClick={(event) => {
                event.stopPropagation();
                if (open) {
                  setOpenAttr(null);
                  setAttrAnchor(null);
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                setAttrAnchor({ top: rect.top, right: rect.right, bottom: rect.bottom });
                setOpenAttr(key);
              }}
              title={`${itemColumnLabels[column]}: ${caption}`}
              type="button"
            >
              <Icon size={13} />
            </button>
            {open && attrAnchor && (
              <QuickAttrMenu
                anchor={attrAnchor}
                mode={column === "tags" ? "multi" : "single"}
                title={itemColumnLabels[column]}
              >
                {renderQuickAttrChoices(item, column)}
              </QuickAttrMenu>
            )}
          </div>
        );
      })}
      {isMyWork && hiddenRowActions.length > 0 ? (
        <button
          aria-label={t("items.add")}
          className="do-item-attr-btn"
          data-testid="my-work-quick-actions-add"
          onClick={(event) => {
            event.stopPropagation();
            const rect = event.currentTarget.getBoundingClientRect();
            setActionMenu({ scope: "row", key: "", x: rect.left, y: rect.bottom + 4, submenu: "add" });
          }}
          style={{ order: 80 }}
          title={t("items.add")}
          type="button"
        >
          <Plus size={13} />
        </button>
      ) : null}
    </div>
    );
  };

  const renderRow = (
    item: any,
    peers: any[],
    tree?: { depth: number; childCount: number; collapsed: boolean; onToggle: () => void; onEnterAddChild?: () => void },
    section?: { id: string; projectId: string | null; roots: any[] },
  ) => {
    const kind = workItemKind(item);
    const childCount = tree?.childCount ?? tasks.filter((candidate) => parentId(candidate) === item.id).length;
    const isDone = canonicalStatus(item) === "done";
    const isCompleting = completionAnimationIds.includes(item.id);
    const edgeTone = isMyWork ? dueEdgeTone(item) : null;
    const edgeClass = edgeTone ? `is-due-edge is-due-edge-${edgeTone}` : "";
    return (
      <article
        className={`do-items-row is-icon-list is-${kind} ${isDone ? "is-done" : ""} ${isCompleting ? "is-completing" : ""} ${selectedItemId === item.id ? "is-selected" : ""} ${draggedItemId === item.id ? "is-dragging" : ""} ${dragOverItemId === item.id ? "is-drag-over" : ""} ${edgeClass}`.trim()}
        data-item-id={item.id}
        data-due-edge={edgeTone || undefined}
        key={item.id}
        onDragLeave={() => setDragOverItemId((current) => current === item.id ? null : current)}
        onDragOver={(event) => {
          if (dragRef.current?.kind !== "item" || dragRef.current.id === item.id) return;
          event.preventDefault();
          event.stopPropagation();
          setDragOverItemId(item.id);
        }}
        onDrop={async (event) => {
          const drag = dragFromEvent(event);
          if (drag?.kind === "section") return;
          event.preventDefault();
          event.stopPropagation();
          if (!drag || drag.kind !== "item" || drag.id === item.id) {
            clearItemDrag();
            return;
          }
          const dragged = findPoolItem(drag.id);
          const fromSection = sectionIdForProject(hierarchyRoot(dragged, parentPool)?.projectId);
          try {
            if (section && dragged && fromSection !== section.id) {
              const targetRoot = hierarchyRoot(item, parentPool);
              await relocateItemToProject(drag.id, section.projectId, section.roots, String(targetRoot?.id || item.id));
            } else {
              await moveItemBeforeSibling(drag.id, item, peers);
            }
            if (primarySort !== "rank") setPrimarySort("rank");
            setKanbanError("");
          } catch (reason) {
            setKanbanError(reason instanceof Error ? reason.message : "Could not move this item.");
          } finally {
            clearItemDrag();
          }
        }}
        style={itemGridStyle}
      >
        <button aria-busy={isCompleting || undefined} aria-label={`${isDone ? "Reopen" : "Mark done"} ${title(item)}`} className={`do-items-check ${isDone ? "is-done" : ""} ${isCompleting ? "is-completing" : ""}`} onClick={() => toggleDone(item)} title={isDone ? "Reopen item" : "Mark item done"} type="button">
          {isDone || isCompleting ? <Check size={12} /> : <Circle size={12} />}
        </button>
        {renderBulkSelect(item)}
        <button
          aria-label={`Drag to move ${title(item)}`}
          className="do-items-drag-handle"
          draggable
          onDragEnd={endItemDrag}
          onDragStart={(event) => {
            dragRef.current = { kind: "item", id: item.id };
            setDraggedItemId(item.id);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", `item:${item.id}`);
          }}
          title="Drag within a project to reorder. Drag into another project to move it there."
          type="button"
        >
          <GripVertical size={14} />
        </button>
        {renderTitleCell(item, kind, childCount, tree)}
        {renderAttributeIcons(item)}{!isMyWork && renderRowExtra ? renderRowExtra(item) : null}{renderDeleteButton(item)}
      </article>
    );
  };

  const startKanbanColumnResize = (columnKey: string, event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = kanbanColumnPixels[columnKey] || DEFAULT_KANBAN_COLUMN_WIDTH;
    handle.setPointerCapture(event.pointerId);
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (move: PointerEvent) => {
      move.preventDefault();
      updateKanbanColumnWidth(columnKey, startWidth + (move.clientX - startX));
    };
    const onUp = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      handle.releasePointerCapture(event.pointerId);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
  };

  const renderColumnHeader = () => (
    <div className="do-items-column-head is-icon-list" style={itemGridStyle}>
      <span />
      {renderSelectAll()}
      <span />
      <strong>{tr("Item", "Ítem")}</strong>
      <span className="do-items-attr-head">{tr("Fields", "Campos")}</span>
      <span />
    </div>
  );

  const toggleGroup = (group: string) => {
    setCollapsedGroups((current) => current.includes(group)
      ? current.filter((item) => item !== group)
      : [...current, group]);
  };

  const isTreeNodeCollapsed = (groupKey: string, kind: WorkItemKind, depth: number) =>
    isTreeNodeCollapsedState({
      kind,
      depth,
      groupKey,
      expandedKeys: expandedTreeNodes,
    });

  const clearInlineAddForNode = (groupKey: string) => {
    if (!groupKey.startsWith("node:")) return;
    const parentIdValue = groupKey.slice(5);
    setInlineAddOpen((current) => {
      if (!current[parentIdValue]) return current;
      const next = { ...current };
      delete next[parentIdValue];
      return next;
    });
  };

  const toggleTreeNode = (groupKey: string, _kind: WorkItemKind, _depth: number) => {
    const collapsing = !isTreeNodeCollapsed(groupKey, _kind, _depth);
    setExpandedTreeNodes((current) => collapsing
      ? current.filter((key) => key !== groupKey)
      : current.includes(groupKey) ? current : [...current, groupKey]);
    if (collapsing) clearInlineAddForNode(groupKey);
  };

  const focusInlineAdd = (parentIdValue: string, groupKey: string, kind: WorkItemKind, depth: number) => {
    if (isTreeNodeCollapsed(groupKey, kind, depth)) {
      setExpandedTreeNodes((current) => current.includes(groupKey) ? current : [...current, groupKey]);
    }
    setInlineAddOpen((current) => ({ ...current, [parentIdValue]: true }));
    window.setTimeout(() => {
      inlineAddRefs.current[parentIdValue]?.focus();
    }, 0);
  };

  const beginItemDrag = (itemId: string, event: ReactDragEvent) => {
    dragRef.current = { kind: "item", id: itemId };
    setDraggedItemId(itemId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", `item:${itemId}`);
    event.stopPropagation();
  };

  const previewItemDrag = (itemId: string, event: ReactDragEvent) => {
    if (dragRef.current?.kind !== "item" || dragRef.current.id === itemId) return;
    event.preventDefault();
    event.stopPropagation();
    setDragOverItemId(itemId);
  };

  const dropDraggedItem = async (
    event: ReactDragEvent,
    item: any,
    peers: any[],
    section?: { id: string; projectId: string | null; roots: any[] },
  ) => {
    const drag = dragFromEvent(event);
    if (drag?.kind === "section") return;
    event.preventDefault();
    event.stopPropagation();
    if (!drag || drag.kind !== "item" || drag.id === item.id) {
      clearItemDrag();
      return;
    }
    const dragged = findPoolItem(drag.id);
    const fromSection = sectionIdForProject(hierarchyRoot(dragged, parentPool)?.projectId);
    try {
      if (section && dragged && fromSection !== section.id) {
        const targetRoot = hierarchyRoot(item, parentPool);
        await relocateItemToProject(drag.id, section.projectId, section.roots, String(targetRoot?.id || item.id));
      } else {
        await moveItemBeforeSibling(drag.id, item, peers);
      }
      if (primarySort !== "rank") setPrimarySort("rank");
      setKanbanError("");
    } catch (reason) {
      setKanbanError(reason instanceof Error ? reason.message : "Could not move this item.");
    } finally {
      clearItemDrag();
    }
  };

  const renderSectionHead = (
    item: any,
    groupKey: string,
    childCount: number,
    siblings: any[] = [],
    section?: { id: string; projectId: string | null; roots: any[] },
  ) => {
    const kind = workItemKind(item);
    const depth = 0;
    const collapsed = isTreeNodeCollapsed(groupKey, kind, depth);
    const isDone = canonicalStatus(item) === "done";
    const isCompleting = completionAnimationIds.includes(item.id);
    const canAddChild = allowedChildKinds(kind).length > 0;
    return (
      <header
        className={`do-items-row do-items-section-head is-icon-list is-${kind} ${isDone ? "is-done" : ""} ${isCompleting ? "is-completing" : ""} ${selectedItemId === item.id ? "is-selected" : ""} ${draggedItemId === item.id ? "is-dragging" : ""} ${dragOverItemId === item.id ? "is-drag-over" : ""}`}
        data-item-id={item.id}
        data-testid="item-section-head"
        onDragOver={(event) => previewItemDrag(item.id, event)}
        onDrop={(event) => void dropDraggedItem(event, item, siblings, section)}
        style={itemGridStyle}
      >
        <button
          aria-label={`${isDone ? "Reopen" : "Mark done"} ${title(item)}`}
          aria-busy={isCompleting || undefined}
          className={`do-items-check ${isDone ? "is-done" : ""} ${isCompleting ? "is-completing" : ""}`}
          data-testid="item-epic-complete"
          onClick={() => toggleDone(item)}
          title={isDone ? "Reopen epic" : "Mark epic done"}
          type="button"
        >
          {isDone || isCompleting ? <Check size={12} /> : <Circle size={12} />}
        </button>
        {renderBulkSelect(item)}
        <button
          aria-label={`Drag to move ${title(item)}`}
          className="do-items-drag-handle"
          draggable
          onDragEnd={endItemDrag}
          onDragStart={(event) => beginItemDrag(item.id, event)}
          title="Drag within a project to reorder. Drag into another project to move it there."
          type="button"
        >
          <GripVertical size={14} />
        </button>
        {renderTitleCell(item, kind, childCount, {
          depth: 0,
          childCount,
          collapsed,
          onToggle: () => toggleTreeNode(groupKey, kind, depth),
          onEnterAddChild: canAddChild ? () => focusInlineAdd(item.id, groupKey, kind, depth) : undefined,
        })}
        {renderAttributeIcons(item)}{renderDeleteButton(item)}
      </header>
    );
  };

  const savedViewOrder = new Map(filtered.map((item, index) => [item.id, index]));
  const compareVisibleSiblings = (left: any, right: any) =>
    savedView?.sort.length
      ? (savedViewOrder.get(left.id) ?? 0) - (savedViewOrder.get(right.id) ?? 0)
      : primarySort === "rank"
      ? compareManualOrder(left, right)
      : compareItems(left, right, primarySort, secondarySort, projects, parentPool);

  const renderInlineAddChild = (parent: any, depth: number, groupKey: string) => {
    const childKinds = allowedChildKinds(workItemKind(parent));
    if (!childKinds.length) return null;
    const childKind = childKinds[0];
    const childLabel = workItemLabel(childKind);
    const addLabel = `Add ${childLabel}`;
    const draft = inlineAddDrafts[parent.id] || "";
    const open = Boolean(inlineAddOpen[parent.id]);
    // Match the child title's tree indent inside the same four-column row grid.
    const indent = (depth + 1) * 24 + 20;
    if (!open) {
      return (
        <div className="do-items-inline-add" data-testid="item-inline-add-child" style={itemGridStyle}>
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
          <button
            aria-label={`${addLabel} under ${title(parent)}`}
            className="do-items-inline-add-btn"
            onClick={() => focusInlineAdd(parent.id, groupKey, workItemKind(parent), depth)}
            style={{ marginLeft: indent }}
            title={`${addLabel} under ${title(parent)}`}
            type="button"
          >
            <Plus size={13} aria-hidden="true" />
          </button>
        </div>
      );
    }
    return (
      <div
        className="do-items-inline-add is-open"
        data-testid="item-inline-add-child"
        style={itemGridStyle}
      >
        <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        <div className="do-items-inline-add-entry" style={{ marginLeft: indent }}>
          <Plus size={13} aria-hidden="true" />
          <input
          aria-label={`${addLabel} under ${title(parent)}`}
          onBlur={(event) => {
            if (!event.currentTarget.value.trim()) {
              setInlineAddOpen((current) => {
                if (!current[parent.id]) return current;
                const next = { ...current };
                delete next[parent.id];
                return next;
              });
            }
          }}
          onChange={(event) => setInlineAddDrafts((current) => ({ ...current, [parent.id]: event.target.value }))}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void createInlineChild(parent);
            }
            if (event.key === "Escape") {
              event.preventDefault();
              setInlineAddDrafts((current) => ({ ...current, [parent.id]: "" }));
              setInlineAddOpen((current) => {
                const next = { ...current };
                delete next[parent.id];
                return next;
              });
            }
          }}
          placeholder={`${addLabel}…`}
          ref={(node) => {
            inlineAddRefs.current[parent.id] = node;
          }}
          value={draft}
          />
        </div>
      </div>
    );
  };

  const renderForest = (
    items: any[],
    section?: { id: string; projectId: string | null },
    compare: (left: any, right: any) => number = compareVisibleSiblings,
  ) => {
    // Use one visible forest for roots and children. If a primary parent was
    // filtered out, both must agree on the next visible ancestor.
    const visibleChildrenOf = (parentIdValue: string) =>
      sortHierarchySiblings(
        hierarchyChildren(items, parentIdValue),
        compare,
      );
    const walk = (item: any, depth: number, ancestors: Set<string>, siblings: any[]) => {
      if (ancestors.has(item.id)) return null;
      const children = visibleChildrenOf(item.id);
      const groupKey = treeNodeKey(item.id);
      const kind = workItemKind(item);
      const collapsed = isTreeNodeCollapsed(groupKey, kind, depth);
      const canAddChild = allowedChildKinds(kind).length > 0;
      const nextAncestors = new Set(ancestors);
      nextAncestors.add(item.id);
      const tree = {
        depth,
        childCount: children.length,
        collapsed,
        onToggle: () => toggleTreeNode(groupKey, kind, depth),
        onEnterAddChild: canAddChild
          ? () => focusInlineAdd(item.id, groupKey, kind, depth)
          : undefined,
      };
      return (
        <div
          className={`do-items-tree-node do-items-parent is-${kind}${kind === "epic" && depth === 0 ? " is-epic-section" : ""}`}
          data-collapsed={collapsed ? "true" : "false"}
          data-depth={depth}
          data-testid="item-tree-node"
          key={item.id}
        >
          {kind === "epic" && depth === 0
            ? renderSectionHead(item, groupKey, children.length, siblings, section ? { ...section, roots } : undefined)
            : renderRow(item, siblings, tree, section ? { ...section, roots } : undefined)}
          {!collapsed ? (
            <div className="do-items-children" data-testid="item-tree-children">
              {children.map((child) => walk(child, depth + 1, nextAncestors, children))}
              {canAddChild ? renderInlineAddChild(item, depth, groupKey) : null}
            </div>
          ) : null}
        </div>
      );
    };
    const roots = sortHierarchySiblings(hierarchyRoots(items), compare);
    return (
      <div className="do-items-tree" data-testid="item-hierarchy-forest">
        {roots.map((item) => walk(item, 0, new Set(), roots))}
        {items.length === 0 && <div className="do-items-empty"><ListChecks size={21} /><strong>No items here yet.</strong><span>Create the first Epic, Feature, PBI/Task, bug or issue for this context.</span></div>}
      </div>
    );
  };

  const renderHierarchy = () => renderForest(filtered);

  const grouped = useMemo(() => {
    const keyFor = (item: any) => {
      const target = FAMILY_GROUP_BY.has(effectiveGroupBy) ? hierarchyRoot(item, parentPool) : item;
      if (effectiveGroupBy === "actionBoard") return actionBoardBucket(target);
      if (effectiveGroupBy === "status") return canonicalStatus(target);
      if (effectiveGroupBy === "priority") return priorityValue(effectivePriority(target, tasks));
      if (effectiveGroupBy === "project") return itemProjectTitle(target, projects);
      if (effectiveGroupBy === "owner") return String(effectiveInheritedField(target, tasks, "owner") || target.owner || target.assignee || "Unassigned");
      if (effectiveGroupBy === "type") return workItemLabel(workItemKind(target));
      if (effectiveGroupBy === "work_category") return String(effectiveInheritedField(target, tasks, "workCategory") || itemWorkCategory(target, projects));
      if (effectiveGroupBy === "product_phase") return String(effectiveInheritedField(target, tasks, "productPhase") || itemProductPhase(target, projects));
      if (effectiveGroupBy === "due") return dueBucketLabels[dueBucket(target.dueDate || target.targetDate)] || "No sector";
      if (effectiveGroupBy === "tag") return primaryTagLabel(target, tags) || localize(locale, "No tag", "Sin etiqueta");
      if (effectiveGroupBy === "sprint") return String(target.sprintId || target.sprint || "No sprint");
      if (effectiveGroupBy === "delivery_entity") return deliveryEntity(target, projects) || "No delivery entity";
      if (effectiveGroupBy === "client_entity") return clientEntity(target, projects) || "No client entity";
      if (effectiveGroupBy === "gtd") return String(target.gtdActionType || target.actionType || target.globalStageId || "No GTD");
      return "Items";
    };
    return filtered.reduce<Record<string, typeof filtered>>((acc, item) => {
      const key = keyFor(item);
      (acc[key] ||= []).push(item);
      return acc;
    }, Object.create(null));
  }, [effectiveGroupBy, filtered, locale, parentPool, projects, tags, tasks]);

  const classificationGroup = isMyWork && isClassificationField(savedView?.groupBy) ? savedView.groupBy : null;
  const myWorkSections = useMemo(() => {
    if (!isMyWork || effectiveGroupBy !== "project") return [];
    const scopeProjects = projects.filter((project) => !project.workspaceId || project.workspaceId === workspaceId);
    const byId = new Map(scopeProjects.map((project) => [String(project.id), project]));
    const projectForItem = makeItemProjectResolver(parentPool, workspaceId);
    const inboxLabel = localize(locale, "No project (Inbox)", "Sin proyecto (Entrada)");
    const labels = classificationGroup
      ? new Map(classificationOptions(scopeProjects, classificationGroup, (en, es) => localize(locale, en, es), true)
        .map(({ id, label }, index) => [id, { label, index }]))
      : null;
    // Titles are not unique. Group by immutable project id so two projects with
    // the same name never share a drop target or move one another's items.
    const byProject = groupMyWorkSections(filtered, (item) => {
      const id = projectForItem(item);
      return byId.has(id) ? id : "";
    });
    const sections = [...byProject].map(([id, items]) => {
      const project = byId.get(id);
      const removed = removedLifecycleStatus(project);
      const categoryKey = classificationGroup
        ? project ? classificationKey(project, classificationGroup) : id === NO_PROJECT_SECTION ? CLASSIFICATION_NO_PROJECT : CLASSIFICATION_UNAVAILABLE
        : null;
      const category = categoryKey ? labels?.get(categoryKey) : undefined;
      return {
        id,
        label: id === NO_PROJECT_SECTION ? inboxLabel : itemProjectTitle({ projectId: id }, scopeProjects),
        projectId: id === NO_PROJECT_SECTION || removed ? null : id,
        canReceive: !removed,
        categoryKey,
        category,
        items,
      };
    });
    if (!classificationGroup && !sections.some((section) => section.id === NO_PROJECT_SECTION)) {
      sections.push({ id: NO_PROJECT_SECTION, label: inboxLabel, projectId: null, canReceive: true, categoryKey: null, category: undefined, items: [] });
    }
    const ordered = orderSections(sections, sectionOrder);
    return classificationGroup ? ordered.sort((a, b) => (a.category?.index ?? 0) - (b.category?.index ?? 0)) : ordered;
  }, [effectiveGroupBy, filtered, isMyWork, parentPool, projects, sectionOrder, classificationGroup, workspaceId, locale]);
  const myWorkClassificationBlocks = useMemo(() => {
    const blocks = new Map<string, { label: string; sections: typeof myWorkSections; count: number }>();
    for (const section of myWorkSections) {
      if (!section.categoryKey || !section.category) continue;
      const block = blocks.get(section.categoryKey) || { label: section.category.label, sections: [], count: 0 };
      block.sections.push(section);
      block.count += section.items.length;
      blocks.set(section.categoryKey, block);
    }
    return blocks;
  }, [myWorkSections]);
  const blockKey = (group: string) => JSON.stringify([workspaceId, savedView?.id, savedView?.groupBy || effectiveGroupBy, group]);
  const visibleTreeSections = effectiveGroupBy === "hierarchy"
    ? [{ items: filtered, groupKeys: [] }]
    : isMyWork && effectiveGroupBy === "project"
      ? myWorkSections.map((section) => ({
        items: section.items,
        groupKeys: section.categoryKey ? [section.id, blockKey(section.categoryKey)] : [section.id],
      }))
      : Object.entries(grouped).map(([group, items]) => ({
        items,
        groupKeys: [isMyWork ? blockKey(group) : group],
      }));
  const levelSections = visibleTreeSections.filter(({ items }) =>
    items.some((item) => workItemKind(item) === treeLevel),
  );
  const setTreeLevelOpen = (action: "expand" | "collapse") => {
    setExpandedTreeNodes((current) => levelSections.reduce(
      (next, section) => applyTreeLevel(section.items, next, treeLevel, action), current,
    ));
    if (action === "expand") {
      const reveal = new Set(levelSections.flatMap(({ groupKeys }) => groupKeys));
      setCollapsedGroups((current) => current.filter((key) => !reveal.has(key)));
    }
  };
  const itemCountLabel = (count: number) => tr(
    `${count} ${count === 1 ? "item" : "items"}`,
    `${count} ${count === 1 ? "ítem" : "ítems"}`,
  );

  const renderBoardCard = (item: any) => {
    const kind = workItemKind(item);
    const KindIcon = WORK_ITEM_TYPE_ICONS[kind];
    const expanded = expandedBoardCards.has(item.id);
    const previewId = `${boardCardPrefix}-${encodeURIComponent(item.id)}`;
    const ancestors = boardHierarchy?.ancestors(item) || [];
    const parent = ancestors[ancestors.length - 1];
    const children = boardHierarchy?.children(item) || [];
    const itemDescription = typeof item.description === "string" ? item.description.trim() : "";
    const definition = typeof item.definitionOfDone === "string" ? item.definitionOfDone.trim() : "";
    const previewText = itemDescription || definition;
    const previewLabel = expanded ? tr("Collapse", "Contraer") : tr("Expand", "Expandir");
    const relatedItem = (related: typeof item) => (
      <li key={related.id}>
        <button onClick={() => onSelectItem(related.id)} onMouseDown={retainFocusForOpen} type="button">
          <small>{workItemTypeLabel(workItemKind(related), locale)}</small>
          <span>{title(related)}</span>
        </button>
      </li>
    );
    const due = dateInputValue(item.dueDate || item.targetDate);
    const isDone = canonicalStatus(item) === "done";
    const priority = priorityValue(effectivePriority(item, parentPool));
    const dueText = due ? dateLabel(new Date(`${due}T00:00:00`)) : "";
    const stopCardDrag = (event: { stopPropagation: () => void }) => event.stopPropagation();
    const checks = checklistProgress(checklistItems(item));
    const live = boardViewers.some((viewer) => {
      const names = Array.isArray(item.assignees) ? item.assignees : [item.owner || item.assignee];
      return names.some((name: string) => String(name || "").toLowerCase() === viewer.displayName.toLowerCase());
    });
    const agentRuns = isAgentsJobsEnabled() ? listActiveRunsForItem(String(item.id)) : [];
    const agentMembers = isAgentsJobsEnabled() && workspaceId
      ? publishedAgentsAsMembers(workspaceId)
      : [];
    return (
      <article className={`do-kanban-card is-compact is-${kind} is-p${priority === "N/A" ? "none" : priority} ${isDone ? "is-done" : ""} ${selectedItemId === item.id ? "is-selected" : ""} ${bouncingId === item.id ? "is-wip-bounce" : ""} ${agentRuns.some((r) => r.findingLabel) ? "is-agent-signal" : ""}`} data-testid="kanban-card" key={item.id}>
        <span className={`do-kanban-priority-stripe is-${priority === "N/A" ? "none" : priority}`} />
        <div className="do-kanban-card-idrow">
          <span className={`do-kanban-kind is-${kind}`}><KindIcon size={12} aria-hidden="true" />{workItemTypeLabel(kind, locale)}</span>
          <code className="do-kanban-item-id" title={String(item.key || item.id || "")}>
            {workItemChipLabel(item)}
          </code>
          <span
            className="c-pri"
            data-level={
              priority === "1"
                ? "urgent"
                : priority === "2"
                  ? "high"
                  : priority === "3"
                    ? "medium"
                    : "low"
            }
            aria-hidden="true"
          >
            <i /><i /><i />
          </span>
          <button
            aria-controls={previewId}
            aria-expanded={expanded}
            aria-label={`${previewLabel}: ${title(item)}`}
            className="do-kanban-expand"
            onClick={() => setExpandedBoardCards(current => {
              const next = new Set(current);
              if (next.has(item.id)) next.delete(item.id);
              else next.add(item.id);
              return next;
            })}
            onPointerDown={stopCardDrag}
            title={previewLabel}
            type="button"
          >{expanded ? <Minus size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}</button>
        </div>
        <div className="do-kanban-card-head">
          <span onPointerDown={stopCardDrag}>{renderBulkSelect(item)}</span>
          <button className="do-kanban-card-title" onClick={() => onSelectItem(item.id)} onMouseDown={retainFocusForOpen} type="button">
            <strong>{title(item)}</strong>
          </button>
        </div>
        {parent ? <div className="do-kanban-parent-trail" title={title(parent)}>
          <CornerDownRight size={12} aria-hidden="true" />
          <span>{workItemTypeLabel(workItemKind(parent), locale)} · {title(parent)}</span>
        </div> : children.length > 0 && <div className="do-kanban-parent-trail">
          <GitBranch size={12} aria-hidden="true" />
          <span>{children.length} {children.length === 1 ? tr("child item", "ítem hijo") : tr("child items", "ítems hijos")}</span>
        </div>}
        <div className="do-kanban-card-foot" onPointerDown={stopCardDrag}>
          <span className={`do-kanban-live-wrap ${live ? "is-live" : ""}`}>
            <i className="do-kanban-live-dot" data-testid="kanban-live-dot" />
            <MultiAssigneePicker
              agentMembers={agentMembers}
              compact
              helperText={tr("Choose the one person accountable for finishing this work.", "Elige a la única persona responsable de terminar este trabajo.")}
              label={tr("Assignee", "Responsable")}
              maxSelections={1}
              members={directoryMembers}
              onInviteEmail={onInviteAssigneeEmail}
              onChange={(assigneeIds, assignees) => {
                onUpdateTask(item.id, {
                  assigneeIds,
                  assignees,
                  owner: assignees[0] || "",
                  assignee: assignees[0] || "",
                  assigneeId: assigneeIds[0] || "",
                });
                if (workspaceId && assigneeIds[0]) {
                  void startRunOnAgentAssign({
                    workspaceId,
                    assigneeId: assigneeIds[0],
                    itemId: String(item.id),
                    projectId: String(item.projectId || ""),
                    itemTitle: title(item),
                  });
                }
              }}
              selectedIds={Array.isArray(item.assigneeIds) ? item.assigneeIds : []}
              selectedNames={
                Array.isArray(item.assignees) && item.assignees.length
                  ? item.assignees
                  : [item.owner || item.assignee].filter(Boolean)
              }
            />
          </span>
          <label className={`do-kanban-card-due${due ? "" : " is-empty"}`}>
            <Calendar size={12} aria-hidden="true" />
            <time>{dueText || tr("Date", "Fecha")}</time>
            <input aria-label={`${tr("Due date for", "Fecha de entrega de")} ${title(item)}`} defaultValue={due} onBlur={(event) => commitTaskPatch(item, dueDateTimingPatch(event.target.value || null))} type="date" />
          </label>
        </div>
        <div className="do-kanban-preview" hidden={!expanded} id={previewId} onPointerDown={stopCardDrag}>
          {expanded && <>
            <div className="do-kanban-preview-section">
              <strong>{tr("Summary", "Resumen")}</strong>
              <p>{previewText ? previewText.length > 420 ? `${previewText.slice(0, 420).trimEnd()}…` : previewText : tr("No description yet.", "Todavía no hay descripción.")}</p>
            </div>
            {ancestors.length > 0 && <div className="do-kanban-preview-section">
              <strong>{tr("Hierarchy", "Jerarquía")}</strong>
              <ol className="do-kanban-lineage">{ancestors.map(relatedItem)}</ol>
            </div>}
            {children.length > 0 && <div className="do-kanban-preview-section">
              <strong>{tr("Child items", "Ítems hijos")} · {children.length}</strong>
              <ul className="do-kanban-lineage is-children">{children.slice(0, 5).map(relatedItem)}</ul>
              {children.length > 5 && <button className="do-kanban-preview-more" onClick={() => onSelectItem(item.id)} type="button">{tr("View all in item details", "Ver todos en el detalle")}</button>}
            </div>}
            {checks.total > 0 && <span className="do-kanban-progress" title={tr("Checklist", "Lista de verificación")}>
              <i style={{ width: `${checks.percent}%` }} />
              <em>{checks.done}/{checks.total}</em>
            </span>}
            <div className="do-kanban-card-foot do-kanban-preview-actions">
              {agentRuns.map((run) => (
                <AgentActivityChip key={run.id} run={run} variant={run.findingLabel ? "signal" : "pink"} />
              ))}
              {allowedParentKinds(kind).length > 0 && (
                <button
                  aria-label={`${tr("Assign parent for", "Asignar padre a")} ${title(item)}`}
                  className={`do-kanban-parent ${parentId(item) ? "is-on" : ""}`}
                  data-testid="kanban-assign-parent"
                  onClick={() => {
                    onSelectItem(item.id);
                    setParentSearch("");
                    window.setTimeout(() => {
                      document.querySelector<HTMLElement>('[data-testid="item-parent-field"] input')?.focus();
                    }, 0);
                  }}
                  title={parent ? `${tr("Parent", "Padre")}: ${title(parent)}` : tr("Assign parent", "Asignar padre")}
                  type="button"
                >
                  <GitBranch size={13} />
                </button>
              )}
              {renderDeleteButton(item)}
            </div>
          </>}
        </div>
      </article>
    );
  };

  const renderKanbanColumnBody = (columnKey: string, columnTitle: string, items: any[], droppableId: string, wipCount = items.length) => {
    const destColumn = parseKanbanDroppable(droppableId).columnKey;
    const dropBlocked = Boolean(
      draggingId && !canAcceptWipDrop(draggingColumn, destColumn, columnCounts[destColumn] || 0, kanbanWipLimits[destColumn]),
    );
    const tone = wipTone(wipCount, kanbanWipLimits[columnKey]);
    return (
    <Droppable droppableId={droppableId} key={droppableId}>
      {(provided, snapshot) => (
        <section
          className={`do-kanban-column is-wip-${tone} ${snapshot.isDraggingOver ? (dropBlocked ? "is-drop-blocked" : "is-drop-ok") : ""}`}
          data-testid="kanban-column"
          ref={provided.innerRef}
          style={{ "--kanban-col-width": `${kanbanColumnPixels[columnKey] || DEFAULT_KANBAN_COLUMN_WIDTH}px` } as CSSProperties}
          {...provided.droppableProps}
        >
          <header>
            <strong>{kanbanColumnLabels[columnKey] || columnTitle}</strong>
            <span className={tone === "ok" ? "" : `is-wip-${tone}`} title={kanbanWipLimits[columnKey] ? "Work in progress limit" : "Cards in this column"}>
              {wipCaption(wipCount, kanbanWipLimits[columnKey])}
            </span>
            <button
              aria-label={`Add item to ${columnTitle}`}
              className="do-kanban-column-add"
              onClick={() => {
                setKanbanDraftColumn(droppableId);
                setKanbanDraftTitle("");
              }}
              type="button"
            >
              <Plus size={14} />
            </button>
            <span
              aria-label={`Resize ${columnTitle} column`}
              className="do-kanban-col-resizer"
              data-testid="kanban-column-resizer"
              onPointerDown={(event) => startKanbanColumnResize(columnKey, event)}
              role="separator"
            />
          </header>
          <div>
            {items.map((item, index) => (
              <Draggable draggableId={item.id} index={index} key={item.id}>
                {(drag) => (
                  <div ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}>
                    {renderBoardCard(item)}
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
            {kanbanDraftColumn === droppableId ? (
              <form
                className="do-kanban-draft"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createKanbanItem(columnKey);
                }}
              >
                <input
                  aria-label={`New item in ${columnTitle}`}
                  autoFocus
                  data-testid="kanban-draft-title"
                  onBlur={() => {
                    if (!kanbanDraftTitle.trim()) setKanbanDraftColumn(null);
                  }}
                  onChange={(event) => setKanbanDraftTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setKanbanDraftColumn(null);
                      setKanbanDraftTitle("");
                    }
                  }}
                  placeholder={tr("Write a task name", "Escribe el nombre de la tarea")}
                  value={kanbanDraftTitle}
                />
              </form>
            ) : (
              <button
                className="do-kanban-add-task"
                onClick={() => {
                  setKanbanDraftColumn(droppableId);
                  setKanbanDraftTitle("");
                }}
                type="button"
              >
                <Plus size={14} /> {tr("Add task", "Agregar tarea")}
              </button>
            )}
          </div>
        </section>
      )}
    </Droppable>
    );
  };

  const renderKanban = () => {
    // My Work stays on delivery columns; project sectioning applies to list/gantt.
    const useDeliveryBoard =
      Boolean(activeProject) ||
      isMyWork ||
      effectiveGroupBy === "hierarchy" ||
      effectiveGroupBy === "status";
    const deliveryColumns = visibleBoardColumns(
      showCompleted,
      showCompleted || (statusFilter !== "all" && statusFilter !== "open") ? statusFilter : "open",
    );
    const columns = useDeliveryBoard && effectiveGroupBy !== "actionBoard"
      ? deliveryColumns.map((column) => ({
          key: column.key,
          title: kanbanColumnLabels[column.key] || displayStatus(column.key),
          items: filtered.filter((item) => kanbanColumnForStatus(canonicalStatus(item)) === column.key),
        }))
      : Object.entries(grouped)
        .map(([key, items]) => ({ key, title: displayStatus(key) === key ? key : key, items }))
        .sort((left, right) => {
          const leftIndex = groupSortIndex(effectiveGroupBy, left.key);
          const rightIndex = groupSortIndex(effectiveGroupBy, right.key);
          if (leftIndex !== rightIndex) return leftIndex - rightIndex;
          return left.title.localeCompare(right.title);
        });
    const visibleColumns = columns.filter((column) => column.items.length > 0 || (useDeliveryBoard && effectiveGroupBy !== "actionBoard"));
    const lanes = uniqueSwimlanes(filtered, kanbanSwimlane, projects);

    return (
      <DragDropContext
        onDragEnd={(result) => {
          setDraggingId(null);
          void persistKanbanMove(result);
        }}
        onDragStart={(start: DragStart) => setDraggingId(start.draggableId)}
      >
        {kanbanError && <p className="do-signin-error" data-testid="kanban-wip-reject" role="alert">{kanbanError}</p>}
        {mentionAlertItem && (
          <button
            className="do-kanban-mention-alert"
            data-testid="kanban-mention-alert"
            onClick={() => onSelectItem(mentionAlertItem.id)}
            type="button"
          >
            {tr("You were mentioned on", "Te mencionaron en")} {title(mentionAlertItem)}. {tr("Open to reply.", "Ábrelo para responder.")}
          </button>
        )}
        {kanbanSwimlane === "none" ? (
          <div className={`do-kanban-board ${effectiveGroupBy === "actionBoard" ? "is-action-board" : "is-dynamic-board"}`} data-testid="kanban-board">
            {visibleColumns.map((column) => renderKanbanColumnBody(column.key, column.title, column.items, column.key))}
            {filtered.length === 0 && <div className="do-items-empty"><ListChecks size={21} /><strong>{tr("No items match the current filters.", "Ningún ítem coincide con los filtros.")}</strong><span>{tr("Clear a filter or create the next item.", "Quita un filtro o crea un ítem.")}</span></div>}
          </div>
        ) : (
          <div className="do-kanban-swim-board" data-testid="kanban-board">
            {lanes.map((lane) => (
              <div className="do-kanban-swimlane" data-testid="kanban-swimlane" key={lane.key || "all"}>
                <h3>{lane.label}</h3>
                <div className="do-kanban-board">
                  {visibleColumns.map((column) => {
                    const laneItems = column.items.filter((item) => swimlaneKeyFor(item, kanbanSwimlane, projects) === lane.key);
                    return renderKanbanColumnBody(
                      column.key,
                      column.title,
                      laneItems,
                      encodeKanbanDroppable(column.key, lane.key),
                      column.items.length,
                    );
                  })}
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="do-items-empty"><ListChecks size={21} /><strong>{tr("No items match the current filters.", "Ningún ítem coincide con los filtros.")}</strong><span>{tr("Clear a filter or create the next item.", "Quita un filtro o crea un ítem.")}</span></div>}
          </div>
        )}
      </DragDropContext>
    );
  };

  const renderCalendarChip = (item: any) => {
    const kind = workItemKind(item);
    const priority = priorityValue(effectivePriority(item, parentPool));
    const isDone = canonicalStatus(item) === "done";
    return (
      <button
        className={`do-kanban-calendar-chip is-${kind} is-p${priority === "N/A" ? "none" : priority} ${isDone ? "is-done" : ""} ${selectedItemId === item.id ? "is-selected" : ""}`}
        data-testid="kanban-calendar-chip"
        onClick={() => onSelectItem(item.id)}
        onMouseDown={retainFocusForOpen}
        title={title(item)}
        type="button"
      >
        <span className={`do-kanban-priority-stripe is-${priority === "N/A" ? "none" : priority}`} />
        <strong>{title(item)}</strong>
      </button>
    );
  };

  const renderCalendar = () => {
    const isMonth = calendarScale === "month";
    const weekDays = calendarWeekDays(calendarAnchor);
    const monthDays = calendarMonthDays(calendarAnchor);
    const days = isMonth ? monthDays : weekDays;
    const todayKey = dateKey(new Date());
    const datedIds = new Set(
      days.flatMap((day) => filtered.filter((item) => itemDueKey(item) === day.key).map((item) => item.id)),
    );
    const unscheduled = filtered.filter((item) => !datedIds.has(item.id) && !itemDueKey(item));
    const shiftWeek = (delta: number) => {
      const next = new Date(calendarAnchor);
      next.setDate(next.getDate() + delta * 7);
      setCalendarAnchor(next);
    };
    const shiftMonth = (delta: number) => {
      const next = new Date(calendarAnchor);
      next.setMonth(next.getMonth() + delta, 1);
      setCalendarAnchor(next);
    };
    const weekCount = Math.max(1, Math.round(monthDays.length / 7));
    const renderExternalEvents = (dayKey: string) => {
      const dayEvents = calendarEvents.filter((event) => String(event.start).slice(0, 10) === dayKey);
      return dayEvents.map((event) => {
        const color = calendarAccountColor(event.accountId);
        return (
          <div className="cw-cal-layer" key={event.id} style={{ position: "relative" }}>
            <CalendarEventChip
              accountColor={color}
              event={event}
              onSelect={(row) => setSelectedCalendarEventId(row.id)}
            />
            {selectedCalendarEventId === event.id ? (
              <CalendarEventPopover
                accountColor={color}
                event={event}
                onClose={() => setSelectedCalendarEventId(null)}
                onJoin={() => {
                  if (event.meetingUrl) window.open(event.meetingUrl, "_blank");
                }}
                onNotes={() => {
                  if (!user || !workspace) return;
                  void addDoc(collection(db, "notebook_entries"), {
                    userId: user.uid,
                    workspaceId: workspace.id,
                    kind: "note",
                    title: event.title,
                    content: "",
                    noteType: "meeting",
                    meetingDate: String(event.start).slice(0, 10),
                    attendeeIds: (event.attendees || []).map(
                      (a) => a.email || a.displayName || "",
                    ),
                    status: "active",
                    createdBy: user.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  }).then(() => navigate("/notes"));
                }}
                onOpenExternal={() => {
                  window.open(
                    `https://calendar.google.com/calendar/u/0/r/eventedit/${encodeURIComponent(event.externalId)}`,
                    "_blank",
                  );
                }}
                onPrepare={() => {
                  navigate(`/home?prepareEvent=${encodeURIComponent(event.id)}`);
                }}
              />
            ) : null}
          </div>
        );
      });
    };
    const renderDayItems = (dayKey: string, compact: boolean) => {
      const items = filtered.filter((item) => itemDueKey(item) === dayKey);
      return items.map((item, index) => (
        <Draggable draggableId={item.id} index={index} key={item.id}>
          {(drag) => (
            <div ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}>
              {compact ? renderCalendarChip(item) : renderBoardCard(item)}
            </div>
          )}
        </Draggable>
      ));
    };
    const renderUnscheduled = (compact: boolean) => (
      <Droppable droppableId={encodeKanbanDroppable("calendar", "unscheduled")}>
        {(provided) => (
          <section
            className={`do-kanban-calendar-day is-unscheduled${compact ? " is-month-rail" : ""}`}
            ref={provided.innerRef}
            {...provided.droppableProps}
          >
            <header><strong>Unscheduled</strong><span>{unscheduled.length}</span></header>
            {unscheduled.map((item, index) => (
              <Draggable draggableId={item.id} index={index} key={item.id}>
                {(drag) => (
                  <div ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}>
                    {compact ? renderCalendarChip(item) : renderBoardCard(item)}
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </section>
        )}
      </Droppable>
    );
    return (
      <DragDropContext
        onDragEnd={(result) => {
          setDraggingId(null);
          void persistKanbanMove(result);
        }}
        onDragStart={(start: DragStart) => setDraggingId(start.draggableId)}
      >
        <div
          className={`do-kanban-calendar is-${calendarScale}`}
          data-scale={calendarScale}
          data-testid="kanban-calendar"
        >
          <div className="do-kanban-calendar-nav">
            {isMonth ? (
              <>
                <button onClick={() => shiftMonth(-1)} type="button">Previous month</button>
                <strong data-testid="kanban-calendar-label">{calendarMonthLabel(calendarAnchor)}</strong>
                <button onClick={() => setCalendarAnchor(new Date())} type="button">This month</button>
                <button onClick={() => shiftMonth(1)} type="button">Next month</button>
              </>
            ) : (
              <>
                <button onClick={() => shiftWeek(-1)} type="button">Previous week</button>
                <strong data-testid="kanban-calendar-label">{weekDays[0].label} – {weekDays[6].label}</strong>
                <button onClick={() => setCalendarAnchor(new Date())} type="button">This week</button>
                <button onClick={() => shiftWeek(1)} type="button">Next week</button>
              </>
            )}
            <div className="do-kanban-calendar-scale" data-testid="kanban-calendar-scale" role="group" aria-label="Calendar scale">
              <button
                className={calendarScale === "week" ? "is-active" : ""}
                onClick={() => setCalendarScale("week")}
                type="button"
              >
                Week
              </button>
              <button
                className={calendarScale === "month" ? "is-active" : ""}
                onClick={() => setCalendarScale("month")}
                type="button"
              >
                Month
              </button>
            </div>
          </div>
          {isMonth ? (
            <div className="do-kanban-calendar-month-shell">
              <div className="do-kanban-calendar-month">
                <div className="do-kanban-calendar-weekdays" aria-hidden="true">
                  {CALENDAR_WEEKDAY_LABELS.map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
                <div
                  className="do-kanban-calendar-month-grid"
                  style={{ gridTemplateRows: `repeat(${weekCount}, minmax(0, 1fr))` }}
                >
                  {monthDays.map((day) => {
                    const items = filtered.filter((item) => itemDueKey(item) === day.key);
                    return (
                      <Droppable droppableId={encodeKanbanDroppable("calendar", day.key)} key={day.key}>
                        {(provided) => (
                          <section
                            className={`do-kanban-calendar-day is-month-cell${day.inMonth ? "" : " is-outside"}${day.key === todayKey ? " is-today" : ""}`}
                            ref={provided.innerRef}
                            {...provided.droppableProps}
                          >
                            <header>
                              <strong>{day.dayNumber}</strong>
                              {items.length > 0 ? <span>{items.length}</span> : null}
                            </header>
                            {renderExternalEvents(day.key)}
                            {renderDayItems(day.key, true)}
                            {provided.placeholder}
                          </section>
                        )}
                      </Droppable>
                    );
                  })}
                </div>
              </div>
              {renderUnscheduled(true)}
            </div>
          ) : (
            <div className="do-kanban-calendar-grid is-week">
              {weekDays.map((day) => {
                const items = filtered.filter((item) => itemDueKey(item) === day.key);
                return (
                  <Droppable droppableId={encodeKanbanDroppable("calendar", day.key)} key={day.key}>
                    {(provided) => (
                      <section
                        className={`do-kanban-calendar-day${day.key === todayKey ? " is-today" : ""}`}
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                      >
                        <header><strong>{day.label}</strong><span>{items.length}</span></header>
                        {renderExternalEvents(day.key)}
                        {renderDayItems(day.key, false)}
                        {provided.placeholder}
                      </section>
                    )}
                  </Droppable>
                );
              })}
              {renderUnscheduled(false)}
            </div>
          )}
        </div>
      </DragDropContext>
    );
  };

  const renderAnalytics = () => {
    const series = cumulativeFlowSeries(filtered, 14);
    const layers = stackedAreaLayers(series);
    const cycle = averageDuration(filtered.map(cycleTimeMs));
    const lead = averageDuration(filtered.map(leadTimeMs));
    const wipNow = filtered.filter((item) => ["in_progress", "in_review"].includes(canonicalStatus(item))).length;
    return (
      <section className="do-kanban-analytics is-dashboard" data-testid="kanban-analytics">
        <div className="do-kanban-metrics">
          <article><span>Average time to done</span><strong>{formatDurationLong(cycle)}</strong></article>
          <article><span>Lead time</span><strong>{formatDurationLong(lead)}</strong></article>
          <article><span>In progress</span><strong>{wipNow}</strong></article>
        </div>
        <svg aria-label="Cumulative flow" className="do-kanban-cfd-area" viewBox={`0 0 ${layers.width} ${layers.height}`}>
          <polygon className="is-backlog" points={layers.backlog} />
          <polygon className="is-doing" points={layers.doing} />
          <polygon className="is-blocked" points={layers.blocked} />
          <polygon className="is-done" points={layers.done} />
        </svg>
        <ul className="do-kanban-cfd-legend">
          <li className="is-backlog">Backlog</li>
          <li className="is-doing">In progress</li>
          <li className="is-blocked">Blocked</li>
          <li className="is-done">Done</li>
        </ul>
        <p>Cumulative flow from daily column counts. Cycle time is the time a card spends after it starts until it is done.</p>
      </section>
    );
  };

  const renderItemEditor = (editor: ReactNode) => mode === "gantt" ? editor : createPortal(editor, document.body);

  const renderGantt = (items = filtered) => (
    <ProjectTimeline
      selectedItemId={selectedItemId}
      items={items.map((item) => ({
        ...item,
        id: String(item.id),
        title: title(item),
        kind: workItemKind(item),
        parentId: parentId(item),
        projectId: String(item.projectId || ""),
        projectLabel: itemProjectTitle(item, projects),
        status: canonicalStatus(item),
      }))}
      members={workspaceMembers}
      projectMode={!isMyWork}
      sectionOrder={sectionOrder}
      scale={ganttScale}
      onScaleChange={setGanttScale}
      focused={ganttFocus}
      onFocusChange={setGanttFocus}
      onOpenItem={onSelectItem}
      onAddItem={() => { setAddItemOpen(true); setCreateAttr(null); }}
    />
  );

  const activeFilterChips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (!savedView) {
  if (projectFilter !== "all" && !activeProject) {
    activeFilterChips.push({
      key: "project",
      label:
        projectFilter === "no_project"
          ? NO_PROJECT_LABEL
          : projectTitle(projects.find((p) => p.id === projectFilter) || { title: "Project" }),
      clear: () => setProjectFilter("all"),
    });
  }
  if (statusFilter !== "open") {
    activeFilterChips.push({
      key: "status",
      label: statusFilter === "all" ? "All statuses" : displayStatus(statusFilter),
      clear: () => setStatusFilter("open"),
    });
  }
  if (priorityFilter !== "all") {
    activeFilterChips.push({
      key: "priority",
      label: `Priority ${priorityFilter}`,
      clear: () => setPriorityFilter("all"),
    });
  }
  if (typeFilter !== "all") {
    activeFilterChips.push({
      key: "type",
      label: workItemLabel(typeFilter as WorkItemKind),
      clear: () => setTypeFilter("all"),
    });
  }
  if (ownerFilter !== "all") {
    activeFilterChips.push({ key: "owner", label: ownerFilter, clear: () => setOwnerFilter("all") });
  }
  if (dateFilter !== "all") {
    activeFilterChips.push({
      key: "date",
      label: dueBucketLabels[dateFilter as keyof typeof dueBucketLabels] || dateFilter,
      clear: () => setDateFilter("all"),
    });
  }
  if (tagFilter !== "all") {
    activeFilterChips.push({
      key: "tag",
      label: tags.find((tag) => tag.id === tagFilter)?.name || "Tag",
      clear: () => setTagFilter("all"),
    });
  }
  if (workCategoryFilter !== "all") {
    activeFilterChips.push({
      key: "category",
      label: workCategoryFilter,
      clear: () => setWorkCategoryFilter("all"),
    });
  }
  if (productPhaseFilter !== "all") {
    activeFilterChips.push({
      key: "phase",
      label: productPhaseFilter,
      clear: () => setProductPhaseFilter("all"),
    });
  }
  if (sprintFilter !== "all") {
    activeFilterChips.push({
      key: "sprint",
      label:
        sprintFilter === "none"
          ? "No sprint"
          : projectSprints.find((sprint) => sprint.id === sprintFilter)?.name || "Sprint",
      clear: () => setSprintFilter("all"),
    });
  }
  }

  const blockedCount = filtered.filter((item) => canonicalStatus(item) === "blocked").length;
  const priorityOneCount = filtered.filter((item) => priorityValue(effectivePriority(item, parentPool)) === "1").length;
  const overdueCount = filtered.filter(
    (item) => dueBucket(item.dueDate || item.targetDate) === "overdue",
  ).length;
  const summaryHasSignal = blockedCount + priorityOneCount + overdueCount > 0;

  return (
    <div className={`do-items-center ${isMyWork ? "is-my-work" : ""} ${savedView?.density === "compact" ? "is-view-compact" : ""} ${chromeCollapsed ? "is-focus" : ""} ${compact ? "is-compact" : ""} ${timelineMode ? "is-gantt-mode" : ""} ${ganttFocus ? "is-gantt-focus" : ""} ${notionSurface ? "is-notion-surface" : ""}`} data-testid="work-items-center">
      {pendingRemoval ? (
        <div className="cw-remove-dialog" role="dialog" aria-modal="true" aria-labelledby="cw-remove-title">
          <div>
            <h2 id="cw-remove-title">{tr("Delete", "Eliminar")} {title(pendingRemoval)} {tr("and its subtasks?", "y sus subtareas?")}</h2>
            <p>{childItemsOf(pendingRemoval).filter((child) => !isRemovedWorkItem(child)).length} {tr("subtasks will be deleted with it. Undo restores all of them.", "subtareas también se eliminarán. Deshacer las restaura todas.")}</p>
            <button type="button" onClick={() => setPendingRemoval(null)}>{tr("Cancel", "Cancelar")}</button>
            <button type="button" onClick={() => {
              const children = childItemsOf(pendingRemoval).filter((child) => !isRemovedWorkItem(child));
              const target = pendingRemoval;
              setPendingRemoval(null);
              softDeleteItems([target, ...children]);
            }}>{tr("Delete with subtasks", "Eliminar con subtareas")}</button>
          </div>
        </div>
      ) : null}
      {actionMenu && createPortal(
        <div
          className="do-quick-action-menu"
          data-testid="quick-action-menu"
          onClick={(event) => event.stopPropagation()}
          role="menu"
          style={{ top: actionMenu.y, left: actionMenu.x }}
        >
          {actionMenu.key ? (
            <button
              onClick={() => {
                if (actionMenu.scope === "row") {
                  setMyWorkRowActions((current) => removeQuickAction(current, actionMenu.key as RowQuickAction));
                } else {
                  setCreateQuickActions((current) => removeQuickAction(current, actionMenu.key as CreateQuickAction));
                }
                setActionMenu(null);
              }}
              role="menuitem"
              type="button"
            >
              {t("items.remove")}
            </button>
          ) : null}
          <button
            data-testid="quick-action-add"
            onClick={() => setActionMenu((current) => current ? { ...current, submenu: current.submenu === "add" ? null : "add" } : current)}
            role="menuitem"
            type="button"
          >
            {t("items.add")}
          </button>
          {actionMenu.submenu === "add" && (
            <div className="do-quick-action-submenu">
              {(actionMenu.scope === "row" ? hiddenRowActions : hiddenCreateActions).map((key) => (
                <button
                  key={key}
                  onClick={() => {
                    if (actionMenu.scope === "row") {
                      setMyWorkRowActions((current) => addQuickAction(current, key as RowQuickAction, ROW_QUICK_ACTIONS, (actionMenu.key || undefined) as RowQuickAction | undefined));
                    } else {
                      setCreateQuickActions((current) => addQuickAction(current, key as CreateQuickAction, CREATE_QUICK_ACTIONS, (actionMenu.key || undefined) as CreateQuickAction | undefined));
                    }
                    setActionMenu(null);
                  }}
                  type="button"
                >
                  {actionMenu.scope === "row"
                    ? ROW_QUICK_ACTION_LABELS[key as RowQuickAction]
                    : CREATE_QUICK_ACTION_LABELS[key as CreateQuickAction]}
                </button>
              ))}
              {(actionMenu.scope === "row" ? hiddenRowActions : hiddenCreateActions).length === 0 && <span>{tr("All visible", "Todos visibles")}</span>}
            </div>
          )}
          {actionMenu.key ? (
            <button
              data-testid="quick-action-move"
              onClick={() => setActionMenu((current) => current ? { ...current, submenu: current.submenu === "move" ? null : "move" } : current)}
              role="menuitem"
              type="button"
            >
              {tr("Move", "Mover")}
            </button>
          ) : null}
          {actionMenu.key && actionMenu.submenu === "move" && (
            <div className="do-quick-action-submenu">
              <button
                onClick={() => {
                  if (actionMenu.scope === "row") setMyWorkRowActions((current) => moveQuickAction(current, actionMenu.key as RowQuickAction, -1));
                  else setCreateQuickActions((current) => moveQuickAction(current, actionMenu.key as CreateQuickAction, -1));
                  setActionMenu(null);
                }}
                type="button"
              >
                {tr("Move left", "A la izquierda")}
              </button>
              <button
                onClick={() => {
                  if (actionMenu.scope === "row") setMyWorkRowActions((current) => moveQuickAction(current, actionMenu.key as RowQuickAction, 1));
                  else setCreateQuickActions((current) => moveQuickAction(current, actionMenu.key as CreateQuickAction, 1));
                  setActionMenu(null);
                }}
                type="button"
              >
                {tr("Move right", "A la derecha")}
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
      {!notionSurface && (
      <section className={`do-items-toolbar ${chromeCollapsed || timelineMode ? "is-compact" : ""}`}>
        {!chromeCollapsed && !timelineMode && (
          <label className="do-items-search">
            <Search size={14} />
            <input aria-label="Search work items" onChange={(event) => setQuery(event.target.value)} placeholder="Search items…" value={query} />
          </label>
        )}
        <datalist id="do-workspace-member-options">
          {owners.map((owner) => <option key={owner} value={owner} />)}
        </datalist>
        {!forceMode && (chromeCollapsed || compact || isMyWork ? (
          <label className="do-items-mode-select">
            <span className="sr-only">Work item view</span>
            <select
              aria-label="Work item view"
              onChange={(event) => {
                const next = event.target.value as WorkItemsViewMode;
                setMode(next);
                if (next === "kanban") setGroupBy("hierarchy");
              }}
              value={mode}
            >
              {!forceMode && <option value="list">List</option>}
              <option value="kanban">Kanban</option>
              <option value="calendar">Calendar</option>
              <option value="flow">Flow</option>
              {!forceMode && <option value="gantt">Gantt</option>}
              {!forceMode && <option value="epics">Epics</option>}
            </select>
          </label>
        ) : (
        <div className="do-items-mode" aria-label="Work item view">
          {!forceMode && <button aria-label="List view" className={mode === "list" ? "is-active" : ""} onClick={() => setMode("list")} type="button"><ListChecks size={14} /> List</button>}
          <button aria-label="Kanban view" className={`do-mobile-advanced ${mode === "kanban" ? "is-active" : ""}`} onClick={() => { setMode("kanban"); setGroupBy("hierarchy"); }} type="button"><Kanban size={14} /> Kanban</button>
          <button aria-label="Calendar view" className={`do-mobile-advanced ${mode === "calendar" ? "is-active" : ""}`} onClick={() => setMode("calendar")} type="button"><Calendar size={14} /> Calendar</button>
          <button aria-label="Flow analytics" className={`do-mobile-advanced ${mode === "flow" ? "is-active" : ""}`} onClick={() => setMode("flow")} type="button"><BarChart3 size={14} /> Flow</button>
          {!forceMode && <button aria-label="Gantt view" className={`do-mobile-advanced ${mode === "gantt" ? "is-active" : ""}`} onClick={() => setMode("gantt")} type="button"><CalendarRange size={14} /> Gantt</button>}
          {!forceMode && <button aria-label="Epics view" className={`do-mobile-advanced ${mode === "epics" ? "is-active" : ""}`} onClick={() => setMode("epics")} type="button">Epics</button>}
        </div>
        ))}
        {(mode === "kanban" || mode === "calendar") && (
          <div className="do-kanban-board-tools">
            <label>
              {tr("Swimlanes", "Carriles")}
              <select
                aria-label="Kanban swimlanes"
                data-testid="kanban-swimlane"
                onChange={(event) => setKanbanSwimlane(event.target.value as KanbanSwimlaneBy)}
                value={kanbanSwimlane}
              >
                {KANBAN_SWIMLANES.map((option) => <option key={option.key} value={option.key}>{localize(locale, option.label, ({ "No swimlanes": "Sin carriles", Project: "Proyecto", Assignee: "Responsable", Priority: "Prioridad" } as Record<string, string>)[option.label] || option.label)}</option>)}
              </select>
            </label>
            <div className="do-popover-anchor">
              <button
                aria-expanded={boardSettingsOpen}
                className={boardSettingsOpen ? "is-active" : ""}
                data-testid="kanban-board-settings"
                onClick={() => setBoardSettingsOpen((open) => !open)}
                type="button"
              >
                <SlidersHorizontal size={14} /> {tr("Board", "Tablero")}
              </button>
              {boardSettingsOpen && (
                <div className="do-popover do-kanban-settings" data-testid="kanban-settings">
                  <strong>{tr("WIP limits", "Límites de trabajo en curso")}</strong>
                  {KANBAN_COLUMNS.map((column) => (
                    <label key={column.key}>
                      {kanbanColumnLabels[column.key] || column.label}
                      <input
                        aria-label={`WIP limit for ${column.label}`}
                        inputMode="numeric"
                        min={0}
                        onChange={(event) => setKanbanWipLimits((current) => ({ ...current, [column.key]: Number(event.target.value) || 0 }))}
                        type="number"
                        value={kanbanWipLimits[column.key] || ""}
                      />
                    </label>
                  ))}
                  <strong>{tr("Column names", "Nombres de columnas")}</strong>
                  {KANBAN_COLUMNS.map((column) => (
                    <label key={`label-${column.key}`}>
                      {column.label}
                      <input
                        aria-label={`Rename ${column.label}`}
                        onChange={(event) => setKanbanColumnLabels((current) => ({ ...current, [column.key]: event.target.value }))}
                        placeholder={column.label}
                        value={kanbanColumnLabels[column.key] || ""}
                      />
                    </label>
                  ))}
                  <strong>{tr("Rules", "Reglas")}</strong>
                  <p className="do-kanban-rule-help">If this, then that — runs when a card is dropped into a column.</p>
                  {kanbanAutomations.map((rule) => (
                    <div className="do-kanban-rule" data-testid="kanban-rule" key={rule.id}>
                      <span>IF a card moves to</span>
                      <select
                        aria-label="Rule trigger column"
                        onChange={(event) => setKanbanAutomations((current) => current.map((candidate) => candidate.id === rule.id ? { ...candidate, whenColumn: event.target.value } : candidate))}
                        value={rule.whenColumn}
                      >
                        {KANBAN_COLUMNS.map((column) => <option key={column.key} value={column.key}>{kanbanColumnLabels[column.key] || column.label}</option>)}
                      </select>
                      <span>THEN assign to</span>
                      <select
                        aria-label="Rule assignee"
                        onChange={(event) => setKanbanAutomations((current) => current.map((candidate) => candidate.id === rule.id ? { ...candidate, setAssignee: event.target.value || undefined } : candidate))}
                        value={rule.setAssignee || ""}
                      >
                        <option value="">Keep assignee</option>
                        {owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}
                      </select>
                      <span>and set priority</span>
                      <select
                        aria-label="Rule priority"
                        onChange={(event) => setKanbanAutomations((current) => current.map((candidate) => candidate.id === rule.id ? { ...candidate, setPriority: event.target.value || undefined } : candidate))}
                        value={rule.setPriority || ""}
                      >
                        <option value="">Keep priority</option>
                        <option value="1">P1</option>
                        <option value="2">P2</option>
                        <option value="3">P3</option>
                        <option value="none">Clear</option>
                      </select>
                      <button aria-label="Remove rule" onClick={() => setKanbanAutomations((current) => current.filter((candidate) => candidate.id !== rule.id))} type="button">Remove</button>
                    </div>
                  ))}
                  <button
                    data-testid="kanban-add-rule"
                    onClick={() => setKanbanAutomations((current) => [...current, { id: `rule-${Date.now()}`, whenColumn: "in_progress" }])}
                    type="button"
                  >
                    Add rule
                  </button>
                </div>
              )}
            </div>
            {boardViewers.length > 0 && (
              <span className="do-kanban-viewers" data-testid="kanban-viewers">
                {boardViewers.map((viewer) => (
                  <em className="is-live" key={viewer.id} title={viewer.displayName}>{viewer.displayName.slice(0, 1)}</em>
                ))}
                viewing
              </span>
            )}
          </div>
        )}
        <div className="do-items-toolbar-actions">
          {!savedView && !externalFilterBar && <>
          <div className="do-popover-anchor">
            <button
              aria-expanded={viewsOpen}
              aria-label={tr("Views", "Vistas")}
              className={`do-icon-tool do-mobile-advanced ${viewsOpen ? "is-active" : ""}`}
              onClick={() => { setViewsOpen((o) => !o); setFilterOpen(false); setSortOpen(false); setFieldsOpen(false); }}
              title={tr("Views", "Vistas")}
              type="button"
            >
              <Eye size={15} />
              <span>{tr("Views", "Vistas")}</span>
            </button>
            {viewsOpen && (
              <div className="do-popover do-items-views-popover" role="menu">
                <button onClick={() => { setGroupBy("hierarchy"); setPrimarySort("priority"); setSecondarySort("due"); setMode("list"); setViewsOpen(false); }} type="button">Epic hierarchy</button>
                <button onClick={() => { setGroupBy("hierarchy"); setPrimarySort("priority"); setSecondarySort("due"); setMode("calendar"); setCalendarScale("month"); setViewsOpen(false); }} type="button">Calendar month</button>
                <button onClick={() => { setGroupBy("actionBoard"); setPrimarySort("priority"); setSecondarySort("due"); setMode("kanban"); setViewsOpen(false); }} type="button">Action Board</button>
                <button onClick={() => { setGroupBy("project"); setPrimarySort("project"); setSecondarySort("priority"); setViewsOpen(false); }} type="button">Project → priority</button>
                <button onClick={() => { setGroupBy("priority"); setPrimarySort("priority"); setSecondarySort("due"); setViewsOpen(false); }} type="button">Priority → date</button>
                <button onClick={() => { setGroupBy("priority"); setPrimarySort("priority"); setSecondarySort("project"); setViewsOpen(false); }} type="button">Priority → project</button>
                {savedItemViews.length > 0 && (
                  <>
                    <strong className="do-items-views-label">Saved views</strong>
                    {savedItemViews.map((saved) => (
                      <div className="do-items-saved-view" key={saved.name}>
                        <button onClick={() => applyItemView(saved.name)} type="button">{saved.name}</button>
                        <button aria-label={`Delete ${saved.name} view`} onClick={() => deleteItemView(saved.name)} type="button">Delete</button>
                      </div>
                    ))}
                  </>
                )}
                <form
                  className="do-items-save-view"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveItemView();
                  }}
                >
                  <label>
                    Name and save this view
                    <input
                      aria-label="Saved view name"
                      data-testid="item-view-name"
                      onChange={(event) => {
                        setItemViewName(event.target.value);
                        setViewSaveError("");
                        setViewSaveNotice("");
                      }}
                      placeholder="Backlog grooming"
                      value={itemViewName}
                    />
                  </label>
                  {viewSaveError ? <p className="do-items-view-error">{viewSaveError}</p> : null}
                  {viewSaveNotice ? <p className="do-items-view-notice">{viewSaveNotice}</p> : null}
                  <button data-testid="item-save-view" type="submit">Save view</button>
                </form>
                <button onClick={resetItemColumnWidths} type="button">Reset column widths</button>
                <button
                  onClick={() =>
                    visibleItemColumns.forEach((column) =>
                      updateItemColumnWidth(
                        column,
                        defaultItemColumnPixels[column],
                      ),
                    )
                  }
                  type="button"
                >
                  Apply default widths
                </button>
              </div>
            )}
          </div>
          <div className="do-popover-anchor">
            <button
              aria-expanded={fieldsOpen}
              aria-label={tr("Fields", "Campos")}
              className={`do-icon-tool do-mobile-advanced ${fieldsOpen ? "is-active" : ""}`}
              data-testid="item-fields-button"
              onClick={() => { setFieldsOpen((o) => !o); setViewsOpen(false); setFilterOpen(false); setSortOpen(false); }}
              title={tr("Fields", "Campos")}
              type="button"
            >
              <Settings2 size={15} />
              <span>{tr("Fields", "Campos")}</span>
            </button>
            {fieldsOpen && (
              <div className="do-popover do-fields-popover" data-testid="item-fields-picker" role="menu">
                <strong>{tr("Item fields", "Campos del ítem")}</strong>
                <span>{tr("Choose which attribute icons appear beside each title. Empty fields stay faded; filters still use every field.", "Elige los iconos que aparecen junto a cada título. Los campos vacíos se muestran atenuados; los filtros siguen usando todos los campos.")}</span>
                <div className="do-column-picker">
                  {selectableItemColumns().map((column) => (
                    <label key={column} className="do-column-toggle">
                      <input
                        aria-label={`${visibleItemColumns.includes(column) ? "Hide" : "Show"} ${itemColumnLabels[column]} field`}
                        checked={isMyWork ? myWorkRowActions.includes(column as RowQuickAction) : visibleItemColumns.includes(column)}
                        onChange={() => {
                          if (!isMyWork) {
                            toggleItemColumn(column);
                            return;
                          }
                          const action = column as RowQuickAction;
                          setMyWorkRowActions((current) => (
                            current.includes(action)
                              ? removeQuickAction(current, action)
                              : addQuickAction(current, action, ROW_QUICK_ACTIONS)
                          ));
                        }}
                        type="checkbox"
                      />
                      {itemColumnLabels[column]}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="do-popover-anchor">
            <button
              aria-expanded={filterPanelOpen}
              aria-label={tr("Filter", "Filtrar")}
              className={`do-icon-tool ${activeFilterChips.length || filterPanelOpen ? "is-active" : ""}`}
              data-testid="items-filter-button"
              onClick={() => { setFilterOpen((o) => !o); setSortOpen(false); setViewsOpen(false); setFieldsOpen(false); }}
              title={tr("Filter", "Filtrar")}
              type="button"
            >
              <SlidersHorizontal size={15} />
              <span>{tr("Filter", "Filtrar")}</span>
              {activeFilterChips.length > 0 && <em>{activeFilterChips.length}</em>}
            </button>
            {filterPanelOpen && !notionSurface && (
              <div className="do-popover do-filter-popover" data-testid="items-filter-popover">
                <label>
                  {tr("Add filter", "Agregar filtro")}
                  <select aria-label="Filter field" onChange={(event) => setFilterDraft(event.target.value)} value={filterDraft}>
                    <option value="project">{tr("Project", "Proyecto")}</option>
                    <option value="status">{tr("Status", "Estado")}</option>
                    <option value="priority">{tr("Priority", "Prioridad")}</option>
                    <option value="type">{tr("Type", "Tipo")}</option>
                    <option value="owner">{tr("Owner", "Responsable")}</option>
                    <option value="date">{tr("Date", "Fecha")}</option>
                    <option value="tag">{tr("Tag", "Etiqueta")}</option>
                    <option value="category">{tr("Category", "Categoría")}</option>
                    <option value="phase">{tr("Product phase", "Fase del producto")}</option>
                    <option value="sprint">Sprint</option>
                  </select>
                </label>
                {filterDraft === "project" && (
                  <select aria-label="Project filter" onChange={(event) => setProjectFilter(event.target.value)} value={projectFilter}>
                    <option value="all">{tr("All projects", "Todos los proyectos")}</option>
                    <option value="no_project">{NO_PROJECT_LABEL}</option>
                    {projects.map((project) => <option key={project.id} value={project.id}>{projectTitle(project)}</option>)}
                  </select>
                )}
                {filterDraft === "status" && (
                  <select aria-label="Status filter" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                    <option value="open">{tr("Open · hide done", "Abiertos · ocultar terminados")}</option>
                    <option value="all">{tr("All statuses", "Todos los estados")}</option>
                    {WORK_STATUS_KEYS.map((status) => <option key={status} value={status}>{displayStatus(status)}</option>)}
                  </select>
                )}
                {filterDraft === "priority" && (
                  <select aria-label="Priority filter" onChange={(event) => setPriorityFilter(event.target.value)} value={priorityFilter}>
                    <option value="all">{tr("Any priority", "Cualquier prioridad")}</option>
                    {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                )}
                {filterDraft === "type" && (
                  <select aria-label="Type filter" onChange={(event) => setTypeFilter(event.target.value)} value={typeFilter}>
                    <option value="all">{tr("Any type", "Cualquier tipo")}</option>
                    {pickerWorkTypes().map((kind) => <option key={kind} value={kind}>{workItemLabel(kind)}</option>)}
                  </select>
                )}
                {filterDraft === "owner" && (
                  <select aria-label="Owner filter" onChange={(event) => setOwnerFilter(event.target.value)} value={ownerFilter}>
                    <option value="all">{tr("Any owner", "Cualquier responsable")}</option>
                    {owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}
                  </select>
                )}
                {filterDraft === "date" && (
                  <select aria-label="Date filter" onChange={(event) => setDateFilter(event.target.value)} value={dateFilter}>
                    <option value="all">{tr("Any date", "Cualquier fecha")}</option>
                    {dueFilterOptions.map((option) => <option key={option} value={option}>{localize(locale, dueBucketLabels[option], (({ overdue: "Vencidos", today: "Hoy", this_week: "Esta semana", next_week: "Próxima semana", this_month: "Este mes", next_month: "Próximo mes", later: "Más adelante", unscheduled: "Sin fecha" } as Record<string, string>)[option] || dueBucketLabels[option]))}</option>)}
                  </select>
                )}
                {filterDraft === "tag" && (
                  <select aria-label="Tag filter" onChange={(event) => setTagFilter(event.target.value)} value={tagFilter}>
                    <option value="all">Any tag</option>
                    {tagFilterOptions(tags).map((tag) => <option key={tag.id} value={tag.id}>{tag.name || tag.id}</option>)}
                  </select>
                )}
                {filterDraft === "category" && (
                  <select aria-label="Work Category filter" onChange={(event) => setWorkCategoryFilter(event.target.value)} value={workCategoryFilter}>
                    <option value="all">Any category</option>
                    {WORK_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                )}
                {filterDraft === "phase" && (
                  <select aria-label="Product Phase filter" onChange={(event) => setProductPhaseFilter(event.target.value)} value={productPhaseFilter}>
                    <option value="all">Any product phase</option>
                    {PRODUCT_PHASES.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                  </select>
                )}
                {filterDraft === "sprint" && (
                  <select aria-label="Sprint filter" onChange={(event) => setSprintFilter(event.target.value)} value={sprintFilter}>
                    <option value="all">All sprints</option>
                    <option value="none">No sprint</option>
                    {projectSprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.name || "Sprint"}</option>)}
                  </select>
                )}
                <button
                  onClick={() => setFilterOpen(false)}
                  type="button"
                >
                  {tr("Close", "Cerrar")}
                </button>
              </div>
            )}
          </div>
          <div className="do-popover-anchor">
              <button
              aria-expanded={sortPanelOpen}
              aria-label={tr("Sort", "Ordenar")}
              className={`do-icon-tool ${sortPanelOpen ? "is-active" : ""}`}
              data-testid="items-sort-button"
              onClick={() => { setSortOpen((o) => !o); setFilterOpen(false); setViewsOpen(false); setFieldsOpen(false); }}
              title={tr("Sort", "Ordenar")}
              type="button"
            >
              <ArrowUpDown size={15} />
              <span>{tr("Sort", "Ordenar")}</span>
            </button>
            {sortPanelOpen && !notionSurface && (
              <div className="do-popover" data-testid="items-sort-popover">
                <p className="do-items-views-label">{tr("Two-level sort keeps Epic → Feature → PBI/Task → Sub Task nested. Dragging a row switches to Manual order.", "La ordenación de dos niveles mantiene la jerarquía Épica → Función → PBI/Tarea → Subtarea. Al arrastrar una fila se usa el orden manual.")}</p>
                {isMyWork ? (
                  <p className="do-items-views-label">{tr("Grouped by project.", "Agrupado por proyecto.")}</p>
                ) : (
                  <label>{tr("Group by", "Agrupar por")}<select aria-label={tr("Group by", "Agrupar por")} onChange={(event) => setGroupBy(event.target.value as GroupBy)} value={groupBy}><option value="hierarchy">{tr("Hierarchy", "Jerarquía")}</option><option value="actionBoard">{tr("Action Board", "Plan de acción")}</option><option value="status">{tr("Status", "Estado")}</option><option value="priority">{tr("Priority", "Prioridad")}</option><option value="project">{tr("Project", "Proyecto")}</option><option value="owner">{tr("Owner", "Responsable")}</option><option value="type">{tr("Type", "Tipo")}</option><option value="work_category">{tr("Work Category", "Categoría de trabajo")}</option><option value="product_phase">{tr("Product Phase", "Fase del producto")}</option><option value="tag">{tr("Tag", "Etiqueta")}</option><option value="due">{tr("Due date", "Fecha de entrega")}</option></select></label>
                )}
                <label>{tr("Primary sort", "Orden principal")}<select aria-label={tr("Primary sort", "Orden principal")} onChange={(event) => setPrimarySort(event.target.value as SortBy)} value={primarySort}>{sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
                <label>{tr("Then sort", "Luego ordenar")}<select aria-label={tr("Secondary sort", "Orden secundario")} onChange={(event) => setSecondarySort(event.target.value as SortBy)} value={secondarySort}>{sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              </div>
            )}
          </div>
          </>}
          {timelineMode ? (
            <div className="do-popover-anchor">
              <button
                aria-expanded={addItemOpen}
                aria-label="Add"
                className="do-button do-button-dark"
                onClick={() => { setAddItemOpen((o) => !o); setCreateAttr(null); }}
                type="button"
              >
                <Plus size={13} /> Add <ChevronDown size={12} />
              </button>
              {addItemOpen && (
                <div className="do-popover">
                  <button onClick={() => { setAddItemOpen(true); setCreateAttr(null); }} type="button">Add item</button>
                  <button
                    onClick={() => { setAddItemOpen(false); setPasteOpen(true); setPasteError(""); }}
                    type="button"
                  >
                    Paste bulk items
                  </button>
                  {onCreateSprint && (
                    <button onClick={() => { setAddItemOpen(false); setAddSprintOpen(true); }} type="button">
                      + Sprint
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <button aria-label={tr("Add item", "Agregar ítem")} className="cw-btn cw-btn-primary cw-btn-sm" onClick={() => { setAddItemOpen((o) => !o); setCreateAttr(null); }} type="button"><Plus size={13} /> {tr("Add item", "Agregar ítem")}</button>
              {!isMyWork && <button
                aria-label="Paste bulk items"
                className="do-button-secondary do-mobile-advanced"
                onClick={() => { setPasteOpen(true); setPasteError(""); }}
                type="button"
              >
                <Clipboard size={13} /> {tr("Paste bulk items", "Pegar varios ítems")}
              </button>}
              {!isMyWork && onCreateSprint && (
                <button aria-label={tr("Add sprint", "Agregar sprint")} className="do-button-secondary do-mobile-advanced" onClick={() => setAddSprintOpen((o) => !o)} type="button">+ Sprint</button>
              )}
            </>
          )}
          {isMyWork ? (
            <div className="do-popover-anchor">
              <button aria-expanded={moreActionsOpen} aria-label={tr("More item actions", "Más acciones del ítem")} className="do-items-focus-toggle" onClick={() => setMoreActionsOpen((open) => !open)} type="button"><MoreHorizontal size={15} /></button>
              {moreActionsOpen && <div className="do-popover do-items-more-popover" role="menu">
                <button onClick={() => { setPasteOpen(true); setPasteError(""); setMoreActionsOpen(false); }} type="button">{tr("Paste bulk items", "Pegar varios ítems")}</button>
                {onCreateSprint && <button onClick={() => { setAddSprintOpen(true); setMoreActionsOpen(false); }} type="button">{tr("New sprint", "Nuevo sprint")}</button>}
                {!savedView && <button onClick={() => { setFieldsOpen(true); setMoreActionsOpen(false); }} type="button">{tr("Customize fields", "Personalizar campos")}</button>}
                <button onClick={() => { setChromeCollapsed((collapsed) => !collapsed); setMoreActionsOpen(false); }} type="button">{chromeCollapsed ? tr("Show controls", "Mostrar controles") : tr("Focus list", "Enfocar lista")}</button>
              </div>}
            </div>
          ) : <button aria-label={chromeCollapsed ? tr("Show controls", "Mostrar controles") : tr("Focus list", "Enfocar lista")} className="do-items-focus-toggle" onClick={() => setChromeCollapsed((c) => !c)} title={chromeCollapsed ? tr("Show controls", "Mostrar controles") : tr("Focus list", "Enfocar lista")} type="button"><SlidersHorizontal size={13} /></button>}
        </div>
      </section>
      )}

      {notionSurface && (notionSearchOpen || filterPanelOpen || sortPanelOpen) && (
        <div className="do-notion-tools-panel" data-testid="notion-tools-panel">
          {notionSearchOpen && (
            <label className="do-items-search">
              <Search size={14} />
              <input
                aria-label="Search work items"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search items…"
                value={query}
              />
            </label>
          )}
          {filterPanelOpen && (
            <div className="do-popover do-filter-popover is-inline" data-testid="items-filter-popover">
              <label>
                Add filter
                <select aria-label="Filter field" onChange={(event) => setFilterDraft(event.target.value)} value={filterDraft}>
                  <option value="project">Project</option>
                  <option value="status">Status</option>
                  <option value="priority">Priority</option>
                  <option value="type">Type</option>
                  <option value="owner">Owner</option>
                  <option value="date">Date</option>
                  <option value="tag">Tag</option>
                  <option value="category">Category</option>
                  <option value="phase">Product phase</option>
                  <option value="sprint">Sprint</option>
                </select>
              </label>
              {filterDraft === "project" && (
                <select aria-label="Project filter" onChange={(event) => setProjectFilter(event.target.value)} value={projectFilter}>
                  <option value="all">All projects</option>
                  <option value="no_project">{NO_PROJECT_LABEL}</option>
                  {projects.map((project) => <option key={project.id} value={project.id}>{projectTitle(project)}</option>)}
                </select>
              )}
              {filterDraft === "status" && (
                <select aria-label="Status filter" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                  <option value="open">Open · hide done</option>
                  <option value="all">All statuses</option>
                  {WORK_STATUS_KEYS.map((status) => <option key={status} value={status}>{displayStatus(status)}</option>)}
                </select>
              )}
              {filterDraft === "priority" && (
                <select aria-label="Priority filter" onChange={(event) => setPriorityFilter(event.target.value)} value={priorityFilter}>
                  <option value="all">Any priority</option>
                  {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                </select>
              )}
              {filterDraft === "type" && (
                <select aria-label="Type filter" onChange={(event) => setTypeFilter(event.target.value)} value={typeFilter}>
                  <option value="all">Any type</option>
                  {pickerWorkTypes().map((kind) => <option key={kind} value={kind}>{workItemLabel(kind)}</option>)}
                </select>
              )}
              {filterDraft === "owner" && (
                <select aria-label="Owner filter" onChange={(event) => setOwnerFilter(event.target.value)} value={ownerFilter}>
                  <option value="all">Any owner</option>
                  {owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}
                </select>
              )}
              {filterDraft === "date" && (
                <select aria-label="Date filter" onChange={(event) => setDateFilter(event.target.value)} value={dateFilter}>
                  <option value="all">Any date</option>
                  {dueFilterOptions.map((option) => <option key={option} value={option}>{dueBucketLabels[option]}</option>)}
                </select>
              )}
              {filterDraft === "tag" && (
                <select aria-label="Tag filter" onChange={(event) => setTagFilter(event.target.value)} value={tagFilter}>
                  <option value="all">Any tag</option>
                  {tagFilterOptions(tags).map((tag) => <option key={tag.id} value={tag.id}>{tag.name || tag.id}</option>)}
                </select>
              )}
              {filterDraft === "category" && (
                <select aria-label="Work Category filter" onChange={(event) => setWorkCategoryFilter(event.target.value)} value={workCategoryFilter}>
                  <option value="all">Any category</option>
                  {WORK_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              )}
              {filterDraft === "phase" && (
                <select aria-label="Product Phase filter" onChange={(event) => setProductPhaseFilter(event.target.value)} value={productPhaseFilter}>
                  <option value="all">Any product phase</option>
                  {PRODUCT_PHASES.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                </select>
              )}
              {filterDraft === "sprint" && (
                <select aria-label="Sprint filter" onChange={(event) => setSprintFilter(event.target.value)} value={sprintFilter}>
                  <option value="all">All sprints</option>
                  <option value="none">No sprint</option>
                  {projectSprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.name || "Sprint"}</option>)}
                </select>
              )}
              <button
                onClick={() => {
                  setFilterOpen(false);
                  onNotionFilterOpenChange?.(false);
                }}
                type="button"
              >
                Close
              </button>
            </div>
          )}
          {sortPanelOpen && (
            <div className="do-popover is-inline" data-testid="items-sort-popover">
              <p className="do-items-views-label">Two-level sort keeps Epic → Feature → PBI/Task → Sub Task nested. Dragging a row switches to Manual order.</p>
              <label>Group by<select aria-label="Group by" onChange={(event) => setGroupBy(event.target.value as GroupBy)} value={groupBy}><option value="hierarchy">Hierarchy</option><option value="actionBoard">Action Board</option><option value="status">Status</option><option value="priority">Priority</option><option value="project">Project</option><option value="owner">Owner</option><option value="type">Type</option><option value="work_category">Work Category</option><option value="product_phase">Product Phase</option><option value="tag">Tag</option><option value="due">Due date</option></select></label>
              <label>Primary sort<select aria-label="Primary sort" onChange={(event) => setPrimarySort(event.target.value as SortBy)} value={primarySort}>{sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label>Then sort<select aria-label="Secondary sort" onChange={(event) => setSecondarySort(event.target.value as SortBy)} value={secondarySort}>{sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            </div>
          )}
          {activeFilterChips.length > 0 && (
            <div className="do-filter-chips" aria-label="Active filters">
              {activeFilterChips.map((chip) => (
                <button key={chip.key} onClick={chip.clear} type="button">{chip.label} <X size={12} /></button>
              ))}
              <button
                className="is-text"
                onClick={() => {
                  if (!activeProject) setProjectFilter("all");
                  setStatusFilter("open");
                  setPriorityFilter("all");
                  setTypeFilter("all");
                  setOwnerFilter("all");
                  setDateFilter("all");
                  setTagFilter("all");
                  setWorkCategoryFilter("all");
                  setProductPhaseFilter("all");
                  setSprintFilter("all");
                }}
                type="button"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}

      {!notionSurface && activeFilterChips.length > 0 && (
        <div className="do-filter-chips" aria-label="Active filters">
          {activeFilterChips.map((chip) => (
            <button key={chip.key} onClick={chip.clear} type="button">{chip.label} <X size={12} /></button>
          ))}
          <button className="is-text" onClick={() => { if (!activeProject) setProjectFilter("all"); setStatusFilter("open"); setPriorityFilter("all"); setTypeFilter("all"); setOwnerFilter("all"); setDateFilter("all"); setTagFilter("all"); setWorkCategoryFilter("all"); setProductPhaseFilter("all"); setSprintFilter("all"); }} type="button">Clear all</button>
        </div>
      )}

      {addItemOpen && (
        <section className="do-items-create is-quick-attrs" data-testid="item-create-form">
          <div className="do-item-attrs do-items-create-attrs">
            {(() => {
              const projectLabel = activeProject
                ? projectTitle(activeProject)
                : newProjectId
                  ? projectTitle(projects.find((project) => project.id === newProjectId) || createdProject || { title: "Project" })
                  : "No project / errand";
              const TypeIcon = WORK_ITEM_TYPE_ICONS[newType] || Target;
              const parentLabel = newParentId
                ? title(parentOptions.find((item) => item.id === newParentId) || { title: "Parent" })
                : canBeStandalone(newType)
                  ? "No parent"
                  : `Choose ${joinWorkItemTypeLabels(allowedParentKinds(newType))}`;
              const deliveryLabel = newDeliveryEntity || "Delivery entity";
              const open = (key: string) => createAttr === key;
              const toggle = (key: string) => {
                setOpenAttr(null);
                setCreateAttr((current) => (current === key ? null : key));
              };
              return (
                <>
                  {createQuickActions.includes("project") && (
                  <div
                    className={`do-item-attr ${newProjectId || activeProject ? "is-on" : "is-off"} ${open("project") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("project", event)}
                    style={{ order: createQuickActions.indexOf("project") }}
                  >
                    <button
                      aria-expanded={open("project")}
                      aria-label={`Project: ${projectLabel}`}
                      className={`do-item-meta-label is-project ${newProjectId || activeProject ? "" : "is-empty"}`}
                      data-testid="item-create-project"
                      disabled={Boolean(activeProject)}
                      onClick={() => { if (!activeProject) toggle("project"); }}
                      title={`Project: ${projectLabel}`}
                      type="button"
                    >
                      {projectLabel}
                    </button>
                    {open("project") && !activeProject && (
                      <div className="do-item-attr-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Project</strong>
                        <select
                          aria-label="New item project"
                          data-testid="item-create-project-select"
                          onChange={(event) => {
                            setNewProjectId(event.target.value);
                            setNewParentId("");
                          }}
                          value={newProjectId}
                        >
                          <option value="">No project</option>
                          {projects
                            .filter((project) => String(project.status || "").toLowerCase() !== "deleted")
                            .map((project) => (
                              <option key={project.id} value={project.id}>{projectTitle(project)}</option>
                            ))}
                          {createdProject && !projects.some((project) => project.id === createdProject.id) ? (
                            <option value={createdProject.id}>{createdProject.title}</option>
                          ) : null}
                        </select>
                        {onCreateProject ? (
                          <QuickAttrCreate
                            onCreate={async (name) => {
                              const id = String(await onCreateProject(name) || "").trim();
                              if (!id) throw new Error("Could not create the project.");
                              setCreatedProject({ id, title: name });
                              setNewProjectId(id);
                              setNewParentId("");
                            }}
                            placeholder="Create project"
                          />
                        ) : null}
                      </div>
                    )}
                  </div>
                  )}
                  {createQuickActions.includes("type") && (
                  <div
                    className={`do-item-attr is-on is-type ${open("type") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("type", event)}
                    style={{ order: createQuickActions.indexOf("type") }}
                  >
                    <button
                      aria-expanded={open("type")}
                      aria-label={`Type: ${workItemLabel(newType)}`}
                      className="do-item-attr-btn"
                      data-testid="item-create-type"
                      onClick={() => toggle("type")}
                      title={`Type: ${workItemLabel(newType)}`}
                      type="button"
                    >
                      <TypeIcon size={13} />
                    </button>
                    {open("type") && (
                      <div className="do-item-attr-pop do-items-create-type-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Type</strong>
                        <div className="do-items-create-type-grid" role="listbox" aria-label="Work item type">
                          {pickerWorkTypes(newType).map((kind) => {
                            const Icon = WORK_ITEM_TYPE_ICONS[kind] || Target;
                            return (
                              <button
                                aria-label={workItemLabel(kind)}
                                aria-selected={kind === newType}
                                className={kind === newType ? "is-active" : ""}
                                key={kind}
                                onClick={() => { setNewType(kind); setNewParentId(""); setCreateAttr(null); }}
                                role="option"
                                title={workItemLabel(kind)}
                                type="button"
                              >
                                <Icon size={13} />
                                <span>{workItemLabel(kind)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                  {createQuickActions.includes("parent") && (
                  <div
                    className={`do-item-attr is-parent ${newParentId ? "is-on" : "is-off"} ${open("parent") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("parent", event)}
                    style={{ order: createQuickActions.indexOf("parent") }}
                  >
                    <button
                      aria-expanded={open("parent")}
                      aria-label={`Parent: ${parentLabel}`}
                      className="do-item-attr-btn"
                      data-testid="item-create-parent"
                      disabled={newType === "epic"}
                      onClick={() => toggle("parent")}
                      title={`Parent: ${parentLabel}`}
                      type="button"
                    >
                      <GitBranch size={13} />
                    </button>
                    {open("parent") && (
                      <div className="do-item-attr-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Parent</strong>
                        <select
                          aria-label="New item parent"
                          disabled={newType === "epic"}
                          onChange={(event) => { setNewParentId(event.target.value); setCreateAttr(null); }}
                          value={newParentId}
                        >
                          <option value="">{canBeStandalone(newType) ? "No parent" : `Choose ${joinWorkItemTypeLabels(allowedParentKinds(newType))}`}</option>
                          {parentOptions.map((item) => <option key={item.id} value={item.id}>{workItemLabel(workItemKind(item))} · {title(item)}</option>)}
                        </select>
                        {newType !== "epic" && canBeStandalone(allowedParentKinds(newType)[0]) ? (
                          <QuickAttrCreate
                            onCreate={async (name) => {
                              const kind = allowedParentKinds(newType)[0];
                              const projectId = activeProject?.id || newProjectId || "";
                              const id = String(await onAddTask(projectId, name, "backlog", {
                                workItemType: kind,
                                itemType: kind,
                                taskType: kind,
                                type: kind,
                                ...parentLinkPatch(null),
                              }) || "").trim();
                              if (!id) throw new Error("Could not create the parent item.");
                              setCreatedParent({ id, title: name, projectId, workItemType: kind });
                              setNewParentId(id);
                            }}
                            placeholder={`Create ${workItemLabel(allowedParentKinds(newType)[0])}`}
                          />
                        ) : null}
                      </div>
                    )}
                  </div>
                  )}
                  {createQuickActions.includes("due") && (
                  <div
                    className={`do-item-attr ${newDueDate ? "is-on" : "is-off"} ${open("due") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("due", event)}
                    style={{ order: createQuickActions.indexOf("due") }}
                  >
                    <button
                      aria-expanded={open("due")}
                      aria-label={`Due date${newDueDate ? `: ${newDueDate}` : ""}`}
                      className={`do-item-meta-label is-due ${newDueDate ? "" : "is-empty"}`}
                      data-testid="item-create-due-btn"
                      onClick={() => toggle("due")}
                      title={newDueDate ? `Due: ${dueDateLabel(newDueDate)}` : "Due date"}
                      type="button"
                    >
                      {newDueDate ? dueDateLabel(newDueDate) : "No date"}
                    </button>
                    {open("due") && (
                      <div className="do-item-attr-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Due date</strong>
                        <input
                          aria-label="New item due date"
                          data-testid="item-create-due"
                          onChange={(event) => setNewDueDate(event.target.value)}
                          type="date"
                          value={newDueDate}
                        />
                      </div>
                    )}
                  </div>
                  )}
                  {createQuickActions.includes("assignee") && (
                  <div
                    className={`do-item-attr is-assignees ${newAssigneeIds.length ? "is-on" : "is-off"}`}
                    onContextMenu={(event) => openCreateMenu("assignee", event)}
                    style={{ order: createQuickActions.indexOf("assignee") }}
                  >
                    <MultiAssigneePicker
                      compact
                      label="Assignee"
                      maxSelections={1}
                      members={directoryMembers}
                      onInviteEmail={onInviteAssigneeEmail}
                      helperText="Choose the one person accountable for finishing this work."
                      onChange={(assigneeIds) => {
                        setNewAssigneeIds(assigneeIds);
                      }}
                      selectedIds={newAssigneeIds}
                      selectedNames={newAssigneeIds.map((id) =>
                        memberName(
                          directoryMembers.find((member) => member.id === id) || { id },
                        ),
                      )}
                      triggerTestId="item-create-assignee"
                    />
                  </div>
                  )}
                  {createQuickActions.includes("priority") && (
                  <div
                    className={`do-item-attr ${newPriority && newPriority !== "N/A" ? "is-on" : "is-off"} ${open("priority") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("priority", event)}
                    style={{ order: createQuickActions.indexOf("priority") }}
                  >
                    <button
                      aria-expanded={open("priority")}
                      aria-label={`Priority: ${newPriority}`}
                      className="do-item-attr-btn"
                      data-testid="item-create-priority-btn"
                      onClick={() => toggle("priority")}
                      title={`Priority: ${newPriority}`}
                      type="button"
                    >
                      <Flag size={13} />
                    </button>
                    {open("priority") && (
                      <div className="do-item-attr-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Priority</strong>
                        <select
                          aria-label="New item priority"
                          data-testid="item-create-priority"
                          onChange={(event) => { setNewPriority(event.target.value); setCreateAttr(null); }}
                          value={newPriority}
                        >
                          {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  )}
                  {createQuickActions.includes("delivery") && (
                  <div
                    className={`do-item-attr ${newDeliveryEntity ? "is-on" : "is-off"} ${open("delivery") ? "is-open" : ""}`}
                    onContextMenu={(event) => openCreateMenu("delivery", event)}
                    style={{ order: createQuickActions.indexOf("delivery") }}
                  >
                    <button
                      aria-expanded={open("delivery")}
                      aria-label={`Delivery entity: ${deliveryLabel}`}
                      className="do-item-attr-btn"
                      data-testid="item-create-delivery-btn"
                      onClick={() => toggle("delivery")}
                      title={`Delivery: ${deliveryLabel}`}
                      type="button"
                    >
                      <Globe size={13} />
                    </button>
                    {open("delivery") && (
                      <div className="do-item-attr-pop" onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
                        <strong>Delivery entity</strong>
                        <select
                          aria-label="New item delivery entity"
                          data-testid="item-create-delivery"
                          onChange={(event) => { setNewDeliveryEntity(event.target.value); setCreateAttr(null); }}
                          value={newDeliveryEntity}
                        >
                          <option value="">Delivery entity</option>
                          {deliveryEntityOptions.map((name) => <option key={name} value={name}>{name}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  )}
                  {hiddenCreateActions.length > 0 && (
                    <button
                      aria-label={t("items.add")}
                      className="do-item-attr-btn"
                      data-testid="create-quick-actions-add"
                      onClick={(event) => {
                        event.stopPropagation();
                        const rect = event.currentTarget.getBoundingClientRect();
                        setActionMenu({ scope: "create", key: "", x: rect.left, y: rect.bottom + 4, submenu: "add" });
                      }}
                      style={{ order: 80 }}
                      title={t("items.add")}
                      type="button"
                    >
                      <Plus size={13} />
                    </button>
                  )}
                </>
              );
            })()}
          </div>
          <div className="do-ai-create-field">
            <input
              aria-label="New work item title"
              onChange={(event) => setNewTitle(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && createItem()}
              placeholder={`Add ${workItemLabel(newType)}...`}
              value={newTitle}
            />
            <AiRewriteButton
              context={{ itemType: newType, project: currentProject ? projectTitle(currentProject) : "No project" }}
              fieldKind="work_item_title"
              onRewrite={setNewTitle}
              text={newTitle}
            />
          </div>
          {!canBeStandalone(newType) && !validCreateParent ? (
            <small role="status">Choose a {joinWorkItemTypeLabels(allowedParentKinds(newType))} parent before adding this item.</small>
          ) : null}
          <button disabled={!canCreate} onClick={createItem} type="button"><Plus size={13} /> Add</button>        </section>
      )}
      {addSprintOpen && onCreateSprint && (
        <section className="do-items-create">
          {!activeProject && (
            <select aria-label="New sprint project" onChange={(event) => setNewProjectId(event.target.value)} value={newProjectId}>
              <option value="">Choose project</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{projectTitle(project)}</option>)}
            </select>
          )}
          <input aria-label="New sprint name" onChange={(event) => setSprintName(event.target.value)} placeholder="Sprint name" value={sprintName} />
          <button
            disabled={!sprintName.trim() || !(activeProject?.id || newProjectId)}
            onClick={async () => {
              const projectId = activeProject?.id || newProjectId;
              if (!projectId) return;
              await onCreateSprint({ name: sprintName.trim(), projectId, status: "planning" });
              setSprintName("");
              setAddSprintOpen(false);
            }}
            type="button"
          >
            <Plus size={13} /> Create sprint
          </button>
        </section>
      )}

      {pasteOpen && (
        <div aria-label="Paste bulk items" aria-modal="true" className="do-skill-layer" role="dialog">
          <section className="do-skill-modal do-paste-modal">
            <header className="do-skill-head">
              <div className="do-skill-title">
                <span><Clipboard size={18} /></span>
                <div>
                  <small>{activeProject ? projectTitle(activeProject) : "My Work"}</small>
                  <h2>Paste bulk items</h2>
                  <p>
                    Each line becomes a PBI/Task{activeProject ? " on this project" : " as a general item"}.
                    Indent with Tab (or two spaces) to create a subtask under the line above.
                  </p>
                </div>
              </div>
              <button aria-label="Close paste bulk items" onClick={() => setPasteOpen(false)} type="button"><X size={18} /></button>
            </header>
            <div className="do-skill-body">
              <label className="do-skill-field">
                <span>Item list</span>
                <textarea
                  aria-label="Bulk item list"
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder={"Launch checkout\n\tMap payment errors\n\tWrite retry copy\nPilot store"}
                  value={pasteText}
                />
                <small>
                  {pasteCounts.pbis} PBI/Task{pasteCounts.pbis === 1 ? "" : "s"}
                  {pasteCounts.subtasks ? ` · ${pasteCounts.subtasks} subtask${pasteCounts.subtasks === 1 ? "" : "s"}` : ""}
                  {activeProject ? ` · ${projectTitle(activeProject)}` : " · general items"}
                </small>
              </label>
              {pasteError && <p className="do-skill-error">{pasteError}</p>}
            </div>
            <footer className="do-skill-foot">
              <span>Paste from a doc, chat, or spreadsheet. Tabs keep the hierarchy.</span>
              <div>
                <button onClick={() => setPasteOpen(false)} type="button">Cancel</button>
                <button
                  className="do-skill-create"
                  disabled={!pasteTree.length || pasteSaving}
                  onClick={createBulkItems}
                  type="button"
                >
                  {pasteSaving ? "Adding..." : "Add items"}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {selectedBulkIds.length > 0 && (
        <section className="do-items-bulk do-items-bulk-compact do-mobile-advanced" aria-label="Bulk actions">
          <div className="do-items-bulk-lead">
            <strong><CheckSquare size={14} /> {selectedBulkIds.length} selected</strong>
            {bulkProgress ? (
              <span className="do-items-bulk-progress" role="status">
                {bulkProgress.label} {bulkProgress.completed}/{bulkProgress.total}
              </span>
            ) : bulkFeedback ? (
              <span className="do-items-bulk-feedback" role="status">{bulkFeedback}</span>
            ) : null}
            <button
              aria-label="Clear selection"
              className="do-items-bulk-close"
              disabled={Boolean(bulkProgress)}
              onClick={() => setSelectedBulkIds([])}
              type="button"
            ><X size={14} /></button>
          </div>
          <div className="do-items-bulk-actions">
            {renderSelectAll("items-select-all-bulk")}
            <details className="do-items-bulk-menu">
              <summary>Status <ChevronDown size={13} /></summary>
              <div className="do-items-bulk-popover">
                <select aria-label="Bulk status" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkStatus(event.target.value)} value={bulkStatus}>{WORK_STATUS_KEYS.map((status) => <option key={status} value={status}>{displayStatus(status)}</option>)}</select>
                <button disabled={Boolean(bulkProgress)} onClick={() => void updateBulk({ status: bulkStatus }, "Updating status")} type="button">Apply</button>
              </div>
            </details>
            <details className="do-items-bulk-menu">
              <summary>Assignee <ChevronDown size={13} /></summary>
              <div className="do-items-bulk-popover">
                <select aria-label="Bulk assignee" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkAssigneeId(event.target.value)} value={bulkAssigneeId}>
                  <option value="">Choose person</option>
                  <option value="none">Unassigned</option>
                  {directoryMembers.map((member) => <option key={member.id} value={member.id}>{memberName(member)}</option>)}
                </select>
                <button
                  disabled={!bulkAssigneeId || Boolean(bulkProgress)}
                  onClick={() => {
                    const member = directoryMembers.find((item) => item.id === bulkAssigneeId);
                    const patch = bulkAssigneeId === "none" || !member
                      ? { assigneeIds: [], assignees: [], owner: "", assignee: "", assigneeId: "" }
                      : assignmentFieldsFromMembers([member as any]);
                    void updateBulk(patch, bulkAssigneeId === "none" ? "Removing assignee" : `Assigning ${memberName(member!)}`);
                  }}
                  type="button"
                >{bulkAssigneeId === "none" ? "Unassign" : "Assign"}</button>
              </div>
            </details>
            <details className="do-items-bulk-menu">
              <summary>Due date <ChevronDown size={13} /></summary>
              <div className="do-items-bulk-popover">
                <input aria-label="Bulk due date" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkDueDate(event.target.value)} type="date" value={bulkDueDate} />
                <button disabled={!bulkDueDate || Boolean(bulkProgress)} onClick={() => void updateBulk(dueDateTimingPatch(bulkDueDate), "Updating due date")} type="button">Apply</button>
                <button className="is-quiet" disabled={Boolean(bulkProgress)} onClick={() => void updateBulk(dueDateTimingPatch(null), "Clearing due date")} type="button">Clear date</button>
              </div>
            </details>
            <details className="do-items-bulk-menu">
              <summary>More <MoreHorizontal size={14} /></summary>
              <div className="do-items-bulk-popover is-wide">
                <label><span>Priority</span><select aria-label="Bulk priority" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkPriority(event.target.value)} value={bulkPriority}>{priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select><button disabled={Boolean(bulkProgress)} onClick={() => void updateBulk({ priority: bulkPriority === "N/A" ? null : bulkPriority }, "Updating priority")} type="button">Apply</button></label>
                {onCreateSprint && <label><span>Sprint</span><select aria-label="Bulk sprint" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkSprintId(event.target.value)} value={bulkSprintId}><option value="">Choose sprint</option><option value="none">Remove sprint</option>{projectSprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.name || "Sprint"}</option>)}</select><button disabled={!bulkSprintId || Boolean(bulkProgress)} onClick={() => void updateBulk({ sprintId: bulkSprintId === "none" ? null : bulkSprintId }, "Updating sprint")} type="button">Apply</button></label>}
                <label><span>{tr("Project", "Proyecto")}</span><select aria-label={tr("Bulk project", "Proyecto en lote")} disabled={Boolean(bulkProgress)} onChange={(event) => setBulkProjectId(event.target.value)} value={bulkProjectId}><option value="">{tr("Choose project", "Elegir proyecto")}</option><option value="none">{tr("Remove from project", "Quitar del proyecto")}</option>{projects.filter((project) => !isRemovedWorkItem(project)).map((project) => <option key={project.id} value={project.id}>{project.title || project.name}</option>)}</select><button disabled={Boolean(bulkProgress) || (bulkProjectId !== "none" && !projects.some((project) => project.id === bulkProjectId && !isRemovedWorkItem(project)))} onClick={() => void updateBulk({ projectId: bulkProjectId === "none" ? null : bulkProjectId }, tr("Moving items", "Moviendo ítems"))} type="button">{tr("Assign to project", "Asignar a proyecto")}</button></label>
                <label><span>Share</span><select aria-label="Share item with colleague" disabled={Boolean(bulkProgress)} onChange={(event) => setBulkShareId(event.target.value)} value={bulkShareId}><option value="">Choose person</option>{directoryMembers.map((member) => <option key={`share-${member.id}`} value={member.id}>{memberName(member)}</option>)}</select><button disabled={!bulkShareId || Boolean(bulkProgress)} onClick={() => void shareBulkItems()} type="button">Share</button></label>
                <button className="is-danger" disabled={Boolean(bulkProgress)} onClick={() => void updateBulk({ status: "archived" }, "Archiving")} type="button">Archive selected</button>
              </div>
            </details>
          </div>
        </section>
      )}

      {bulkShareNotice ? <p role="status">{bulkShareNotice}</p> : null}

      {pendingCompletions.length > 0 && <p role="status">Saving {pendingCompletions.length} status change(s) — awaiting server confirmation.</p>}
      {mode !== "kanban" && kanbanError ? <p className="do-signin-error" role="alert">{kanbanError}</p> : null}
      <div className={`do-items-layout${mode === "gantt" && selectedItem ? " has-timeline-detail" : ""}`}>
        <section className={`do-items-workspace is-${mode}`}>
          {!notionSurface && (
          <div className="do-items-summary">
            {filtered.length > 0 && (
              <button
                className="do-items-select-all-label"
                data-testid="items-select-all-summary"
                disabled={visibleBulkIds.length === 0}
                onClick={toggleSelectAllVisible}
                type="button"
              >
                <span className={selectAllClass} aria-hidden="true">{selectAllIcon}</span>
                Select all
              </button>
            )}
            {(summaryHasSignal || filtered.length > 0) && (
              <span>
                <strong>{filtered.length}</strong> shown
                {summaryHasSignal && (
                  <>
                    {" · "}
                    {blockedCount > 0 && <><strong>{blockedCount}</strong> blocked </>}
                    {priorityOneCount > 0 && <><strong>{priorityOneCount}</strong> P1 </>}
                    {overdueCount > 0 && <><strong>{overdueCount}</strong> overdue</>}
                  </>
                )}
              </span>
            )}
          </div>
          )}
          {mode === "list" && !notionSurface && (
            <div className="do-tree-level-bar" data-testid="tree-level-bar">
              <label>
                <span className="sr-only">{tr("Hierarchy level", "Nivel de jerarquía")}</span>
                <select
                  aria-label={tr("Hierarchy level", "Nivel de jerarquía")}
                  data-testid="tree-level-select"
                  onChange={(event) => setTreeLevel(event.target.value as TreeExpandLevel)}
                  value={treeLevel}
                >
                  <option value="epic">{tr("Epic", "Épica")}</option>
                  <option value="feature">{tr("Feature", "Funcionalidad")}</option>
                </select>
              </label>
              <button
                data-testid="tree-expand-level"
                disabled={levelSections.length === 0}
                onClick={() => setTreeLevelOpen("expand")}
                type="button"
              >
                {tr("Expand", "Expandir")}
              </button>
              <button
                data-testid="tree-collapse-level"
                disabled={levelSections.length === 0}
                onClick={() => setTreeLevelOpen("collapse")}
                type="button"
              >
                {tr("Collapse", "Contraer")}
              </button>
            </div>
          )}
          {mode === "list" && !notionSurface && renderColumnHeader()}
          {externalDoneToggle ? null : (
          <button
            aria-pressed={showCompleted}
            className={`do-button-secondary${showCompleted ? " is-active" : ""}`}
            data-testid="show-completed-toggle"
            onClick={() => toggleDoneVisibility(doneScope)}
            type="button"
          >
            {showCompleted ? tr("Hide completed", "Ocultar terminados") : tr("Show completed", "Mostrar terminados")}
          </button>
          )}
          {mode === "flow" ? renderAnalytics() : mode === "gantt" ? renderGantt() : mode === "epics" ? renderGantt(filtered.filter((item) => workItemKind(item) === "epic")) : mode === "kanban" ? renderKanban() : mode === "calendar" ? renderCalendar() : notionSurface && mode === "list" ? (
            <NotionProjectTable
              createDisabled={projectCreateBlocked}
              createDisabledReason="This project is in Deleted. Restore it to add items."
              hierarchyPool={parentPool}
              onAddItem={(title, patch) => {
                if (!activeProject?.id || projectCreateBlocked) return;
                void onAddTask(activeProject.id, title, "backlog", {
                  workItemType: "pbi",
                  ...(patch || {}),
                });
              }}
              onReorderPeers={(draggedId, targetId, peers) => reorderItem(draggedId, targetId, peers)}
              onSelectItem={(id) => onSelectItem(id)}
              onUpdateTask={onUpdateTask}
              renderAttrs={(item) => renderAttributeIcons(item)}
              selectedItemId={selectedItemId}
              sprints={sprints}
              tasks={filtered}
            />
          ) : effectiveGroupBy === "hierarchy" ? renderHierarchy() : (
            <div className="do-items-groups">
              {(isMyWork && effectiveGroupBy === "project" ? (() => {
                const renderProjectSection = (section: (typeof myWorkSections)[number]) => {
                const group = section.label;
                const items = section.items;
                const collapsed = collapsedGroups.includes(section.id);
                return (
                  <section
                    className={`do-items-group${dragOverSectionId === section.id ? " is-section-over" : ""}`}
                    data-section-id={section.id}
                    data-testid="my-work-project-section"
                    key={section.id}
                    onDragOver={(event) => {
                      if (classificationGroup || !dragRef.current) return;
                      event.preventDefault();
                      setDragOverSectionId(section.id);
                    }}
                    onDragLeave={() => setDragOverSectionId((current) => current === section.id ? null : current)}
                    onDrop={(event) => {
                      if (classificationGroup) return;
                      event.preventDefault();
                      const drag = dragFromEvent(event);
                      setDragOverSectionId(null);
                      if (!drag || drag.id === section.id) {
                        clearItemDrag();
                        return;
                      }
                      if (drag.kind === "section") {
                        const visual = myWorkSections.map((entry) => entry.id);
                        saveSectionOrder(reorderIds(visual, drag.id, section.id));
                        clearItemDrag();
                        return;
                      }
                      const dragged = findPoolItem(drag.id);
                      const fromSection = sectionIdForProject(hierarchyRoot(dragged, parentPool)?.projectId);
                      if (fromSection === section.id || !section.canReceive) {
                        clearItemDrag();
                        return;
                      }
                      const roots = sortHierarchySiblings(hierarchyRoots(items), compareVisibleSiblings);
                      void relocateItemToProject(drag.id, section.projectId, roots, null)
                        .then(() => setKanbanError(""))
                        .catch((reason) => setKanbanError(reason instanceof Error ? reason.message : "Could not move this item."))
                        .finally(clearItemDrag);
                    }}
                  >
                    <div className="do-items-section-head do-my-work-section-head">
                      {!classificationGroup && <button
                        aria-label={`Drag to reorder ${group}`}
                        className="do-items-drag-handle"
                        data-testid="my-work-section-drag"
                        draggable
                        onDragEnd={endItemDrag}
                        onDragStart={(event) => {
                          dragRef.current = { kind: "section", id: section.id };
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", `section:${section.id}`);
                        }}
                        title="Drag to reorder this project"
                        type="button"
                      >
                        <GripVertical size={14} />
                      </button>}
                      <button aria-expanded={!collapsed} className="do-items-section-toggle" onClick={() => toggleGroup(section.id)} type="button">
                        <ChevronDown className={collapsed ? "is-collapsed" : ""} size={13} />
                        <strong>{group}</strong>
                        <span>{items.length}</span>
                      </button>
                    </div>
                    {!collapsed && items.length > 0 && renderForest(items, { id: section.id, projectId: section.projectId })}
                    {!collapsed && items.length === 0 && (
                      <p className="do-items-section-empty">Drop an item here to remove it from its project.</p>
                    )}
                  </section>
                );
                };
                return classificationGroup
                  ? [...myWorkClassificationBlocks].map(([key, block]) => (
                    <ViewGroupBlock
                      key={blockKey(key)}
                      label={block.label}
                      summary={itemCountLabel(block.count)}
                      open={!collapsedGroups.includes(blockKey(key))}
                      onToggle={() => toggleGroup(blockKey(key))}
                    >
                      {block.sections.map(renderProjectSection)}
                    </ViewGroupBlock>
                  ))
                  : myWorkSections.map(renderProjectSection);
              })() : Object.entries(grouped).sort(([left], [right]) => {
                const leftIndex = groupSortIndex(effectiveGroupBy, left);
                const rightIndex = groupSortIndex(effectiveGroupBy, right);
                if (leftIndex !== rightIndex) return leftIndex - rightIndex;
                return left.localeCompare(right);
              }).map(([group, items]) => {
                const projectMatch = effectiveGroupBy === "project"
                  ? (group === NO_PROJECT_LABEL
                    ? null
                    : projects.find((project) => projectTitle(project) === group && String(project.status || "").toLowerCase() !== "deleted"))
                  : null;
                const section = effectiveGroupBy === "project"
                  ? {
                      id: group === NO_PROJECT_LABEL ? NO_PROJECT_SECTION : String(projectMatch?.id || group),
                      projectId: group === NO_PROJECT_LABEL ? null : projectMatch?.id ? String(projectMatch.id) : null,
                    }
                  : undefined;
                if (isMyWork && !section) return (
                  <ViewGroupBlock
                    key={blockKey(group)}
                    label={group}
                    summary={itemCountLabel(items.length)}
                    open={!collapsedGroups.includes(blockKey(group))}
                    onToggle={() => toggleGroup(blockKey(group))}
                  >
                    {renderForest(items)}
                  </ViewGroupBlock>
                );
                return (
                <section
                  className={`do-items-group${section && dragOverSectionId === section.id ? " is-section-over" : ""}`}
                  data-section-id={section?.id}
                  data-testid="my-work-project-section"
                  key={group}
                  onDragOver={section ? (event) => {
                    if (!dragRef.current) return;
                    event.preventDefault();
                    setDragOverSectionId(section.id);
                  } : undefined}
                  onDrop={section ? (event) => {
                    event.preventDefault();
                    const drag = dragFromEvent(event);
                    setDragOverSectionId(null);
                    if (!drag || drag.kind !== "item" || drag.id === section.id) {
                      clearItemDrag();
                      return;
                    }
                    const dragged = findPoolItem(drag.id);
                    const fromSection = sectionIdForProject(hierarchyRoot(dragged, parentPool)?.projectId);
                    if (fromSection === section.id) {
                      clearItemDrag();
                      return;
                    }
                    const roots = sortHierarchySiblings(hierarchyRoots(items), compareVisibleSiblings);
                    void relocateItemToProject(drag.id, section.projectId, roots, null)
                      .then(() => {
                        if (primarySort !== "rank") setPrimarySort("rank");
                        setKanbanError("");
                      })
                      .catch((reason) => setKanbanError(reason instanceof Error ? reason.message : "Could not move this item."))
                      .finally(clearItemDrag);
                  } : undefined}
                >
                  <button className="do-items-section-head" onClick={() => toggleGroup(group)} type="button"><ChevronDown className={collapsedGroups.includes(group) ? "is-collapsed" : ""} size={13} /><strong>{group}</strong><span>{items.length}</span></button>
                  {!collapsedGroups.includes(group) && renderForest(items, section)}
                </section>
                );
              }))}
              {filtered.length === 0 && (
                <div className="do-items-empty">
                  <ListChecks size={24} />
                  <strong>No items here yet</strong>
                  <span>Create the first item to start this backlog.</span>
                  <button
                    className="do-button do-button-dark"
                    onClick={() => setAddItemOpen(true)}
                    type="button"
                  >
                    Create first item
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {selectedItem && (isItemModalV2Enabled() || mode === "gantt") && renderItemEditor(
          <ItemModal
            key={selectedItem.id}
            docked={mode === "gantt"}
            layout={mode === "gantt" ? "panel" : undefined}
            actionBoardBucketLabel={displayDueBucket(selectedItem)}
            clientEntityOptions={clientEntityOptions}
            clientEntityValue={clientEntity(selectedItem, projects)}
            deleteImpact={[
              `${checklistItems(selectedItem).length} checklist item(s)`,
              `${(hierarchyTasks || tasks).filter((candidate) => parentId(candidate) === selectedItem.id).length} child item(s)`,
              "Item is archived (not hard-deleted) and can be restored from Deleted filters when available",
            ]}
            deliveryEntityOptions={deliveryEntityOptions}
            deliveryEntityValue={deliveryEntity(selectedItem, projects)}
            item={selectedItem}
            itemKey={String(selectedItem.projectKey || selectedItem.key || selectedItem.id || "").slice(0, 24)}
            onArchive={() => void archiveItem(selectedItem)}
            onDuplicate={() => void duplicateItem(selectedItem)}
            onAskOdysseus={() =>
              onAskOdysseus
                ? onAskOdysseus(selectedItem)
                : onAsk(`Help me move this work item forward: ${title(selectedItem)}`)
            }
            onChangeType={(kind) => changeItemType(selectedItem, kind)}
            onClose={() => onSelectItem(null)}
            onCreateControlledOption={onCreateControlledOption}
            onInviteAssigneeEmail={onInviteAssigneeEmail}
            onOpenCollab={
              currentProject && onOpenCollabProject
                ? () => onOpenCollabProject(currentProject.id)
                : undefined
            }
            onOpenParent={(id) => onSelectItem(id)}
            onOpenProjectConsole={
              currentProject ? () => onOpenProjectConsole(currentProject) : undefined
            }
            onStatusChanged={(entry, nextStatus) => {
              if (!user || !workspaceId) return;
              const blocked = nextStatus === "blocked" || kanbanColumnForStatus(nextStatus) === "blocked";
              void emitDomainEvent({
                workspaceId,
                userId: user.uid,
                eventType: blocked ? "item.blocked" : "item.status_changed",
                entityType: "task",
                entityId: String(entry.id),
                projectId: entry.projectId || currentProject?.id || null,
                meta: { status: nextStatus },
              });
            }}
            onUpdateTask={onUpdateTask}
            onAddSubtask={workItemKind(selectedItem) === "pbi" ? (subtaskTitle) => {
              const projectId = String(selectedItem.projectId || "");
              void onAddTask(projectId, subtaskTitle, "backlog", {
                workItemType: "subtask",
                itemType: "subtask",
                taskType: "subtask",
                ...parentLinkPatch(selectedItem),
                order: (hierarchyTasks || tasks).filter((candidate) => parentId(candidate) === selectedItem.id).length,
              });
            } : undefined}
            onToggleSubtask={(id, done) => {
              void onUpdateTask(id, { status: done ? "done" : "backlog", completedAt: done ? new Date().toISOString() : null });
            }}
            parentBreadcrumb={(() => {
              const crumbs: Array<{ id: string; title: string; kind: string }> = [];
              let cursor = findPoolItem(parentId(selectedItem));
              let guard = 0;
              while (cursor && guard < 4) {
                crumbs.unshift({
                  id: String(cursor.id),
                  title: title(cursor),
                  kind: workItemKind(cursor),
                });
                cursor = findPoolItem(parentId(cursor));
                guard += 1;
              }
              return crumbs;
            })()}
            parentEditor={renderParentEditor(selectedItem)}
            projects={projects}
            rejectStatusMove={(entry, nextStatus) =>
              rejectWipMove(entry, kanbanColumnForStatus(nextStatus))
            }
            sprints={sprints}
            subtaskItems={(hierarchyTasks || tasks).filter(
              (candidate) => parentId(candidate) === selectedItem.id,
            )}
            tags={tags}
            tasks={tasks}
            workspaceMembers={workspaceMembers}
            notebookEntries={notebookEntries}
            onOpenNote={onOpenNote}
            workspaceTables={workspaceTables}
            workspaceRecords={workspaceRecords}
            onOpenRecord={onOpenRecord}
          />,
        )}

        {selectedItem && !isItemModalV2Enabled() && mode !== "gantt" && createPortal(
          <div
            className="do-item-modal-backdrop"
            data-testid="item-expanded-modal"
            onClick={() => onSelectItem(null)}
          >
            <aside
              aria-label={`${workItemLabel(workItemKind(selectedItem))} expanded view`}
              className="do-item-detail do-item-modal"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
            >
            <div className="do-item-detail-head">
              <div className="do-item-type-select-wrap">
                <label className="do-item-type-select-label" htmlFor="item-assign-type-legacy">
                  Type
                </label>
                <select
                  aria-label="Item type"
                  data-testid="item-assign-type"
                  id="item-assign-type-legacy"
                  onChange={(event) => changeItemType(selectedItem, event.target.value as WorkItemKind)}
                  value={workItemKind(selectedItem)}
                >
                  {pickerWorkTypes(workItemKind(selectedItem)).map((kind) => (
                    <option key={kind} value={kind}>{workItemLabel(kind)}</option>
                  ))}
                </select>
              </div>
              <div className="do-item-detail-head-actions">
                <RoutineLaunchButton
                  compact
                  scope={{
                    entityType: "task",
                    entityId: String(selectedItem.id),
                    entityTitle: title(selectedItem),
                  }}
                  testId="item-routine-button"
                />
                {renderDeleteButton(selectedItem)}
                <button aria-label="Close item detail" className="do-icon-button" onClick={() => onSelectItem(null)} title="Close" type="button"><X size={14} /></button>
              </div>
            </div>
            <div className="do-ai-inline-field"><InlineText ariaLabel="Selected item title" onCommit={(next) => next && onUpdateTask(selectedItem.id, { title: next })} value={title(selectedItem)} /><AiRewriteButton context={{ itemType: workItemKind(selectedItem), project: currentProject ? projectTitle(currentProject) : "No project" }} fieldKind="work_item_title" onRewrite={(next) => onUpdateTask(selectedItem.id, { title: next })} text={title(selectedItem)} /></div>
            {isFinanceLineTask(selectedItem) && onOpenFinanceLine && financeLineIdFromTask(selectedItem) && (
              <div className="do-item-finance-banner" data-testid="item-finance-banner">
                <div>
                  <strong>Finance follow-up</strong>
                  <small>This PBI/Task tracks a specific portfolio financials line.</small>
                </div>
                <button
                  onClick={() => onOpenFinanceLine(financeLineIdFromTask(selectedItem))}
                  type="button"
                >
                  <BarChart3 size={13} /> Open finance line
                </button>
              </div>
            )}
            <div className="do-item-collab-strip" data-testid="item-collab-strip">
              <div>
                <strong>Ask the team</strong>
                <small>Comment with @ below, or jump into the live Collab room.</small>
              </div>
              <div className="do-item-collab-strip-actions">
                <button
                  onClick={() => {
                    const input = document.querySelector<HTMLInputElement>(
                      '[data-testid="item-comments"] input[aria-label="Add a comment"]',
                    );
                    input?.scrollIntoView({ block: "center" });
                    input?.focus();
                    if (!commentDraft.includes("@")) setCommentDraft(`${commentDraft}@`);
                    setCommentMentionOpen(true);
                  }}
                  type="button"
                >
                  <MessageSquare size={13} /> Ask with @
                </button>
                {currentProject && onOpenCollabProject && (
                  <button
                    onClick={() => onOpenCollabProject(currentProject.id)}
                    type="button"
                  >
                    <MessageSquare size={13} /> Discuss in Collab
                  </button>
                )}
              </div>
            </div>
            <div className="do-ai-description-field"><textarea
              aria-label="Selected item description"
              onBlur={() => detailDescription !== String(selectedItem.description || selectedItem.definitionOfDone || "") && onUpdateTask(selectedItem.id, { description: detailDescription })}
              onChange={(event) => setDetailDescription(event.target.value)}
              placeholder="Description, acceptance criteria, notes..."
              value={detailDescription}
            /><AiRewriteButton context={{ itemTitle: title(selectedItem), itemType: workItemKind(selectedItem), project: currentProject ? projectTitle(currentProject) : "No project" }} fieldKind="work_item_description" onRewrite={(next) => { setDetailDescription(next); return onUpdateTask(selectedItem.id, { description: next }); }} text={detailDescription} /></div>
            <label>Status<select onChange={(event) => {
              const nextStatus = event.target.value;
              if (rejectWipMove(selectedItem, kanbanColumnForStatus(nextStatus))) return;
              onUpdateTask(selectedItem.id, { status: nextStatus, statusHistory: appendStatusHistory(selectedItem, nextStatus, kanbanColumnForStatus(nextStatus)), completedAt: nextStatus === "done" ? selectedItem.completedAt || new Date().toISOString() : null });
              if (user && workspaceId) {
                const blocked = nextStatus === "blocked" || kanbanColumnForStatus(nextStatus) === "blocked";
                void emitDomainEvent({
                  workspaceId,
                  userId: user.uid,
                  eventType: blocked ? "item.blocked" : "item.status_changed",
                  entityType: "task",
                  entityId: String(selectedItem.id),
                  projectId: selectedItem.projectId || currentProject?.id || null,
                  meta: { status: nextStatus },
                });
              }
            }} value={canonicalStatus(selectedItem)}>{WORK_STATUS_KEYS.map((status) => <option key={status} value={status}>{displayStatus(status)}</option>)}</select></label>
            <label>Priority<select onChange={(event) => onUpdateTask(selectedItem.id, { priority: event.target.value === "N/A" ? null : event.target.value })} value={priorityValue(selectedItem.priority)}>{priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select></label>
            <label className="do-mobile-advanced">GTD type<select onChange={(event) => onUpdateTask(selectedItem.id, gtdActionPatch(event.target.value))} value={gtdActionValue(selectedItem)}>{gtdActionTypes.map((type) => <option key={type.value || "none"} value={type.value}>{type.label}</option>)}</select></label>
            <label className="do-mobile-advanced">Action Board bucket<span className="do-item-computed-field">{displayDueBucket(selectedItem)}</span></label>
            <label className="do-mobile-advanced">Delivery Entity<ControlledSelect ariaLabel="Selected item delivery entity" onAddOption={(name) => onCreateControlledOption?.("delivery_entity", name)} onChange={(next) => onUpdateTask(selectedItem.id, { deliveryEntity: next || "Internal", bpo: next || "Internal" })} options={deliveryEntityOptions} value={deliveryEntity(selectedItem, projects)} /></label>
            <label className="do-mobile-advanced">Client Entity<ControlledSelect ariaLabel="Selected item client entity" onAddOption={(name) => onCreateControlledOption?.("client_entity", name)} onChange={(next) => onUpdateTask(selectedItem.id, { clientEntity: next || "Internal", client: next || "Internal" })} options={clientEntityOptions} value={clientEntity(selectedItem, projects)} /></label>
            <label className="do-mobile-advanced">Work Category<select onChange={(event) => onUpdateTask(selectedItem.id, { workCategory: event.target.value })} value={itemWorkCategory(selectedItem, projects)}>{WORK_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
            <label className="do-mobile-advanced">Product Phase<select onChange={(event) => onUpdateTask(selectedItem.id, { productPhase: event.target.value })} value={itemProductPhase(selectedItem, projects)}>{PRODUCT_PHASES.map((phase) => <option key={phase} value={phase}>{phase}</option>)}</select></label>
            <label className="do-mobile-advanced">Tags<CompactTagPicker label="Selected item tags" onCreateTag={(name) => onCreateControlledOption?.("tag", name)} onChange={(patch) => onUpdateTask(selectedItem.id, patch)} record={selectedItem} tags={tags} /></label>
            <label>
              Assignee{" "}
              <InfoTip
                label="Assignee"
                text="Choose one accountable owner. Add collaborators below if other people only need updates."
              />
            </label>
            <MultiAssigneePicker
              helperText="Choose the one person accountable for finishing this work."
              label="Assignee"
              maxSelections={1}
              members={directoryMembers}
              onInviteEmail={onInviteAssigneeEmail}
              onChange={(assigneeIds, assignees) =>
                onUpdateTask(selectedItem.id, {
                  assigneeIds,
                  assignees,
                  owner: assignees[0] || "",
                  assignee: assignees[0] || "",
                  assigneeId: assigneeIds[0] || "",
                })
              }
              selectedIds={Array.isArray(selectedItem.assigneeIds) ? selectedItem.assigneeIds : []}
              selectedNames={
                Array.isArray(selectedItem.assignees) && selectedItem.assignees.length
                  ? selectedItem.assignees
                  : [selectedItem.owner || selectedItem.assignee].filter(Boolean)
              }
            />
            <label>
              Collaborators{" "}
              <InfoTip
                label="Collaborators"
                text="Followers who get notifications and can help — they are not responsible for final delivery. Teams own projects; people own tasks."
              />
            </label>
            <MultiAssigneePicker
              helperText="Collaborators get updates and can help. They are not the delivery owner."
              label="Collaborators"
              members={directoryMembers.filter((member) => {
                const assigneeId = Array.isArray(selectedItem.assigneeIds)
                  ? String(selectedItem.assigneeIds[0] || "")
                  : "";
                return String(member.id) !== assigneeId;
              })}
              onInviteEmail={onInviteAssigneeEmail}
              onChange={(collaboratorMemberIds, collaborators) =>
                onUpdateTask(selectedItem.id, {
                  collaboratorMemberIds,
                  collaborators,
                })
              }
              selectedIds={itemCollaboratorMemberIds(selectedItem)}
              selectedNames={
                Array.isArray(selectedItem.collaborators)
                  ? selectedItem.collaborators
                  : []
              }
            />
            <label>Due date<input defaultValue={dateInputValue(selectedItem.dueDate || selectedItem.targetDate)} onBlur={(event) => commitTaskPatch(selectedItem, dueDateTimingPatch(event.target.value || null))} type="date" /></label>
            <label className="do-mobile-advanced">Start date<input defaultValue={dateInputValue(selectedItem.startDate)} onBlur={(event) => commitTaskPatch(selectedItem, { startDate: event.target.value || null })} type="date" /></label>
            <label className="do-mobile-advanced">Sprint<select onChange={(event) => onUpdateTask(selectedItem.id, { sprintId: event.target.value || null })} value={selectedItem.sprintId || ""}><option value="">No sprint</option>{projectSprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.name || "Sprint"}</option>)}</select></label>
            <label>Project<select onChange={(event) => onUpdateTask(selectedItem.id, { projectId: event.target.value || null })} value={selectedItem.projectId || ""}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.title || project.name}</option>)}</select></label>
            <div className="do-item-parent-field">
              <span>Parent</span>
              {renderParentEditor(selectedItem)}
            </div>
            <div className="do-item-estimate-row">
              <label>Story points<input aria-label="Story points" inputMode="numeric" onBlur={(event) => onUpdateTask(selectedItem.id, { storyPoints: event.target.value ? Number(event.target.value) : null })} defaultValue={selectedItem.storyPoints ?? ""} type="number" /></label>
              <label>Estimate (h)<input aria-label="Estimate hours" inputMode="decimal" onBlur={(event) => onUpdateTask(selectedItem.id, { estimateHours: event.target.value ? Number(event.target.value) : null })} defaultValue={selectedItem.estimateHours ?? ""} type="number" /></label>
              <label>Logged (h)<input aria-label="Logged hours" inputMode="decimal" onBlur={(event) => onUpdateTask(selectedItem.id, { loggedHours: event.target.value ? Number(event.target.value) : null })} defaultValue={selectedItem.loggedHours ?? ""} type="number" /></label>
            </div>
            <label>Repeat<select aria-label="Repeat item" onChange={(event) => onUpdateTask(selectedItem.id, { recurrenceType: event.target.value || "none", isRoutineTask: Boolean(event.target.value && event.target.value !== "none"), recurrenceStatus: event.target.value && event.target.value !== "none" ? "active" : "ended" })} value={selectedItem.recurrenceType || "none"}><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="workdays">Workdays</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label>
            <section className="do-item-checklist" data-testid="item-checklist">
              <strong>Checklist</strong>
              {checklistItems(selectedItem).length > 0 && (
                <span className="do-kanban-progress" data-testid="item-checklist-progress" title="Checklist">
                  <i style={{ width: `${checklistProgress(checklistItems(selectedItem)).percent}%` }} />
                  <em>{checklistCaption(checklistItems(selectedItem))}</em>
                </span>
              )}
              {checklistItems(selectedItem).map((entry) => (
                <label key={entry.id}>
                  <input
                    checked={entry.done}
                    onChange={() => onUpdateTask(selectedItem.id, {
                      checklist: checklistItems(selectedItem).map((candidate) => candidate.id === entry.id ? { ...candidate, done: !candidate.done } : candidate),
                    })}
                    type="checkbox"
                  />
                  <span>{entry.text}</span>
                  <button
                    aria-label={`Remove ${entry.text}`}
                    onClick={() => onUpdateTask(selectedItem.id, {
                      checklist: checklistItems(selectedItem).filter((candidate) => candidate.id !== entry.id),
                    })}
                    type="button"
                  >
                    <X size={12} />
                  </button>
                </label>
              ))}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = checklistDraft.trim();
                  if (!text) return;
                  onUpdateTask(selectedItem.id, {
                    checklist: [...checklistItems(selectedItem), newChecklistItem(text, checklistItems(selectedItem))],
                  });
                  setChecklistDraft("");
                }}
              >
                <input
                  aria-label="Add checklist item"
                  onChange={(event) => setChecklistDraft(event.target.value)}
                  placeholder="Add a checklist item"
                  value={checklistDraft}
                />
              </form>
            </section>
            <section className="do-item-comments" data-testid="item-comments">
              <strong>Activity & collab</strong>
              <p className="do-item-comments-hint">
                Ask a teammate with @ — they get a collab flag on the item. Use Discuss in Collab for the live project room.
              </p>
              {activityThread(selectedItem).map((entry) => (
                <article className={entry.kind === "system" ? "is-system" : "is-comment"} key={entry.id}>
                  <span>{entry.kind === "system" ? "System" : entry.author || "Teammate"} · {dateLabel(new Date(entry.at))}</span>
                  <p>
                    {mentionSegments(entry.text).map((part, index) => (
                      part.mention
                        ? <em className="is-mention" key={`${entry.id}-${index}`}>{part.text}</em>
                        : <Fragment key={`${entry.id}-${index}`}>{part.text}</Fragment>
                    ))}
                  </p>
                </article>
              ))}
              <form
                className="do-item-comment-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = commentDraft.trim();
                  if (!text) return;
                  const author = workspaceMembers.find((member) => member.userId === viewerId || member.id === viewerId);
                  const next: KanbanComment = {
                    id: `comment-${Date.now()}`,
                    at: new Date().toISOString(),
                    author: author ? memberName(author) : "Me",
                    text,
                  };
                  const mentioned = mentionNames(text);
                  const mentionedMembers = workspaceMembers.filter((member) => {
                    const label = memberName(member).toLowerCase();
                    const alias = String((member as any).publicAlias || "").toLowerCase();
                    return mentioned.some(
                      (name) =>
                        label.startsWith(name.toLowerCase()) ||
                        alias === name.toLowerCase() ||
                        label.split(/\s+/)[0] === name.toLowerCase(),
                    );
                  });
                  if (isAgentsJobsEnabled() && workspaceId) {
                    void startRunsOnAgentMention({
                      workspaceId,
                      text,
                      itemId: String(selectedItem.id),
                      projectId: String(selectedItem.projectId || ""),
                      knownAgents: publishedAgentsAsMembers(workspaceId).map((agent) => ({
                        id: agent.id,
                        name: agent.displayName || agent.alias || "",
                      })),
                    });
                  }
                  let accessPatch: Record<string, unknown> = {};
                  for (const member of mentionedMembers) {
                    accessPatch = withCollaboratorAccess(
                      { ...selectedItem, ...accessPatch },
                      collaborationShareGrant(member),
                    );
                  }
                  onUpdateTask(selectedItem.id, {
                    comments: [...(Array.isArray(selectedItem.comments) ? selectedItem.comments : []), next],
                    mentionedNames: mentioned,
                    ...accessPatch,
                  });
                  setCommentDraft("");
                  setCommentMentionOpen(false);
                }}
              >
                <div className="do-item-comment-compose">
                  <input
                    aria-label="Add a comment"
                    onChange={(event) => {
                      const value = event.target.value;
                      setCommentDraft(value);
                      setCommentMentionOpen(/@[\w-]*$/.test(value));
                    }}
                    onFocus={() => setCommentMentionOpen(/@[\w-]*$/.test(commentDraft))}
                    placeholder="Comment and @mention a teammate"
                    value={commentDraft}
                  />
                  {commentMentionOpen && (
                    <div className="do-item-mention-menu" data-testid="item-mention-menu">
                      {workspaceMembers
                        .filter((member) => String(member.status || "active") !== "removed")
                        .filter((member) => {
                          const needle = (commentDraft.match(/@([\w-]*)$/) || [])[1]?.toLowerCase() || "";
                          const label = memberName(member).toLowerCase();
                          return !needle || label.includes(needle) || label.split(/\s+/)[0].startsWith(needle);
                        })
                        .slice(0, 8)
                        .map((member) => {
                          const label = memberName(member);
                          const token = label.split(/\s+/)[0] || label;
                          return (
                            <button
                              key={member.id}
                              onClick={() => {
                                setCommentDraft((current) =>
                                  current.replace(/@[\w-]*$/, `@${token} `),
                                );
                                setCommentMentionOpen(false);
                              }}
                              type="button"
                            >
                              @{token}
                              <small>{label}</small>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              </form>
              {commentMentionsViewer(commentDraft, owners.concat(workspaceMembers.map((member) => memberName(member)))) && (
                <small>Mentioned teammates get a collab flag on this item and shared access if needed.</small>
              )}
              {extractUrls(detailDescription).map((url) => <a href={url} key={url} rel="noreferrer" target="_blank">{url}</a>)}
            </section>
            <div className="do-item-detail-actions">
              {currentProject && <button onClick={() => onOpenProjectConsole(currentProject)} type="button"><Folder size={13} /> Console</button>}
              {currentProject && onOpenCollabProject && (
                <button
                  onClick={() => onOpenCollabProject(currentProject.id)}
                  type="button"
                >
                  <MessageSquare size={13} /> Discuss in Collab
                </button>
              )}
              {isFinanceLineTask(selectedItem) && onOpenFinanceLine && financeLineIdFromTask(selectedItem) && (
                <button
                  data-testid="item-open-finance-line"
                  onClick={() => onOpenFinanceLine(financeLineIdFromTask(selectedItem))}
                  type="button"
                >
                  <BarChart3 size={13} /> Open finance line
                </button>
              )}
              {allowedParentKinds(workItemKind(selectedItem)).length > 0 && (
                <button
                  aria-label="Assign parent"
                  data-testid="item-assign-parent"
                  onClick={() => {
                    setParentSearch("");
                    const field = document.querySelector<HTMLElement>('[data-testid="item-parent-field"]');
                    field?.scrollIntoView({ block: "center" });
                    field?.querySelector("input")?.focus();
                  }}
                  type="button"
                >
                  <GitBranch size={13} /> Parent
                </button>
              )}
              <button onClick={() => onAsk(`Help me move this work item forward: ${title(selectedItem)}`)} type="button"><ArrowRight size={13} /> Ask</button>
            </div>
            </aside>
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
});
