import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type LazyExoticComponent,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  Archive,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Folder,
  HelpCircle,
  Inbox,
  Home,
  ListTodo,
  Loader2,
  Menu,
  MessageSquare,
  Mail,
  Mic,
  MicOff,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserMinus,
  Users,
  WandSparkles,
  X,
  LayoutGrid,
} from "./ui/Icon";
import { updateProfile } from "firebase/auth";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { app, db } from "../lib/firebase";
import { createCompleteSnapshotMerge, hasConfirmedSnapshotData } from "../lib/firestoreSnapshotSafety";
import { isFirestoreQuotaError, logFirestoreListenError } from "../lib/workspaceLoadError";
import { buildWorkItemPaletteEntries, readRecentItemIds, rememberRecentItem, type PaletteTaskRow } from "../lib/commandSearch";
import { itemIdFromSearch, searchWithItem, staysOnProjectPath } from "../lib/projectViewUrl";
import { isJoinedWorkspaceMember } from "../lib/memberListenAccess";
import {
  readableEquality,
  readableInList,
  readableRecordQueryPlans,
  sharedTableRecords,
  readableTableQueryPlans,
} from "../lib/tables/readableQueries";
import { AliasProfileEditor } from "./ProjectControls";
import { CollabArea } from "../features/collab/CollabArea";
import { CertoMark } from "./CertoMark";
import { collabProjectPath, collabProjectIdFromLocation, conversationService } from "../lib/collab";
import type { Conversation as CollabConversation } from "../lib/collab";
import {
  sendItemMessage,
  subscribeItemMessages,
} from "../lib/collab/legacyAdapter";
import { useInboxRows } from "../features/inbox/useInboxRows";
import { useAuth } from "../lib/AuthContext";
import { TextSizeControl } from "./TextSizeControl";
import type { JudgmentAssessment } from "../lib/judgment";
import { actionLabel, QUICK_WORK_PATH, WORK_FOCUS_PATH, runHistoryQueue, runHistoryTab, showsWorkspaceItemDialog, workFocusHistoryPath } from "../lib/delivereeRoutes";
import { resolveFirestoreListenPacks, singleFirestoreListenPack, type FirestoreListenPacks } from "../lib/firestoreListenDiet";
import { reconcileSubscriptionPacks, stopSubscriptionPacks } from "../lib/subscriptionPacks";
import { isPureAiWorkspace } from "../lib/portfolioMasterImport";
import { clearPureAiProjects } from "../lib/runPortfolioMasterImport";
import {
  grantPureAiPortfolioFollowers,
  selfHealPureAiFollowerMembership,
} from "../lib/runPureAiPortfolioFollowers";
import {
  emailMatchesPureAiFollower,
  isPersonalOrEmailNamedWorkspace,
} from "../lib/pureAiPortfolioFollowers";
import {
  pricingPortfolioProjectCount,
  syncPureAiPricingPortfolio,
} from "../lib/runPricingPortfolioSync";
import {
  isProjectClosed,
  projectHealth,
  sidebarProjectGroups,
  sortProjectsByRecency,
  type WorkLane,
} from "../lib/projectPortfolio";
import { projectWorkCounts } from "../lib/projectWorkCounts";
import { dateRangeError } from "../lib/itemTiming";
import { StatusLight, healthToStatus } from "./ui/StatusLight";
import { Toast } from "./ui/Toast";
import { getLocale, setLocale, t, type Locale } from "../lib/i18n";
import { localize } from "../lib/localize";
import { useLocale } from "../lib/useLocale";
import {
  dateKey,
  entityTitle,
  findMatchingProject,
  inviteMessage,
  initials,
  isClosed,
  localDateKey,
  priorityLabel,
  proposalChipLabel,
  proposedTitle,
  reviewTypeForAction,
  reviewTypeLabel,
  timeAgo,
  timestamp,
  projectWorkKey,
} from "../lib/workspaceDisplay";
import { inviteDirectoryUrl, inviteIsExpired, inviteIsUsable, inviteDeliveryLabel, inviteExpiresAt, inviteExpiresLabel, dueInviteReminder, dueInviteEmailRetry, reminderScheduleAfterSend, type InviteEmailKind } from "../lib/inviteLifecycle";
import { checkWorkspaceInviteDelivery, sendWorkspaceInviteEmail } from "../lib/emailClient";
import { usePlatformCapabilities } from "../lib/capabilities";
import { ActionProposal, RichText, UserMessage } from "./conversation/MessageParts";
import { AppleWidgetSettings } from "./AppleWidgetSettings";
import { Integrations } from "./Settings/Integrations";
import { WeekGrid } from "../features/calendar/WeekGrid";
import { useCalendarEvents } from "../features/calendar/useCalendarEvents";
import { AgentBuilderDraft } from "./agents/AgentsLibrary";
import {
  AgentBuilderPage,
  AgentTemplatesGallery,
} from "../features/agents/AgentBuilderPage";
import { AgentsUsagePage } from "../features/agents/AgentsUsagePage";
import { AgentsMobileContinueCard } from "../features/agents/AgentsMobileContinueCard";
import { isAgentsJobsEnabled } from "../features/agents/agentJobsFlag";
import { AgentsArea } from "../features/agentsMap";
import { RoutineHostProvider } from "./routines/RoutineHost";
import { RoutinesHome } from "./routines/RoutinesHome";
import {
  listRoutinesForWorkspace,
  type RoutineSpec,
  listReadySessions,
  getLatestWeeklyPlanSession,
  applySessionExpiry,
  getManifest,
  prepareRitualData,
  createRoutineSession,
  type RoutineSession,
} from "../lib/routines";
import { HomeAttention } from "../pages/HomeAttention";
import {
  useBillingEnabled,
  useTablesEnabled,
  enableTables,
  enableBilling,
} from "../features/flags/featureUserFlags";
import { FeatureLabsPanel } from "../features/flags/FeatureLabsPanel";
import { RoutineBuilder } from "../features/routines/RoutineBuilder";
import { MembersAdminRoute } from "../features/admin/MembersAdminRoute";
import { ApprovalsPage } from "../features/approvals/ApprovalsPage";
import { RitualRunner, RevisionesView } from "../features/routines";
import { DayHeader } from "../features/dayplan/DayHeader";
import { useDayPlan } from "../features/dayplan/useDayPlan";
import { getDayPlan } from "../lib/dayplan";
import { OdysseusPanel, type OdysseusPanelScope } from "../features/odysseus/panel";
import { ItemModal, isItemModalV2Enabled } from "../features/items/ItemModal";
import { OdysseusMark } from "./odiseus/OdysseusMark";
import {
  OdysseusArtifactCard,
  OdysseusAgentHome,
  OdysseusWorkLog,
  type OdysseusRunStep,
} from "./odiseus/OdysseusWork";
import { OdysseusVoiceCall } from "./odiseus/OdysseusVoiceCall";
import { OdysseusSchedules } from "./odiseus/OdysseusSchedules";
import { AppBreadcrumbs } from "./AppBreadcrumbs";
import { CommandPalette, type CommandPaletteItem } from "./CommandPalette";
import { DestructiveDialog } from "./ui/DestructiveDialog";
import { ProjectLifecycleDialog, type ProjectLifecycleChoice, type ProjectLifecyclePreview, type ProjectLifecycleRequest } from "./ProjectLifecycleDialog";
import { MediaPicker, type MediaAsset } from "./ui/MediaPicker";
import {
  ODISEUS_CONVERSATION_TITLE,
  ODISEUS_HANDOFF_PREFIX,
  ODISEUS_NAME,
} from "../lib/odiseus";
import { actionIdempotencyKey, normalizeOdysseusRun } from "../lib/odiseusJobs";
import { persistOdysseusRun, recordOdysseusActivitySafe } from "../lib/odiseusActivity";
import {
  conversationIncludesProject,
  conversationProjectIds,
  conversationScopeLabel,
  conversationScopeType,
  conversationTaskIds,
  isStandaloneConversation,
  selectHomeConversation,
  type ConversationScopeType,
} from "../lib/conversationScope";
import { isPersonalWorkItem } from "../lib/personalHomeContext";
import { filterMyWorkTasks, isMyWorkItem, withCreatorAssignee, unmatchedAssigneeLabels, actorEquivalentMemberIds } from "../lib/myWorkItems";
import {
  applyInvoiceToFinancePeriods,
  canTransitionInvoice,
  isInvoiceOverdue,
  nextInvoiceNumber,
  paymentStatusForInvoice,
  pendingInvoiceLines,
  type InvoiceDocument,
  type InvoiceStatus,
  type PendingInvoiceLine,
} from "../lib/invoiceDocuments";
import { stripUndefinedValues } from "../lib/projectFinance";
import { prepareTaskCreatePayload, prepareItemWrite } from "../lib/firestorePayload";
import { canonicalTagIds } from "../lib/tagging";
import { blockDoneWithOpenChildren, isMovingToDone, unfinishedDescendants } from "../lib/closeGuard";
import { StartWorkingButton } from "../features/start-working/StartWorkingButton";
import type { FocusChange } from "../features/start-working/StartWorking";
import { focusEligible, followUpPatch, noteText, type FocusWorkItem } from "../features/start-working/model";
import { getTodayKey } from "../features/dailyPlan/dateKeys";
import { isRemovedWorkItem } from "../lib/itemRemoval";
import { makeItemProjectResolver } from "../lib/projectClassification";
import { bindItemHistoryWriter, recordItemEdit } from "../lib/editHistory";
import { UndoToast } from "./UndoToast";
import { CloseGuardDialog } from "./CloseGuardDialog";
import { ProjectRowMenu } from "./ProjectRowMenu";
import { InvoiceCenter } from "./InvoiceCenter";
import { CaptureSettingsPanel, CaptureIngestForm } from "./CaptureSettingsPanel";
import { RequestsCenter } from "./RequestsCenter";
import {
  buildPersonalCaptureAlias,
  buildPersonalCaptureEmail,
  buildTeamCaptureEmail,
  formatCaptureDescription,
  deterministicCaptureUnderstand,
  buildRequestPortalSnapshot,
  buildTicketSlaPatch,
  captureRouteDocId,
  createRequestPortalToken,
  markTicketFirstResponseSla,
  requestPortalAbsoluteUrl,
  REQUEST_PORTAL_COLLECTION,
  type CaptureAddress,
} from "../lib/captureRequests";
import {
  feedbackToTaskPatch,
  isOpenFeedback,
  type FeedbackKind,
  type FeedbackReport,
  type FeedbackSeverity,
  type FeedbackStatus,
} from "../lib/feedbackReports";
import { MyWorkViewsSurface } from "../features/views/MyWorkViewsSurface";
import { DailyPlanOverlay, DailyPlanOptIn, useDailyPlanEnabled } from "../features/dailyPlan";
import { useIsPhone } from "../shared/useIsPhone";
import { PhoneOverlayHost } from "../mobile/PhoneOverlayHost";
import {
  QuickCaptureModal,
  parentLinkPatch,
  type QuickCaptureCreatePayload,
} from "../features/capture";
import { MyWorkTodayPanel } from "./MyWorkTodayPanel";
import { isOverviewEnabled, MyWorkOverview } from "../features/overview";
import { FeedbackCenter } from "./FeedbackCenter";
import { AssignmentNotificationsBell } from "./AssignmentNotificationsBell";
import {
  applyStoreUpdate,
  clearWorkspaceDataStores,
  conversationsStore,
  membersStore,
  projectsStore,
  tasksStore,
  uiStore,
  useConversations,
  useMembers,
  usePaletteProjects,
  usePaletteTasks,
  useTasksGroupedByProject,
  useProject,
  useProjectsWhen,
  useSidebarProjects,
  useTask,
  useTasksWhen,
  getProjectsSnapshot,
  getTasksSnapshot,
  startWorkspaceData,
  subscribeProjectTasks,
} from "../data";
import { ModalHost } from "../routes/ModalHost";
import { NotesWorkspace } from "./NotesWorkspace";
import {
  milestonesStore,
  risksStore,
  invoicesStore,
  tablesStore,
  costTemplatesStore,
  categoriesStore,
} from "../data/packStores";

const ProjectsRouteSuspense = lazy(() =>
  import("../routes/ProjectsRoute").then((mod) => ({
    default: mod.ProjectsRouteSuspense,
  })),
);
const HomeRouteLazy = lazy(() =>
  import("../routes/HomeRoute").then((m) => ({ default: m.HomeRoute })),
);
const MyWorkRouteLazy = lazy(() =>
  import("../routes/MyWorkRoute").then((m) => ({ default: m.MyWorkRoute })),
);
const ProjectRouteLazy = lazy(() =>
  import("../routes/ProjectRoute").then((m) => ({ default: m.ProjectRoute })),
) as LazyExoticComponent<ComponentType<any>>;
const TeamWorkLazy = lazy(() => import("../features/team/TeamWork"));
import { teamPeople } from "../features/team/model";
import { canUseCertoRun } from "../run/access";
import { isCertoRunItem } from "../lib/certoRun/item";

const CertoRunDeskLazy = lazy(() =>
  import("../features/certo-run/CertoRunDesk").then((mod) => ({ default: mod.CertoRunDesk })),
);
const WorkFocusLazy = lazy(() =>
  import("../features/work-focus/WorkFocus").then((mod) => ({ default: mod.WorkFocus })),
);
const StartWorkingDialogLazy = lazy(() => import("../features/start-working/StartWorking").then(module => ({ default: module.StartWorkingDialog })));
const QuickWorkLazy = lazy(() =>
  import("../features/quick-work/QuickWork").then((mod) => ({ default: mod.QuickWork })),
);
const BillingScreenLazy = lazy(() =>
  import("../features/billing").then((m) => ({ default: m.BillingScreen })),
);
const RelationshipMapLazy = lazy(() =>
  import("../features/relationships/RelationshipMap").then((m) => ({
    default: m.RelationshipMap,
  })),
);
import { TablePage } from "../features/tables/TablePage";
import { CreateTableWizard } from "../features/tables/CreateTableWizard";
import { SystemTemplateGallery } from "../features/tables/SystemTemplateGallery";
import { DashboardPage } from "../features/tables/DashboardPage";
import { DirectionPage } from "../features/direction/DirectionPage";
import { TablesHub } from "../features/tables/TablesHub";
import {
  postAssignmentNotify,
} from "../lib/itemUpdateChannels";
import {
  TABLES,
  TABLE_RECORDS,
  archiveTable,
  canSeeTable,
  createRecord,
  buildMyWorkRecords,
  linkRecord,
  permanentlyDeleteTable,
  restoreTable,
  softDeleteTable,
  tableLifecycleStatus,
  type TableDoc,
  type RecordDoc,
} from "../lib/tables";
import { NoteQuickCapture } from "../features/notes/NoteQuickCapture";
import {
  createNote as createNotebookNote,
  ensurePersonalNotebook,
  linkNote,
} from "../lib/notes";
import { StrategyCenter } from "./StrategyCenter";
import { ControlledListsSettings } from "./ControlledListsSettings";
import { categoriesVisibleInWorkspace } from "../lib/controlledLists";
import { isAssistantAccessUiEnabled } from "../lib/assistantAccessFlag";
import { AssistantAccessPanel } from "./AssistantAccessPanel";
import { useControlledListsActions } from "../hooks/useControlledListsActions";
import { useControlledListDeletion } from "../hooks/useControlledListDeletion";
import { useProjectTemplates } from "../hooks/useProjectTemplates";
import {
  activeWorkspaceMemberId as accessMemberId,
  buildOwnedAccessPatch,
  buildTaskAccessPatch,
  normalizeAccessEmail,
  shouldTryWorkspacePortfolioQuery,
} from "../lib/accessControl";
import {
  assignmentDiff,
  buildAssignmentNotificationDocs,
  collaboratorDiff,
  normalizeAssignmentPatch,
  normalizeCollaboratorsPatch,
  patchTouchesAssignment,
  patchTouchesCollaborators,
  patchTouchesSharing,
  sharedMemberDiff,
} from "../lib/taskAssignment";
import { buildProjectCollaboratorAccessPatch, collaboratorAccessFromMembers } from "../lib/collaborationAccess";
import {
  DELIVEREE_SKILLS,
  defaultProjectWizardFirstAction,
  isProjectWizardInvocation,
  splitProjectWizardLines,
  type ProjectWizardDraft,
} from "../lib/delivereeSkills";
import { useMobileCore } from "../hooks/useMobileCore";
import { mobileCoreTab, MOBILE_CORE_MAX_WIDTH } from "../lib/mobileCore";
import { activeWorkspaceDestination, usesPhoneHomeLayout, workspaceLens } from "../lib/workspaceNavigation";
import { WorkspaceNavigation, WorkspaceNavLink } from "../features/shell/WorkspaceNavigation";
import { WorkspacePageHeader, WorkspaceViewNav } from "./ui/WorkspacePage";
import {
  APPLE_WIDGET_COLLECTION,
  buildAppleWidgetSnapshot,
  createAppleWidgetToken,
  isTodayTask,
} from "../lib/appleWidget";
import {
  buildVoiceWrapUpMessage,
  transcribeVoiceAudio,
} from "../lib/voiceConversation";
import type { NotebookEntry } from "../lib/notebookContext";
import { type MagicProjectBlueprint, type MagicProjectItem } from "../lib/magicProject";
import { buildConversationRequestContext } from "../lib/conversationContextBuilder";
import { sendBoldiChat } from "../lib/conversationClient";
import {
  assistantFallbackReply,
  conversationTitleForMessage,
  streamConversationReply,
} from "../lib/conversationSession";
import {
  isAllowedProjectResourceSize,
  projectResourceSizeLimitMessage,
  projectDocumentSaveError,
  type ProjectDocumentSaveStage,
} from "../lib/projectResources";
import { canDeleteProject } from "../lib/projectPermissions";
import { isModernWorkItemKey, uniqueWorkItemKey } from "../lib/workItemKey";
import type { SprintRecord } from "../lib/sprints";
import { createShareToken, buildProjectStatusReport, sanitizeStatusReportSnapshot } from "../lib/projectStatusReport";
import {
  connectGoogleDrive,
  createDriveFolder,
  listDriveFolders,
  storedDriveAccessToken,
  type DriveFolder,
} from "../lib/googleDrive";
import {
  WORKSPACE_LIMIT,
  WORKSPACE_ROLES,
  activeDirectoryMembers,
  activeMemberId,
  canChangePasswordForProvider,
  canCreateWorkspace,
  canManageWorkspaceMembers,
  canOperateInvoices,
  createInviteCode,
  isAssignableMember,
  isEmailNamedTeam,
  isInvitedMember,
  isWorkspaceOwnerRole,
  looksLikeEmail,
  memberAvatar,
  memberHasAlias,
  memberLabel,
  memberManageLabel,
  memberPublicLabel,
  memberStatusLabel,
  memberVisibleEmail,
  membershipPublicPatch,
  normalizeAlias,
  normalizeInviteEmail,
  normalizeMemberEmoji,
  passwordProviderMessage,
  pendingInviteDirectory,
  pendingMemberId,
  roleLabel,
  suggestedAlias,
  type WorkspaceMember,
  type WorkspaceTeam,
} from "../lib/workspaceCollaboration";

type Conversation = {
  id: string;
  title?: string;
  contextEntityId?: string | null;
  sourceContext?: string | null;
  conversationType?: ConversationScopeType;
  linkedProjectIds?: string[];
  linkedTaskIds?: string[];
  isChiefOfStaff?: boolean;
  updatedAt?: any;
  createdAt?: any;
};

export type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt?: any;
  citations?: Array<{ id: string; title: string; type?: string }>;
  suggestedChips?: string[];
  actionPlan?: any;
  odiseusRun?: any;
  offline?: boolean;
};

type AccessRequest = {
  id: string;
  userId?: string;
  email?: string;
  emailLower?: string;
  displayName?: string;
  status?: string;
  provider?: string;
  requestedAt?: any;
  updatedAt?: any;
};

export type Panel =
  | "today"
  | "projects"
  | "project"
  | "approvals"
  | "skills"
  | "digest"
  | "workspace"
  | "settings"
  | null;
export type CenterView =
  | "conversation"
  | "approvals"
  | "items"
  | "notes"
  | "tables"
  | "dashboard"
  | "workload"
  | "strategy"
  | "portfolio"
  | "project"
  | "agents"
  | "routines"
  | "invoices"
  | "feedback"
  | "requests"
  | "relationships"
  | "timesheets"
  | "tables-dashboard";

export function DelivereeWorkspace() {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const {
    user,
    workspace,
    workspaces,
    setWorkspace,
    reloadWorkspaces,
    sendPasswordReset,
    logOut,
  } = useAuth();
  const dailyPlanEnabled = useDailyPlanEnabled();
  const billingEnabled = useBillingEnabled();
  const tablesEnabled = useTablesEnabled();
  const inboxFeed = useInboxRows({
    userId: user?.uid,
    workspaceId: workspace?.id,
  });
  const { capabilities } = usePlatformCapabilities();
  const emailInvitesConfigured = Boolean(capabilities?.email?.configured);
  const location = useLocation();
  const navigate = useNavigate();
  const lens = workspaceLens(location.pathname, location.search, dailyPlanEnabled);
  const listenPacks = useMemo(() => resolveFirestoreListenPacks(lens), [lens]);
  const onCollab = lens.kind === "collab";
  const [workOpened, setWorkOpened] = useState(() => !onCollab);
  const [collabOpened, setCollabOpened] = useState(() => onCollab);
  const mobileCore = useMobileCore();
  const isPhone = useIsPhone(MOBILE_CORE_MAX_WIDTH);
  const showPhoneOverlay = isPhone && usesPhoneHomeLayout(location.pathname, location.search);
  const [phoneCollabConversations, setPhoneCollabConversations] = useState<
    CollabConversation[]
  >([]);
  useEffect(() => {
    if (!isPhone || !user?.uid || !workspace?.id) {
      setPhoneCollabConversations([]);
      return;
    }
    let cancelled = false;
    void conversationService
      .listForUser(user.uid, workspace.id)
      .then((list) => {
        if (!cancelled) setPhoneCollabConversations(list);
      })
      .catch((error) => {
        if (!cancelled) console.error("Phone conversations could not be refreshed", error);
      });
    return () => {
      cancelled = true;
    };
  }, [isPhone, user?.uid, workspace?.id, location.pathname]);
  const phoneInboxConversations = useMemo(
    () =>
      phoneCollabConversations.map((c) => ({
        id: c.id,
        title: c.title || "Conversation",
        preview: c.lastMessagePreview || undefined,
      })),
    [phoneCollabConversations],
  );
  useEffect(() => {
    if (onCollab) setCollabOpened(true);
    else setWorkOpened(true);
  }, [onCollab]);
  const conversations = useConversations() as Conversation[];
  const setConversations = useCallback(
    (update: Conversation[] | ((prev: Conversation[]) => Conversation[])) => {
      applyStoreUpdate(conversationsStore, update as any);
    },
    [],
  );
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [startWorkScope, setStartWorkScope] = useState<{ workspaceId: string; userId: string; projectId: string; label: string } | null>(null);
  // Routes own task arrays on home / portfolio / project. Shell keeps projects
  // for chrome (sidebar) except on portfolio where ProjectsRoute owns both.
  const shellNeedsProjectArray =
    lens.kind !== "work" && lens.kind !== "settings" && lens.kind !== "more";
  const shellNeedsTaskArray =
    lens.kind !== "work" &&
    lens.kind !== "home" &&
    lens.kind !== "project" &&
    lens.kind !== "settings" &&
    lens.kind !== "more";
  const projects = useProjectsWhen(shellNeedsProjectArray) as any[];
  const sidebarProjectRows = useSidebarProjects();
  const paletteTasks = usePaletteTasks();
  const paletteProjects = usePaletteProjects();
  const setProjects = useCallback(
    (update: any[] | ((prev: any[]) => any[])) => {
      applyStoreUpdate(projectsStore, update as any);
    },
    [],
  );
  const tasks = useTasksWhen(shellNeedsTaskArray || Boolean(startWorkScope)) as any[];
  const runAllowed = canUseCertoRun(user);
  const focusRoute = lens.kind === "my-work" && lens.section === "focus";
  const quickRoute = lens.kind === "my-work" && lens.section === "quick";
  const itemRouteUsesDailyPlan = dailyPlanEnabled && !(runAllowed && lens.kind === "my-work" && (lens.section === "waiting" || lens.section === "week"));
  const historyTab = focusRoute ? runHistoryTab(location.search) : null;
  const legacyRunTab = lens.kind === "certo-run" ? lens.tab : null;
  useEffect(() => {
    if (!user?.uid) return;
    if (legacyRunTab) {
      navigate(runAllowed ? (legacyRunTab === "today" ? WORK_FOCUS_PATH : workFocusHistoryPath(legacyRunTab)) : "/my-work", { replace: true });
    } else if (focusRoute && !runAllowed) {
      navigate("/my-work", { replace: true });
    }
  }, [focusRoute, legacyRunTab, navigate, runAllowed, user?.uid]);
  const setTasks = useCallback(
    (update: any[] | ((prev: any[]) => any[])) => {
      applyStoreUpdate(tasksStore, update as any);
    },
    [],
  );
  const tasksByProject = useTasksGroupedByProject();
  const [milestones, setMilestones] = useState<any[]>([]);
  const [risks, setRisks] = useState<any[]>([]);
  const [knowledgeItems, setKnowledgeItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [categoriesReady, setCategoriesReady] = useState(false);
  const [notebookEntries, setNotebookEntries] = useState<NotebookEntry[]>([]);
  const [workspaceTables, setWorkspaceTables] = useState<TableDoc[]>([]);
  const [workspaceRecords, setWorkspaceRecords] = useState<RecordDoc[]>([]);
  const [workspaceRecordsReadFailed, setWorkspaceRecordsReadFailed] = useState(false);
  const [supportCases, setSupportCases] = useState<any[]>([]);
  const [tablesTrashOpen, setTablesTrashOpen] = useState(false);
  const [reviewItems, setReviewItems] = useState<any[]>([]);
  const [reviewHistory, setReviewHistory] = useState<any[]>([]);
  const [showMyWorkOverview, setShowMyWorkOverview] = useState(false);
  const [displayLocale, setDisplayLocale] = useState<Locale>(getLocale);
  const [invoiceDocuments, setInvoiceDocuments] = useState<InvoiceDocument[]>([]);
  const [invoiceBusyId, setInvoiceBusyId] = useState("");
  const workspaceMembers = useMembers() as WorkspaceMember[];
  const joinedWorkspace = useMemo(
    () => isJoinedWorkspaceMember(user?.uid, workspaceMembers),
    [user?.uid, workspaceMembers],
  );
  const setWorkspaceMembers = useCallback(
    (update: WorkspaceMember[] | ((prev: WorkspaceMember[]) => WorkspaceMember[])) => {
      applyStoreUpdate(membersStore, update as any);
    },
    [],
  );
  const [workspaceTeams, setWorkspaceTeams] = useState<WorkspaceTeam[]>([]);
  const [sprints, setSprints] = useState<SprintRecord[]>([]);
  const [driveFolders, setDriveFolders] = useState<DriveFolder[]>([]);
  const [driveRoot, setDriveRoot] = useState<DriveFolder | null>(null);
  const [driveMessage, setDriveMessage] = useState("");
  const [workspaceInvites, setWorkspaceInvites] = useState<any[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [isBetaApprover, setIsBetaApprover] = useState(false);
  const [feedbackReports, setFeedbackReports] = useState<FeedbackReport[]>([]);
  const [captureAddress, setCaptureAddress] = useState<CaptureAddress | null>(null);
  const [teamCaptureAddresses, setTeamCaptureAddresses] = useState<CaptureAddress[]>([]);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [clearPureAiBusy, setClearPureAiBusy] = useState(false);
  const [pricingSyncBusy, setPricingSyncBusy] = useState(false);
  const [portfolioFollowersBusy, setPortfolioFollowersBusy] = useState(false);
  const [restoreCreatorAssigneesBusy, setRestoreCreatorAssigneesBusy] = useState(false);
  const [workItemMessages, setWorkItemMessages] = useState<any[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  useEffect(() => {
    if (lens.kind !== "requests") return;
    const ticketId = new URLSearchParams(location.search).get("ticket");
    if (ticketId) setSelectedRequestId(ticketId);
  }, [lens.kind, location.search]);
  const portalRequesterSyncRef = useRef<Set<string>>(new Set());
  const [costTemplates, setCostTemplates] = useState<any[]>([]);
  const [projectTemplates, setProjectTemplates] = useState<any[]>([]);
  const [strategicGoals, setStrategicGoals] = useState<any[]>([]);
  const [strategicMeasures, setStrategicMeasures] = useState<any[]>([]);
  const [strategicRecords, setStrategicRecords] = useState<any[]>([]);
  const [odiseusMemory, setOdysseusMemory] = useState<any[]>([]);
  const [odiseusActivity, setOdysseusActivity] = useState<any[]>([]);
  const [workspaceSkills, setWorkspaceSkills] = useState<any[]>([]);
  const [odiseusSchedules, setOdysseusSchedules] = useState<any[]>([]);
  const deferredSubscribeRef = useRef<((packs: FirestoreListenPacks) => () => void) | null>(null);
  const deferredPackHandles = useRef(new Map<string, () => void>());
  const aiContextCacheRef = useRef<{
    workspaceId: string;
    loadedAt: number;
    rows: Record<string, any[]>;
  } | null>(null);
  const previousWorkspaceDataId = useRef(workspace?.id ?? null);
  useEffect(() => {
    if (!workspace?.id || previousWorkspaceDataId.current === workspace.id) return;
    previousWorkspaceDataId.current = workspace.id;
    clearWorkspaceDataStores();
    setConversations([]);
    setConversationId(null);
    setMessages([]);
    setProjects([]);
    setTasks([]);
    setMilestones([]);
    setRisks([]);
    setKnowledgeItems([]);
    setCategories([]);
    setNotebookEntries([]);
    setWorkspaceTables([]);
    setWorkspaceRecords([]);
    setSupportCases([]);
    setReviewItems([]);
    setReviewHistory([]);
    setInvoiceDocuments([]);
    setWorkspaceMembers([]);
    setWorkspaceTeams([]);
    setSprints([]);
    setWorkspaceInvites([]);
    setAccessRequests([]);
    setIsBetaApprover(false);
    setFeedbackReports([]);
    setCaptureAddress(null);
    setTeamCaptureAddresses([]);
    setWorkItemMessages([]);
    setSelectedRequestId(null);
    setCostTemplates([]);
    setProjectTemplates([]);
    setStrategicGoals([]);
    setStrategicMeasures([]);
    setStrategicRecords([]);
    setOdysseusMemory([]);
    setOdysseusActivity([]);
    setWorkspaceSkills([]);
    setOdysseusSchedules([]);
    aiContextCacheRef.current = null;
  }, [workspace?.id]);
  const [agentRoutines, setAgentRoutines] = useState<RoutineSpec[]>([]);
  const [liveOdysseusSteps, setLiveOdysseusSteps] = useState<OdysseusRunStep[]>(
    [],
  );
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [streamed, setStreamed] = useState("");
  const [judgment, setJudgment] = useState<JudgmentAssessment | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("certo-sidebar-collapsed") === "true"
      : false,
  );
  const [sidebarSections, setSidebarSections] = useState<{
    projects: boolean;
    tables: boolean;
    favorites: boolean;
    recent: boolean;
    conversations: boolean;
    management: boolean;
  }>(() => {
    const defaults = {
      projects: true,
      tables: true,
      favorites: true,
      recent: false,
      conversations: false,
      management: false,
    };
    if (typeof window === "undefined") return defaults;
    try {
      const raw = window.localStorage.getItem("certo-sidebar-sections");
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw), conversations: false };
    } catch {
      return defaults;
    }
  });
  const toggleSidebarSection = (
    key: "projects" | "tables" | "favorites" | "recent" | "conversations" | "management",
  ) => {
    setSidebarSections((current) => {
      const next = { ...current, [key]: !current[key] };
      window.localStorage.setItem("certo-sidebar-sections", JSON.stringify(next));
      return next;
    });
  };
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [noteQuickCaptureOpen, setNoteQuickCaptureOpen] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [odysseusPanelOpen, setOdysseusPanelOpen] = useState(false);
  const [odysseusPanelToken, setOdysseusPanelToken] = useState<string | null>(null);
  const [odysseusPanelScope, setOdysseusPanelScope] = useState<OdysseusPanelScope>({
    kind: "day",
    entityId: null,
    label: "Mi día",
  });
  const [ritualSessions, setRitualSessions] = useState<RoutineSession[]>([]);
  const [weeklyPlanSession, setWeeklyPlanSession] = useState<RoutineSession | null>(null);
  const [activeRitual, setActiveRitual] = useState<RoutineSession | null>(null);
  const [homeItemLayout, setHomeItemLayout] = useState<"panel" | "expanded">("panel");
  const [destructiveDialog, setDestructiveDialog] = useState<{
    verb: string;
    entityName: string;
    description?: string;
    impact: string[];
    options?: { id: string; title: string; explanation: string }[];
    defaultOptionId?: string;
    onConfirm: (optionId?: string) => void | Promise<void>;
  } | null>(null);
  const [destructiveBusy, setDestructiveBusy] = useState(false);
  const [projectLifecycle, setProjectLifecycle] = useState<{
    request: ProjectLifecycleRequest;
    preview: ProjectLifecyclePreview;
    names: string[];
    scope: string;
    busy: boolean;
    stale: boolean;
    error: string;
  } | null>(null);
  const lifecycleScope = useRef("");
  lifecycleScope.current = `${workspace?.id || ""}:${user?.uid || ""}`;
  const lifecycleInFlight = useRef(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [contextTaskSearch, setContextTaskSearch] = useState("");
  const [chatsExpanded, setChatsExpanded] = useState(false);
  const [projectConsoleId, setProjectConsoleId] = useState<string | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const panel = (
    lens.kind === "settings"
        ? "settings"
        : lens.kind === "agents"
          ? lens.section === "automations"
            ? "skills"
            : lens.section === "activity"
              ? "digest"
              : null
          : lens.kind === "more"
            ? lens.section === "automations"
              ? "skills"
              : lens.section === "updates"
                ? "digest"
                : lens.section === "workspace"
                  ? "workspace"
                  : null
            : null
  ) as Panel;
  const setPanel = (next: Panel) => {
    setSidebarOpen(false);
    if (!next) {
      navigate("/home");
      return;
    }
    if (next === "today") navigate("/home");
    else if (next === "projects") navigate("/projects");
    else if (next === "project") {
      const id = projectConsoleId || (lens.kind === "project" ? lens.projectId : null);
      navigate(id ? `/work/projects/${id}` : "/projects");
    } else if (next === "approvals") navigate("/approvals");
    else if (next === "skills") navigate("/rutinas");
    else if (next === "digest") navigate("/agents/activity");
    else if (next === "workspace") navigate("/workspace");
    else if (next === "settings") navigate("/settings");
  };
  const centerView: CenterView =
    lens.kind === "approvals"
      ? "approvals"
      : lens.kind === "notes" || (lens.kind === "project" && lens.tab === "notes")
      ? "notes"
      : lens.kind === "tables"
      ? "tables"
      : lens.kind === "tables-dashboard"
      ? "tables-dashboard"
      : lens.kind === "dashboard"
      ? "dashboard"
      : lens.kind === "workload"
      ? "workload"
      : lens.kind === "relationships"
      ? "relationships"
      : lens.kind === "timesheets"
      ? "timesheets"
      : lens.kind === "project"
      ? lens.tab === "strategy"
          ? "strategy"
          : "project"
      : lens.kind === "my-work" || lens.kind === "certo-run"
        ? "items"
        : lens.kind === "feedback"
        ? "requests"
        : lens.kind === "requests"
          ? "requests"
        : lens.kind === "work"
          ? lens.section === "issues"
            ? "items"
            : "portfolio"
          : lens.kind === "agents"
            ? "agents"
            : lens.kind === "routines"
              ? "routines"
            : lens.kind === "invoices"
              ? "invoices"
            : "conversation";
  const goCenterView = (next: CenterView) => {
    const projectId =
      (lens.kind === "project" ? lens.projectId : null) || projectConsoleId;
    if (next === "portfolio") navigate("/projects");
    else if (next === "project" && projectId) navigate(`/work/projects/${projectId}`);
    else if (next === "notes") {
      if (projectId && lens.kind === "project") navigate(`/work/projects/${projectId}/notes`);
      else navigate("/notes");
    }
    else if (next === "tables") navigate("/tables");
    else if (next === "dashboard") navigate("/dashboard");
    else if (next === "workload") navigate("/workload");
    else if (next === "relationships") navigate("/relationships");
    // Legacy /tasks URL opens the project console on Items (tasks = backlog = items).
    else if (next === "items" && projectId)
      navigate(`/work/projects/${projectId}/tasks`);
    else if (next === "items") navigate("/my-work");
    else if (next === "strategy" && projectId) navigate(`/work/projects/${projectId}/strategy`);
    else if (next === "agents") navigate("/agents");
    else if (next === "routines") navigate("/rutinas");
    else if (next === "invoices") navigate("/billing");
    else if (next === "feedback") navigate("/supportops");
    else if (next === "requests") navigate("/requests");
    else navigate("/home");
  };
  const projectConsoleInitialTab = "items";
  const [selectedWorkItemId, setSelectedWorkItemId] = useState<string | null>(() =>
    itemIdFromSearch(typeof window === "undefined" ? "" : window.location.search),
  );
  const [groupedMyWork, setGroupedMyWork] = useState(false);
  const [recentItemIds, setRecentItemIds] = useState<string[]>(() => readRecentItemIds());
  const portfolioViewFromUrl = useMemo(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("view") === "economics" || params.has("financeLine")) {
      return "economics" as const;
    }
    if (params.get("view") === "dashboard") return "dashboard" as const;
    if (params.get("view") === "list") return "overview" as const;
    if (
      location.pathname.replace(/\/+$/, "") === "/finance" ||
      location.pathname.replace(/\/+$/, "") === "/costs" ||
      location.pathname.replace(/\/+$/, "") === "/financials"
    ) {
      return "economics" as const;
    }
    return "overview" as const;
  }, [location.pathname, location.search]);
  const highlightFinanceLineIdFromUrl = useMemo(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(location.search).get("financeLine");
  }, [location.search]);
  const [highlightFinanceLineId, setHighlightFinanceLineId] = useState<string | null>(
    () => {
      if (typeof window === "undefined") return null;
      return new URLSearchParams(window.location.search).get("financeLine");
    },
  );
  useEffect(() => {
    if (highlightFinanceLineIdFromUrl) {
      setHighlightFinanceLineId(highlightFinanceLineIdFromUrl);
    }
  }, [highlightFinanceLineIdFromUrl]);
  const [notice, setNotice] = useState("");
  const [dataSyncIssue, setDataSyncIssue] = useState<"quota" | "unavailable" | null>(null);
  const [dataRetryVersion, setDataRetryVersion] = useState(0);
  const reportDataSyncError = useCallback((error: unknown) => {
    if (isFirestoreQuotaError(error)) {
      setDataSyncIssue("quota");
    } else if (
      error && typeof error === "object" && "code" in error &&
      ["unavailable", "deadline-exceeded"].includes(String(error.code))
    ) {
      setDataSyncIssue((current) => current || "unavailable");
    }
  }, []);
  const [noticeKind, setNoticeKind] = useState<"success" | "warning" | "error" | "info">(
    "success",
  );
  const flashNotice = (
    text: string,
    kind: "success" | "warning" | "error" | "info" = "success",
  ) => {
    setNoticeKind(kind);
    setNotice(text);
  };
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const [cleanSlateOpen, setCleanSlateOpen] = useState(false);
  const [cleanConfirmText, setCleanConfirmText] = useState("");
  const [cleaning, setCleaning] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  // Wizard open state lives in uiStore (create vs context). Local mirrors removed.
  const openProjectWizard = useCallback((intent: "create" | "context" = "create") => {
    uiStore.openProjectWizard(intent);
  }, []);
  const openQuickProject = useCallback(() => {
    uiStore.openQuickProject();
  }, []);
  const [createTableWizardOpen, setCreateTableWizardOpen] = useState(false);
  const [createTableProjectId, setCreateTableProjectId] = useState<string | null>(null);
  const [systemTemplateGalleryOpen, setSystemTemplateGalleryOpen] = useState(false);
  const createMenuRef = useRef<HTMLDivElement | null>(null);
  const [createMenuPos, setCreateMenuPos] = useState({ top: 0, right: 0 });
  const [agentBuilderOpen, setAgentBuilderOpen] = useState(false);
  const [agentOutcomeDraft, setAgentOutcomeDraft] = useState("");
  const [workspaceNameDraft, setWorkspaceNameDraft] = useState("");
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member" | "viewer">(
    "member",
  );
  const [aliasDraft, setAliasDraft] = useState("");
  const [emojiDraft, setEmojiDraft] = useState("🙂");
  const [newTeamName, setNewTeamName] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [widgetToken, setWidgetToken] = useState("");
  const [widgetBusy, setWidgetBusy] = useState(false);
  const [widgetError, setWidgetError] = useState("");
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const voiceSessionRef = useRef(false);

  const dataAccessKey = useMemo(() => {
    if (!user || !workspace) return "";
    const emailLower = normalizeAccessEmail(user.email);
    const currentMember = workspaceMembers.find((member) => {
      if (member.userId === user.uid) return true;
      const memberEmail = normalizeAccessEmail(member.email || member.emailLower);
      return Boolean(emailLower && memberEmail && memberEmail === emailLower);
    });
    const isOwner = workspace.ownerId === user.uid;
    const canSeeWorkspacePortfolio = shouldTryWorkspacePortfolioQuery({
      isOwner,
      member: currentMember,
    });
    const canTriageFeedback = canManageWorkspaceMembers(
      currentMember?.role,
      isOwner,
    );
    // Stable key: ignore roster churn; only restart when access mode changes.
    return [
      user.uid,
      workspace.id,
      canSeeWorkspacePortfolio ? "portfolio" : "role",
      canTriageFeedback ? "triage" : "self",
      isJoinedWorkspaceMember(user.uid, workspaceMembers) ? "joined" : "guest",
    ].join("|");
  }, [user, workspace, workspaceMembers]);

  useEffect(() => {
    if (!user || !workspace) return;
    setWorkspaceNameDraft(workspace.name || "Workspace");
    const emailLower = normalizeAccessEmail(user.email);
    const memberId = accessMemberId(workspace.id, user.uid);
    const currentMember = workspaceMembers.find((member) => {
      if (member.userId === user.uid) return true;
      const memberEmail = normalizeAccessEmail(member.email || member.emailLower);
      return Boolean(emailLower && memberEmail && memberEmail === emailLower);
    });
    const canTriageFeedback = canManageWorkspaceMembers(
      currentMember?.role,
      workspace.ownerId === user.uid,
    );
    const extraUnsubscribers: Array<() => void> = [];

    // Core collections owned by startWorkspaceData → stores (signature-stable).
    const stopWorkspaceData = startWorkspaceData({
      db,
      user: { uid: user.uid, email: user.email },
      workspace: { id: workspace.id, ownerId: workspace.ownerId },
      members: workspaceMembers as any[],
      memberId,
      emailLower,
      onConversationId: setConversationId,
      onError: reportDataSyncError,
    });

    // Non-store shell listeners (feedback, capture, deferred packs).
    const makeQueryLocal = (
      name: string,
      callback: (items: any[]) => void,
      activeOnly = false,
      personal = false,
    ) => {
      const clauses: any[] = personal
        ? [
            where("userId", "==", user.uid),
            where("workspaceId", "==", workspace.id),
          ]
        : [where("workspaceId", "==", workspace.id)];
      if (activeOnly) clauses.push(where("status", "==", "active"));
      return onSnapshot(
        query(collection(db, name), ...clauses),
        (snapshot) => {
          if (!hasConfirmedSnapshotData(snapshot)) return;
          callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
        },
        (error) => {
          logFirestoreListenError(name, error);
          reportDataSyncError(error);
        },
      );
    };
    const mergeQueriesLocal = (
      name: string,
      queryClauses: any[][],
      publish: (items: any[]) => void,
    ) => {
      const merge = createCompleteSnapshotMerge<any>(
        queryClauses.length,
        publish,
        (item) => item?.workspaceId === workspace.id,
      );
      return queryClauses.map((clauses, index) =>
        onSnapshot(
          query(collection(db, name), ...clauses),
          (snapshot) => {
            if (!hasConfirmedSnapshotData(snapshot)) return;
            merge.update(
              index,
              snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
            );
          },
          (error) => {
            logFirestoreListenError(`${name} ${index}`, error);
            merge.fail(index);
            reportDataSyncError(error);
          },
        ),
      );
    };

    const unsubscribers: Array<() => void> = [
      stopWorkspaceData,
      ...mergeQueriesLocal(
        "feedback_reports",
        canTriageFeedback
          ? [[where("workspaceId", "==", workspace.id)]]
          : [[where("userId", "==", user.uid), where("workspaceId", "==", workspace.id)]],
        (items) =>
          setFeedbackReports(
            (items as FeedbackReport[]).sort(
              (left, right) =>
                timestamp(right.createdAt) - timestamp(left.createdAt),
            ),
          ),
      ),
      onSnapshot(
        query(
          collection(db, "capture_addresses"),
          where("workspaceId", "==", workspace.id),
          where("userId", "==", user.uid),
          where("kind", "==", "personal"),
        ),
        (snapshot) => {
          if (!hasConfirmedSnapshotData(snapshot)) return;
          const rows = snapshot.docs.map(
            (item) => ({ id: item.id, ...item.data() }) as CaptureAddress,
          );
          const active =
            rows.find((row) => (row.status || "active") === "active") || rows[0] || null;
          setCaptureAddress(active);
        },
        reportDataSyncError,
      ),
      onSnapshot(
        query(
          collection(db, "capture_addresses"),
          where("workspaceId", "==", workspace.id),
          where("userId", "==", user.uid),
          where("kind", "==", "team"),
        ),
        (snapshot) => {
          if (!hasConfirmedSnapshotData(snapshot)) return;
          const rows = snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }) as CaptureAddress)
            .filter((row) => (row.status || "active") === "active")
            .sort((left, right) =>
              String(left.email || "").localeCompare(String(right.email || "")),
            );
          setTeamCaptureAddresses(rows);
        },
        reportDataSyncError,
      ),
    ];

    const memberCanList = isJoinedWorkspaceMember(user.uid, workspaceMembers);
    deferredSubscribeRef.current = (listenPacks) => {
    const packUnsubscribers: Array<() => void> = [];

    if (listenPacks.milestones) {
      packUnsubscribers.push(
        makeQueryLocal("milestones", (items) => {
          setMilestones(items);
          milestonesStore.replaceAll(items as any);
        }),
      );
    }

    if (listenPacks.financeOps) {
      packUnsubscribers.push(
        makeQueryLocal("support_cases", setSupportCases, false, true),
        makeQueryLocal("boldr_risks", (items) => {
          setRisks(items);
          risksStore.replaceAll(items as any);
        }),
      );
      if (memberCanList) {
        packUnsubscribers.push(
          makeQueryLocal("invoice_documents", (items) => {
            setInvoiceDocuments(items as InvoiceDocument[]);
            invoicesStore.replaceAll(items as any);
          }),
          makeQueryLocal("sprints", (items) => setSprints(items as SprintRecord[])),
          makeQueryLocal("cost_templates", (items) => {
            setCostTemplates(items);
            costTemplatesStore.replaceAll(items as any);
          }),
        );
      } else {
        packUnsubscribers.push(
          makeQueryLocal("sprints", (items) => setSprints(items as SprintRecord[]), false, true),
          makeQueryLocal("cost_templates", (items) => {
            setCostTemplates(items);
            costTemplatesStore.replaceAll(items as any);
          }, false, true),
        );
      }
    }

    if (listenPacks.templatesCategories) {
      packUnsubscribers.push(
        makeQueryLocal("agent_templates", (items) =>
          setProjectTemplates(
            items.filter((item) => item.templateType === "project"),
          ),
        ),
      );
    }

    if (listenPacks.strategyKnowledge) {
      packUnsubscribers.push(
        makeQueryLocal("strategic_goals", setStrategicGoals),
        makeQueryLocal("key_results", setStrategicMeasures),
        makeQueryLocal("strategic_initiatives", setStrategicRecords),
        ...mergeQueriesLocal(
          "knowledge_items",
          [
            [where("userId", "==", user.uid), where("workspaceId", "==", workspace.id)],
            ...(memberCanList
              ? [[where("workspaceId", "==", workspace.id), where("projectId", "!=", "")]]
              : []),
          ],
          setKnowledgeItems,
        ),
      );
    }

    if (listenPacks.notes) {
      packUnsubscribers.push(
        makeQueryLocal(
          "notebook_entries",
          (items) => setNotebookEntries(items as NotebookEntry[]),
          false,
          true,
        ),
      );
    }

    if (listenPacks.tables && memberCanList) {
      const tablePlans = readableTableQueryPlans(workspace.id, user.uid);
      if (tablePlans.length > 0) {
        packUnsubscribers.push(
          ...mergeQueriesLocal(
            TABLES,
            tablePlans.map((plan) =>
              plan.map((filter) =>
                filter.op === "in"
                  ? where(filter.field, "in", readableInList(filter))
                  : where(filter.field, "==", readableEquality(filter)),
              ),
            ),
            (items) => {
              const rows = (items as TableDoc[]).map((row) => ({
                ...row,
                id: row.id,
              }));
              setWorkspaceTables(rows);
              tablesStore.replaceAll(rows as any);
            },
          ),
        );
      }
    }

    if (listenPacks.review) {
      packUnsubscribers.push(
        makeQueryLocal(
          "review_candidates",
          (items) => {
            setReviewItems(
              items.filter((item) =>
                ["pending", "approved_for_review"].includes(item.status),
              ),
            );
            setReviewHistory(items.filter((item) => ["approved", "dismissed"].includes(item.status)));
          },
          false,
          true,
        ),
      );
    }

    if (listenPacks.odysseus) {
      packUnsubscribers.push(
        makeQueryLocal("odiseus_memory", setOdysseusMemory, false, true),
        makeQueryLocal(
          "odiseus_activity",
          (items) =>
            setOdysseusActivity(
              items.sort(
                (left, right) =>
                  timestamp(right.createdAt) - timestamp(left.createdAt),
              ),
            ),
          false,
          true,
        ),
        makeQueryLocal("skills", setWorkspaceSkills, false, true),
        makeQueryLocal("scheduled_tasks", setOdysseusSchedules, false, true),
      );
    }

    return () => packUnsubscribers.forEach((unsubscribe) => unsubscribe());
    };

    return () => {
      stopSubscriptionPacks(deferredPackHandles.current);
      deferredSubscribeRef.current = null;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      extraUnsubscribers.forEach((unsubscribe) => unsubscribe());
    };
    // The core shell stays subscribed across route changes.
  }, [dataAccessKey, dataRetryVersion, reportDataSyncError]);

  // Tags are shown on Home and My Work, which do not load the templates pack.
  // A user-scoped query also picks up legacy category docs that have no workspaceId.
  useEffect(() => {
    if (!user?.uid || !workspace?.id) {
      setCategoriesReady(false);
      return;
    }
    setCategoriesReady(false);
    return onSnapshot(
      query(collection(db, "categories"), where("userId", "==", user.uid)),
      (snapshot) => {
        if (!hasConfirmedSnapshotData(snapshot)) return;
        const visible = categoriesVisibleInWorkspace(
          snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          workspace.id,
        );
        setCategories(visible);
        categoriesStore.replaceAll(visible as any);
        setCategoriesReady(true);
      },
      (error) => {
        logFirestoreListenError("categories", error);
        reportDataSyncError(error);
      },
    );
  }, [user?.uid, workspace?.id, dataRetryVersion, reportDataSyncError]);

  // Per-project closed/open tasks while viewing a project console.
  useEffect(() => {
    if (!workspace?.id || lens.kind !== "project" || !lens.projectId) return;
    return subscribeProjectTasks(db, workspace.id, lens.projectId, Boolean(user?.uid && workspace.ownerId === user.uid), reportDataSyncError);
  }, [workspace?.id, workspace?.ownerId, user?.uid, lens.kind, lens.kind === "project" ? lens.projectId : null, dataRetryVersion, reportDataSyncError]);

  useEffect(() => {
    const subscribe = deferredSubscribeRef.current;
    if (!subscribe) return;
    reconcileSubscriptionPacks(deferredPackHandles.current, listenPacks, (name) => subscribe(singleFirestoreListenPack(name)));
  }, [dataAccessKey, dataRetryVersion, listenPacks.key]);

  useEffect(() => {
    if (lens.kind !== "requests" || !selectedRequestId) return;
    setWorkItemMessages([]);
    return subscribeItemMessages(selectedRequestId, setWorkItemMessages, reportDataSyncError);
  }, [lens.kind, selectedRequestId, dataRetryVersion, reportDataSyncError]);

  useEffect(() => {
    window.localStorage.setItem(
      "certo-sidebar-collapsed",
      String(sidebarCollapsed),
    );
  }, [sidebarCollapsed]);

  // Move Pure AI followers off empty Personal / email-named workspaces.
  useEffect(() => {
    if (!user?.email || !workspace || !workspaces.length) return;
    if (!emailMatchesPureAiFollower(user.email)) return;
    if (isPureAiWorkspace(workspace)) return;
    if (!isPersonalOrEmailNamedWorkspace(workspace, user.email)) return;
    const pureAi = workspaces.find((item) => isPureAiWorkspace(item));
    if (!pureAi || pureAi.id === workspace.id) return;
    setWorkspace(pureAi, { reload: false });
    setNotice("Te moví a Pure AI Workspace para que veas el portafolio.");
  }, [user?.email, user?.uid, workspace?.id, workspaces, setWorkspace]);

  // Self-heal: follower on Pure AI always gets admin + portfolioViewer.
  useEffect(() => {
    if (!user || !workspace) return;
    if (!isPureAiWorkspace(workspace)) return;
    if (!emailMatchesPureAiFollower(user.email)) return;
    const member = workspaceMembers.find((item) => item.userId === user.uid);
    if (member && String(member.role || "").toLowerCase() === "admin" && member.portfolioViewer) {
      return;
    }
    void selfHealPureAiFollowerMembership({
      db,
      user,
      workspace,
      member: member || null,
    }).catch(() => undefined);
  }, [user?.uid, user?.email, workspace?.id, workspaceMembers]);

  useEffect(() => {
    if (!workspace?.id || !user?.uid) {
      setAgentRoutines([]);
      return;
    }
    let cancelled = false;
    void listRoutinesForWorkspace(workspace.id, user.uid)
      .then((rows) => {
        if (!cancelled) setAgentRoutines(rows);
      })
      .catch((error) => {
        if (!cancelled) reportDataSyncError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, user?.uid, centerView, dataRetryVersion, reportDataSyncError]);

  useEffect(() => {
    if (!workspace?.id || !user?.uid) {
      setRitualSessions([]);
      setWeeklyPlanSession(null);
      return;
    }
    let cancelled = false;
    void Promise.all([
      listReadySessions(workspace.id, user.uid),
      getLatestWeeklyPlanSession(workspace.id, user.uid),
    ])
      .then(([ready, weekly]) => {
        if (cancelled) return;
        setRitualSessions(
          ready.map((session) =>
            applySessionExpiry(session, getManifest(session.recipeId)),
          ),
        );
        setWeeklyPlanSession(weekly);
      })
      .catch((error) => {
        if (!cancelled) reportDataSyncError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, user?.uid, activeRitual?.id, dataRetryVersion, reportDataSyncError]);

  const openRitualSession = async (sessionLike: any) => {
    if (!sessionLike?.id) return;
    let session = ritualSessions.find((row) => row.id === sessionLike.id) || null;
    if (!session && workspace?.id && user?.uid) {
      const ready = await listReadySessions(workspace.id, user.uid);
      session = ready.find((row) => row.id === sessionLike.id) || null;
    }
    if (!session) return;
    const manifest = getManifest(session.recipeId);
    if (!manifest) return;
    if (!session.prepared || session.prepared.deferred) {
      const plan =
        session.recipeId === "close-day" && user?.uid
          ? await getDayPlan(user.uid, localDateKey(new Date()))
          : null;
      const prepared = prepareRitualData(manifest.prepare.gather, {
        userId: user?.uid || "",
        tasks,
        projects,
        dayPlan: plan,
        myItems:
          session.recipeId === "close-day"
            ? filterMyWorkTasks(tasks, "today", personalActor, workspaceMembers)
            : undefined,
      });
      session = { ...session, prepared };
    }
    setActiveRitual(applySessionExpiry(session, manifest));
  };

  const chainOrRefreshRitual = async (result: {
    sessionId: string;
    noteId: string;
    chainTo?: string;
  }) => {
    setActiveRitual(null);
    if (result.chainTo && workspace?.id && user?.uid) {
      const nextManifest = getManifest(result.chainTo);
      if (nextManifest) {
        const prepared = prepareRitualData(nextManifest.prepare.gather, {
          userId: user.uid,
          tasks,
          projects,
        });
        const id = await createRoutineSession({
          workspaceId: workspace.id,
          userId: user.uid,
          routineId: `chain-${result.sessionId}`,
          recipeId: nextManifest.id,
          prepared,
          estimatedMinutes: nextManifest.estimatedMinutes,
        });
        const ready = await listReadySessions(workspace.id, user.uid);
        const created = ready.find((row) => row.id === id);
        if (created) setActiveRitual(created);
      }
    }
    if (workspace?.id && user?.uid) {
      const [ready, weekly] = await Promise.all([
        listReadySessions(workspace.id, user.uid),
        getLatestWeeklyPlanSession(workspace.id, user.uid),
      ]);
      setRitualSessions(
        ready.map((session) =>
          applySessionExpiry(session, getManifest(session.recipeId)),
        ),
      );
      setWeeklyPlanSession(weekly);
    }
  };

  useEffect(() => {
    if (!user || !workspace) return;
    // startWorkspaceData already owns workspace_members → membersStore. The
    // shell reads that store through useMembers(); a second identical query
    // here only duplicates initial roster work and creates a race on reload.
    return onSnapshot(
      query(collection(db, "agent_groups"), where("workspaceId", "==", workspace.id)),
      (snapshot) => {
        if (!hasConfirmedSnapshotData(snapshot)) return;
        setWorkspaceTeams(
          snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }) as WorkspaceTeam)
            .filter((team: any) => team.groupType === "workspace_team" && team.status !== "archived"),
        );
      },
      reportDataSyncError,
    );
  }, [
    user?.uid,
    workspace?.id,
    dataRetryVersion,
    reportDataSyncError,
  ]);

  useEffect(() => {
    if (!workspace?.id || !listenPacks.invites) return;
    return onSnapshot(
      query(collection(db, "agent_invites"), where("workspaceId", "==", workspace.id)),
            (snapshot) => {
        if (!hasConfirmedSnapshotData(snapshot)) return;
        setWorkspaceInvites(snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() }))
          .filter((invite: any) => invite.inviteType === "workspace_member"));
      },
      reportDataSyncError,
    );
  }, [workspace?.id, listenPacks.invites, dataRetryVersion, reportDataSyncError]);

  const canReadAccessRequests = Boolean(user?.uid && workspace?.id) && canManageWorkspaceMembers(
    workspaceMembers.find((row) => row.userId === user?.uid)?.role,
    workspace?.ownerId === user?.uid,
  );
  useEffect(() => {
    if (!listenPacks.accessRequests || !user?.uid || !workspace?.id || !canReadAccessRequests) return;
    let cancelled = false;
    const list = httpsCallable<{ workspaceId: string }, { requests: AccessRequest[] }>(
      getFunctions(app, "us-central1"), "listBetaAccessRequests",
    );
    void list({ workspaceId: workspace.id })
      .then(({ data }) => {
        if (cancelled) return;
        setIsBetaApprover(true);
        setAccessRequests(data.requests
          .sort((left, right) =>
            timestamp(right.requestedAt || right.updatedAt) -
            timestamp(left.requestedAt || left.updatedAt)));
      })
      .catch((error) => {
        if (cancelled) return;
        setIsBetaApprover(false);
        setAccessRequests([]);
        if (error?.code !== "functions/permission-denied" &&
            error?.code !== "functions/not-found" &&
            error?.code !== "functions/failed-precondition") reportDataSyncError(error);
      });
    return () => { cancelled = true; };
  }, [listenPacks.accessRequests, user?.uid, workspace?.id, canReadAccessRequests, dataRetryVersion, reportDataSyncError]);

  useEffect(() => {
    if (!conversationId || !user || !workspace) {
      setMessages([]);
      return;
    }
    return onSnapshot(
      query(
        collection(db, "boldi_messages"),
        where("conversationId", "==", conversationId),
        where("userId", "==", user.uid),
        where("workspaceId", "==", workspace.id),
      ),
            (snapshot) => {
        if (!hasConfirmedSnapshotData(snapshot)) return;
        setMessages(
          snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }) as Message)
            .sort(
              (left, right) =>
                timestamp(left.createdAt) - timestamp(right.createdAt),
            ),
        );
      },
      reportDataSyncError,
    );
  }, [conversationId, user?.uid, workspace?.id, dataRetryVersion, reportDataSyncError]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streamed, submitting]);

  useEffect(() => {
    const Recognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!Recognition) return;
    setVoiceSupported(true);
    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      setInput(
        Array.from(event.results)
          .map((result: any) => result[0].transcript)
          .join(" "),
      );
    };
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, []);

  const activeProjects = useMemo(
    () =>
      sortProjectsByRecency(
        projects.filter((project) => !isClosed(project.status)),
      ),
    [projects],
  );
  const sidebarProjects = useMemo(
    () => sidebarProjectGroups(sidebarProjectRows),
    [sidebarProjectRows],
  );
  const viewerProjectIds = useMemo(() => {
    const ids = projects.map((project) => String(project.id)).filter(Boolean);
    if (ids.length > 0) return ids;
    // Portfolio and Settings gate the shell project array. Sidebar rows still
    // know which projects exist, so project-scoped tables stay visible.
    return sidebarProjectRows.map((row) => String(row.id)).filter(Boolean);
  }, [projects, sidebarProjectRows]);
  const visibleTables = useMemo(() => {
    if (!user?.uid) return [];
    return workspaceTables
      .filter((table) => canSeeTable(table, user.uid, viewerProjectIds))
      .sort((a, b) => {
        const fav = Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
        if (fav) return fav;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
  }, [user?.uid, viewerProjectIds, workspaceTables]);
  const visibleTableIdsKey = JSON.stringify([...new Set(visibleTables.map((table) => String(table.id || "")))].filter(Boolean).sort());
  const visibleTableIds = useMemo(() => JSON.parse(visibleTableIdsKey) as string[], [visibleTableIdsKey]);
  useEffect(() => {
    setWorkspaceRecordsReadFailed(false);
    if (!user?.uid || !workspace?.id || !listenPacks.tableRecords || !joinedWorkspace) {
      setWorkspaceRecords([]);
      return;
    }
    const plans = readableRecordQueryPlans(
      workspace.id,
      visibleTableIds,
    );
    if (plans.length === 0) {
      setWorkspaceRecords([]);
      return;
    }
    const merge = createCompleteSnapshotMerge<RecordDoc>(
      plans.length,
      setWorkspaceRecords,
      (item) => item?.workspaceId === workspace.id,
    );
    const stops = plans.map((plan, index) =>
      onSnapshot(
        query(
          collection(db, TABLE_RECORDS),
          ...plan.map((filter) =>
            filter.op === "in"
              ? where(filter.field, "in", readableInList(filter))
              : where(filter.field, "==", readableEquality(filter)),
          ),
        ),
        (snapshot) => {
          if (!hasConfirmedSnapshotData(snapshot)) return;
          merge.update(
            index,
            snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as RecordDoc),
          );
        },
        (error) => {
          logFirestoreListenError(`table_records ${index}`, error);
          setWorkspaceRecordsReadFailed(true);
          merge.fail(index);
          reportDataSyncError(error);
        },
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [
    user?.uid,
    workspace?.id,
    listenPacks.tableRecords,
    dataRetryVersion,
    reportDataSyncError,
    joinedWorkspace,
    visibleTableIds,
  ]);
  const archivedTables = useMemo(() => {
    if (!user?.uid) return [];
    return workspaceTables
      .filter((table) =>
        canSeeTable(table, user.uid, viewerProjectIds, { includeArchived: true }),
      )
      .filter((table) => tableLifecycleStatus(table) === "archived")
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }, [user?.uid, viewerProjectIds, workspaceTables]);
  const deletedTables = useMemo(() => {
    if (!user?.uid) return [];
    return workspaceTables
      .filter((table) =>
        canSeeTable(table, user.uid, viewerProjectIds, { includeDeleted: true }),
      )
      .filter((table) => tableLifecycleStatus(table) === "deleted")
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }, [user?.uid, viewerProjectIds, workspaceTables]);
  const activeTable = useMemo(() => {
    if (lens.kind !== "tables" || !lens.tableId) return null;
    const fromVisible = visibleTables.find((table) => table.id === lens.tableId);
    if (fromVisible) return fromVisible;
    return (
      archivedTables.find((table) => table.id === lens.tableId) ||
      deletedTables.find((table) => table.id === lens.tableId) ||
      null
    );
  }, [lens, visibleTables, archivedTables, deletedTables]);
  const activeTableSharedRecords = useMemo(
    () => activeTable ? sharedTableRecords(activeTable.workspaceId, activeTable.id, visibleTableIds, workspaceRecords, joinedWorkspace && !workspaceRecordsReadFailed) : undefined,
    [activeTable?.workspaceId, activeTable?.id, visibleTableIds, workspaceRecords, joinedWorkspace, workspaceRecordsReadFailed],
  );
  const openCreateTableWizard = (projectId?: string | null) => {
    setCreateTableProjectId(projectId ? String(projectId) : null);
    setCreateTableWizardOpen(true);
  };
  const openSystemTemplateGallery = () => {
    setSystemTemplateGalleryOpen(true);
  };
  const openTasks = useMemo(() => {
    const source =
      tasks.length > 0 ? tasks : (getTasksSnapshot() as any[]);
    return source.filter((task) => !isClosed(task.status) && !task.runWorld);
  }, [tasks]);
  const activeProject = useMemo(
    () =>
      lens.kind === "project"
        ? projects.find((project) => project.id === lens.projectId)
        : null,
    [lens, projects],
  );
  const currentConversation = conversations.find(
    (conversation) => conversation.id === conversationId,
  );
  const impliedConversationScope =
    currentConversation ||
    (activeProject
      ? {
          linkedProjectIds: [activeProject.id],
          linkedTaskIds: [],
          conversationType: "project" as const,
        }
      : null);
  const directContextProjectIds = conversationProjectIds(
    impliedConversationScope,
  );
  const conversationContextTaskIds = conversationTaskIds(
    impliedConversationScope,
  );
  const selectedWorkItem = useTask(selectedWorkItemId) as any;
  const contextTaskIds = [
    ...new Set([
      ...conversationContextTaskIds,
      ...(selectedWorkItem ? [selectedWorkItem.id] : []),
    ]),
  ];
  const contextTasks = openTasks.filter((task) =>
    contextTaskIds.includes(task.id),
  );
  const contextProjectIds = [
    ...new Set([
      ...directContextProjectIds,
      ...(selectedWorkItem?.projectId
        ? [String(selectedWorkItem.projectId)]
        : []),
      ...contextTasks
        .map((task) => String(task.projectId || ""))
        .filter(Boolean),
    ]),
  ];
  const contextProjects = projects.filter((project) =>
    contextProjectIds.includes(project.id),
  );
  const primaryProject =
    contextProjects.length === 1 ? contextProjects[0] : null;
  const routeOrPrimaryProject = primaryProject || activeProject;
  const isFocusedConversation =
    directContextProjectIds.length > 0 || contextTaskIds.length > 0;
  const projectTasks = useMemo(
    () =>
      openTasks.filter(
        (task) =>
          directContextProjectIds.includes(String(task.projectId || "")) ||
          contextTaskIds.includes(task.id),
      ),
    [contextTaskIds, directContextProjectIds, openTasks],
  );
  const consoleProject = useMemo(
    () =>
      projects.find((project) => project.id === projectConsoleId) ||
      routeOrPrimaryProject ||
      null,
    [projectConsoleId, projects, routeOrPrimaryProject],
  );
  const storeProjectByLens = useProject(
    lens.kind === "project" ? lens.projectId : projectConsoleId,
  );
  const resolvedConsoleProject = (storeProjectByLens as any) || consoleProject;
  const todayKey = localDateKey(new Date());
  const todayTasks = useMemo(
    () =>
      openTasks
        .filter((task) => isTodayTask(task, todayKey))
        .sort((left, right) =>
          String(left.priority || "z").localeCompare(
            String(right.priority || "z"),
          ),
        ),
    [openTasks, todayKey],
  );
  const personalActor = useMemo(
    () => ({
      userId: user?.uid || "",
      memberId:
        user && workspace ? accessMemberId(workspace.id, user.uid) : "",
      email: user?.email || "",
    }),
    [user?.email, user?.uid, workspace],
  );
  const personalTodayTasks = useMemo(
    () => todayTasks.filter((task) => isPersonalWorkItem(task, personalActor)),
    [personalActor, todayTasks],
  );
  const quickWorkTasks = useMemo(
    () => quickRoute ? tasks.filter(item => isMyWorkItem(item, personalActor, workspaceMembers)) : [],
    [quickRoute, tasks, personalActor, workspaceMembers],
  );
  const myWorkCandidates = useMemo(() => {
    const section = lens.kind === "my-work" ? lens.section : "assigned";
    const tasksOnly = filterMyWorkTasks(tasks, section, personalActor, workspaceMembers);
    const recordSection =
      section === "today"
        ? "today"
        : section === "this_week" || section === "week"
          ? "this_week"
          : "assigned";
    const recordItems = buildMyWorkRecords({
      tables: visibleTables,
      records: workspaceRecords,
      actor: personalActor,
      memberIds: actorEquivalentMemberIds(personalActor, workspaceMembers),
      section: recordSection as "today" | "this_week" | "assigned",
    });
    return [...tasksOnly, ...recordItems] as Array<Record<string, unknown>>;
  }, [
    lens,
    personalActor,
    tasks,
    visibleTables,
    workspaceMembers,
    workspaceRecords,
  ]);
  const myWorkTasks = useMemo(() => {
    const removedProjects = new Set(projects.filter(isRemovedWorkItem).map((project) => String(project.id)));
    if (!removedProjects.size) return myWorkCandidates;
    const resolveProject = makeItemProjectResolver(tasks, workspace?.id || "");
    return myWorkCandidates.filter((row) => !removedProjects.has(resolveProject({ ...row, id: String(row.id || "") })));
  }, [myWorkCandidates, projects, tasks, workspace?.id]);
  const myWorkViewTasks = useMemo(() => {
    if (centerView !== "items" && !showPhoneOverlay) return myWorkTasks;
    const section = lens.kind === "my-work" ? lens.section : "assigned";
    // Keep historical rows available to explicit view filters, but out of Today,
    // reminders, focus recommendations and the counts based on myWorkTasks.
    const removed = filterMyWorkTasks(tasks.filter(isRemovedWorkItem), section, personalActor, workspaceMembers, true);
    return [...myWorkCandidates, ...removed];
  }, [centerView, showPhoneOverlay, lens, myWorkTasks, myWorkCandidates, tasks, personalActor, workspaceMembers]);
  const todayMyWorkTasks = useMemo(() => {
    const tasksOnly = filterMyWorkTasks(tasks, "today", personalActor, workspaceMembers);
    const recordItems = buildMyWorkRecords({
      tables: visibleTables,
      records: workspaceRecords,
      actor: personalActor,
      memberIds: actorEquivalentMemberIds(personalActor, workspaceMembers),
      section: "today",
    });
    return [...tasksOnly, ...recordItems] as Array<Record<string, unknown>>;
  }, [personalActor, tasks, visibleTables, workspaceMembers, workspaceRecords]);
  const openWorkOrRecord = useCallback(
    (id: string | null) => {
      const writeItemQuery = (itemId: string | null) => {
        const next = searchWithItem(location.search, itemId);
        if (next !== (location.search || "")) {
          navigate(`${location.pathname}${next}`, { replace: true });
        }
      };
      if (!id) {
        setSelectedWorkItemId(null);
        writeItemQuery(null);
        return;
      }
      const recordHit =
        myWorkTasks.find(
          (row: any) => String(row.id) === id && row.entityKind === "record",
        ) ||
        workspaceRecords.find((row) => row.id === id);
      if (recordHit) {
        const tableId =
          (recordHit as any).tableId ||
          (recordHit as RecordDoc).tableId;
        if (tableId) {
          navigate(
            `/tables/${encodeURIComponent(String(tableId))}?record=${encodeURIComponent(id)}`,
          );
          return;
        }
      }
      setSelectedWorkItemId(id);
      setRecentItemIds(rememberRecentItem(id));
      writeItemQuery(id);
    },
    [location.pathname, location.search, myWorkTasks, navigate, workspaceRecords],
  );
  const dayPlanScoreItems = useMemo(
    () =>
      todayMyWorkTasks.map((task) => {
        const status = String(task.status || "").toLowerCase();
        const mapped: "open" | "done" | "archived" =
          status === "done" || status === "completed" || status === "closed"
            ? "done"
            : status === "archived"
              ? "archived"
              : "open";
        return { id: String(task.id), status: mapped };
      }),
    [todayMyWorkTasks],
  );
  const dayPlan = useDayPlan({
    userId: user?.uid,
    workspaceId: workspace?.id,
    items: dayPlanScoreItems,
  });
  const { events: calendarEventsForAi, accounts: startWorkCalendarAccounts } = useCalendarEvents();
  const dayLocale = getLocale() === "es" ? "es" : "en";
  const keyItemTitle = useMemo(() => {
    if (!dayPlan.plan?.keyItemId) return null;
    const hit = todayMyWorkTasks.find((task) => String(task.id) === dayPlan.plan?.keyItemId);
    return hit ? String(hit.title || hit.name || "") : null;
  }, [dayPlan.plan?.keyItemId, todayMyWorkTasks]);
  const keyPickerItems = useMemo(() => {
    const todayIso = localDateKey(new Date());
    return todayMyWorkTasks
      .filter((task) => {
        const status = String(task.status || "").toLowerCase();
        if (status === "done" || status === "completed" || status === "closed" || status === "archived") {
          return false;
        }
        const due = dateKey(task.dueDate || task.targetDate);
        const overdue = Boolean(due && due < todayIso);
        return isTodayTask(task, todayIso) || overdue;
      })
      .slice(0, 12)
      .map((task) => {
        const project = projects.find((row) => String(row.id) === String(task.projectId || ""));
        return {
          id: String(task.id),
          title: String(task.title || task.name || "Untitled"),
          type: String(task.workItemType || task.itemType || task.type || ""),
          projectTitle: project ? String(project.title || project.name || "") : undefined,
        };
      });
  }, [todayMyWorkTasks, projects]);

  const openCloseDayRitual = async () => {
    if (!workspace?.id || !user?.uid) return;
    const manifest = getManifest("close-day");
    if (!manifest) return;
    const ready = await listReadySessions(workspace.id, user.uid);
    const existing = ready.find(
      (row) =>
        row.recipeId === "close-day" &&
        (row.status === "ready" || row.status === "in_progress"),
    );
    if (existing) {
      await openRitualSession(existing);
      return;
    }
    const plan = await getDayPlan(user.uid, localDateKey(new Date()));
    const prepared = prepareRitualData(manifest.prepare.gather, {
      userId: user.uid,
      tasks,
      projects,
      dayPlan: plan,
      myItems: todayMyWorkTasks,
    });
    const id = await createRoutineSession({
      workspaceId: workspace.id,
      userId: user.uid,
      routineId: `close-day-${localDateKey(new Date())}`,
      recipeId: "close-day",
      prepared,
      estimatedMinutes: manifest.estimatedMinutes,
    });
    const refreshed = await listReadySessions(workspace.id, user.uid);
    const created = refreshed.find((row) => row.id === id);
    if (created) setActiveRitual(applySessionExpiry(created, manifest));
  };

  useEffect(() => {
    if (!user || !workspace) {
      setWidgetToken("");
      return;
    }
    let active = true;
    void getDocs(
      query(collection(db, APPLE_WIDGET_COLLECTION), where("userId", "==", user.uid)),
    )
      .then((snapshot) => {
        const match = snapshot.docs
          .map((item) => ({ id: item.id, ...(item.data() as any) }))
          .find((item) => item.workspaceId === workspace.id && item.revoked !== true);
        if (active) setWidgetToken(String(match?.token || ""));
      })
      .catch(() => {
        if (active) setWidgetToken("");
      });
    return () => {
      active = false;
    };
  }, [user, workspace]);

  useEffect(() => {
    if (!user || !workspace || !widgetToken) return;
    const snapshot = buildAppleWidgetSnapshot({
      tasks: personalTodayTasks,
      projects,
      pendingApprovals: reviewItems.length,
      workspaceName: workspace.name || "Certo Work",
    });
    const handle = window.setTimeout(() => {
      void updateDoc(doc(db, APPLE_WIDGET_COLLECTION, widgetToken), {
        snapshot,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(handle);
  }, [personalTodayTasks, projects, reviewItems.length, user, widgetToken, workspace]);
  const currentWorkspaceMember = useMemo(
    () =>
      workspaceMembers.find(
        (member) =>
          member.userId === user?.uid && isAssignableMember(member),
      ) || null,
    [workspaceMembers, user?.uid],
  );
  useEffect(() => {
    const saved = (currentWorkspaceMember as (WorkspaceMember & { locale?: Locale }) | null)?.locale;
    if (saved === "en" || saved === "es") {
      setLocale(saved);
      setDisplayLocale(saved);
    }
  }, [currentWorkspaceMember?.id, (currentWorkspaceMember as (WorkspaceMember & { locale?: Locale }) | null)?.locale]);
  const needsAlias = Boolean(
    user && workspace && currentWorkspaceMember && !memberHasAlias(currentWorkspaceMember),
  );
  const canManageMembers = canManageWorkspaceMembers(
    currentWorkspaceMember?.role,
    workspace?.ownerId === user?.uid,
  );
  const canSeeMemberEmails =
    workspace?.ownerId === user?.uid ||
    isWorkspaceOwnerRole(currentWorkspaceMember?.role);
  const canOperateInvoiceQueue = canOperateInvoices(
    currentWorkspaceMember?.role,
    workspace?.ownerId === user?.uid,
    currentWorkspaceMember?.financeAccess,
  );
  const canViewFinance = canOperateInvoiceQueue;
  const activeDestination = activeWorkspaceDestination(
    lens,
    /^\/(finance|costs|financials)\/?$/.test(location.pathname) ? "?view=economics" : location.search,
    { canViewFinance, runAllowed },
  );
  useEffect(() => {
    if (activeDestination === "costs" || activeDestination === "invoices" || activeDestination === "relationships") {
      setSidebarSections((current) => current.management ? current : { ...current, management: true });
    }
  }, [activeDestination]);
  const canGrantPureAiFollowers = Boolean(
    isPureAiWorkspace(workspace) &&
      (workspace?.ownerId === user?.uid ||
        ["owner", "admin"].includes(String(currentWorkspaceMember?.role || "").toLowerCase())),
  );
  const pendingInvoiceQueue = useMemo(
    () => pendingInvoiceLines(projects, invoiceDocuments),
    [projects, invoiceDocuments],
  );
  const directoryMembers = useMemo(
    () => activeDirectoryMembers(workspaceMembers),
    [workspaceMembers],
  );
  const pendingInvites = useMemo(
    () => pendingInviteDirectory(workspaceMembers, workspaceInvites),
    [workspaceMembers, workspaceInvites],
  );
  const assignedWithoutInvite = useMemo(
    () => unmatchedAssigneeLabels(tasks as Array<Record<string, unknown>>, workspaceMembers),
    [tasks, workspaceMembers],
  );

  useEffect(() => {
    if (!currentWorkspaceMember && !user) return;
    setAliasDraft(
      suggestedAlias(currentWorkspaceMember || {}, user?.displayName),
    );
    setEmojiDraft(
      currentWorkspaceMember ? memberAvatar(currentWorkspaceMember) : "🙂",
    );
  }, [
    currentWorkspaceMember?.id,
    currentWorkspaceMember?.alias,
    currentWorkspaceMember?.emoji,
    currentWorkspaceMember?.displayName,
    user?.displayName,
  ]);
  const visibleMessages = messages.filter(
    (message) => message.role !== "system",
  );
  const contextualMessages = visibleMessages;
  const currentContextLabel = selectedWorkItem
    ? entityTitle(selectedWorkItem)
    : conversationScopeLabel(impliedConversationScope, projects, tasks);
  const filteredConversations = conversations.filter((conversation) => {
    if (!isStandaloneConversation(conversation)) return false;
    return String(conversation.title || "")
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  useEffect(() => {
    if (!activeProject) return;
    setConversationId((currentId) => {
      const current = conversations.find(
        (conversation) => conversation.id === currentId,
      );
      if (conversationIncludesProject(current, activeProject.id))
        return currentId;
      return (
        conversations.find(
          (conversation) =>
            conversationProjectIds(conversation).length === 1 &&
            conversationTaskIds(conversation).length === 0 &&
            conversationIncludesProject(conversation, activeProject.id),
        )?.id || null
      );
    });
  }, [activeProject, conversations]);

  useEffect(() => {
    if (lens.kind !== "home") return;
    setConversationId((currentId) => {
      if (!currentId) return selectHomeConversation(conversations)?.id || null;
      const current = conversations.find(
        (conversation) => conversation.id === currentId,
      );
      if (!current || isStandaloneConversation(current)) return currentId;
      return selectHomeConversation(conversations)?.id || currentId;
    });
  }, [conversations, lens.kind]);

  const createConversation = useCallback(async () => {
    if (!user || !workspace || creatingConversation) return;
    setCreatingConversation(true);
    setNotice("");
    try {
      const ref = await addDoc(collection(db, "boldi_conversations"), {
        userId: user.uid,
        workspaceId: workspace.id,
        title: "New conversation",
        status: "active",
        sourceContext: "home",
        contextEntityId: null,
        conversationType: "general",
        linkedProjectIds: [],
        linkedTaskIds: [],
        isChiefOfStaff: false,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setConversations((current) => [
        {
          id: ref.id,
          title: "New conversation",
          contextEntityId: null,
          sourceContext: "home",
          conversationType: "general",
          linkedProjectIds: [],
          linkedTaskIds: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        ...current.filter((conversation) => conversation.id !== ref.id),
      ]);
      setConversationId(ref.id);
      setMessages([]);
      setInput("");
      setJudgment(null);
      setSidebarOpen(false);
      setPanel(null);
      navigate("/");
      requestAnimationFrame(() => composerRef.current?.focus());
    } catch {
      setNotice(
        "A new conversation could not be created. Check workspace access and try again.",
      );
    } finally {
      setCreatingConversation(false);
    }
  }, [creatingConversation, navigate, user, workspace]);

  useLayoutEffect(() => {
    if (!createMenuOpen) return;
    const frame = () => {
      const rect = createMenuRef.current?.getBoundingClientRect();
      if (!rect) return;
      setCreateMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.round(window.innerWidth - rect.right),
      });
    };
    frame();
    window.addEventListener("resize", frame);
    window.addEventListener("scroll", frame, true);
    return () => {
      window.removeEventListener("resize", frame);
      window.removeEventListener("scroll", frame, true);
    };
  }, [createMenuOpen]);

  useEffect(() => {
    const itemId = itemIdFromSearch(location.search);
    setSelectedWorkItemId(itemId);
    if (itemId) setRecentItemIds(rememberRecentItem(itemId));
  }, [location.search]);
  useEffect(() => {
    if (!workspaceOpen) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setWorkspaceOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [workspaceOpen]);

  const openOdysseusPanel = useCallback(
    async (nextScope?: OdysseusPanelScope) => {
      if (nextScope) setOdysseusPanelScope(nextScope);
      else if (selectedWorkItem) {
        setOdysseusPanelScope({
          kind: "item",
          entityId: String(selectedWorkItem.id),
          label: entityTitle(selectedWorkItem),
        });
      } else if (activeProject) {
        setOdysseusPanelScope({
          kind: "project",
          entityId: String(activeProject.id),
          label: entityTitle(activeProject),
        });
      } else {
        setOdysseusPanelScope({
          kind: "day",
          entityId: null,
          label: "Mi día",
        });
      }
      try {
        if (user) setOdysseusPanelToken(await user.getIdToken());
      } catch {
        setOdysseusPanelToken(null);
      }
      setOdysseusPanelOpen(true);
    },
    [activeProject, selectedWorkItem, user],
  );

  const toggleOdysseusPanel = useCallback(async () => {
    if (odysseusPanelOpen) {
      setOdysseusPanelOpen(false);
      return;
    }
    await openOdysseusPanel();
  }, [odysseusPanelOpen, openOdysseusPanel]);

  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        setNoteQuickCaptureOpen(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        void toggleOdysseusPanel();
      }
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && event.key === "?") {
        event.preventDefault();
        setShortcutHelpOpen(true);
      }
      if (
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === "n"
      ) {
        event.preventDefault();
        setCreateMenuOpen(false);
        setQuickCaptureOpen(true);
      }
      if (event.key === "Escape") {
        if (shortcutHelpOpen) {
          event.preventDefault();
          setShortcutHelpOpen(false);
          return;
        }
        if (quickCaptureOpen) {
          event.preventDefault();
          setQuickCaptureOpen(false);
          return;
        }
        if (noteQuickCaptureOpen) {
          event.preventDefault();
          setNoteQuickCaptureOpen(false);
          return;
        }
        if (odysseusPanelOpen) {
          event.preventDefault();
          setOdysseusPanelOpen(false);
          return;
        }
        if (commandPaletteOpen) {
          event.preventDefault();
          setCommandPaletteOpen(false);
          return;
        }
        if (createMenuOpen) {
          setCreateMenuOpen(false);
          return;
        }
        if (uiStore.getSnapshot().magicProjectOpen) {
          uiStore.closeMagicProject();
          return;
        }
        if (panel) {
          setPanel(null);
          return;
        }
        if (sidebarOpen) {
          setSidebarOpen(false);
        }
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [
    commandPaletteOpen,
    createMenuOpen,
    odysseusPanelOpen,
    panel,
    quickCaptureOpen,
    noteQuickCaptureOpen,
    shortcutHelpOpen,
    sidebarOpen,
    toggleOdysseusPanel,
  ]);

  const ensureConversation = async (title: string) => {
    if (conversationId) return conversationId;
    if (!user || !workspace) throw new Error("Workspace is still loading");
    const projectIds = activeProject ? [activeProject.id] : [];
    const homeThread = !activeProject && lens.kind === "home";
    const ref = await addDoc(collection(db, "boldi_conversations"), {
      userId: user.uid,
      workspaceId: workspace.id,
      title: homeThread
        ? ODISEUS_CONVERSATION_TITLE
        : title.slice(0, 64) || "New conversation",
      status: "active",
      sourceContext: activeProject ? "project" : "home",
      contextEntityId: activeProject?.id || null,
      conversationType: homeThread
        ? "chief_of_staff"
        : conversationScopeType(projectIds, []),
      linkedProjectIds: projectIds,
      linkedTaskIds: [],
      isChiefOfStaff: homeThread,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setConversationId(ref.id);
    return ref.id;
  };

  const openChiefOfStaff = async (href = "/home") => {
    if (!user || !workspace) return;
    const existing = selectHomeConversation(conversations);
    if (existing) {
      if (
        !existing.isChiefOfStaff ||
        existing.conversationType !== "chief_of_staff"
      ) {
        await updateDoc(doc(db, "boldi_conversations", existing.id), {
          conversationType: "chief_of_staff",
          isChiefOfStaff: true,
          updatedAt: serverTimestamp(),
        });
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === existing.id
              ? {
                  ...conversation,
                  conversationType: "chief_of_staff",
                  isChiefOfStaff: true,
                  updatedAt: Date.now(),
                }
              : conversation,
          ),
        );
      }
      setConversationId(existing.id);
      navigate(href);
      setSidebarOpen(false);
      return;
    }
    const ref = await addDoc(collection(db, "boldi_conversations"), {
      userId: user.uid,
      workspaceId: workspace.id,
      title: ODISEUS_CONVERSATION_TITLE,
      status: "active",
      sourceContext: "home",
      contextEntityId: null,
      conversationType: "chief_of_staff",
      linkedProjectIds: [],
      linkedTaskIds: [],
      isChiefOfStaff: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setConversationId(ref.id);
    setMessages([]);
    navigate(href);
    setSidebarOpen(false);
  };

  const updateConversationContext = async (
    projectIds: string[],
    taskIds: string[],
    asChiefOfStaff = false,
  ) => {
    if (!user || !workspace) return;
    const targetId = await ensureConversation("New conversation");
    const normalizedProjects = [...new Set(projectIds)].filter(Boolean);
    const normalizedTasks = [...new Set(taskIds)].filter(Boolean);
    const derivedScopeType = conversationScopeType(
      normalizedProjects,
      normalizedTasks,
    );
    const scopeType: ConversationScopeType =
      asChiefOfStaff &&
      normalizedProjects.length === 0 &&
      normalizedTasks.length === 0
        ? "chief_of_staff"
        : derivedScopeType;
    await updateDoc(doc(db, "boldi_conversations", targetId), {
      sourceContext:
        scopeType.includes("project") || scopeType === "mixed"
          ? "project"
          : scopeType.includes("task")
            ? "task"
            : "home",
      contextEntityId:
        normalizedProjects.length === 1 && normalizedTasks.length === 0
          ? normalizedProjects[0]
          : null,
      conversationType: scopeType,
      linkedProjectIds: normalizedProjects,
      linkedTaskIds: normalizedTasks,
      isChiefOfStaff: scopeType === "chief_of_staff",
      updatedAt: serverTimestamp(),
    });
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === targetId
          ? {
              ...conversation,
              sourceContext:
                scopeType.includes("project") || scopeType === "mixed"
                  ? "project"
                  : scopeType.includes("task")
                    ? "task"
                    : "home",
              contextEntityId:
                normalizedProjects.length === 1 && normalizedTasks.length === 0
                  ? normalizedProjects[0]
                  : null,
              conversationType: scopeType,
              linkedProjectIds: normalizedProjects,
              linkedTaskIds: normalizedTasks,
              isChiefOfStaff: scopeType === "chief_of_staff",
              updatedAt: Date.now(),
            }
          : conversation,
      ),
    );
    if (normalizedProjects.length === 1 && normalizedTasks.length === 0)
      navigate(`/work/projects/${normalizedProjects[0]}`);
    else navigate("/");
  };

  const sendMessage = async (
    explicit?: string,
    options?: { voiceSession?: boolean; voiceWrapUp?: boolean },
  ) => {
    const text = String(explicit || input).trim();
    const voiceSession = Boolean(options?.voiceSession || voiceSessionRef.current);
    const voiceWrapUp = Boolean(options?.voiceWrapUp);
    if (!text || !user || !workspace) return null;
    if (submitting && !voiceWrapUp) return null;
    if (!voiceWrapUp && isProjectWizardInvocation(text)) {
      setInput("");
      setActionMenuOpen(false);
      openProjectWizard("context");
      return null;
    }
    setInput("");
    setActionMenuOpen(false);
    setSubmitting(true);
    setStreamed("");
    setNotice("");
    setLiveOdysseusSteps([]);
    const localId = `local-${Date.now()}`;
    setMessages((current) => [
      ...current,
      { id: localId, role: "user", content: text, createdAt: Date.now() },
    ]);
    let activeConversationId: string | null = conversationId;
    let outcome: { reply: string; actionPlan: any } | null = null;
    try {
      activeConversationId = await ensureConversation(text);
      const userMessageRef = await addDoc(collection(db, "boldi_messages"), {
        userId: user.uid,
        workspaceId: workspace.id,
        conversationId: activeConversationId,
        role: "user",
        content: text,
        inputType: voiceSession ? "voice" : "text",
        contextType: conversationScopeType(
          directContextProjectIds,
          contextTaskIds,
        ),
        contextEntityId: primaryProject?.id || null,
        createdAt: serverTimestamp(),
      });

      // Route-scoped streams should not silently remove context from the AI.
      // Load the cold collections only when a conversation actually needs them.
      const cachedAiRows = aiContextCacheRef.current;
      const aiRows: Record<string, any[]> = cachedAiRows?.workspaceId === workspace.id &&
        Date.now() - cachedAiRows.loadedAt < 5 * 60_000 ? { ...cachedAiRows.rows } : {};
      const coldWorkspace = [
        ...(!listenPacks.milestones ? ["milestones"] : []),
        ...(!listenPacks.financeOps ? ["boldr_risks"] : []),
        ...(!listenPacks.strategyKnowledge ? ["strategic_goals", "key_results", "strategic_initiatives"] : []),
      ].filter((name) => !aiRows[name]);
      const coldPersonal = [
        ...(!listenPacks.review ? ["review_candidates"] : []),
        ...(!listenPacks.notes ? ["notebook_entries"] : []),
        ...(!listenPacks.odysseus ? ["odiseus_memory", "skills", "scheduled_tasks"] : []),
      ].filter((name) => !aiRows[name]);
      const needKnowledge = !listenPacks.strategyKnowledge && !aiRows.knowledge_items;
      if (coldWorkspace.length || coldPersonal.length || needKnowledge) {
        try {
          const fetchRows = async (name: string, personal: boolean) => {
            const constraints = [where("workspaceId", "==", workspace.id)];
            if (personal) constraints.push(where("userId", "==", user.uid));
            const snapshot = await getDocsFromServer(query(collection(db, name), ...constraints));
            return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
          };
          const requested = await Promise.all([
            ...coldWorkspace.map(async (name) => [name, await fetchRows(name, false)] as const),
            ...coldPersonal.map(async (name) => [name, await fetchRows(name, true)] as const),
          ]);
          for (const [name, rows] of requested) aiRows[name] = rows;
          if (needKnowledge) {
            const projectKnowledge = joinedWorkspace
              ? getDocsFromServer(query(collection(db, "knowledge_items"), where("workspaceId", "==", workspace.id), where("projectId", "!=", "")))
                .then((snapshot) => snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
              : Promise.resolve([]);
            const [personal, project] = await Promise.all([
              fetchRows("knowledge_items", true),
              projectKnowledge,
            ]);
            const knowledge = new Map<string, any>();
            for (const item of [...personal, ...project]) knowledge.set(item.id, item);
            aiRows.knowledge_items = [...knowledge.values()];
          }
          aiContextCacheRef.current = { workspaceId: workspace.id, loadedAt: Date.now(), rows: aiRows };
        } catch (error) {
          reportDataSyncError(error);
        }
      }
      const aiValue = (name: string, live: any[], isLive: boolean) =>
        isLive ? live : aiRows[name] || live;
      const aiKnowledge = aiValue("knowledge_items", knowledgeItems, listenPacks.strategyKnowledge);
      const aiReviewItems = aiValue("review_candidates", reviewItems, listenPacks.review)
        .filter((item) => ["pending", "approved_for_review"].includes(item.status));

      const requestContext = buildConversationRequestContext({
        text,
        currentUserMessageId: userMessageRef.id,
        contextualMessages,
        isFocusedConversation,
        primaryProject,
        activeProject,
        directContextProjectIds,
        contextTaskIds,
        contextProjectIds,
        contextProjects,
        contextTasks,
        projectTasks,
        openTasks,
        activeProjects,
        milestones: aiValue("milestones", milestones, listenPacks.milestones),
        risks: aiValue("boldr_risks", risks, listenPacks.financeOps),
        todayTasks,
        projects,
        tasks,
        conversations,
        reviewItems: aiReviewItems,
        strategicGoals: aiValue("strategic_goals", strategicGoals, listenPacks.strategyKnowledge),
        strategicMeasures: aiValue("key_results", strategicMeasures, listenPacks.strategyKnowledge),
        strategicRecords: aiValue("strategic_initiatives", strategicRecords, listenPacks.strategyKnowledge),
        workspaceMembers,
        workspaceTeams,
        projectDocuments: aiKnowledge.filter((item) => contextProjectIds.includes(item.projectId) && item.status !== "archived"),
        notebookEntries: aiValue("notebook_entries", notebookEntries, listenPacks.notes),
        userId: user.uid,
        workspaceId: workspace.id,
        conversationId: activeConversationId,
        currentMemberId: personalActor.memberId,
        currentUserEmail: personalActor.email,
        odiseusMemory: aiValue("odiseus_memory", odiseusMemory, listenPacks.odysseus),
        skills: aiValue("skills", workspaceSkills, listenPacks.odysseus),
        schedules: aiValue("scheduled_tasks", odiseusSchedules, listenPacks.odysseus),
        calendarEvents: calendarEventsForAi,
        odysseusScope: odysseusPanelScope,
      });
      const nextJudgment = requestContext.judgment;
      setJudgment(nextJudgment);
      const token = await user.getIdToken();
      const result = await sendBoldiChat({
        token,
        userId: user.uid,
        workspaceId: workspace.id,
        conversationId: activeConversationId,
        messages: requestContext.messages,
        workspaceContext: {
          ...requestContext.workspaceContext,
          voiceSession,
          voiceWrapUp,
        },
        onStep: (step) => {
          setLiveOdysseusSteps((current) => {
            const without = current.filter((item) => item.id !== step.id);
            return [...without, step];
          });
        },
      });
      const reply =
        result.reply ||
        "I reviewed the workspace, but there is no response to display.";
      const odiseusRun = normalizeOdysseusRun(result.run);
      if (!voiceSession) {
        await streamConversationReply(reply, setStreamed);
      }
      // Run/activity logs must never block the assistant reply. Missing
      // Firestore rules for odiseus_* previously surfaced as a false
      // "insufficient permissions" failure after a successful chat.
      const runId = await persistOdysseusRun({
        userId: user.uid,
        workspaceId: workspace.id,
        conversationId: activeConversationId,
        projectId: primaryProject?.id || null,
        request: text,
        status: odiseusRun?.status || "completed",
        steps: odiseusRun?.steps || [],
        toolCount: odiseusRun?.toolCount || 0,
        artifact: odiseusRun?.artifact || null,
        actionPlan: result.actionPlan || null,
        outcome: reply.slice(0, 2_000),
      });
      await addDoc(collection(db, "boldi_messages"), {
        userId: user.uid,
        workspaceId: workspace.id,
        conversationId: activeConversationId,
        role: "assistant",
        content: reply,
        inputType: voiceSession ? "voice" : "text",
        citations: result.citations || [],
        suggestedChips: result.suggestedChips || [],
        actionPlan: result.actionPlan || null,
        odiseusRun: odiseusRun
          ? { ...odiseusRun, runId: runId || null }
          : null,
        provider: result.provider || null,
        judgment: nextJudgment,
        createdAt: serverTimestamp(),
      });
      await recordOdysseusActivitySafe({
        workspaceId: workspace.id,
        userId: user.uid,
        conversationId: activeConversationId,
        projectId: primaryProject?.id || null,
        runId,
        action: "job_completed",
        agentId: "odysseus",
        agentName: ODISEUS_NAME,
        result: "completed",
        summary:
          odiseusRun?.toolCount
            ? `Completed job using ${odiseusRun.toolCount} Certo tool step(s)`
            : `${ODISEUS_NAME} completed a run`,
        actionCount: Array.isArray(result.actionPlan?.actions)
          ? result.actionPlan.actions.length
          : 0,
        metadata: { stepCount: odiseusRun?.steps?.length || 0 },
      });
      if (activeConversationId) {
        await updateDoc(doc(db, "boldi_conversations", activeConversationId), {
          title: conversationTitleForMessage(
            text,
            contextualMessages.length,
            currentConversation?.title,
          ),
          updatedAt: serverTimestamp(),
        });
      }
      outcome = { reply, actionPlan: result.actionPlan || null };
    } catch (error) {
      const reply = assistantFallbackReply(error);
      if (!voiceSession) {
        await streamConversationReply(reply, setStreamed);
      }
      setMessages((current) => [
        ...current.filter((message) => message.id !== localId),
        { id: localId, role: "user", content: text, createdAt: Date.now() },
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: reply,
          createdAt: Date.now(),
          offline: true,
        },
      ]);
      outcome = { reply, actionPlan: null };
    } finally {
      setStreamed("");
      setSubmitting(false);
      setLiveOdysseusSteps([]);
    }
    return outcome;
  };

  const stagePlan = async (message: Message, options?: { silent?: boolean }) => {
    const empty = { staged: 0, remembered: 0, candidates: [] as any[] };
    if (!user || !workspace || !message.actionPlan) return empty;
    const plan = message.actionPlan;
    const planRef = await addDoc(collection(db, "boldi_action_plans"), {
      userId: user.uid,
      workspaceId: workspace.id,
      conversationId,
      title: plan.title,
      summary: plan.summary,
      riskLevel: plan.riskLevel || "medium",
      status: "approved_for_review",
      contextEntityId: primaryProject?.id || null,
      createdBy: user.uid,
      odiseusRunId: message.odiseusRun?.runId || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    let staged = 0;
    let remembered = 0;
    const candidates: any[] = [];
    for (const [index, action] of (plan.proposedActions || []).entries()) {
      const proposedChange = action.proposedChange || {};
      if (String(action.type || "") === "create_odiseus_memory") {
        const safetyLevel = Number(action.safetyLevel ?? plan.safetyLevel ?? 1);
        const text = String(proposedChange.text || "").trim();
        if (safetyLevel <= 1 && text) {
          await addDoc(collection(db, "odiseus_memory"), {
            userId: user.uid,
            workspaceId: workspace.id,
            text: text.slice(0, 2_000),
            kind: proposedChange.kind || "fact",
            tags: Array.isArray(proposedChange.tags)
              ? proposedChange.tags.slice(0, 12)
              : [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          remembered += 1;
          continue;
        }
      }
      const duplicateProject =
        String(action.type || "") === "create_project"
          ? findMatchingProject(
              projects,
              proposedChange,
              primaryProject?.id || "",
            )
          : null;
      const actionType = duplicateProject ? "update_project" : action.type;
      const reviewType = reviewTypeForAction(actionType);
      const projectId =
        duplicateProject?.id ||
        proposedChange.projectId ||
        primaryProject?.id ||
        "";
      const idempotencyKey = actionIdempotencyKey(planRef.id, index, {
        type: actionType,
        proposedChange,
      });
      let alreadyStaged = false;
      try {
        const existing = await getDocs(
          query(
            collection(db, "review_candidates"),
            where("userId", "==", user.uid),
            where("idempotencyKey", "==", idempotencyKey),
          ),
        );
        alreadyStaged = !existing.empty;
      } catch {
        alreadyStaged = false;
      }
      if (alreadyStaged) continue;
      const title =
        reviewType === "project"
          ? proposedTitle(proposedChange, actionLabel(actionType))
          : proposedChange?.title || actionLabel(actionType);
      const proposed = {
        ...proposedChange,
        projectId,
        ...(duplicateProject ? { id: duplicateProject.id } : {}),
      };
      const candidateRef = await addDoc(collection(db, "review_candidates"), {
        userId: user.uid,
        workspaceId: workspace.id,
        createdBy: user.uid,
        title,
        type: reviewType,
        why: action.reason || "Proposed by Odysseus",
        action: actionLabel(actionType),
        confidence: Number(action.confidence || 0.8) >= 0.8 ? "high" : "medium",
        proposed,
        projectId,
        source: duplicateProject
          ? `${plan.summary || "Odysseus"} · Existing project recognized; converted create_project to update_project.`
          : plan.summary || "Odysseus",
        sourceType: "odiseus",
        sourceId: planRef.id,
        status: "pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      candidates.push({
        id: candidateRef.id,
        type: reviewType,
        title,
        proposed,
        projectId,
      });
      staged += 1;
    }
    if (remembered > 0) {
      await recordOdysseusActivitySafe({
        workspaceId: workspace.id,
        userId: user.uid,
        conversationId,
        projectId: primaryProject?.id || null,
        runId: message.odiseusRun?.runId || null,
        action: "memory_saved",
        summary: `Saved ${remembered} memory note(s)`,
      });
    }
    if (staged > 0) {
      await recordOdysseusActivitySafe({
        workspaceId: workspace.id,
        userId: user.uid,
        conversationId,
        projectId: primaryProject?.id || null,
        runId: message.odiseusRun?.runId || null,
        action: "actions_staged",
        agentId: "odysseus",
        agentName: ODISEUS_NAME,
        result: "proposed",
        actionCount: staged,
        summary: `${ODISEUS_NAME} proposed ${staged} action${staged === 1 ? "" : "s"}`,
        approvalRequired: true,
        approvedBy: user.uid,
      });
      if (!options?.silent) {
        setNotice("Pending change ready. Review it before anything changes.");
        setPanel("approvals");
      }
    } else if (remembered > 0 && !options?.silent) {
      setNotice(
        remembered > 1
          ? `${ODISEUS_NAME} remembered ${remembered} things.`
          : `${ODISEUS_NAME} remembered that.`,
      );
    }
    return { staged, remembered, candidates };
  };

  const rejectPlan = async (message: Message) => {
    if (!user || !workspace) return;
    if (message.id && !message.id.startsWith("error-")) {
      await updateDoc(doc(db, "boldi_messages", message.id), {
        actionPlan: message.actionPlan
          ? { ...message.actionPlan, status: "rejected" }
          : null,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    const rejectedCount = Array.isArray(message.actionPlan?.actions)
      ? message.actionPlan.actions.length
      : 0;
    await recordOdysseusActivitySafe({
      workspaceId: workspace.id,
      userId: user.uid,
      conversationId,
      projectId: primaryProject?.id || null,
      runId: message.odiseusRun?.runId || null,
      action: "actions_rejected",
      agentId: "odysseus",
      agentName: ODISEUS_NAME,
      result: "rejected",
      actionCount: rejectedCount,
      summary:
        rejectedCount > 0
          ? `You rejected ${rejectedCount} action${rejectedCount === 1 ? "" : "s"} proposed by ${ODISEUS_NAME}`
          : `You rejected actions proposed by ${ODISEUS_NAME}`,
      approvalRequired: true,
      approvedBy: user.uid,
    });
    setNotice(`${ODISEUS_NAME} will not apply those actions.`);
  };

  const processReview = async (
    candidate: any,
    decision: "approve" | "dismiss",
  ) => {
    if (!user || !workspace) return;
    try {
      if (decision === "dismiss") {
        await updateDoc(doc(db, "review_candidates", candidate.id), {
          status: "dismissed",
          updatedAt: serverTimestamp(),
        });
        setNotice("Pending change dismissed. Nothing changed.");
        return;
      }
      const proposed = candidate.proposed || {};
      const reviewType = String(candidate.type || "task");
      const projectId =
        proposed.projectId || candidate.projectId || primaryProject?.id || "";
      let convertedToType = reviewType;
      let convertedToId = "";

      if (
        ["task_update", "milestone_update", "risk_update"].includes(reviewType)
      ) {
        const targetId = String(
          proposed.taskId ||
            proposed.milestoneId ||
            proposed.riskId ||
            proposed.id ||
            "",
        );
        const collectionName =
          reviewType === "task_update"
            ? "tasks"
            : reviewType === "milestone_update"
              ? "milestones"
              : "boldr_risks";
        const allowedFields =
          reviewType === "task_update"
            ? [
                "title",
                "description",
                "status",
                "priority",
                "dueDate",
                "owner",
                "assignee",
                "assigneeId",
                "projectId",
                "timeSector",
                "actionType",
                "gtdActionType",
                "globalStageId",
                "definitionOfDone",
                "type",
                "workItemType",
                "itemType",
                "parentId",
                "epicId",
                "featureId",
                "sprintId",
                "acceptanceCriteria",
                "storyPoints",
                "estimateHours",
                "labels",
                "dependencyIds",
                "blocked",
                "blockedReason",
              ]
            : reviewType === "milestone_update"
              ? [
                  "title",
                  "description",
                  "status",
                  "dueDate",
                  "targetDate",
                  "owner",
                  "projectId",
                ]
              : [
                  "title",
                  "description",
                  "status",
                  "severity",
                  "owner",
                  "mitigation",
                  "projectId",
                  "type",
                ];
        if (!targetId) throw new Error("The item to update is required");
        const patch = Object.fromEntries(
          allowedFields
            .filter((field) => proposed[field] !== undefined)
            .map((field) => [field, proposed[field]]),
        );
        await updateDoc(doc(db, collectionName, targetId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        convertedToType = collectionName;
        convertedToId = targetId;
      } else if (reviewType === "conversation_message") {
        const targetConversationId = String(
          proposed.targetConversationId || "",
        );
        const targetConversation = conversations.find(
          (conversation) => conversation.id === targetConversationId,
        );
        const content = String(
          proposed.content || proposed.message || proposed.summary || "",
        ).trim();
        if (!targetConversation || !content)
          throw new Error(
            "A valid target conversation and message are required",
          );
        await addDoc(collection(db, "boldi_messages"), {
          userId: user.uid,
          workspaceId: workspace.id,
          conversationId: targetConversationId,
          role: "assistant",
          content: `**${ODISEUS_HANDOFF_PREFIX}**\n\n${content}`,
          inputType: "conversation_handoff",
          sourceConversationId: conversationId,
          contextType: targetConversation.conversationType || "general",
          contextEntityId: targetConversation.contextEntityId || null,
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, "boldi_conversations", targetConversationId), {
          updatedAt: serverTimestamp(),
        });
        convertedToType = "conversation";
        convertedToId = targetConversationId;
      } else if (reviewType === "digest_request") {
        const content = String(
          proposed.content || proposed.message || proposed.summary || "",
        ).trim();
        const created = await addDoc(collection(db, "daily_briefs"), {
          userId: user.uid,
          workspaceId: workspace.id,
          type: proposed.digestType || proposed.cadence || "email_reminder",
          title: candidate.title || proposed.subject || "Email reminder",
          requestedChannel: "email",
          email: proposed.email || user.email || "",
          status: "draft",
          deliveryStatus: "needs_email_service",
          subject: proposed.subject || "",
          content,
          scope: proposed.scope || "workspace",
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        convertedToType = "daily_briefs";
        convertedToId = created.id;
      } else if (reviewType === "odiseus_memory") {
        const text = String(proposed.text || "").trim();
        if (!text) throw new Error("Memory text is required");
        const created = await addDoc(collection(db, "odiseus_memory"), {
          userId: user.uid,
          workspaceId: workspace.id,
          text: text.slice(0, 2_000),
          kind: proposed.kind || "fact",
          tags: Array.isArray(proposed.tags) ? proposed.tags.slice(0, 12) : [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        convertedToType = "odiseus_memory";
        convertedToId = created.id;
      } else if (reviewType === "project_update") {
        if (!projectId) throw new Error("Project context is required");
        const allowedFields = [
          "title",
          "outcome",
          "objective",
          "description",
          "status",
          "methodology",
          "targetDate",
          "dueDate",
          "priority",
          "projectType",
          "category",
          "health",
          "sprintGoal",
          "projectManager",
          "sponsor",
          "teamMembers",
          "definitionOfDone",
          "deliveryStage",
          "nextAction",
          "initialCost",
          "recurringMonthlyCost",
          "costTemplateId",
          "costBreakdown",
        ];
        const patch = Object.fromEntries(
          allowedFields
            .filter((field) => proposed[field] !== undefined)
            .map((field) => [field, proposed[field]]),
        );
        await updateDoc(doc(db, "projects", projectId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        convertedToType = "project";
        convertedToId = projectId;
      } else if (reviewType === "project") {
        const existingProject = findMatchingProject(
          projects,
          proposed,
          projectId,
        );
        if (existingProject?.id) {
          const allowedFields = [
            "title",
            "outcome",
            "objective",
            "description",
            "status",
            "methodology",
            "targetDate",
            "dueDate",
            "priority",
            "projectType",
            "category",
            "health",
            "sprintGoal",
            "projectManager",
            "sponsor",
            "teamMembers",
            "definitionOfDone",
            "deliveryStage",
            "nextAction",
            "initialCost",
            "recurringMonthlyCost",
            "costTemplateId",
            "costBreakdown",
          ];
          const patch = Object.fromEntries(
            allowedFields
              .filter((field) => proposed[field] !== undefined)
              .map((field) => [field, proposed[field]]),
          );
          await updateDoc(doc(db, "projects", existingProject.id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
          convertedToType = "project";
          convertedToId = existingProject.id;
        } else {
          let payload: Record<string, unknown> = {
            ...proposed,
            userId: user.uid,
            workspaceId: workspace.id,
            ...buildOwnedAccessPatch({ userId: user.uid, email: user.email }),
            title: proposedTitle(proposed, candidate.title),
            status: proposed.status || "planning",
            deliveryStage: proposed.deliveryStage || "define",
            deliveryPhase: proposed.deliveryPhase || "intake",
            projectKey:
              proposed.projectKey ||
              projectWorkKey({ title: proposedTitle(proposed, candidate.title) }),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          delete payload.projectId;
          const created = await addDoc(collection(db, "projects"), payload);
          convertedToType = "projects";
          convertedToId = created.id;
        }
      } else {
        let collectionName = "tasks";
        const assigned = withCreatorAssignee(proposed, {
          userId: user.uid,
          memberId: accessMemberId(workspace.id, user.uid),
          email: user.email,
        }, workspaceMembers);
        let payload: Record<string, unknown> = {
          ...assigned,
          userId: user.uid,
          workspaceId: workspace.id,
          projectId,
          ...buildTaskAccessPatch({
            task: assigned,
            workspaceId: workspace.id,
            userId: user.uid,
            email: user.email,
            members: workspaceMembers,
          }),
          title:
            reviewType === "project"
              ? proposedTitle(proposed, candidate.title)
              : candidate.title || proposed.title || "Untitled",
          status: proposed.status || "open",
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (reviewType === "milestone") {
          collectionName = "milestones";
          payload = { ...payload, status: proposed.status || "not_started" };
        } else if (reviewType === "risk") {
          collectionName = "boldr_risks";
          payload = {
            ...payload,
            status: proposed.status || "open",
            severity: proposed.severity || "medium",
            type: proposed.riskType || "project_risk",
          };
        } else if (reviewType === "knowledge") {
          collectionName = "knowledge_items";
          let sourceContent = String(proposed.content || proposed.body || "");
          if (proposed.sourceMessageId) {
            const sourceMessage = await getDoc(
              doc(db, "boldi_messages", String(proposed.sourceMessageId)),
            );
            if (sourceMessage.exists())
              sourceContent = String(
                sourceMessage.data().content || sourceContent,
              );
          }
          payload = {
            ...payload,
            type: "Project Document",
            docType: proposed.docType || "PRD",
            status: "active",
            content: sourceContent,
            body: sourceContent,
            summary: proposed.summary || proposed.description || "",
            sensitivity: proposed.sensitivity || "internal",
            aiReadable: true,
            isAIReadable: true,
            aiUsageScope: "project_builder",
            sourceMessageId: proposed.sourceMessageId || "",
          };
        }

        const created = await addDoc(collection(db, collectionName), payload);
        convertedToType = collectionName;
        convertedToId = created.id;
      }
      await updateDoc(doc(db, "review_candidates", candidate.id), {
        status: "approved",
        approvedBy: user.uid,
        approvedAt: serverTimestamp(),
        convertedToType,
        convertedToId,
        updatedAt: serverTimestamp(),
      });
      setNotice(
        `${reviewTypeLabel(reviewType)} ${reviewType === "project_update" ? "updated" : "created"}.`,
      );
    } catch {
      setNotice(
        "That pending change could not be processed. It is still waiting for you.",
      );
    }
  };

  const applyVoicePlans = async (plans: any[]) => {
    if (!user || !workspace) return 0;
    let applied = 0;
    for (const plan of plans) {
      for (const action of plan?.proposedActions || []) {
        const type = String(action.type || "");
        const proposed = action.proposedChange || {};
        const projectId =
          String(proposed.projectId || primaryProject?.id || "").trim() || null;
        if (type === "create_task") {
          const assigned = withCreatorAssignee(proposed, {
            userId: user.uid,
            memberId: accessMemberId(workspace.id, user.uid),
            email: user.email,
          }, workspaceMembers);
          await addDoc(collection(db, "tasks"), prepareTaskCreatePayload({
            userId: user.uid,
            workspaceId: workspace.id,
            ...(projectId ? { projectId } : {}),
            ...buildTaskAccessPatch({
              task: assigned,
              workspaceId: workspace.id,
              userId: user.uid,
              email: user.email,
              members: workspaceMembers,
            }),
            title: String(assigned.title || assigned.name || "Untitled").trim() || "Untitled",
            description: String(assigned.description || "").slice(0, 4000),
            status: String(assigned.status || "open"),
            priority: assigned.priority ?? null,
            dueDate: assigned.dueDate || null,
            timeSector: assigned.timeSector || "today",
            assigneeIds: assigned.assigneeIds,
            assignees: assigned.assignees,
            owner: assigned.owner,
            assignee: assigned.assignee,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }));
          applied += 1;
          continue;
        }
        if (type === "update_task" || type === "reschedule_task") {
          const targetId = String(proposed.taskId || proposed.id || "").trim();
          if (!targetId) continue;
          const patch = Object.fromEntries(
            ["title", "description", "status", "priority", "dueDate", "timeSector", "projectId"]
              .filter((field) => proposed[field] !== undefined)
              .map((field) => [field, proposed[field]]),
          );
          await updateDoc(doc(db, "tasks", targetId), prepareItemWrite({
            ...patch,
            updatedAt: serverTimestamp(),
          }));
          applied += 1;
          continue;
        }
        const staged = await stagePlan(
          {
            id: "",
            role: "assistant",
            content: "",
            actionPlan: { ...plan, proposedActions: [action] },
          },
          { silent: true },
        );
        for (const candidate of staged.candidates) {
          await processReview(candidate, "approve");
          if (candidate.id) applied += 1;
        }
      }
    }
    setNotice(
      applied > 0
        ? `${ODISEUS_NAME} added ${applied} task${applied === 1 ? "" : "s"} from the call.`
        : "Nothing was applied.",
    );
    return applied;
  };

  const startVoiceCall = () => {
    voiceSessionRef.current = true;
    try {
      recognitionRef.current?.abort?.();
    } catch {
      /* dictation mic may already be idle */
    }
    setIsListening(false);
    void openChiefOfStaff("/home");
    setVoiceCallOpen(true);
  };

  const closeVoiceCall = () => {
    voiceSessionRef.current = false;
    setVoiceCallOpen(false);
  };

  const enableAppleWidget = async () => {
    if (!user || !workspace) return;
    setWidgetBusy(true);
    setWidgetError("");
    try {
      const token = createAppleWidgetToken();
      const snapshot = buildAppleWidgetSnapshot({
        tasks: personalTodayTasks,
        projects,
        pendingApprovals: reviewItems.length,
        workspaceName: workspace.name || "Certo Work",
      });
      await setDoc(doc(db, APPLE_WIDGET_COLLECTION, token), {
        token,
        userId: user.uid,
        workspaceId: workspace.id,
        workspaceName: workspace.name || "Certo Work",
        snapshot,
        revoked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setWidgetToken(token);
    } catch (reason) {
      setWidgetError(
        reason instanceof Error ? reason.message : "The Apple widget could not be created.",
      );
    } finally {
      setWidgetBusy(false);
    }
  };

  const revokeAppleWidget = async () => {
    if (!widgetToken) return;
    setWidgetBusy(true);
    setWidgetError("");
    try {
      await updateDoc(doc(db, APPLE_WIDGET_COLLECTION, widgetToken), {
        revoked: true,
        updatedAt: serverTimestamp(),
      });
      setWidgetToken("");
    } catch (reason) {
      setWidgetError(
        reason instanceof Error ? reason.message : "The Apple widget could not be revoked.",
      );
    } finally {
      setWidgetBusy(false);
    }
  };

  const setComposer = (value: string) => {
    setInput(value);
    setPanel(null);
    setActionMenuOpen(false);
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const selectProjectContext = (project: any) => {
    if (!project?.id) return;
    const projectConversation = conversations.find(
      (conversation) =>
        conversationProjectIds(conversation).length === 1 &&
        conversationTaskIds(conversation).length === 0 &&
        conversationIncludesProject(conversation, project.id),
    );
    setConversationId(projectConversation?.id || null);
    setProjectConsoleId(project.id);
    setSidebarOpen(false);
    if (staysOnProjectPath(location.pathname, project.id)) return;
    navigate(`/work/projects/${encodeURIComponent(project.id)}`);
  };

  const openProjectRecord = (project: any) => {
    selectProjectContext(project);
  };

  const updateProject = async (
    projectId: string,
    patch: Record<string, unknown>,
  ) => {
    try {
      const current =
        projects.find((item) => item.id === projectId) ||
        getProjectsSnapshot().find((item: any) => item.id === projectId) ||
        {};
      if (patch.status === "archived" && current.status !== "archived") {
        await archiveProject({ ...current, id: projectId });
        return;
      }
      if (patch.status === "deleted" && current.status !== "deleted") {
        await deleteProject({ ...current, id: projectId });
        return;
      }
      const next = { ...current, ...patch };
      await updateDoc(doc(db, "projects", projectId), {
        ...patch,
        ...buildProjectCollaboratorAccessPatch({
          project: next,
          members: workspaceMembers,
          actorUserId: user?.uid || String(next.userId || ""),
          actorEmail: user?.email || "",
        }),
        updatedAt: serverTimestamp(),
      });
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Project update was not saved: ${reason.message}`
          : "Project update was not saved. Check access and try again.",
      );
      throw reason;
    }
  };

  const syncInvoiceToProject = async (invoice: InvoiceDocument) => {
    if (!invoice.projectId || !invoice.entryId) return;
    const project = projects.find((item) => item.id === invoice.projectId);
    if (!project) return;
    await updateProject(invoice.projectId, {
      financePeriods: stripUndefinedValues(
        applyInvoiceToFinancePeriods(project, invoice),
      ),
    });
  };

  const pushPendingInvoice = async (line: PendingInvoiceLine) => {
    if (!user || !workspace) return;
    setInvoiceBusyId(`${line.projectId}:${line.entryId}`);
    try {
      const token = createShareToken();
      const invoiceNumber =
        line.invoiceNumber ||
        nextInvoiceNumber(invoiceDocuments.map((item) => String(item.invoiceNumber || "")));
      const payload = {
        userId: user.uid,
        workspaceId: workspace.id,
        createdBy: user.uid,
        shareToken: token,
        projectId: line.projectId,
        periodId: line.periodId,
        entryId: line.entryId,
        title: line.title,
        description: `${line.projectTitle} · ${line.periodLabel}`,
        clientName: line.clientName,
        invoiceNumber,
        amount: line.amount,
        currency: line.currency || "USD",
        issueDate: line.issueDate || new Date().toISOString().slice(0, 10),
        dueDate: line.dueDate,
        status: "billed" as InvoiceStatus,
        paymentStatus: "unpaid" as const,
        revoked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, "invoice_documents", token), payload);
      await syncInvoiceToProject({
        id: token,
        ...payload,
        status: "billed",
      });
      setNotice(`Pushed ${invoiceNumber} to the AP queue. Send it to the client when ready.`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not push this invoice.");
    } finally {
      setInvoiceBusyId("");
    }
  };

  const updateInvoiceStatus = async (
    invoice: InvoiceDocument,
    patch: {
      status: InvoiceStatus;
      settledAmount?: number;
      settledDate?: string;
      remittanceRef?: string;
      exceptionCode?: string;
      exceptionNote?: string;
      rejectionReason?: string;
      adminNote?: string;
    },
  ) => {
    if (!canTransitionInvoice(invoice.status, patch.status, "finance")) {
      setNotice("That status change is not allowed from this step.");
      return;
    }
    setInvoiceBusyId(invoice.id);
    try {
      const overdue = isInvoiceOverdue({ ...invoice, status: patch.status });
      const next: InvoiceDocument = {
        ...invoice,
        status: patch.status,
        paymentStatus: paymentStatusForInvoice(
          patch.status,
          Number(patch.settledAmount || invoice.settledAmount || 0),
          Number(invoice.amount || 0),
          overdue,
        ),
        settledAmount: patch.settledAmount,
        settledDate: patch.settledDate,
        remittanceRef: patch.remittanceRef,
        exceptionCode: patch.exceptionCode,
        exceptionNote: patch.exceptionNote,
        rejectionReason: patch.rejectionReason,
        adminNote: patch.adminNote,
      };
      await updateDoc(doc(db, "invoice_documents", invoice.id), {
        shareToken: invoice.shareToken || invoice.id,
        status: next.status,
        paymentStatus: next.paymentStatus,
        settledAmount: Number(next.settledAmount || 0),
        settledDate: next.settledDate || "",
        remittanceRef: next.remittanceRef || "",
        exceptionCode: next.exceptionCode || "",
        exceptionNote: next.exceptionNote || "",
        rejectionReason: next.rejectionReason || "",
        adminNote: next.adminNote || "",
        updatedAt: serverTimestamp(),
      });
      await syncInvoiceToProject(next);
      setNotice(`${next.invoiceNumber || "Invoice"} is now ${String(patch.status).replace(/_/g, " ")}.`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not update this invoice.");
    } finally {
      setInvoiceBusyId("");
    }
  };

  const toggleMemberFinanceAccess = async (member: {
    id?: string;
    financeAccess?: boolean;
  }) => {
    if (!member.id || !canManageMembers) return;
    await updateDoc(doc(db, "workspace_members", member.id), {
      financeAccess: !member.financeAccess,
      updatedAt: serverTimestamp(),
    });
  };

  const { createControlledOption, renameControlledOption, renameWorkCategory } =
    useControlledListsActions({
      user,
      workspace,
      categories,
      projects,
      tasks,
      setCategories,
      setProjects,
      setTasks,
      setNotice,
      categoriesReady,
    });

  const { deleteControlledOption } = useControlledListDeletion({
    user,
    workspace,
    categories,
    projects,
    tasks,
    setCategories,
    setProjects,
    setTasks,
    setNotice,
  });

  const {
    createCostTemplate,
    updateCostTemplate,
    createProjectTemplate,
    deleteProjectTemplate,
    applyProjectTemplate,
  } = useProjectTemplates({
    user,
    workspace,
    projects,
    tasks,
    workspaceMembers,
    setNotice,
    memberLabel,
    setConversationId,
    setMessages,
    setProjectConsoleId,
    setPanel,
    goCenterView,
    navigate,
  });

  const updateWorkspaceProfile = async () => {
    if (!workspace || !workspaceNameDraft.trim()) return;
    await updateDoc(doc(db, "workspaces", workspace.id), {
      name: workspaceNameDraft.trim(),
      updatedAt: serverTimestamp(),
    });
    await reloadWorkspaces();
    setNotice("Workspace updated.");
  };

  const createWorkspace = async () => {
    if (!user || !newWorkspaceName.trim()) return;
    if (!canCreateWorkspace(workspaces.length)) {
      setNotice(
        `You can have up to ${WORKSPACE_LIMIT} workspaces in this version.`,
      );
      return;
    }
    const workspaceRef = doc(collection(db, "workspaces"));
    const email = user.email || "";
    const emailLower = email.toLowerCase();
    const workspacePayload = {
      name: newWorkspaceName.trim(),
      ownerId: user.uid,
      members: email ? [emailLower] : [],
      roles: email ? { [emailLower]: "owner" } : {},
      color: "var(--accent)",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(workspaceRef, workspacePayload);
    await setDoc(
      doc(db, "workspace_members", `${workspaceRef.id}_${user.uid}`),
      {
        id: `${workspaceRef.id}_${user.uid}`,
        workspaceId: workspaceRef.id,
        userId: user.uid,
        email,
        emailLower,
        displayName: user.displayName || "",
        ...membershipPublicPatch({ displayName: user.displayName, email }),
        role: "owner",
        status: "active",
        portfolioViewer: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    );
    setNewWorkspaceName("");
    await reloadWorkspaces();
    setWorkspace({ id: workspaceRef.id, ...workspacePayload }, { reload: true });
  };

  const inviteWorkspaceMember = async (emailOverride?: string) => {
    if (!user || !workspace) return;
    if (!canManageMembers) {
      setNotice("Only the workspace owner or an admin can invite people.");
      return;
    }
    const email = normalizeInviteEmail(emailOverride || inviteEmail);
    if (!email || !email.includes("@")) {
      setNotice("Add a valid email to invite someone.");
      return;
    }
    try {
    const currentMembers = [
      ...new Set([
        ...(workspace.members || []).map((item) => String(item).toLowerCase()),
        email,
      ]),
    ];
    const invitation = writeBatch(db);
    invitation.update(doc(db, "workspaces", workspace.id), {
      members: currentMembers,
      roles: { ...(workspace.roles || {}), [email]: inviteRole },
      updatedAt: serverTimestamp(),
    });
    const pendingId = pendingMemberId(workspace.id, email);
    invitation.set(
      doc(db, "workspace_members", pendingId),
      {
        id: pendingId,
        workspaceId: workspace.id,
        userId: `pending:${email}`,
        email,
        emailLower: email,
        ...membershipPublicPatch({ email }),
        role: inviteRole,
        status: "invited",
        portfolioViewer: inviteRole !== "viewer",
        invitedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    const inviteToken = createInviteCode();
    const expiresAt = inviteExpiresAt();
    const inviteRef = doc(collection(db, "agent_invites"));
    invitation.set(inviteRef, {
      userId: user.uid,
      workspaceId: workspace.id,
      email,
      emailLower: email,
      role: inviteRole,
      inviteType: "workspace_member",
      inviteToken,
      status: "pending",
      expiresAt,
      reminderCount: 0,
      nextReminderAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await invitation.commit();
    const result = await deliverWorkspaceInvite({
      email,
      role: inviteRole,
      inviteToken,
      inviteId: inviteRef.id,
      kind: "invite",
      expiresAt,
    });
    const inviteUrl = inviteDirectoryUrl(inviteToken);
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      /* clipboard may be blocked; still show the link in the notice */
    }
    setInviteEmail("");
    await reloadWorkspaces();
    setNotice(
      result.sent
        ? `Invite emailed to ${email}. Link copied. Reminders go out on day 1, 3, and 6 if they have not joined.`
        : `Invite saved for ${email}, but email was not delivered: ${result.warning}. Invite link copied — share it manually: ${inviteUrl}`,
    );
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Invite could not be saved: ${reason.message}`
          : "Invite could not be saved. Check workspace access and try again.",
      );
    }
  };

  const copyInviteMessage = async (invite: any) => {
    const message = inviteMessage(invite);
    try {
      await navigator.clipboard.writeText(message);
      setNotice("Invite message copied.");
    } catch {
      setNotice(message);
    }
  };

  const copyInviteLink = async (invite: any) => {
    const url = inviteDirectoryUrl(invite?.inviteToken);
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Invite link copied.");
    } catch {
      setNotice(url);
    }
  };

  const deliverWorkspaceInvite = async ({
    email,
    role,
    inviteToken,
    inviteId,
    kind = "invite",
    expiresAt,
    inviteCreatedAt,
    priorRetryCount = 0,
  }: {
    email: string;
    role: string;
    inviteToken: string;
    inviteId: string;
    kind?: InviteEmailKind;
    expiresAt?: Date | null;
    inviteCreatedAt?: any;
    priorRetryCount?: number;
  }) => {
    if (!user || !workspace) {
      return { sent: false, warning: "Sign in to send the invite email." };
    }
    try {
      const token = await user.getIdToken();
      const result = await sendWorkspaceInviteEmail({
        token,
        userId: user.uid,
        workspaceId: workspace.id,
        workspaceName: workspace.name || "Certo Work",
        toEmail: email,
        role,
        inviterName: user.displayName,
        inviterEmail: user.email,
        inviteToken,
        kind,
        expiresLabel: inviteExpiresLabel(expiresAt),
      });
      const sent = Boolean(result.sent);
      const warning = sent
        ? ""
        : result.error ||
          (result.configured === false
            ? "Email invitations are unavailable right now. Copy the invite link to share it directly."
            : "The invitation email could not be sent. Copy the invite link or try again.");
      const schedule = reminderScheduleAfterSend(
        { createdAt: inviteCreatedAt || Date.now() },
        kind,
      );
      const reminderPatch =
        kind === "invite"
          ? {
              reminderCount: 0,
              nextReminderAt: schedule.nextReminderAt,
              lastEmailKind: "invite",
            }
          : {
              reminderCount: schedule.reminderCount,
              nextReminderAt: schedule.nextReminderAt,
              lastEmailKind: kind,
              lastReminderAt: serverTimestamp(),
            };
      await updateDoc(doc(db, "agent_invites", inviteId), {
        emailDeliveryStatus: sent ? "sent" : result.configured === false ? "not_sent" : "failed",
        emailDeliveryError: sent ? "" : warning,
        emailSentAt: sent ? serverTimestamp() : null,
        emailMessageId: sent ? result.messageId || "" : "",
        emailProviderAcceptedAt: sent ? serverTimestamp() : null,
        emailRetryCount: sent ? 0 : priorRetryCount + (kind === "invite" ? 1 : 0),
        lastEmailError: sent ? "" : warning,
        ...reminderPatch,
        updatedAt: serverTimestamp(),
      });
      return { sent, warning, messageId: result.messageId || "" };
    } catch (error) {
      const warning =
        error instanceof Error ? error.message : "Invite email could not be sent.";
      await updateDoc(doc(db, "agent_invites", inviteId), {
        emailDeliveryStatus: "failed",
        emailDeliveryError: warning,
        emailRetryCount: priorRetryCount + 1,
        lastEmailError: warning,
        updatedAt: serverTimestamp(),
      });
      return { sent: false, warning };
    }
  };

  const confirmInviteDelivery = async (row: {
    email: string;
    invite?: Record<string, any> | null;
  }) => {
    if (!user || !workspace || !row.invite?.id) return;
    try {
      const token = await user.getIdToken();
      const result = await checkWorkspaceInviteDelivery({
        token,
        userId: user.uid,
        workspaceId: workspace.id,
        toEmail: row.email,
        messageId: row.invite.emailMessageId || "",
      });
      await updateDoc(doc(db, "agent_invites", String(row.invite.id)), {
        emailDeliveryStatus: result.status || row.invite.emailDeliveryStatus || "unknown",
        emailDeliveryError: result.error || "",
        emailDeliveryCheckedAt: serverTimestamp(),
        emailMessageId: result.messageId || row.invite.emailMessageId || "",
        updatedAt: serverTimestamp(),
      });
      setNotice(
        `Delivery for ${row.email}: ${inviteDeliveryLabel(result.status, result.error)}`,
      );
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Delivery check failed: ${reason.message}`
          : "Delivery check failed.",
      );
    }
  };

  const resendWorkspaceInvite = async (row: {
    email: string;
    role?: string;
    invite?: Record<string, any> | null;
    member?: WorkspaceMember | null;
  }) => {
    if (!user || !workspace) return;
    if (!canManageMembers) {
      setNotice("Only the workspace owner or an admin can resend invites.");
      return;
    }
    const email = normalizeInviteEmail(row.email);
    const role = String(row.role || row.invite?.role || row.member?.role || "member");
    try {
      let inviteId = String(row.invite?.id || "");
      let inviteToken = String(row.invite?.inviteToken || "");
      const expiresAt = inviteExpiresAt();
      if (!inviteId || inviteIsExpired(row.invite) || !inviteToken) {
        inviteToken = createInviteCode();
        if (inviteId) {
          await updateDoc(doc(db, "agent_invites", inviteId), {
            inviteToken,
            status: "pending",
            expiresAt,
            reminderCount: 0,
            nextReminderAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            updatedAt: serverTimestamp(),
          });
        } else {
          const inviteRef = await addDoc(collection(db, "agent_invites"), {
            userId: user.uid,
            workspaceId: workspace.id,
            email,
            emailLower: email,
            role,
            inviteType: "workspace_member",
            inviteToken,
            status: "pending",
            expiresAt,
            reminderCount: 0,
            nextReminderAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          inviteId = inviteRef.id;
        }
      } else {
        await updateDoc(doc(db, "agent_invites", inviteId), {
          expiresAt,
          reminderCount: 0,
          nextReminderAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          updatedAt: serverTimestamp(),
        });
      }
      const result = await deliverWorkspaceInvite({
        email,
        role,
        inviteToken,
        inviteId,
        kind: "invite",
        expiresAt,
      });
      setNotice(
        result.sent
          ? `Invite resent to ${email}. Reminder cycle restarted.`
          : `Invite saved for ${email}, but no email was sent yet: ${result.warning}`,
      );
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Invite could not be resent: ${reason.message}`
          : "Invite could not be resent.",
      );
    }
  };

  useEffect(() => {
    if (!user || !workspace || !canManageMembers) return;
    if (!emailInvitesConfigured) return;
    let cancelled = false;
    const reminderRows = pendingInvites.filter((row) => dueInviteReminder(row.invite));
    const retryRows = pendingInvites.filter((row) => dueInviteEmailRetry(row.invite));
    if (!reminderRows.length && !retryRows.length) return;
    const runKey = [
      ...reminderRows.map((row) => `r:${row.invite?.id}:${dueInviteReminder(row.invite)?.kind}`),
      ...retryRows.map((row) => `t:${row.invite?.id}:${dueInviteEmailRetry(row.invite)?.retryCount}`),
    ].join("|");
    if ((window as any).__certoInviteReminderRun === runKey) return;
    (window as any).__certoInviteReminderRun = runKey;
    void (async () => {
      let sentCount = 0;
      let retriedCount = 0;
      for (const row of retryRows) {
        if (cancelled || !row.invite?.id || !row.invite?.inviteToken) continue;
        const due = dueInviteEmailRetry(row.invite);
        if (!due) continue;
        const result = await deliverWorkspaceInvite({
          email: row.email,
          role: String(row.role || row.invite.role || "member"),
          inviteToken: String(row.invite.inviteToken),
          inviteId: String(row.invite.id),
          kind: due.kind,
          expiresAt: row.invite.expiresAt?.toDate?.() || row.invite.expiresAt || null,
          inviteCreatedAt: row.invite.createdAt,
          priorRetryCount: due.retryCount,
        });
        if (result.sent) retriedCount += 1;
      }
      for (const row of reminderRows) {
        if (cancelled || !row.invite?.id || !row.invite?.inviteToken) continue;
        const due = dueInviteReminder(row.invite);
        if (!due) continue;
        const result = await deliverWorkspaceInvite({
          email: row.email,
          role: String(row.role || row.invite.role || "member"),
          inviteToken: String(row.invite.inviteToken),
          inviteId: String(row.invite.id),
          kind: due.kind,
          expiresAt: row.invite.expiresAt?.toDate?.() || row.invite.expiresAt || null,
          inviteCreatedAt: row.invite.createdAt,
        });
        if (result.sent) sentCount += 1;
      }
      if (!cancelled && (sentCount > 0 || retriedCount > 0)) {
        const parts = [
          retriedCount > 0 ? `Retried ${retriedCount} invite email${retriedCount === 1 ? "" : "s"}` : "",
          sentCount > 0 ? `Sent ${sentCount} reminder${sentCount === 1 ? "" : "s"}` : "",
        ].filter(Boolean);
        setNotice(`${parts.join(". ")}.`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, workspace?.id, canManageMembers, emailInvitesConfigured, pendingInvites]);

  const requestPasswordReset = async () => {
    if (!user?.email) {
      setNotice("No email is available for this signed-in account.");
      return;
    }
    try {
      await sendPasswordReset();
      setNotice(`Password reset email sent to ${user.email}.`);
    } catch {
      setNotice(
        "Password reset could not be sent. If you sign in with Google, change the password in your Google Account settings.",
      );
    }
  };

  const createWorkspaceTeam = async () => {
    if (!user || !workspace || !newTeamName.trim()) return;
    const name = newTeamName.trim();
    if (looksLikeEmail(name)) {
      setInviteEmail(normalizeInviteEmail(name));
      setNewTeamName("");
      setNotice(
        `${normalizeInviteEmail(name)} looks like an email, not a team. Use Invite above to send a Certo Work invitation — Teams are for groups like Engineering or Ops.`,
      );
      return;
    }
    await addDoc(collection(db, "agent_groups"), {
      userId: user.uid,
      workspaceId: workspace.id,
      name,
      title: name,
      groupType: "workspace_team",
      status: "active",
      memberEmails: [],
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewTeamName("");
    setNotice("Team created.");
  };

  const convertEmailNamedTeamToInvite = async (team: WorkspaceTeam) => {
    const email = normalizeInviteEmail(team.name || "");
    if (!looksLikeEmail(email)) return;
    setInviteEmail(email);
    await inviteWorkspaceMember(email);
    try {
      await deleteDoc(doc(db, "agent_groups", team.id));
    } catch {
      /* invite still sent even if cleanup fails */
    }
    setNotice(`Converted mistaken team into an invite for ${email}.`);
  };

  const removeWorkspaceTeam = async (team: WorkspaceTeam) => {
    if (!team.id) return;
    await deleteDoc(doc(db, "agent_groups", team.id));
    setNotice(`Removed team ${team.name || ""}.`.trim());
  };

  const toggleTeamMember = async (
    team: WorkspaceTeam,
    member: WorkspaceMember,
  ) => {
    const email = normalizeInviteEmail(member.email || member.emailLower || "");
    if (!email) return;
    const current = (team.memberEmails || []).map((item) =>
      normalizeInviteEmail(item),
    );
    const next = current.includes(email)
      ? current.filter((item) => item !== email)
      : [...current, email];
    await updateDoc(doc(db, "agent_groups", team.id), {
      memberEmails: next,
      updatedAt: serverTimestamp(),
    });
  };

  const updateMemberRole = async (
    member: WorkspaceMember,
    role: "admin" | "member" | "viewer",
  ) => {
    if (!workspace || !member.id) return;
    const email = normalizeInviteEmail(member.email || member.emailLower || "");
    await updateDoc(doc(db, "workspace_members", member.id), {
      role,
      portfolioViewer: role !== "viewer",
      updatedAt: serverTimestamp(),
    });
    if (email) {
      await updateDoc(doc(db, "workspaces", workspace.id), {
        roles: { ...(workspace.roles || {}), [email]: role },
        updatedAt: serverTimestamp(),
      });
      await reloadWorkspaces();
    }
  };

  const saveAliasProfile = async () => {
    if (!user || !workspace) return;
    const alias = normalizeAlias(aliasDraft);
    if (!alias) {
      setNotice("Choose a public alias. Emails stay private and are never shown.");
      return;
    }
    const emoji = normalizeMemberEmoji(emojiDraft);
    const memberId =
      currentWorkspaceMember?.id || activeMemberId(workspace.id, user.uid);
    await setDoc(
      doc(db, "workspace_members", memberId),
      {
        id: memberId,
        workspaceId: workspace.id,
        userId: user.uid,
        email: user.email || "",
        emailLower: (user.email || "").toLowerCase(),
        alias,
        emoji,
        displayName: alias,
        status: currentWorkspaceMember?.status || "active",
        role:
          currentWorkspaceMember?.role ||
          (workspace.ownerId === user.uid ? "owner" : "member"),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    try {
      await updateProfile(user, { displayName: alias });
    } catch {
      // Alias is stored on the workspace member even if Auth profile update fails.
    }
    setNotice("Alias saved. Teammates will only see this name and icon.");
  };

  const removeWorkspaceMember = async (member: WorkspaceMember) => {
    if (!workspace || !user) return;
    if (!canManageMembers) {
      setNotice("Only the workspace owner or an admin can remove people.");
      return;
    }
    if (member.userId === user.uid || isWorkspaceOwnerRole(member.role) || member.userId === workspace.ownerId) {
      setNotice("The workspace owner cannot be removed.");
      return;
    }
    const label = memberLabel(member);
    const assignedCount = openTasks.filter(
      (task) =>
        task.assigneeId === member.userId ||
        String(task.assignee || "").toLowerCase() === String(member.alias || member.email || "").toLowerCase(),
    ).length;
    setDestructiveDialog({
      verb: "Remove member",
      entityName: label,
      description: undefined,
      impact: [
        `${assignedCount} open item${assignedCount === 1 ? "" : "s"} currently assigned to ${label}`,
        "Their workspace access ends immediately",
      ],
      options: [
        {
          id: "unassign",
          title: "Leave items unassigned",
          explanation: "Assigned work stays in the project without an owner.",
        },
        {
          id: "keep",
          title: "Keep assignments as-is",
          explanation: "Items still show this person until someone reassigns them.",
        },
      ],
      defaultOptionId: "unassign",
      onConfirm: async (optionId) => {
        if (!workspace || !user) return;
        setDestructiveBusy(true);
        try {
          if (optionId === "unassign" && assignedCount > 0) {
            const batch = writeBatch(db);
            for (const task of openTasks) {
              const matches =
                task.assigneeId === member.userId ||
                String(task.assignee || "").toLowerCase() ===
                  String(member.alias || member.email || "").toLowerCase();
              if (!matches) continue;
              batch.update(doc(db, "tasks", task.id), prepareItemWrite({
                assigneeId: null,
                assignee: null,
                updatedAt: serverTimestamp(),
              }));
            }
            await batch.commit();
          }
          const email = normalizeInviteEmail(member.email || member.emailLower || "");
          const removal = writeBatch(db);
          removal.update(doc(db, "workspace_members", member.id), {
            status: "removed",
            removedBy: user.uid,
            removedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (email) {
            const roles = { ...(workspace.roles || {}) };
            delete roles[email];
            removal.update(doc(db, "workspaces", workspace.id), {
              members: (workspace.members || []).filter(
                (item) => String(item).toLowerCase() !== email,
              ),
              roles,
              updatedAt: serverTimestamp(),
            });
            const matchingInvites = workspaceInvites.filter(
              (invite) =>
                inviteIsUsable(invite) &&
                normalizeInviteEmail(invite.email || invite.emailLower || "") === email,
            );
            for (const invite of matchingInvites) {
              removal.update(doc(db, "agent_invites", invite.id), {
                status: "revoked",
                revokedBy: user.uid,
                updatedAt: serverTimestamp(),
              });
            }
          }
          await removal.commit();
          if (email) {
            await reloadWorkspaces();
          }
          setNotice(`${label} removed from the workspace.`);
          setDestructiveDialog(null);
        } finally {
          setDestructiveBusy(false);
        }
      },
    });
  };

  const revokeWorkspaceInvite = async (invite: any) => {
    if (!workspace || !user || !canManageMembers) return;
    // A consumed invite is historical evidence, not an active grant. Removing it
    // must never strip an already-accepted member from workspace.members/roles.
    if (!inviteIsUsable(invite)) {
      setNotice("This invitation has already been used. Remove the member directly if needed.");
      return;
    }
    const email = normalizeInviteEmail(invite.email || invite.emailLower || "");
    if (workspaceMembers.some((member) =>
      member.workspaceId === workspace.id && member.emailLower === email &&
      member.status === "active" && !String(member.userId || "").startsWith("pending:"))) {
      setNotice("This person already joined. Remove the member directly if needed.");
      return;
    }
    const revocation = writeBatch(db);
    revocation.update(doc(db, "agent_invites", invite.id), {
      status: "revoked",
      revokedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    const pending = workspaceMembers.find(
      (member) =>
        pendingMemberId(workspace.id, member.email || member.emailLower || "") ===
          pendingMemberId(workspace.id, email) ||
        (normalizeInviteEmail(member.email || member.emailLower || "") === email &&
          String(member.status || "") === "invited"),
    );
    if (pending) {
      revocation.update(doc(db, "workspace_members", pending.id), {
        status: "removed",
        removedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }
    if (email) {
      const roles = { ...(workspace.roles || {}) };
      delete roles[email];
      revocation.update(doc(db, "workspaces", workspace.id), {
        members: (workspace.members || []).filter(
          (item) => String(item).toLowerCase() !== email,
        ),
        roles,
        updatedAt: serverTimestamp(),
      });
    }
    await revocation.commit();
    if (email) {
      await reloadWorkspaces();
    }
    setNotice("Invite revoked.");
  };

  const approveAccessRequest = async (
    request: AccessRequest,
    role: "admin" | "member" | "viewer" = "member",
  ) => {
    if (!user || !workspace || !isBetaApprover) return;
    const decide = httpsCallable(getFunctions(app, "us-central1"), "decideBetaAccessRequest");
    try {
      await decide({ workspaceId: workspace.id, requestId: request.id, decision: "approve", role });
      setAccessRequests((current) => current.filter((item) => item.id !== request.id));
      await reloadWorkspaces();
      setNotice(`${normalizeAlias(request.displayName) || "Teammate"} approved for ${workspace.name || "this workspace"}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Approval failed. Please retry.");
    }
  };

  const rejectAccessRequest = async (request: AccessRequest) => {
    if (!user || !workspace || !isBetaApprover) return;
    const decide = httpsCallable(getFunctions(app, "us-central1"), "decideBetaAccessRequest");
    try {
      await decide({ workspaceId: workspace.id, requestId: request.id, decision: "reject" });
      setAccessRequests((current) => current.filter((item) => item.id !== request.id));
      setNotice(`${request.email || request.emailLower || "Request"} rejected.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Rejection failed. Please retry.");
    }
  };

  const archiveConversation = async (conversation: Conversation) => {
    await updateDoc(doc(db, "boldi_conversations", conversation.id), {
      status: "archived",
      archivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (conversationId === conversation.id) {
      setConversationId(null);
      setMessages([]);
      navigate("/");
    }
    setNotice("Conversation archived. Its history is preserved.");
  };

  const deleteConversation = async (conversation: Conversation) => {
    const confirmed = window.confirm(
      `Delete "${conversation.title || "this conversation"}" and its messages? This cannot be undone.`,
    );
    if (!confirmed || !user || !workspace) return;
    const snapshot = await getDocs(
      query(
        collection(db, "boldi_messages"),
        where("userId", "==", user.uid),
        where("workspaceId", "==", workspace.id),
        where("conversationId", "==", conversation.id),
      ),
    );
    for (let index = 0; index < snapshot.docs.length; index += 400) {
      const batch = writeBatch(db);
      snapshot.docs
        .slice(index, index + 400)
        .forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, "boldi_conversations", conversation.id));
    if (conversationId === conversation.id) {
      setConversationId(null);
      setMessages([]);
      navigate("/");
    }
    setNotice("Conversation deleted.");
  };

  type LifecycleProject = Record<string, unknown> & { id: string };
  const describeLifecycleError = (error: unknown) => {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "functions/aborted") return tr("The project changed. Review the latest impact before continuing.", "El proyecto cambió. Revisa el impacto actualizado antes de continuar.");
    if (code === "functions/permission-denied") return tr("You don’t have access to review or change all affected work. Ask the workspace owner.", "No tienes acceso para revisar o cambiar todo el trabajo afectado. Consulta al propietario del espacio.");
    if (code === "functions/resource-exhausted") return tr("This selection exceeds 400 linked items. Select fewer projects or move some items first.", "Esta selección supera los 400 ítems vinculados. Selecciona menos proyectos o mueve algunos ítems primero.");
    if (code === "functions/failed-precondition") return tr("A project or the destination is no longer available for this change.", "Un proyecto o el destino ya no está disponible para este cambio.");
    return tr("Couldn’t confirm the change. Review the project status before trying again.", "No se pudo confirmar el cambio. Revisa el estado del proyecto antes de volver a intentarlo.");
  };
  const lifecycleClient = () => httpsCallable<
    ProjectLifecycleRequest & { confirm?: { version: string; disposition: ProjectLifecycleChoice; destinationId?: string } },
    ProjectLifecyclePreview
  >(getFunctions(app, "us-central1"), "projectLifecycleCommand");

  const reviewProjectLifecycle = async (
    operation: ProjectLifecycleRequest["operation"], selected: LifecycleProject[],
  ) => {
    if (!user || !workspace || !selected.length || lifecycleInFlight.current) return;
    if (selected.length > 20) {
      setNotice(tr("Select up to 20 projects at a time.", "Selecciona hasta 20 proyectos a la vez."));
      return;
    }
    lifecycleInFlight.current = true;
    const request = { workspaceId: workspace.id, operation, projectIds: selected.map((project) => project.id) };
    const scope = `${workspace.id}:${user.uid}`;
    setNotice(tr("Checking linked work…", "Revisando trabajo vinculado…"));
    try {
      const { data: preview } = await lifecycleClient()(request);
      if (lifecycleScope.current !== scope) return;
      setProjectLifecycle({ request, preview, names: selected.map(entityTitle), scope, busy: false, stale: false, error: "" });
      setNotice("");
    } catch (error) {
      if (lifecycleScope.current === scope) setNotice(describeLifecycleError(error));
    } finally {
      lifecycleInFlight.current = false;
    }
  };

  const confirmProjectLifecycle = async (disposition: ProjectLifecycleChoice, destinationId?: string) => {
    const session = projectLifecycle;
    if (!session || lifecycleInFlight.current || lifecycleScope.current !== session.scope) return;
    lifecycleInFlight.current = true;
    setProjectLifecycle({ ...session, busy: true, error: "" });
    try {
      await lifecycleClient()({
        ...session.request,
        confirm: { version: session.preview.version, disposition, ...(destinationId ? { destinationId } : {}) },
      });
      if (lifecycleScope.current !== session.scope) return;
      setProjectLifecycle(null);
      if (session.request.projectIds.includes(projectConsoleId || "")) {
        setProjectConsoleId(null);
        setPanel(null);
      }
      if (centerView === "project" && session.request.projectIds.includes(String(resolvedConsoleProject?.id || ""))) goCenterView("portfolio");
      setNotice(session.request.operation === "archive"
        ? tr("Archive complete. Item choices were applied.", "Archivo completado. Se aplicó la opción elegida para los ítems.")
        : tr("Moved to Deleted. No items were permanently deleted.", "Movido a Eliminados. Ningún ítem se eliminó de forma permanente."));
    } catch (error) {
      if (lifecycleScope.current !== session.scope) return;
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      setProjectLifecycle({ ...session, busy: false, stale: code === "functions/aborted", error: describeLifecycleError(error) });
    } finally {
      lifecycleInFlight.current = false;
    }
  };

  const archiveProject = (project: LifecycleProject) => reviewProjectLifecycle("archive", [project]);
  const archiveProjects = (selected: LifecycleProject[]) => reviewProjectLifecycle("archive", selected);
  const deleteProject = (project: LifecycleProject) => reviewProjectLifecycle("delete", [project]);

  const clearPureAiPortfolioProjects = async () => {
    if (!user || !workspace) return;
    if (!isPureAiWorkspace(workspace)) {
      setNotice("This action only works inside the Pure AI workspace.");
      return;
    }
    if (workspace.ownerId !== user.uid) {
      setNotice("Only the Pure AI workspace owner can clear all projects.");
      return;
    }
    const projectCount = projects.filter((project) => project.workspaceId === workspace.id).length;
    const linkedTaskCount = openTasks.filter((task) =>
      Boolean(task.projectId) &&
      projects.some(
        (project) =>
          project.workspaceId === workspace.id && project.id === task.projectId,
      ),
    ).length;
    setDestructiveDialog({
      verb: "Clear all projects",
      entityName: "Pure AI portfolio",
      impact: [
        `${projectCount} project${projectCount === 1 ? "" : "s"} will be removed`,
        `${linkedTaskCount} project-linked task${linkedTaskCount === 1 ? "" : "s"} will be removed`,
        "My Work items without a project stay",
        "This cannot be undone",
      ],
      onConfirm: async () => {
        setDestructiveBusy(true);
        setClearPureAiBusy(true);
        try {
          const result = await clearPureAiProjects({ db, user, workspace });
          if (result.skipped) {
            setNotice(
              result.reason === "not-owner"
                ? "Only the Pure AI workspace owner can clear all projects."
                : "Could not clear Pure AI projects.",
            );
            return;
          }
          setProjectConsoleId(null);
          setPanel(null);
          goCenterView("portfolio");
          setNotice(
            `Cleared ${result.removedProjects} Pure AI projects (${result.removedProjectTasks} project tasks removed). Kept ${result.preservedMyWorkTasks} My Work / unassigned items.`,
          );
          setDestructiveDialog(null);
        } catch (reason) {
          setNotice(
            reason instanceof Error
              ? `Could not clear Pure AI projects: ${reason.message}`
              : "Could not clear Pure AI projects.",
          );
        } finally {
          setDestructiveBusy(false);
          setClearPureAiBusy(false);
        }
      },
    });
  };

  const grantPureAiAdminFollowers = async () => {
    if (!user || !workspace) return;
    if (!isPureAiWorkspace(workspace)) {
      setNotice("This action only works inside the Pure AI workspace.");
      return;
    }
    if (workspace.ownerId !== user.uid) {
      const role = String(currentWorkspaceMember?.role || "").toLowerCase();
      if (!["owner", "admin"].includes(role)) {
        setNotice("Only Pure AI owners or admins can grant portfolio followers.");
        return;
      }
    }
    const confirmed = window.confirm(
      "¿Dar acceso admin a Regina, César, Rafael y Edgar en todos los proyectos de Pure AI?\n\nQuedarán como followers del portafolio completo. El acceso actual de otros no se quita.",
    );
    if (!confirmed) return;
    setPortfolioFollowersBusy(true);
    try {
      const result = await grantPureAiPortfolioFollowers({
        db,
        user,
        workspace,
        members: workspaceMembers,
      });
      if (result.skipped) {
        setNotice(
          result.reason === "not-owner"
            ? "Solo owners o admins de Pure AI pueden otorgar followers del portafolio."
            : "Could not grant Pure AI portfolio followers.",
        );
        return;
      }
      await reloadWorkspaces();
      setNotice(result.message);
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Could not grant portfolio followers: ${reason.message}`
          : "Could not grant portfolio followers.",
      );
    } finally {
      setPortfolioFollowersBusy(false);
    }
  };

  const restoreCreatorAssigneesOnDemand = async () => {
    if (!user || !workspace) return;
    const role = String(currentWorkspaceMember?.role || "").toLowerCase();
    const allowed =
      workspace.ownerId === user.uid || role === "owner" || role === "admin";
    if (!allowed) {
      setNotice("Only workspace owners or admins can restore creator assignees.");
      return;
    }
    const confirmed = window.confirm(
      getLocale() === "es"
        ? "¿Restaurar al creador como assignee en ítems sin asignación?\n\nSolo afecta tareas con createdBy y sin assignee. Dry-run primero vía scripts/backfill-creator-assignees.mjs si prefieres revisar."
        : "Restore creators as assignees on unassigned items?\n\nOnly tasks with createdBy and no assignee are patched. Prefer scripts/backfill-creator-assignees.mjs dry-run first if you want a preview.",
    );
    if (!confirmed) return;
    setRestoreCreatorAssigneesBusy(true);
    try {
      const fn = httpsCallable(
        getFunctions(app, "us-central1"),
        "restoreCreatorAssignees",
      );
      const result = await fn({ workspaceId: workspace.id, dryRun: false });
      const data = (result.data || {}) as {
        matched?: number;
        updated?: number;
        scanned?: number;
      };
      setNotice(
        `Creator assignees restored: ${data.updated ?? 0} updated / ${data.matched ?? 0} matched (scanned ${data.scanned ?? 0}).`,
      );
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Could not restore creator assignees: ${reason.message}`
          : "Could not restore creator assignees.",
      );
    } finally {
      setRestoreCreatorAssigneesBusy(false);
    }
  };

  const syncPureAiPricingFromSheet = async () => {
    if (!user || !workspace) return;
    if (!isPureAiWorkspace(workspace)) {
      setNotice("This action only works inside the Pure AI workspace.");
      return;
    }
    if (workspace.ownerId !== user.uid) {
      setNotice("Only the Pure AI workspace owner can sync pricing.");
      return;
    }
    const sheetCount = pricingPortfolioProjectCount();
    const confirmed = window.confirm(
      `Sync Pure AI projects from Pricing Data Portafolio IA 2026?\n\n` +
        `• Match existing projects at ≥80% title confidence\n` +
        `• Update BPO→delivery, Client→client, costs/finance periods\n` +
        `• Create projects that are only in the sheet (${sheetCount} pricing projects)\n` +
        `• Prefix unmatched Certo projects with “X”\n\n` +
        `My Work items without a project stay. Cost lines replace financePeriods on matched projects.`,
    );
    if (!confirmed) return;
    setPricingSyncBusy(true);
    try {
      const result = await syncPureAiPricingPortfolio({
        db,
        user,
        workspace,
        members: workspaceMembers,
      });
      if (result.skipped) {
        setNotice(
          result.reason === "not-owner"
            ? "Only the Pure AI workspace owner can sync pricing."
            : "Could not sync pricing portfolio.",
        );
        return;
      }
      goCenterView("portfolio");
      setNotice(
        `Pricing sync: updated ${result.updatedProjects}, created ${result.createdProjects}, marked X on ${result.markedUnmatched}.`,
      );
    } catch (reason) {
      setNotice(
        reason instanceof Error
          ? `Could not sync pricing portfolio: ${reason.message}`
          : "Could not sync pricing portfolio.",
      );
    } finally {
      setPricingSyncBusy(false);
    }
  };

  const restoreProject = async (project: any) => {
    const purgeDate = project.purgeAfter?.toDate
      ? project.purgeAfter.toDate()
      : project.purgeAfter
        ? new Date(project.purgeAfter)
        : null;
    if (purgeDate && purgeDate.getTime() < Date.now()) {
      setNotice(
        "The 30-day restoration period has expired. You can still Delete forever to remove this duplicate.",
      );
      return;
    }
    await updateProject(project.id, {
      status: project.previousStatus || "active",
      deletedAt: null,
      purgeAfter: null,
      archivedAt: null,
      restoredAt: serverTimestamp(),
    });
    setNotice(`${entityTitle(project)} restored. You can add items again.`);
    openProjectRecord(project);
  };

  const permanentlyDeleteProject = async (project: any) => {
    const memberId = accessMemberId(workspace?.id || "", user?.uid || "");
    if (!canDeleteProject(project, user, workspace, memberId)) {
      setNotice("Only the Project Manager or workspace owner can delete this project forever.");
      return;
    }
    if (!user || !workspace) return;
    if (String(project.status || "").toLowerCase() !== "deleted") {
      setNotice("Move the project to Deleted first, or use Delete forever from a deleted row.");
      return;
    }
    const linkedTasks = openTasks.filter((task) => task.projectId === project.id);
    const docCount = knowledgeItems.filter((item) => item.projectId === project.id).length;
    setDestructiveDialog({
      verb: "Delete forever",
      entityName: entityTitle(project),
      impact: [
        "This cannot be undone",
        `${linkedTasks.length} linked item${linkedTasks.length === 1 ? "" : "s"} will also be removed`,
        `${docCount} document${docCount === 1 ? "" : "s"} stay in knowledge unless removed separately`,
        "Use this for empty duplicates you do not want to restore",
      ],
      onConfirm: async () => {
        if (!user || !workspace) return;
        setDestructiveBusy(true);
        try {
          await deleteProjectItemsAndRecord(project.id);
          if (projectConsoleId === project.id) {
            setProjectConsoleId(null);
            setPanel(null);
            goCenterView("portfolio");
          }
          if (activeProject?.id === project.id) navigate("/");
          setNotice(`${entityTitle(project)} deleted forever.`);
          setDestructiveDialog(null);
        } finally {
          setDestructiveBusy(false);
        }
      },
    });
  };

  // Read the complete project scope, not the route's partial/open-item pool.
  // Keep the parent until all child batches succeed so failures can be retried.
  const deleteProjectItemsAndRecord = async (projectId: string) => {
    if (!workspace || !user) throw new Error("Workspace session required.");
    const snapshot = await getDocs(query(collection(db, "tasks"),
      where("workspaceId", "==", workspace.id), where("projectId", "==", projectId)));
    for (let index = 0; index < snapshot.docs.length; index += 400) {
      const batch = writeBatch(db);
      snapshot.docs.slice(index, index + 400).forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, "projects", projectId));
  };

  const permanentlyDeleteProjects = async (projectsToRemove: any[]) => {
    const memberId = accessMemberId(workspace?.id || "", user?.uid || "");
    const deleted = [...new Map(projectsToRemove.map((project) => [project.id, project])).values()];
    if (!deleted.length) {
      setNotice(tr("Select projects to delete.", "Selecciona proyectos para eliminar."));
      return;
    }
    const blocked = deleted.find(
      (project) => !canDeleteProject(project, user, workspace, memberId),
    );
    if (blocked) {
      setNotice("Only the Project Manager or workspace owner can delete projects forever.");
      return;
    }
    if (!user || !workspace) return;
    const linkedTaskCount = openTasks.filter((task) =>
      deleted.some((project) => project.id === task.projectId),
    ).length;
    setDestructiveDialog({
      verb: tr("Delete forever", "Eliminar definitivamente"),
      entityName: `${deleted.length} ${tr("projects", "proyectos")}`,
      impact: [
        tr("This cannot be undone", "Esta acción no se puede deshacer"),
        tr("ALL project items will be removed, including completed items and every hierarchy level.", "Se eliminarán TODOS los ítems del proyecto, incluidos los terminados y todos los niveles de jerarquía."),
        tr(`${linkedTaskCount} open items currently loaded; the full item list is fetched on confirmation.`, `${linkedTaskCount} ítems abiertos cargados; se consultará la lista completa al confirmar.`),
        tr("Documents stay in knowledge unless removed separately", "Los documentos se conservan en conocimiento hasta eliminarlos por separado"),
      ],
      onConfirm: async () => {
        if (!user || !workspace) return;
        setDestructiveBusy(true);
        try {
          for (const project of deleted) {
            await deleteProjectItemsAndRecord(project.id);
          }
          if (deleted.some((project) => project.id === projectConsoleId)) {
            setProjectConsoleId(null);
            setPanel(null);
            goCenterView("portfolio");
          }
          if (deleted.some((project) => project.id === activeProject?.id)) navigate("/");
          setNotice(
            `${deleted.length} project${deleted.length === 1 ? "" : "s"} deleted forever.`,
          );
          setDestructiveDialog(null);
        } finally {
          setDestructiveBusy(false);
        }
      },
    });
  };

  const leaveTableSurface = (tableId: string) => {
    if (lens.kind === "tables" && lens.tableId === tableId) {
      navigate("/");
    }
  };

  const tableActionError = (error: unknown) => {
    const message =
      error instanceof Error && error.message
        ? error.message
        : t("tables.actionFailed");
    console.error("Table lifecycle action failed", error);
    flashNotice(message, "error");
  };

  const archiveWorkspaceTable = async (table: TableDoc) => {
    try {
      await archiveTable(table.id, tableLifecycleStatus(table));
      setWorkspaceTables((current) =>
        current.map((row) =>
          row.id === table.id
            ? {
                ...row,
                status: "archived",
                previousStatus: tableLifecycleStatus(table),
                archivedAt: new Date().toISOString(),
                deletedAt: null,
                purgeAfter: null,
              }
            : row,
        ),
      );
      leaveTableSurface(table.id);
      flashNotice(
        t("tables.archive.notice").replace("{name}", table.name || t("tables.untitled")),
      );
    } catch (error) {
      tableActionError(error);
    }
  };

  const deleteWorkspaceTable = (table: TableDoc) => {
    const recordCount = workspaceRecords.filter((row) => row.tableId === table.id).length;
    const itemCount = Number(table.itemCount || 0);
    setDestructiveDialog({
      verb: t("tables.page.delete"),
      entityName: table.name || t("tables.untitled"),
      impact: [
        t("tables.delete.impact.records")
          .replace("{n}", String(recordCount))
          .replace("{s}", recordCount === 1 ? "" : "s"),
        t("tables.delete.impact.items")
          .replace("{n}", String(itemCount))
          .replace("{s}", itemCount === 1 ? "" : "s"),
        t("tables.delete.impact.purge"),
      ],
      onConfirm: async () => {
        setDestructiveBusy(true);
        try {
          const { purgeAfter } = await softDeleteTable(
            table.id,
            tableLifecycleStatus(table),
          );
          setWorkspaceTables((current) =>
            current.map((row) =>
              row.id === table.id
                ? {
                    ...row,
                    status: "deleted",
                    previousStatus: tableLifecycleStatus(table),
                    deletedAt: new Date().toISOString(),
                    purgeAfter: purgeAfter.toISOString(),
                    archivedAt: null,
                  }
                : row,
            ),
          );
          leaveTableSurface(table.id);
          flashNotice(
            t("tables.delete.notice")
              .replace("{name}", table.name || t("tables.untitled"))
              .replace("{date}", purgeAfter.toLocaleDateString()),
          );
          setDestructiveDialog(null);
        } catch (error) {
          tableActionError(error);
        } finally {
          setDestructiveBusy(false);
        }
      },
    });
  };

  const restoreWorkspaceTable = async (table: TableDoc) => {
    const purgeDate = table.purgeAfter ? new Date(table.purgeAfter) : null;
    if (purgeDate && !Number.isNaN(purgeDate.getTime()) && purgeDate.getTime() < Date.now()) {
      flashNotice(
        "The 30-day restoration period has expired. You can still Delete forever to remove this table.",
        "warning",
      );
      return;
    }
    try {
      await restoreTable(table.id, table.previousStatus || "active");
      setWorkspaceTables((current) =>
        current.map((row) =>
          row.id === table.id
            ? {
                ...row,
                status: "active",
                deletedAt: null,
                purgeAfter: null,
                archivedAt: null,
                restoredAt: new Date().toISOString(),
              }
            : row,
        ),
      );
      flashNotice(
        t("tables.restore.notice").replace("{name}", table.name || t("tables.untitled")),
      );
      navigate(`/tables/${encodeURIComponent(table.id)}`);
    } catch (error) {
      tableActionError(error);
    }
  };

  const permanentlyDeleteWorkspaceTable = (table: TableDoc) => {
    if (tableLifecycleStatus(table) !== "deleted") {
      flashNotice(
        "Move the table to Deleted first, or use Delete forever from a deleted row.",
        "warning",
      );
      return;
    }
    const recordCount = workspaceRecords.filter((row) => row.tableId === table.id).length;
    setDestructiveDialog({
      verb: t("tables.page.deleteForever"),
      entityName: table.name || t("tables.untitled"),
      impact: [
        t("tables.deleteForever.impact"),
        t("tables.deleteForever.records")
          .replace("{n}", String(recordCount))
          .replace("{s}", recordCount === 1 ? "" : "s"),
        t("tables.deleteForever.items"),
      ],
      onConfirm: async () => {
        setDestructiveBusy(true);
        try {
          await permanentlyDeleteTable(table.id, table.workspaceId);
          setWorkspaceTables((current) => current.filter((row) => row.id !== table.id));
          setWorkspaceRecords((current) =>
            current.filter((row) => row.tableId !== table.id),
          );
          leaveTableSurface(table.id);
          flashNotice(
            t("tables.deleteForever.notice").replace(
              "{name}",
              table.name || t("tables.untitled"),
            ),
          );
          setDestructiveDialog(null);
        } catch (error) {
          tableActionError(error);
        } finally {
          setDestructiveBusy(false);
        }
      },
    });
  };

  const saveDigestRequest = async (
    kind: "email_reminder" | "daily_digest" | "weekly_summary",
  ) => {
    if (!user || !workspace) return;
    const labels = {
      email_reminder: "email reminder",
      daily_digest: "daily digest",
      weekly_summary: "weekly summary",
    };
    await addDoc(collection(db, "daily_briefs"), {
      userId: user.uid,
      workspaceId: workspace.id,
      type: kind,
      title: labels[kind],
      requestedChannel: "email",
      email: user.email || "",
      status: "draft",
      deliveryStatus: "needs_email_service",
      scope: kind === "weekly_summary" ? "week" : "day",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNotice(
      `${labels[kind]} request saved. Email delivery still needs an email service; Certo Work can draft it now.`,
    );
    setComposer(
      `Draft my ${labels[kind]} from the current workspace. Do not claim it was sent.`,
    );
  };

  const addProjectTask = async (
    projectId: string,
    title: string,
    status: WorkLane,
    patch: Record<string, unknown> = {},
  ) => {
    if (!user || !workspace) return;
    const project = projects.find((entry) => entry.id === projectId);
    if (String(project?.status || "").toLowerCase() === "deleted") {
      setNotice(
        `${entityTitle(project)} is in Deleted. Restore it before adding items.`,
      );
      return;
    }
    const requestedKey = String(patch.key || "").trim().toUpperCase();
    const key = isModernWorkItemKey(requestedKey)
      ? requestedKey
      : uniqueWorkItemKey(tasks.map((item) => item.key || item.workItemKey));
    const canonicalType = String(
      patch.workItemType || patch.type || patch.itemType || "task",
    ).toLowerCase();
    const actor = {
      userId: user.uid,
      memberId: accessMemberId(workspace.id, user.uid),
      email: user.email,
    };
    const assigned = withCreatorAssignee(patch, actor, workspaceMembers);
    const taskRef = doc(collection(db, "tasks"));
    const assignedPeople = collaboratorAccessFromMembers(workspaceMembers, [
      ...(Array.isArray(assigned.assigneeIds) ? assigned.assigneeIds.map(String) : []),
      ...(Array.isArray(assigned.collaboratorMemberIds) ? assigned.collaboratorMemberIds.map(String) : []),
    ]);
    const batch = writeBatch(db);
    batch.set(taskRef, prepareTaskCreatePayload({
      ...assigned,
      userId: user.uid,
      workspaceId: workspace.id,
      projectId,
      ...buildTaskAccessPatch({
        task: assigned,
        workspaceId: workspace.id,
        userId: user.uid,
        email: user.email,
        members: workspaceMembers,
      }),
      title,
      normalizedTitle: title.trim().toLowerCase().replace(/\s+/g, " "),
      key,
      type: canonicalType,
      workItemType: canonicalType,
      itemType: canonicalType,
      source: String(patch.source || "manual"),
      priority: patch.priority ?? null,
      status,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    if (project && assignedPeople.memberIds.length) {
      batch.update(doc(db, "projects", projectId), {
        teamMemberIds: arrayUnion(...assignedPeople.memberIds),
        ...(assignedPeople.userIds.length ? { visibleToUserIds: arrayUnion(...assignedPeople.userIds) } : {}),
        ...(assignedPeople.emails.length ? { visibleToEmails: arrayUnion(...assignedPeople.emails) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const created = taskRef;
    const createdDiff = assignmentDiff({}, assigned);
    if (createdDiff.added.length) {
      const notifications = buildAssignmentNotificationDocs({
        taskId: created.id,
        taskTitle: title,
        workspaceId: workspace.id,
        assignedByUserId: user.uid,
        assignedByName: user.displayName || user.email || "",
        members: workspaceMembers,
        addedMemberIds: createdDiff.added,
      });
      await Promise.allSettled(
        notifications.map((payload) =>
          addDoc(collection(db, "user_notifications"), {
            ...payload,
            createdAt: serverTimestamp(),
          }),
        ),
      );
      if (notifications.length) {
        const token = await user.getIdToken().catch(() => null);
        void postAssignmentNotify({
          workspaceId: workspace.id,
          itemId: created.id,
          itemTitle: title,
          message: `Assigned by ${user.displayName || user.email || "someone"}`,
          recipientEmails: notifications.map((n) => n.email).filter(Boolean),
          actorName: user.displayName || user.email || "",
          token,
        });
      }
    }
    return created.id;
  };

  const createFromQuickCapture = async (
    payload: QuickCaptureCreatePayload,
    options?: { createAnother?: boolean },
  ) => {
    if (!user || !workspace) return;
    const basePatch = {
      source: payload.source,
      priority: payload.priority,
      dueDate: payload.dueDate,
      estimateHours: payload.estimateHours,
      tagIds: payload.tagIds,
      tags: payload.tagIds,
      description: payload.description,
      acceptanceCriteria: payload.acceptanceCriteria || undefined,
      ...payload.assignmentPatch,
      ...parentLinkPatch(payload.parent),
    };

    if (payload.bulkNodes?.length) {
      const walk = async (
        nodes: NonNullable<QuickCaptureCreatePayload["bulkNodes"]>,
        parent: any | null,
      ) => {
        for (const node of nodes) {
          const kind = parent ? "subtask" : node.kind === "subtask" ? "subtask" : "pbi";
          const id = await addProjectTask(payload.projectId || "", node.title, "backlog", {
            ...basePatch,
            workItemType: kind,
            type: kind,
            itemType: kind,
            description: parent ? "" : payload.description,
            ...parentLinkPatch(parent),
          });
          const created = { id, title: node.title, workItemType: kind, projectId: payload.projectId };
          if (node.children?.length) await walk(node.children as any, created);
        }
      };
      await walk(payload.bulkNodes, payload.parent);
      setNotice(
        options?.createAnother
          ? "Items created."
          : `Created ${payload.bulkNodes.length} item tree(s) from capture.`,
      );
      return;
    }

    const id = await addProjectTask(
      payload.projectId || "",
      payload.title,
      "backlog",
      {
        ...basePatch,
        workItemType: payload.workItemType,
        type: payload.workItemType,
        itemType: payload.workItemType,
      },
    );
    if (id) {
      setSelectedWorkItemId(id);
      setNotice("Item created.");
    }
  };

  const submitFeedbackReport = async (input: {
    kind: FeedbackKind;
    title: string;
    description: string;
    projectId: string;
    severity: FeedbackSeverity | "";
  }) => {
    if (!user || !workspace) throw new Error("Sign in to submit a request.");
    try {
      await createRequestTicket({
        title: input.title,
        description: input.description,
        projectId: input.projectId || "",
        feedbackKind: input.kind,
        severity: input.kind === "bug" ? input.severity || "medium" : "",
      });
      setNotice("Request submitted. Track it in Requests.");
      navigate("/requests");
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not submit feedback.",
      );
      throw reason;
    }
  };

  const updateFeedbackStatus = async (
    report: FeedbackReport,
    status: FeedbackStatus,
    adminNote?: string,
  ) => {
    if (!workspace) return;
    try {
      await updateDoc(doc(db, "feedback_reports", report.id), {
        status,
        updatedAt: serverTimestamp(),
        ...(status === "triaged" ? { triagedAt: serverTimestamp() } : {}),
        ...(adminNote ? { adminNote } : {}),
      });
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not update this report.",
      );
    }
  };

  const convertFeedbackToPbi = async (report: FeedbackReport, projectId: string) => {
    try {
      const taskId = await addProjectTask(
        projectId,
        report.title || "Untitled feedback",
        "backlog",
        {
          ...feedbackToTaskPatch(report),
          projectId: projectId || null,
        },
      );
      if (!taskId) {
        setNotice("Could not convert this report into a work item.");
        return;
      }
      await updateDoc(doc(db, "feedback_reports", report.id), {
        status: "converted",
        projectId: projectId || "",
        convertedToType: "tasks",
        convertedToId: taskId,
        convertedBy: user?.uid || "",
        convertedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice("Converted to a backlog PBI.");
      if (projectId) navigate(`/work/projects/${projectId}/tasks`);
      else navigate("/my-work");
      setSelectedWorkItemId(taskId);
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not convert this report.",
      );
    }
  };

  const updateProjectTask = async (
    taskId: string,
    patch: Record<string, unknown>,
    options?: { history?: boolean },
  ) => {
    const current = (getTasksSnapshot().find((item) => item.id === taskId) ||
      tasks.find((item) => item.id === taskId) ||
      {}) as Record<string, unknown>;
    if (isMovingToDone(current, patch)) {
      const pool = getTasksSnapshot();
      if (blockDoneWithOpenChildren(current, pool.length ? pool : tasks)) return;
    }
    const touchesAssignment = patchTouchesAssignment(patch);
    const touchesCollaborators = patchTouchesCollaborators(patch);
    const touchesSharing = patchTouchesSharing(patch);
    const movesProject =
      Object.prototype.hasOwnProperty.call(patch, "projectId") &&
      String(patch.projectId || "") !== String(current.projectId || "");
    let nextPatch = { ...patch };
    if (
      Array.isArray(nextPatch.tagIds) || Array.isArray(nextPatch.tags) || Array.isArray(nextPatch.labels)
    ) {
      const cleaned = canonicalTagIds(
        {
          tagIds: nextPatch.tagIds || current.tagIds,
          tags: nextPatch.tags || current.tags,
          labels: nextPatch.labels || current.labels,
        },
        categories,
      );
      nextPatch = { ...nextPatch, tagIds: cleaned, tags: cleaned, labels: cleaned };
    }
    if (touchesAssignment) {
      nextPatch = normalizeAssignmentPatch(current, nextPatch, workspaceMembers);
    }
    if (touchesCollaborators || Object.prototype.hasOwnProperty.call(nextPatch, "collaboratorMemberIds")) {
      nextPatch = normalizeCollaboratorsPatch(nextPatch, workspaceMembers);
    }
    // Keep the assignee out of the collaborators list.
    if (Array.isArray(nextPatch.collaboratorMemberIds) && Array.isArray(nextPatch.assigneeIds)) {
      const assigneeId = String(nextPatch.assigneeIds[0] || "");
      nextPatch.collaboratorMemberIds = nextPatch.collaboratorMemberIds
        .map(String)
        .filter((id) => id && id !== assigneeId);
    } else if (
      Array.isArray(nextPatch.collaboratorMemberIds) &&
      Array.isArray(current.assigneeIds)
    ) {
      const assigneeId = String(current.assigneeIds[0] || "");
      nextPatch.collaboratorMemberIds = nextPatch.collaboratorMemberIds
        .map(String)
        .filter((id) => id && id !== assigneeId);
    }
    const next = { ...current, ...nextPatch };
    const write: Record<string, unknown> = {
      ...nextPatch,
      updatedAt: serverTimestamp(),
    };
    if (touchesAssignment || touchesCollaborators || touchesSharing || movesProject) {
      Object.assign(
        write,
        buildTaskAccessPatch({
          task: next,
          workspaceId: workspace?.id || String(next.workspaceId || ""),
          userId: user?.uid || String(next.userId || ""),
          email: user?.email || "",
          members: workspaceMembers,
        }),
      );
    }

    const { updatedAt: _ignored, ...localPatch } = write;
    setTasks((prev) =>
      prev.map((item) =>
        item.id === taskId ? { ...item, ...localPatch } : item,
      ),
    );

    try {
      const linkedProjectId = String(next.projectId || "");
      const assignedPeople = touchesAssignment || touchesCollaborators || movesProject
        ? collaboratorAccessFromMembers(workspaceMembers, [
            ...(Array.isArray(next.assigneeIds) ? next.assigneeIds.map(String) : []),
            ...(Array.isArray(next.collaboratorMemberIds) ? next.collaboratorMemberIds.map(String) : []),
          ])
        : null;
      // Joining an item joins its project team. Keep both writes atomic so an
      // assignee never receives an item but cannot open its project context.
      if (linkedProjectId && assignedPeople && assignedPeople.memberIds.length) {
        const batch = writeBatch(db);
        batch.update(doc(db, "tasks", taskId), prepareItemWrite(write as any));
        batch.update(doc(db, "projects", linkedProjectId), {
          teamMemberIds: arrayUnion(...assignedPeople.memberIds),
          ...(assignedPeople.userIds.length ? { visibleToUserIds: arrayUnion(...assignedPeople.userIds) } : {}),
          ...(assignedPeople.emails.length ? { visibleToEmails: arrayUnion(...assignedPeople.emails) } : {}),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await updateDoc(doc(db, "tasks", taskId), prepareItemWrite(write as any));
      }
    } catch (reason) {
      reportDataSyncError(reason);
      setTasks((prev) =>
        prev.map((item) => (item.id === taskId ? { ...item, ...current } : item)),
      );
      flashNotice(
        reason instanceof Error
          ? `Could not update item: ${reason.message}`
          : "Could not update item.",
        "error",
      );
      throw reason;
    }

    // Deletes record their own undo in the item list (restoreItemPatch). Recording here too would make Ctrl+Z undo the delete twice.
    if (options?.history !== false && String(patch?.status || "") !== "deleted") {
      recordItemEdit(taskId, current, patch, write);
    }
    if (options?.history === false || !user || !workspace) return;
    const taskTitle = String(next.title || next.name || "Untitled");
    if (touchesAssignment) {
      const diff = assignmentDiff(current, write);
      if (diff.added.length) {
        const notifications = buildAssignmentNotificationDocs({
          taskId,
          taskTitle,
          workspaceId: workspace.id,
          assignedByUserId: user.uid,
          assignedByName: user.displayName || user.email || "",
          members: workspaceMembers,
          addedMemberIds: diff.added.slice(0, 1),
          type: "task_assigned",
        });
        await Promise.allSettled(
          notifications.map((payload) =>
            addDoc(collection(db, "user_notifications"), {
              ...payload,
              createdAt: serverTimestamp(),
            }),
          ),
        );
        if (notifications.length) {
          setNotice(`Assigned “${taskTitle}” — they’ll see it in My Work.`);
          const token = await user.getIdToken().catch(() => null);
          void postAssignmentNotify({
            workspaceId: workspace.id,
            itemId: taskId,
            itemTitle: taskTitle,
            message: `Assigned by ${user.displayName || user.email || "someone"}`,
            recipientEmails: notifications.map((n) => n.email).filter(Boolean),
            actorName: user.displayName || user.email || "",
            token,
          });
        }
      }
    }
    if (touchesCollaborators) {
      const diff = collaboratorDiff(current, write);
      if (diff.added.length) {
        const notifications = buildAssignmentNotificationDocs({
          taskId,
          taskTitle,
          workspaceId: workspace.id,
          assignedByUserId: user.uid,
          assignedByName: user.displayName || user.email || "",
          members: workspaceMembers,
          addedMemberIds: diff.added,
          type: "task_collaborator",
        });
        await Promise.allSettled(
          notifications.map((payload) =>
            addDoc(collection(db, "user_notifications"), {
              ...payload,
              createdAt: serverTimestamp(),
            }),
          ),
        );
        if (notifications.length) {
          setNotice(
            notifications.length === 1
              ? `Added a collaborator on “${taskTitle}”.`
              : `Added ${notifications.length} collaborators on “${taskTitle}”.`,
          );
          const token = await user.getIdToken().catch(() => null);
          void postAssignmentNotify({
            workspaceId: workspace.id,
            itemId: taskId,
            itemTitle: taskTitle,
            message: `Added as collaborator by ${user.displayName || user.email || "someone"}`,
            recipientEmails: notifications.map((n) => n.email).filter(Boolean),
            actorName: user.displayName || user.email || "",
            token,
          });
        }
      }
    }
    if (touchesSharing) {
      const diff = sharedMemberDiff(current, write);
      if (diff.added.length) {
        const notifications = buildAssignmentNotificationDocs({
          taskId,
          taskTitle,
          workspaceId: workspace.id,
          assignedByUserId: user.uid,
          assignedByName: user.displayName || user.email || "",
          members: workspaceMembers,
          addedMemberIds: diff.added,
          type: "task_shared",
        });
        await Promise.allSettled(
          notifications.map((payload) =>
            addDoc(collection(db, "user_notifications"), {
              ...payload,
              createdAt: serverTimestamp(),
            }),
          ),
        );
        if (notifications.length) {
          setNotice(`Shared “${taskTitle}” — they can open it from their notification.`);
          const token = await user.getIdToken().catch(() => null);
          void postAssignmentNotify({
            workspaceId: workspace.id,
            itemId: taskId,
            itemTitle: taskTitle,
            message: `Shared by ${user.displayName || user.email || "someone"}`,
            recipientEmails: notifications.map((n) => n.email).filter(Boolean),
            actorName: user.displayName || user.email || "",
            token,
          });
        }
      }
    }
  };
  bindItemHistoryWriter(updateProjectTask);

  const captureUsername = () =>
    String(user?.email || "")
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9._+-]/g, "")
      .slice(0, 48) || "user";

  const ensureCaptureAddress = async () => {
    if (!user || !workspace) return;
    setCaptureBusy(true);
    try {
      const username = captureUsername();
      const email = buildPersonalCaptureEmail(username);
      const id = `personal_${workspace.id}_${user.uid}`;
      const existing = captureAddress;
      const secretSuffix =
        existing?.secretSuffix || Math.random().toString(36).slice(2, 10);
      const payload = {
        workspaceId: workspace.id,
        kind: "personal" as const,
        localPart: username,
        domain: "in.certo.work",
        email,
        userId: user.uid,
        teamId: null,
        teamSlug: null,
        status: "active" as const,
        secretSuffix,
        aliasEmail: buildPersonalCaptureAlias(username, secretSuffix),
        updatedAt: serverTimestamp(),
        ...(existing ? {} : { createdAt: serverTimestamp(), createdBy: user.uid }),
      };
      await setDoc(doc(db, "capture_addresses", id), payload, { merge: true });
      if (email) {
        await setDoc(
          doc(db, "capture_routes", captureRouteDocId(email)),
          {
            email,
            addressId: id,
            workspaceId: workspace.id,
            userId: user.uid,
            kind: "personal",
            status: "active",
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      if (payload.aliasEmail) {
        await setDoc(
          doc(db, "capture_routes", captureRouteDocId(payload.aliasEmail)),
          {
            email: payload.aliasEmail,
            addressId: id,
            workspaceId: workspace.id,
            userId: user.uid,
            kind: "personal",
            status: "active",
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      setNotice(`Capture inbox ready: ${email}`);
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not create capture inbox.",
      );
    } finally {
      setCaptureBusy(false);
    }
  };

  const rotateCaptureAlias = async () => {
    if (!user || !workspace || !captureAddress) return;
    setCaptureBusy(true);
    try {
      const username = captureUsername();
      const secretSuffix = Math.random().toString(36).slice(2, 10);
      const aliasEmail = buildPersonalCaptureAlias(username, secretSuffix);
      const previousAlias = String(captureAddress.aliasEmail || "").trim().toLowerCase();
      if (previousAlias) {
        try {
          await deleteDoc(doc(db, "capture_routes", captureRouteDocId(previousAlias)));
        } catch {
          // Old alias route may already be gone.
        }
      }
      await updateDoc(doc(db, "capture_addresses", captureAddress.id), {
        secretSuffix,
        aliasEmail,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, "capture_routes", captureRouteDocId(aliasEmail)),
        {
          email: aliasEmail,
          addressId: captureAddress.id,
          workspaceId: workspace.id,
          userId: user.uid,
          kind: "personal",
          status: "active",
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setNotice("Capture alias rotated.");
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not rotate alias.",
      );
    } finally {
      setCaptureBusy(false);
    }
  };

  const requestTickets = useMemo(
    () =>
      tasks.filter((item) => {
        const kind = String(item.workItemType || item.type || "").toLowerCase();
        return kind === "ticket" || item.ticketStatus;
      }),
    [tasks],
  );
  const openRequestCount = requestTickets.filter((item) => {
    const status = String(item.ticketStatus || "").toLowerCase();
    return status === "new" || status === "in_progress" || status === "waiting" ||
      (!status && String(item.status || "") !== "done");
  }).length;
  const invoiceAttentionCount = pendingInvoiceQueue.length + invoiceDocuments.filter((item) => isInvoiceOverdue(item)).length;

  const createRequestTicket = async (input: {
    title: string;
    description: string;
    requesterEmail?: string;
    priority?: string;
    projectId?: string;
    feedbackKind?: FeedbackKind;
    severity?: FeedbackSeverity | "";
  }) => {
    if (!user || !workspace) throw new Error("Sign in to create a request.");
    const portalToken = createRequestPortalToken();
    const id = await addProjectTask(input.projectId || "", input.title, "backlog", {
      workItemType: "ticket",
      type: "ticket",
      description: input.description || "",
      source: input.feedbackKind ? "supportops" : "manual",
      sourceType: "form",
      requestKind: input.feedbackKind === "bug" ? "incident" : input.feedbackKind === "feature" ? "feedback" : "request",
      ...(input.feedbackKind ? { feedbackKind: input.feedbackKind, severity: input.severity || "" } : {}),
      requesterEmail: input.requesterEmail || user.email || null,
      requesterName: memberPublicLabel(currentWorkspaceMember || {}) || user.displayName || null,
      ticketStatus: "new",
      customerStatus: "Received",
      priority: input.priority || (input.feedbackKind === "bug" && input.severity === "high" ? "1" : "2"),
      relatedWorkIds: [],
      projectId: input.projectId || null,
      portalToken,
      sla: buildTicketSlaPatch(),
    });
    if (!id) throw new Error("Could not create this request.");
    if (id) {
      const ticket = {
        id,
        title: input.title,
        description: input.description || "",
        key: null,
        requesterEmail: input.requesterEmail || user.email || null,
        requesterName: memberPublicLabel(currentWorkspaceMember || {}) || user.displayName || null,
        ticketStatus: "new",
        customerStatus: "Received",
      };
      await setDoc(doc(db, REQUEST_PORTAL_COLLECTION, portalToken), {
        token: portalToken,
        ticketId: id,
        workspaceId: workspace.id,
        userId: user.uid,
        requesterEmail: ticket.requesterEmail,
        revoked: false,
        snapshot: buildRequestPortalSnapshot({
          workspaceName: workspace.name || "Certo Work",
          ticket,
          messages: [],
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedRequestId(id);
      setNotice(`Request created. Portal: ${requestPortalAbsoluteUrl(portalToken)}`);
    }
  };

  const syncRequestPortal = async (
    ticketId: string,
    extraMessages: Array<Record<string, unknown>> = [],
  ) => {
    if (!workspace) return;
    const ticket = tasks.find((item) => item.id === ticketId);
    const portalToken = String(ticket?.portalToken || "").trim();
    if (!ticket || !portalToken) return;
    const messages = [
      ...workItemMessages.filter((message) => message.workItemId === ticketId),
      ...extraMessages,
    ];
    await setDoc(
      doc(db, REQUEST_PORTAL_COLLECTION, portalToken),
      {
        token: portalToken,
        ticketId,
        workspaceId: workspace.id,
        revoked: false,
        snapshot: buildRequestPortalSnapshot({
          workspaceName: workspace.name || "Certo Work",
          ticket: { ...ticket, id: ticketId },
          messages,
        }),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  };

  const sendRequestMessage = async (
    ticketId: string,
    body: string,
    visibility: "public" | "internal",
  ) => {
    if (!user || !workspace) return;
    const ticket = tasks.find((item) => item.id === ticketId);
    const authorName =
      memberPublicLabel(currentWorkspaceMember || {}) || user.displayName || null;
    await sendItemMessage({
      workspaceId: workspace.id,
      workItemId: ticketId,
      title: entityTitle(ticket) || ticketId,
      text: body,
      visibility,
      senderId: user.uid,
      senderName: authorName || user.displayName || "Team",
      participantIds: [
        user.uid,
        String(ticket?.assigneeId || ""),
        String(ticket?.reporterId || ticket?.createdBy || ""),
      ].filter(Boolean),
      channel: "app",
    });
    if (visibility === "public") {
      const sla = markTicketFirstResponseSla(ticket);
      await updateDoc(doc(db, "tasks", ticketId), prepareItemWrite({
        lastPublicUpdate: body.slice(0, 240),
        customerStatus: "In progress",
        ticketStatus: ticket?.ticketStatus === "new" ? "in_progress" : ticket?.ticketStatus || "in_progress",
        status: ticket?.ticketStatus === "new" ? "in_progress" : ticket?.status || "in_progress",
        sla,
        updatedAt: serverTimestamp(),
      }));
      await syncRequestPortal(ticketId, [
        {
          id: `local_${Date.now()}`,
          workItemId: ticketId,
          visibility: "public",
          channel: "app",
          authorRole: "team",
          body,
          authorName,
          createdAt: new Date().toISOString(),
        },
      ]);
      const toEmail = String(ticket?.requesterEmail || "").trim().toLowerCase();
      const portalToken = String(ticket?.portalToken || "").trim();
      if (toEmail && toEmail.includes("@")) {
        try {
          const token = await user.getIdToken();
          const response = await fetch("/api/requests/reply", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              userId: user.uid,
              workspaceId: workspace.id,
              workspaceName: workspace.name,
              ticketId,
              ticketTitle: ticket?.title || "",
              ticketKey: ticket?.key || "",
              toEmail,
              toName: ticket?.requesterName || "",
              body,
              portalUrl: portalToken ? requestPortalAbsoluteUrl(portalToken) : undefined,
            }),
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            setNotice(
              payload?.error ||
                "Reply saved, but Brevo could not send the email yet.",
            );
          } else {
            setNotice("Reply sent via Brevo.");
          }
        } catch {
          setNotice("Reply saved in Certo. Email send failed.");
        }
      }
    }
  };

  const createRelatedWorkFromTicket = async (
    ticketId: string,
    kind: "epic" | "feature" | "pbi" | "bug" | "task" | "issue",
    parentId?: string,
  ) => {
    const ticket = tasks.find((item) => item.id === ticketId);
    if (!ticket) return;
    if (kind === "feature" || kind === "task") {
      const parent = tasks.find((item) => item.id === parentId);
      const expected = kind === "feature" ? "epic" : "pbi";
      if (!parent || String(parent.workItemType || parent.type || "").toLowerCase() !== expected ||
        String(parent.projectId || "") !== String(ticket.projectId || "")) {
        setNotice(`Select a ${expected.toUpperCase()} in this project first.`);
        return;
      }
    }
    const relatedId = await addProjectTask(
      String(ticket.projectId || ""),
      `${String(kind).toUpperCase()}: ${ticket.title || "Untitled"}`,
      "backlog",
      {
        workItemType: kind,
        type: kind,
        description: ticket.description || "",
        source: "ticket",
        sourceTicketId: ticketId,
        parentId: parentId || null,
        priority: ticket.priority || "2",
        projectId: ticket.projectId || null,
      },
    );
    if (!relatedId) return;
    const related = Array.isArray(ticket.relatedWorkIds) ? [...ticket.relatedWorkIds] : [];
    related.push(relatedId);
    await updateDoc(doc(db, "tasks", ticketId), prepareItemWrite({
      relatedWorkIds: related,
      ticketStatus: "in_progress",
      customerStatus: "In progress",
      updatedAt: serverTimestamp(),
    }));
    setNotice(`Created related ${kind.toUpperCase()}.`);
  };

  const ensureRequestPortal = async (ticket: any) => {
    if (!user || !workspace || !ticket?.id) return;
    if (ticket.portalToken) {
      void navigator.clipboard?.writeText(requestPortalAbsoluteUrl(String(ticket.portalToken)));
      setNotice("Requester portal link copied.");
      return;
    }
    const portalToken = createRequestPortalToken();
    const messages = workItemMessages.filter((message) => message.workItemId === ticket.id);
    await setDoc(doc(db, REQUEST_PORTAL_COLLECTION, portalToken), {
      token: portalToken,
      ticketId: ticket.id,
      workspaceId: workspace.id,
      userId: user.uid,
      requesterEmail: ticket.requesterEmail || null,
      revoked: false,
      snapshot: buildRequestPortalSnapshot({
        workspaceName: workspace.name || "Certo Work",
        ticket: { ...ticket, id: ticket.id },
        messages,
      }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, "tasks", ticket.id), prepareItemWrite({
      portalToken,
      updatedAt: serverTimestamp(),
    }));
    void navigator.clipboard?.writeText(requestPortalAbsoluteUrl(portalToken));
    setNotice("Requester portal created and copied.");
  };

  const ensureTeamCaptureAddress = async (teamSlug: string) => {
    if (!user || !workspace) return;
    const slug = String(teamSlug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._+-]/g, "")
      .slice(0, 48);
    if (!slug) {
      setNotice("Enter a team slug like support or platform.");
      return;
    }
    setCaptureBusy(true);
    try {
      const email = buildTeamCaptureEmail(slug);
      const id = `team_${workspace.id}_${slug}`;
      await setDoc(
        doc(db, "capture_addresses", id),
        {
          workspaceId: workspace.id,
          kind: "team",
          localPart: slug,
          domain: "requests.certo.work",
          email,
          userId: user.uid,
          teamSlug: slug,
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: user.uid,
        },
        { merge: true },
      );
      await setDoc(
        doc(db, "capture_routes", captureRouteDocId(email)),
        {
          email,
          addressId: id,
          workspaceId: workspace.id,
          userId: user.uid,
          kind: "team",
          teamSlug: slug,
          status: "active",
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setNotice(`Team Requests inbox ready: ${email}`);
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Could not create team inbox.",
      );
    } finally {
      setCaptureBusy(false);
    }
  };

  const ingestCapturedEmail = async (subject: string, body: string) => {
    if (!user || !workspace) return;
    let understood = deterministicCaptureUnderstand({ subject, body });
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/capture/understand", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: user.uid,
          workspaceId: workspace.id,
          subject,
          body,
          fromEmail: user.email || "",
          fromName: user.displayName || "",
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload?.understood) {
        understood = payload.understood;
      }
    } catch {
      // Fall back to deterministic local understand.
    }
    const description = formatCaptureDescription({
      ...understood.description,
      sourceLabel: `Email capture · ${user.email || "you"}`,
    });
    const kind = understood.workItemSuggestion === "pbi" ? "pbi" : "task";
    const id = await addProjectTask("", understood.title, "backlog", {
      workItemType: kind,
      type: kind,
      description,
      source: "capture",
      sourceType: "email",
      captureIntent: understood.intent,
      captureReviewStatus:
        understood.workItemSuggestion === "none" ? "needs_review" : "accepted",
      captureChannelId: captureAddress?.id || null,
      ai: { classification: understood.intent },
      projectId: null,
    });
    if (id) {
      setNotice("Captured into My Work.");
      navigate("/my-work/captured");
      setSelectedWorkItemId(id);
    }
  };

  // Fallback: when a requester replies via portal and task is still waiting, clear waiting.
  useEffect(() => {
    if (!user || !workspace) return;
    for (const message of workItemMessages) {
      if (String(message.channel || "") !== "portal") continue;
      if (String(message.authorRole || "") !== "requester") continue;
      const messageId = String(message.id || "");
      if (!messageId || portalRequesterSyncRef.current.has(messageId)) continue;
      portalRequesterSyncRef.current.add(messageId);
      const ticket = tasks.find((item) => item.id === message.workItemId);
      if (!ticket) continue;
      const waiting =
        String(ticket.ticketStatus || "") === "waiting" || Boolean(ticket.waitingReason);
      if (!waiting) continue;
      void updateDoc(doc(db, "tasks", ticket.id), prepareItemWrite({
        ticketStatus: "in_progress",
        waitingReason: null,
        customerStatus: "Waiting on our side",
        lastPublicUpdate: String(message.body || "").slice(0, 240),
        status: "in_progress",
        updatedAt: serverTimestamp(),
      })).catch(() => {
        portalRequesterSyncRef.current.delete(messageId);
      });
    }
  }, [workItemMessages, tasks, user, workspace]);

  const createSprint = async (patch: Record<string, unknown>) => {
    if (!user || !workspace) return;
    await addDoc(collection(db, "sprints"), {
      ...patch,
      userId: user.uid,
      workspaceId: workspace.id,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNotice("Sprint saved.");
  };

  const updateSprint = async (sprintId: string, patch: Record<string, unknown>) => {
    await updateDoc(doc(db, "sprints", sprintId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  };

  const addProjectDocument = async (projectId: string, payload: Record<string, unknown>) => {
    if (!user || !workspace) {
      throw new Error("Sign in to add a document.");
    }
    let url = String(payload.url || "");
    let storagePath = "";
    const file = payload.file as File | undefined;
    let saveStage: ProjectDocumentSaveStage = "metadata";
    try {
      if (file) {
        if (!isAllowedProjectResourceSize(file.size)) {
          throw new Error(projectResourceSizeLimitMessage());
        }
        saveStage = "upload";
        const createUpload = httpsCallable<
          { workspaceId: string; projectId: string; size: number; contentType: string },
          { url: string; fields: Record<string, string>; storagePath: string }
        >(getFunctions(app, "us-central1"), "createProjectFileUpload");
        const upload = await createUpload({
          workspaceId: workspace.id,
          projectId,
          size: file.size,
          contentType: file.type || "application/octet-stream",
        });
        const form = new FormData();
        for (const [key, value] of Object.entries(upload.data.fields)) form.append(key, value);
        form.append("file", file);
        const response = await fetch(upload.data.url, { method: "POST", body: form });
        if (!response.ok) throw new Error(`File upload failed (${response.status}).`);
        storagePath = upload.data.storagePath;
        url = "";
      }
      saveStage = "metadata";
      await addDoc(collection(db, "knowledge_items"), {
        userId: user.uid,
        workspaceId: workspace.id,
        projectId,
        title: payload.title || file?.name || "Untitled",
        resourceType: payload.resourceType || "note",
        url,
        ...(storagePath ? { storagePath } : {}),
        content: payload.body || "",
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice("Document saved.");
    } catch (reason) {
      const message = projectDocumentSaveError(reason, saveStage);
      setNotice(message);
      throw new Error(message);
    }
  };

  const connectProjectDrive = async () => {
    try {
      await connectGoogleDrive();
      const folders = await listDriveFolders();
      setDriveFolders(folders);
      setDriveMessage("Google Drive connected. Choose a root folder, or create a project folder under Drive root.");
      setNotice("Google Drive connected.");
    } catch (reason) {
      setDriveMessage(reason instanceof Error ? reason.message : "Google Drive could not be connected.");
      setNotice(reason instanceof Error ? reason.message : "Google Drive could not be connected.");
    }
  };

  const selectDriveRoot = async (folderId: string, folderName: string) => {
    if (!user || !workspace) return;
    setDriveRoot({ id: folderId, name: folderName });
    await addDoc(collection(db, "integration_configs"), {
      userId: user.uid,
      workspaceId: workspace.id,
      provider: "google_drive",
      rootFolderId: folderId,
      rootFolderName: folderName,
      autoCreateExternalFolder: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setDriveMessage(`Root folder saved: ${folderName}`);
  };

  const createProjectDriveFolder = async (project: any) => {
    try {
      if (!storedDriveAccessToken()) await connectGoogleDrive();
      const folder = await createDriveFolder(String(project.title || project.name || "Project"), driveRoot?.id || null);
      await updateProject(project.id, {
        externalFolderId: folder.id,
        externalFolderName: folder.name,
        externalFolderProvider: "google_drive",
        autoCreateExternalFolder: false,
      });
      setDriveMessage(`Created Drive folder ${folder.name}`);
      setNotice(`Project folder created in Google Drive.`);
    } catch (reason) {
      setDriveMessage(reason instanceof Error ? reason.message : "The Drive folder could not be created.");
      setNotice(reason instanceof Error ? reason.message : "The Drive folder could not be created.");
    }
  };

  const createQuickProject = async (input: {
    title: string;
    description: string;
    startDate: string;
    endDate: string;
  }) => {
    if (!user || !workspace) {
      throw new Error("Sign in to a workspace before creating a project.");
    }
    const title = input.title.trim();
    const description = input.description.trim();
    const startDate = input.startDate.trim();
    const endDate = input.endDate.trim();
    const rangeError = dateRangeError(startDate, endDate);
    if (rangeError) throw new Error(rangeError);
    const projectRef = await addDoc(collection(db, "projects"), {
      userId: user.uid,
      workspaceId: workspace.id,
      ...buildOwnedAccessPatch({ userId: user.uid, email: user.email }),
      title,
      normalizedTitle: title.toLowerCase().replace(/\s+/g, " "),
      description,
      outcome: "",
      objective: "",
      status: "planning",
      health: "on_track",
      methodology: "Hybrid",
      projectManager: String(user.displayName || user.email || "").trim(),
      deliveryStage: "define",
      deliveryPhase: "intake",
      projectKey: projectWorkKey({ title }),
      startDate,
      plannedStartDate: startDate,
      endDate,
      targetDate: endDate,
      dueDate: endDate,
      successCriteria: [],
      definitionOfDone: "",
      createdFromSkill: "quick_project",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setProjectConsoleId(projectRef.id);
    setPanel("project");
    navigate(`/work/projects/${projectRef.id}`);
    setNotice(`${title} created.`);
  };

  const createNamedProject = async (name: string) => {
    if (!user || !workspace) return "";
    const title = name.trim();
    if (!title) return "";
    const projectRef = await addDoc(collection(db, "projects"), {
      userId: user.uid,
      workspaceId: workspace.id,
      ...buildOwnedAccessPatch({ userId: user.uid, email: user.email }),
      title,
      normalizedTitle: title.toLowerCase().replace(/\s+/g, " "),
      description: "",
      outcome: "",
      objective: "",
      status: "planning",
      health: "on_track",
      methodology: "Hybrid",
      projectManager: String(user.displayName || user.email || "").trim(),
      deliveryStage: "define",
      deliveryPhase: "intake",
      projectKey: projectWorkKey({ title }),
      startDate: "",
      plannedStartDate: "",
      endDate: "",
      targetDate: "",
      dueDate: "",
      successCriteria: [],
      definitionOfDone: "",
      createdFromSkill: "quick_action",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNotice(`${title} created.`);
    return projectRef.id;
  };

  const createProjectFromWizard = async (draft: ProjectWizardDraft) => {
    if (!user || !workspace) return;
    const successCriteria = splitProjectWizardLines(draft.successCriteriaText);
    const targetDate = draft.noTargetDate ? "" : draft.targetDate;
    const projectRef = await addDoc(collection(db, "projects"), {
      userId: user.uid,
      workspaceId: workspace.id,
      ...buildOwnedAccessPatch({ userId: user.uid, email: user.email }),
      title: draft.title.trim(),
      normalizedTitle: draft.title.trim().toLowerCase().replace(/\s+/g, " "),
      description: draft.why.trim(),
      outcome: draft.outcome.trim(),
      objective: draft.outcome.trim(),
      status: "planning",
      health: "on_track",
      methodology: draft.methodology,
      projectManager: draft.owner.trim(),
      deliveryStage: "define",
      deliveryPhase: "intake",
      projectKey: projectWorkKey({ title: draft.title.trim() }),
      targetDate,
      dueDate: targetDate,
      successCriteria,
      definitionOfDone: draft.definitionOfDone.trim(),
      createdFromSkill: "project_wizard",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let followUpFailed = false;
    try {
      if (draft.firstMilestone.trim()) {
        await addProjectMilestone(projectRef.id, draft.firstMilestone.trim());
      }
      await addProjectTask(
        projectRef.id,
        defaultProjectWizardFirstAction(draft).slice(0, 500),
        "backlog",
        {
          source: "project_wizard",
          priority: "1",
          dueDate: targetDate || null,
          workItemType: "task",
          itemType: "task",
          type: "task",
          acceptanceCriteria: successCriteria.join("\n"),
          definitionOfDone: draft.definitionOfDone.trim(),
        },
      );

      const conversationRef = await addDoc(
        collection(db, "boldi_conversations"),
        {
          userId: user.uid,
          workspaceId: workspace.id,
          title: draft.title.trim(),
          status: "active",
          sourceContext: "project",
          contextEntityId: projectRef.id,
          conversationType: "project",
          linkedProjectIds: [projectRef.id],
          linkedTaskIds: [],
          isChiefOfStaff: false,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      );
      setConversationId(conversationRef.id);
      setMessages([]);
    } catch (reason) {
      followUpFailed = true;
      console.error("Project was created; a follow-up write was denied.", reason);
    }
    setProjectConsoleId(projectRef.id);
    setPanel("project");
    goCenterView("conversation");
    navigate(`/work/projects/${projectRef.id}`);
    setNotice(
      followUpFailed
        ? `${draft.title.trim()} created.`
        : `${draft.title.trim()} created with Project Wizard. Its console is open.`,
    );
  };

  const updateProjectFromWizard = async (
    projectId: string,
    draft: ProjectWizardDraft,
  ) => {
    if (!user || !workspace) return;
    const successCriteria = splitProjectWizardLines(draft.successCriteriaText);
    const targetDate = draft.noTargetDate ? "" : draft.targetDate;
    await updateProject(projectId, {
      title: draft.title.trim(),
      normalizedTitle: draft.title.trim().toLowerCase().replace(/\s+/g, " "),
      description: draft.why.trim(),
      outcome: draft.outcome.trim(),
      objective: draft.outcome.trim(),
      methodology: draft.methodology,
      projectManager: draft.owner.trim(),
      targetDate,
      dueDate: targetDate,
      successCriteria,
      definitionOfDone: draft.definitionOfDone.trim(),
      updatedFromSkill: "project_wizard",
    });
    if (draft.firstMilestone.trim())
      await addProjectMilestone(projectId, draft.firstMilestone.trim());
    if (draft.firstAction.trim()) {
      await addProjectTask(
        projectId,
        draft.firstAction.trim().slice(0, 500),
        "backlog",
        {
          source: "project_wizard",
          priority: "1",
          dueDate: targetDate || null,
          workItemType: "task",
          itemType: "task",
          type: "task",
          acceptanceCriteria: successCriteria.join("\n"),
          definitionOfDone: draft.definitionOfDone.trim(),
        },
      );
    }
    setProjectConsoleId(projectId);
    setPanel("project");
    goCenterView("conversation");
    navigate(`/work/projects/${projectId}`);
    setNotice(`${draft.title.trim()} updated with Project Wizard.`);
  };

  const createMagicProjectItems = async (
    projectId: string,
    items: MagicProjectItem[],
    parentId: string,
    parentKind: string | null,
  ) => {
    for (const item of items) {
      if (!item.title) continue;
      const createdId = await addProjectTask(projectId, item.title, "backlog", {
        workItemType: item.kind,
        itemType: item.kind,
        type: item.kind,
        parentId: parentId || null,
        epicId: parentKind === "epic" ? parentId : null,
        featureId: parentKind === "feature" ? parentId : null,
        dueDate: item.dueDate || null,
        source: "magic_project",
      });
      if (item.children?.length && createdId) {
        await createMagicProjectItems(projectId, item.children, createdId, item.kind);
      }
    }
  };

  const createMagicProject = async (blueprint: MagicProjectBlueprint) => {
    if (!user || !workspace) return;
    const successCriteria = blueprint.successCriteria.filter(Boolean);
    const targetDate = blueprint.noTargetDate ? "" : blueprint.targetDate;
    const projectRef = await addDoc(collection(db, "projects"), {
      userId: user.uid,
      workspaceId: workspace.id,
      ...buildOwnedAccessPatch({ userId: user.uid, email: user.email }),
      title: blueprint.title.trim(),
      normalizedTitle: blueprint.title.trim().toLowerCase().replace(/\s+/g, " "),
      description: blueprint.why.trim(),
      outcome: blueprint.outcome.trim(),
      objective: blueprint.outcome.trim(),
      status: "planning",
      health: "on_track",
      methodology: blueprint.methodology,
      projectManager: blueprint.owner.trim(),
      deliveryStage: "define",
      deliveryPhase: "intake",
      projectKey: projectWorkKey({ title: blueprint.title.trim() }),
      targetDate,
      dueDate: targetDate,
      successCriteria,
      definitionOfDone: blueprint.definitionOfDone.trim(),
      createdFromSkill: "magic_project",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const milestone of blueprint.milestones) {
      await addProjectMilestone(projectRef.id, milestone.title);
    }
    for (const phase of blueprint.phases) {
      await addProjectTask(projectRef.id, phase.title, "backlog", {
        workItemType: "epic",
        itemType: "epic",
        type: "epic",
        description: phase.description || "",
        dueDate: phase.targetDate || null,
        source: "magic_project",
      });
    }
    await createMagicProjectItems(projectRef.id, blueprint.items, "", null);
    await addProjectTask(projectRef.id, blueprint.kickoff.title, "backlog", {
      workItemType: "pbi",
      itemType: "pbi",
      type: "pbi",
      description: blueprint.kickoff.description || "Align on outcome, owners, and first next actions.",
      dueDate: blueprint.kickoff.date || targetDate || null,
      source: "magic_project",
      gtdActionType: "next_action",
    });
    const meetings = blueprint.meetings.length
      ? blueprint.meetings
      : [{
          title: `${blueprint.kickoff.title} meeting`,
          date: blueprint.kickoff.date || targetDate,
          description: blueprint.kickoff.description || "",
        }];
    for (const meeting of meetings) {
      await addProjectTask(projectRef.id, meeting.title, "backlog", {
        workItemType: "task",
        itemType: "meeting",
        type: "meeting",
        description: meeting.description || "",
        dueDate: meeting.date || null,
        source: "magic_project",
      });
    }

    const notebookRef = await addDoc(collection(db, "notebook_entries"), {
      userId: user.uid,
      workspaceId: workspace.id,
      kind: "notebook",
      title: blueprint.title.trim(),
      projectId: projectRef.id,
      status: "active",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const sectionRef = await addDoc(collection(db, "notebook_entries"), {
      userId: user.uid,
      workspaceId: workspace.id,
      kind: "section",
      title: "Definition",
      notebookId: notebookRef.id,
      projectId: projectRef.id,
      status: "active",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, "notebook_entries"), {
      userId: user.uid,
      workspaceId: workspace.id,
      kind: "note",
      title: blueprint.noteTitle,
      content: blueprint.noteContent || blueprint.sourceText,
      notebookId: notebookRef.id,
      sectionId: sectionRef.id,
      projectId: projectRef.id,
      tags: ["project-definition", "magic-project"],
      status: "active",
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const conversationRef = await addDoc(collection(db, "boldi_conversations"), {
      userId: user.uid,
      workspaceId: workspace.id,
      title: blueprint.title.trim(),
      status: "active",
      sourceContext: "project",
      contextEntityId: projectRef.id,
      conversationType: "project",
      linkedProjectIds: [projectRef.id],
      linkedTaskIds: [],
      isChiefOfStaff: false,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setConversationId(conversationRef.id);
    setMessages([]);
    setProjectConsoleId(projectRef.id);
    setPanel("project");
    goCenterView("conversation");
    navigate(`/work/projects/${projectRef.id}`);
    setNotice(`${blueprint.title.trim()} created with Magic Project. Definition note, kickoff, and meetings are in place.`);
  };

  const resetWorkspaceData = async () => {
    if (
      !user ||
      !workspace ||
      cleanConfirmText.trim().toUpperCase() !== "CLEAR" ||
      cleaning
    )
      return;
    if (!canManageMembers) {
      setNotice("Only a workspace owner or admin can start clean.");
      return;
    }
    setCleaning(true);
    setNotice("");
    const collectionsToClear = [
      "projects",
      "tasks",
      "milestones",
      "boldr_risks",
      "knowledge_items",
      "review_candidates",
      "boldi_conversations",
      "boldi_messages",
      "boldi_action_plans",
      "categories",
      "stakeholders",
      "inbox_items",
      "ai_initiatives",
      "prompt_assets",
      "ai_artifacts",
      "support_cases",
      "delivery_reviews",
      "delivery_gates",
      "integration_configs",
      "cost_templates",
      "agent_templates",
      "strategic_goals",
      "key_results",
      "strategic_initiatives",
      "daily_metrics",
      "habits",
      "habit_logs",
      "workout_plans",
      "workout_sessions",
      "workout_exercises",
      "workout_logs",
      "resources",
      "notebook_pages",
      "notebook_entries",
      "notebook_handwriting_assets",
      "skills",
      "skill_folders",
      "mental_clarity_items",
      "mental_clarity_sessions",
      "let_go_items",
      "daily_clarity_preferences",
      "daily_briefs",
      "start_day_sessions",
      "performance_analyses",
    ];
    try {
      const assertAdmin = httpsCallable(getFunctions(app, "us-central1"), "assertWorkspaceAdmin");
      await assertAdmin({ workspaceId: workspace.id });
      for (const collectionName of collectionsToClear) {
        const snapshot = await getDocs(
          query(
            collection(db, collectionName),
            where("userId", "==", user.uid),
            where("workspaceId", "==", workspace.id),
          ),
        );
        for (let index = 0; index < snapshot.docs.length; index += 400) {
          const batch = writeBatch(db);
          snapshot.docs
            .slice(index, index + 400)
            .forEach((item) => batch.delete(item.ref));
          await batch.commit();
        }
      }
      setConversationId(null);
      setMessages([]);
      setProjects([]);
      setTasks([]);
      setMilestones([]);
      setRisks([]);
      setKnowledgeItems([]);
      setNotebookEntries([]);
      setReviewItems([]);
      setSelectedWorkItemId(null);
      setPanel(null);
      goCenterView("conversation");
      setCleanSlateOpen(false);
      setCleanConfirmText("");
      navigate("/");
      setNotice(
        "Clean Certo Work is ready. No projects, items, tags, or pending changes remain in this workspace.",
      );
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "";
      setNotice(
        /permission|unauth|owner or admin|not found/i.test(message)
          ? "Only a workspace owner or admin can start clean. The server did not confirm that role."
          : "I could not finish the clean reset. The server check must succeed before any records are removed.",
      );
    } finally {
      setCleaning(false);
    }
  };

  const addProjectMilestone = async (projectId: string, title: string) => {
    if (!user || !workspace) return;
    await addDoc(collection(db, "milestones"), {
      userId: user.uid,
      workspaceId: workspace.id,
      projectId,
      title,
      status: "not_started",
      order: milestones.filter((item) => item.projectId === projectId).length,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const addProjectRisk = async (
    projectId: string,
    title: string,
    patch: Record<string, unknown> = {},
  ) => {
    if (!user || !workspace) return;
    await addDoc(collection(db, "boldr_risks"), {
      userId: user.uid,
      workspaceId: workspace.id,
      projectId,
      title,
      type: "project_risk",
      severity: patch.severity || "medium",
      status: "open",
      ...patch,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const openingPrompts = isFocusedConversation
    ? [
        "What's blocking us?",
        "Summarize progress this week",
        "Find overdue work",
        "Prepare a status report",
        "Recommend next actions",
      ]
    : [
        "Review projects at risk",
        "Prepare my weekly portfolio report",
        "Find overdue work and follow up",
        "Which projects need attention today?",
        "Create follow-ups for the biggest blockers",
      ];

  const commandPaletteItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [
      {
        id: "nav-home",
        label: "Go to Home",
        group: "Navigate",
        onSelect: () => navigate("/home"),
      },
      {
        id: "nav-my-work",
        label: "Go to My Work",
        group: "Navigate",
        onSelect: () => navigate("/my-work"),
      },
      {
        id: "nav-requests",
        label: "Go to Requests",
        group: "Navigate",
        keywords: "ticket inbox capture support",
        onSelect: () => navigate("/requests"),
      },
      {
        id: "nav-projects",
        label: "Go to Projects",
        group: "Navigate",
        keywords: "work portfolio command center",
        onSelect: () => navigate("/projects"),
      },
      {
        id: "nav-routines",
        label: t("palette.goRoutines"),
        group: "Navigate",
        keywords: "routines automation schedule recipe brief flujo wrap",
        onSelect: () => navigate("/rutinas"),
      },
      {
        id: "nav-agents",
        label: "Go to Agents",
        group: "Navigate",
        keywords: "odysseus ai automations analítica red de agentes",
        onSelect: () => navigate("/agents"),
      },
      {
        id: "nav-approvals",
        label: "Go to Approvals",
        group: "Navigate",
        onSelect: () => navigate("/approvals"),
      },
      {
        id: "nav-invoices",
        label: "Open invoices",
        group: "Navigate",
        keywords: "finance billing ap ariba paid invoice portal",
        onSelect: () => navigate("/invoices"),
      },
      ...(canViewFinance
        ? [
            {
              id: "nav-costs",
              label: "Open costs & billing",
              group: "Navigate",
              keywords: "finance costs billing ledger sheet excel financials",
              onSelect: () => navigate("/projects?view=economics"),
            } as const,
          ]
        : []),
      {
        id: "nav-feedback",
        label: "Open bugs and ideas in Requests",
        group: "Navigate",
        keywords: "supportops support feedback bug feature pbi request",
        onSelect: () => navigate("/requests/reports"),
      },
      {
        id: "nav-workspace",
        label: "Workspace & team",
        group: "Navigate",
        onSelect: () => navigate("/workspace"),
      },
      {
        id: "nav-collab",
        label: "Open Collab",
        group: "Navigate",
        keywords: "chat messages collab inbox mentions dm",
        onSelect: () => navigate("/collab"),
      },
      ...paletteProjects.map((project) => ({
        id: `nav-collab-room-${project.id}`,
        label: `Open room · ${project.title}`,
        group: "Navigate",
        keywords: `chat collab room messages ${project.title} ${project.client} ${project.projectKey} ${projectWorkKey(project)}`,
        onSelect: () => navigate(collabProjectPath(String(project.id))),
      })),
      {
        id: "nav-settings",
        label: "Go to Settings",
        group: "Navigate",
        onSelect: () => navigate("/settings"),
      },
      {
        id: "odiseus",
        label: "Open Odysseus",
        group: "Actions",
        keywords: "ai employee hire agent",
        onSelect: () => {
          void openChiefOfStaff("/agents");
        },
      },
      {
        id: "talk-odysseus",
        label: "Talk with Odysseus",
        group: "Actions",
        keywords: "voice call speak microphone conversation",
        onSelect: startVoiceCall,
      },
      {
        id: "quick-capture",
        label: "Quick Capture",
        group: "Create",
        onSelect: () => {
          setQuickCaptureOpen(true);
        },
      },
      {
        id: "new-conversation",
        label: "New conversation",
        group: "Create",
        onSelect: () => void createConversation(),
      },
      {
        id: "add-media",
        label: "Add media to project",
        group: "Create",
        keywords: "attach upload file document gallery",
        onSelect: () => {
          if (!activeProject) {
            setNotice("Open a project first to add media.");
            return;
          }
          setMediaPickerOpen(true);
        },
      },
      {
        id: "new-project",
        label: "Create project",
        group: "Create",
        onSelect: () => openQuickProject(),
      },
      {
        id: "report-bug",
        label: "Report a bug",
        group: "Create",
        onSelect: () => navigate("/report-bug"),
      },
      {
        id: "request-feature",
        label: "Request a feature",
        group: "Create",
        onSelect: () => navigate("/feature-request"),
      },
      {
        id: "feedback-queue",
        label: "Open earlier reports in Requests",
        group: "Navigate",
        keywords: "admin triage pbi bug feature",
        onSelect: () => navigate("/requests/reports"),
      },
    ];
    for (const project of paletteProjects) {
      items.push({
        id: `project-${project.id}`,
        label: project.title,
        group: "Projects",
        keywords: [project.title, project.client, project.delivery, project.projectKey, projectWorkKey(project), project.serviceLine, project.category, project.phase]
          .filter(Boolean)
          .join(" "),
        onSelect: () => openProjectRecord({ id: project.id, title: project.title }),
      });
    }
    const projectNameById = new Map(paletteProjects.map((project) => [project.id, project.title]));
    const workItemEntries = buildWorkItemPaletteEntries({
      tasks: paletteTasks.map((task): PaletteTaskRow => ({
        id: task.id,
        title: task.title,
        key: task.key,
        projectId: task.projectId,
        projectName: projectNameById.get(task.projectId) || "",
        status: task.status,
      })),
      recentIds: recentItemIds,
    });
    const workItemPalette = workItemEntries.map((entry) => ({
      id: entry.id,
      label: entry.label,
      group: entry.group,
      mode: "items" as const,
      keywords: entry.keywords,
      hint: entry.hint || undefined,
      onSelect: () => openWorkOrRecord(entry.taskId),
    }));
    const recentPalette = workItemPalette.filter((entry) => entry.group === "Recent");
    const catalogPalette = workItemPalette.filter((entry) => entry.group === "Items");
    items.unshift(...recentPalette);
    items.push(...catalogPalette);
    for (const routine of agentRoutines.filter((row) => row.status === "active").slice(0, 24)) {
      items.push({
        id: `routine-flow-${routine.id}`,
        label: `${t("palette.viewRoutineFlow")} ${routine.title}`,
        group: t("palette.routinesGroup"),
        keywords: `${routine.title} ${routine.sentence || ""} flujo wrap ritual`,
        onSelect: () => navigate(`/rutinas/${routine.id}`),
      });
    }
    for (const table of visibleTables) {
      items.push({
        id: `table-${table.id}`,
        label: table.name,
        group: "Tables",
        mode: "docs",
        keywords: `table tabla ${table.name}`,
        icon: <LayoutGrid size={14} />,
        hint: table.icon || undefined,
        onSelect: () => navigate(`/tables/${encodeURIComponent(table.id)}`),
      });
      for (const record of workspaceRecords.filter((row) => row.tableId === table.id).slice(0, 40)) {
        const title =
          String(record.values[table.keyColumns.title] ?? "").trim() || table.name;
        items.push({
          id: `record-${record.id}`,
          label: title,
          group: "Records",
          mode: "items",
          keywords: `# ${title} ${table.name} record registro`,
          icon: <LayoutGrid size={14} />,
          hint: table.name,
          onSelect: () =>
            navigate(
              `/tables/${encodeURIComponent(table.id)}?record=${encodeURIComponent(record.id)}`,
            ),
        });
      }
    }
    return items;
  }, [
    activeProject,
    agentRoutines,
    canViewFinance,
    createConversation,
    navigate,
    openChiefOfStaff,
    openProjectRecord,
    openWorkOrRecord,
    paletteProjects,
    paletteTasks,
    recentItemIds,
    startVoiceCall,
    visibleTables,
    workspaceRecords,
  ]);

  const startWork = (projectId = "", label = "") => {
    if (user && workspace) setStartWorkScope({ workspaceId: workspace.id, userId: user.uid, projectId, label });
  };
  const activeStartWork = startWorkScope && user?.uid === startWorkScope.userId && workspace?.id === startWorkScope.workspaceId
    ? startWorkScope : null;
  const isInFocusScope = (item: FocusWorkItem) => Boolean(activeStartWork
    && item.workspaceId === activeStartWork.workspaceId && !isCertoRunItem(item)
    && (activeStartWork.projectId ? item.projectId === activeStartWork.projectId : isMyWorkItem(item, personalActor, workspaceMembers)));
  const applyFocusChange = async (itemId: string, change: FocusChange) => {
    const scopeError = tr("This item is no longer in this focus session.", "Este ítem ya no está dentro de esta sesión de enfoque.");
    const failure = tr("Could not confirm the save. Check the item before trying again.", "No se pudo confirmar el guardado. Revisa el ítem antes de reintentar.");
    if (!activeStartWork || !user || !tasks.some(item => item.id === itemId && isInFocusScope(item))) throw new Error(scopeError);
    const ref = doc(db, "tasks", itemId);
    const snap = await getDoc(ref);
    const item = { ...snap.data(), id: snap.id } as FocusWorkItem;
    if (!snap.exists() || !isInFocusScope(item) || isRemovedWorkItem(item)) throw new Error(scopeError);
    if (change.kind === "status") {
      if (!focusEligible(item) || !["in_progress", "blocked", "done"].includes(change.value)) throw new Error(scopeError);
      if (change.value === "done" && unfinishedDescendants(item, getTasksSnapshot()).length) {
        throw new Error(tr("Finish the open child items first.", "Primero termina los ítems hijos pendientes."));
      }
      await updateProjectTask(item.id, { status: change.value, ...(change.value === "done" ? { completedAt: new Date().toISOString() } : {}) });
    } else if (change.kind === "followUp") {
      const title = noteText(change.value, 160);
      if (!title || !await addProjectTask(String(item.projectId || ""), title, "backlog", followUpPatch(item))) throw new Error(failure);
    } else {
      const text = noteText(change.value, 900);
      if (!text) throw new Error(failure);
      await updateDoc(ref, prepareItemWrite({
        comments: arrayUnion({ id: crypto.randomUUID(), at: new Date().toISOString(), author: user.displayName || user.email || tr("Me", "Yo"), text }),
        updatedAt: serverTimestamp(),
      }));
    }
  };
  const requestFocusSuggestion = async (kind: "focus_plan" | "focus_progress", text: string, context: object, signal: AbortSignal) => {
    if (!activeStartWork || !user) throw new Error("No active focus session.");
    const token = await user.getIdToken();
    const response = await fetch("/api/certo/rewrite", {
      method: "POST", signal,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ userId: activeStartWork.userId, workspaceId: activeStartWork.workspaceId, fieldKind: kind, text, context }),
    });
    const body = await response.json();
    if (!response.ok || !body.suggestion) throw new Error("Focus suggestions are unavailable.");
    return body.suggestion;
  };
  const startWorkSessionKey = activeStartWork ? JSON.stringify(["certo-focus-v1", activeStartWork.userId, activeStartWork.workspaceId, getTodayKey(), activeStartWork.projectId]) : "";

  const workPane = (
    <div className={`do-shell ${sidebarCollapsed && !mobileCore ? "is-sidebar-collapsed" : ""} ${mobileCore ? "is-mobile-core" : ""} ${showPhoneOverlay ? "is-phone-shell" : ""} ${panel === "settings" || panel === "workspace" ? "is-admin-page" : ""}`}>
      {shortcutHelpOpen ? (
        <div aria-label={t("shortcuts.title")} aria-modal="true" className="do-skill-layer" role="dialog">
          <section className="do-skill-modal do-quick-project-modal">
            <header className="do-skill-head">
              <h2>{t("shortcuts.title")}</h2>
              <button aria-label={t("shortcuts.close")} onClick={() => setShortcutHelpOpen(false)} type="button">
                <X size={16} />
              </button>
            </header>
            <div className="do-skill-body">
              <ul>
                <li>Ctrl or Cmd K — command palette</li>
                <li>Ctrl or Cmd J — Odysseus</li>
                <li>N — quick capture</li>
                <li>J / K — move through a list</li>
                <li>Enter — open the highlighted item</li>
                <li>? — this list</li>
                <li>Escape — close</li>
              </ul>
            </div>
          </section>
        </div>
      ) : null}
      <CommandPalette
        items={commandPaletteItems}
        onClose={() => setCommandPaletteOpen(false)}
        onCreateItem={(query) => {
          setQuickCaptureOpen(true);
          // Seed via sessionStorage so the modal can pick it up on open
          if (query) sessionStorage.setItem("certo-quick-capture-seed", query);
        }}
        onCreateProject={() => openQuickProject()}
        open={commandPaletteOpen}
        scopeLabel={
          activeProject
            ? `${workspace?.name || "Workspace"} › ${entityTitle(activeProject)}`
            : workspace?.name || "Workspace"
        }
      />
      <OdysseusPanel
        fallbackItems={personalTodayTasks.slice(0, 8).map((task) => ({
          id: String(task.id),
          title: entityTitle(task),
          status: task.status || null,
          dueDate: task.dueDate || task.targetDate || null,
          workItemType: task.workItemType || task.itemType || "task",
          projectTitle: entityTitle(
            projects.find((project) => project.id === task.projectId) || {},
          ),
        }))}
        onClose={() => setOdysseusPanelOpen(false)}
        onOpenItem={(itemId) => openWorkOrRecord(itemId)}
        onScopeChange={setOdysseusPanelScope}
        open={odysseusPanelOpen}
        scope={odysseusPanelScope}
        scopeOptions={[
          ...(selectedWorkItem
            ? [
                {
                  kind: "item" as const,
                  entityId: String(selectedWorkItem.id),
                  label: entityTitle(selectedWorkItem),
                },
              ]
            : []),
          ...(activeProject
            ? [
                {
                  kind: "project" as const,
                  entityId: String(activeProject.id),
                  label: entityTitle(activeProject),
                },
              ]
            : []),
          { kind: "day" as const, entityId: null, label: "Mi día" },
          {
            kind: "workspace" as const,
            entityId: null,
            label: "Todo el workspace",
          },
        ]}
        token={odysseusPanelToken}
        userId={user?.uid || ""}
        workspaceContext={{
          tasks,
          projects,
          risks,
          reviewItems,
          userId: user?.uid,
          currentMemberId: personalActor.memberId,
          actor: personalActor,
          todayTaskCount: personalTodayTasks.length,
          pendingReviewCount: reviewItems.length,
          activeProject: activeProject || null,
          contextProjects: activeProject ? [activeProject] : [],
          contextTasks: selectedWorkItem ? [selectedWorkItem] : [],
        }}
        workspaceId={workspace?.id || ""}
      />
      {projectLifecycle?.scope === lifecycleScope.current && (
        <ProjectLifecycleDialog
          key={projectLifecycle.preview.version}
          busy={projectLifecycle.busy}
          destinations={getProjectsSnapshot().filter((project) =>
            project.workspaceId === workspace?.id &&
            !projectLifecycle.request.projectIds.includes(project.id) &&
            !isProjectClosed(project) &&
            canDeleteProject(project, user, workspace, accessMemberId(workspace?.id || "", user?.uid || "")),
          ).map((project) => ({ id: project.id, name: entityTitle(project) }))}
          error={projectLifecycle.error}
          names={projectLifecycle.names}
          onApply={(choice, destination) => void confirmProjectLifecycle(choice, destination)}
          onCancel={() => setProjectLifecycle(null)}
          onRefresh={() => void reviewProjectLifecycle(
            projectLifecycle.request.operation,
            projectLifecycle.request.projectIds.map((id, index) => ({ id, title: projectLifecycle.names[index] })),
          )}
          operation={projectLifecycle.request.operation}
          preview={projectLifecycle.preview}
          stale={projectLifecycle.stale}
        />
      )}
      {destructiveDialog && (
        <DestructiveDialog
          busy={destructiveBusy}
          defaultOptionId={destructiveDialog.defaultOptionId}
          description={
            destructiveDialog.description || (
              <>
                This will affect <strong>{destructiveDialog.entityName}</strong>.
              </>
            )
          }
          entityName={destructiveDialog.entityName}
          impact={destructiveDialog.impact}
          onCancel={() => {
            if (destructiveBusy) return;
            setDestructiveDialog(null);
          }}
          onConfirm={destructiveDialog.onConfirm}
          open
          options={destructiveDialog.options}
          verb={destructiveDialog.verb}
        />
      )}
      <MediaPicker
        busy={false}
        onAdd={async ({ files, selected }) => {
          if (!activeProject) {
            setMediaPickerOpen(false);
            return;
          }
          for (const file of files) {
            await addProjectDocument(activeProject.id, {
              resourceType: "file",
              title: file.name,
              file,
            });
          }
          setMediaPickerOpen(false);
          const total = files.length + selected.length;
          if (total > 0) {
            setNotice(
              total === 1 ? "Media ready" : `${total} media items ready`,
            );
          }
        }}
        onClose={() => setMediaPickerOpen(false)}
        open={mediaPickerOpen}
        projectMedia={knowledgeItems
          .filter((item) => item.projectId === activeProject?.id)
          .map(
            (item): MediaAsset => ({
              id: item.id,
              name: item.title || item.name || "Document",
              url: item.url || item.downloadUrl,
              mimeType: item.mimeType || item.contentType,
              sizeBytes: item.sizeBytes || item.size,
            }),
          )}
        title="Add media"
      />
      <QuickCaptureModal
        defaults={{
          projectId: activeProject?.id || null,
          workItemType: activeProject
            ? "pbi"
            : selectedWorkItem
              ? "subtask"
              : lens.kind === "my-work"
                ? "task"
                : "task",
          parentId: selectedWorkItem?.id || null,
        }}
        members={workspaceMembers}
        onClose={() => setQuickCaptureOpen(false)}
        onCreate={createFromQuickCapture}
        onCreateRecord={async ({ tableId, title }) => {
          if (!user || !workspace) return;
          const table = visibleTables.find((row) => row.id === tableId);
          if (!table) return;
          const recordId = await createRecord({
            tableId,
            workspaceId: workspace.id,
            values: { [table.keyColumns.title]: title },
            actorId: user.uid,
          });
          setNotice(
            getLocale() === "es" ? "Registro creado." : "Record created.",
          );
          navigate(
            `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
          );
        }}
        open={quickCaptureOpen}
        projects={projects}
        tables={visibleTables.map((table) => ({
          id: table.id,
          name: table.name,
          icon: table.icon,
        }))}
        tags={categories}
        tasks={tasks}
      />
      <NoteQuickCapture
        linkLabel={
          selectedWorkItem
            ? entityTitle(selectedWorkItem)
            : activeProject
              ? entityTitle(activeProject)
              : null
        }
        locale={getLocale() === "es" ? "es" : "en"}
        onClose={() => setNoteQuickCaptureOpen(false)}
        onSave={async ({ title, body, link }) => {
          if (!user || !workspace) return;
          const personal = await ensurePersonalNotebook(user.uid, workspace.id);
          const noteId = await createNotebookNote({
            userId: user.uid,
            workspaceId: workspace.id,
            notebookId: personal.notebookId,
            sectionId: personal.inboxId,
            title: title || undefined,
            contentMarkdown: body,
            noteType: "note",
            projectId: activeProject?.id || null,
          });
          if (link && selectedWorkItem) {
            await linkNote({
              workspaceId: workspace.id,
              userId: user.uid,
              noteId,
              target: { type: "task", id: String(selectedWorkItem.id) },
            });
          } else if (link && activeProject) {
            await linkNote({
              workspaceId: workspace.id,
              userId: user.uid,
              noteId,
              target: { type: "project", id: String(activeProject.id) },
            });
          }
          setNotice(getLocale() === "es" ? "Nota guardada en Inbox" : "Note saved to Inbox");
        }}
        open={noteQuickCaptureOpen}
      />
      <button
        aria-label={tr("Close navigation", "Cerrar navegación")}
        className={`do-scrim ${sidebarOpen || panel ? "is-open" : ""}`}
        onClick={() => {
          setSidebarOpen(false);
          setPanel(null);
        }}
        type="button"
      />

      <aside
        aria-hidden={mobileCore && !sidebarOpen ? true : undefined}
        className={`do-sidebar ${sidebarOpen ? "is-open" : ""}`}
        data-testid="primary-sidebar"
        id="workspace-sidebar"
      >
        <div className="do-panel-col">
        <div className="do-brand-row">
          <button
            className="do-brand"
            onClick={() => {
              setWorkspaceOpen((open) => !open);
            }}
            type="button"
            aria-label={tr("Workspace switcher", "Cambiar de espacio")}
            title={tr("Workspace switcher", "Cambiar de espacio")}
          >
            <span className="do-logo">
              <CertoMark size={18} />
            </span>
            <span className="do-brand-copy">
              <strong>{workspace?.name || "Certo Work"}</strong>
              <small>Certo Work</small>
            </span>
            <ChevronDown className="do-brand-chevron" size={13} />
          </button>
          <button
            aria-label={sidebarCollapsed ? tr("Expand navigation", "Ampliar navegación") : tr("Collapse navigation", "Contraer navegación")}
            className="do-sidebar-collapse"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            title={sidebarCollapsed ? tr("Expand navigation", "Ampliar navegación") : tr("Collapse navigation", "Contraer navegación")}
            type="button"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button
            aria-label={tr("Close navigation", "Cerrar navegación")}
            className="do-mobile-close"
            onClick={() => setSidebarOpen(false)}
            type="button"
          >
            <X size={16} />
          </button>
        </div>

        <button
          className="do-sidebar-search"
          data-testid="sidebar-search"
          onClick={() => {
            setCommandPaletteOpen(true);
            setSidebarOpen(false);
          }}
          type="button"
        >
          <Search size={14} />
          <span>{t("headerSearch")}</span>
          <kbd>⌘K</kbd>
        </button>

        <div className="do-sidebar-scroll">
          <WorkspaceNavigation
            active={activeDestination}
            badges={{
              approvals: reviewItems.length > 0 ? (
                <em className={`do-nav-badge ${reviewItems.some((item) => Date.now() - timestamp(item.createdAt) > 48 * 3600 * 1000) ? "is-critical" : ""}`}>
                  {reviewItems.length}
                </em>
              ) : undefined,
              requests: openRequestCount > 0 ? <em className="do-nav-badge">{openRequestCount}</em> : undefined,
            }}
            onNavigate={() => setSidebarOpen(false)}
          />
          <div className="do-sidebar-context">
          <div className="do-sidebar-section">
            <div className="do-project-list">
              {sidebarProjects.favorites.length > 0 && (
                <button
                  aria-expanded={sidebarSections.favorites}
                  className="do-project-group-label is-toggle"
                  onClick={() => toggleSidebarSection("favorites")}
                  type="button"
                >
                  <ChevronDown
                    className={sidebarSections.favorites ? "" : "is-collapsed"}
                    size={11}
                  />
                  <Star size={10} /> {tr("Favorites", "Favoritos")}
                </button>
              )}
              {sidebarSections.favorites &&
                sidebarProjects.favorites.map((project) => {
                  const projectTasks = tasksByProject.get(String(project.id)) || [];
                  const health = projectHealth(
                    project,
                    projectTasks,
                    risks.filter((risk) => risk.projectId === project.id),
                  );
                  const openCount = projectWorkCounts(projectTasks).openItems;
                  return (
                <div
                  className={`do-project-row ${activeProject?.id === project.id ? "is-active" : ""} ${
                    health === "blocked" ? "is-blocked" : ""
                  }`}
                  key={project.id}
                >
                  <button
                    className="do-project-context"
                    data-testid={`open-project-${project.id}`}
                    onClick={() => openProjectRecord(project)}
                    title={entityTitle(project)}
                    type="button"
                  >
                    <StatusLight
                      status={healthToStatus(health)}
                      label={false}
                      size="sm"
                    />
                    <span className="do-project-title">{entityTitle(project)}</span>
                    {openCount > 0 && <small>{openCount}</small>}
                  </button>
                  <ProjectRowMenu
                    name={entityTitle(project)}
                    onArchive={() => void archiveProject(project)}
                    onDelete={() => void deleteProject(project)}
                  />
                </div>
                  );
                })}
              {sidebarProjects.recent.length > 0 && (
                <button
                  aria-expanded={sidebarSections.recent}
                  className="do-project-group-label is-toggle"
                  onClick={() => toggleSidebarSection("recent")}
                  type="button"
                >
                  <ChevronDown
                    className={sidebarSections.recent ? "" : "is-collapsed"}
                    size={11}
                  />
                  {tr("Recent", "Recientes")}
                </button>
              )}
              {sidebarSections.recent &&
                sidebarProjects.recent.map((project) => {
                  const projectTasks = tasksByProject.get(String(project.id)) || [];
                  const health = projectHealth(
                    project,
                    projectTasks,
                    risks.filter((risk) => risk.projectId === project.id),
                  );
                  const openCount = projectWorkCounts(projectTasks).openItems;
                  return (
                <div
                  className={`do-project-row ${activeProject?.id === project.id ? "is-active" : ""} ${
                    health === "blocked" ? "is-blocked" : ""
                  }`}
                  key={project.id}
                >
                  <button
                    className="do-project-context"
                    data-testid={`open-project-${project.id}`}
                    onClick={() => openProjectRecord(project)}
                    title={entityTitle(project)}
                    type="button"
                  >
                    <StatusLight
                      status={healthToStatus(health)}
                      label={false}
                      size="sm"
                    />
                    <span className="do-project-title">{entityTitle(project)}</span>
                    {openCount > 0 && <small>{openCount}</small>}
                  </button>
                  <ProjectRowMenu
                    name={entityTitle(project)}
                    onArchive={() => void archiveProject(project)}
                    onDelete={() => void deleteProject(project)}
                  />
                </div>
                  );
                })}
              {sidebarProjects.favorites.length === 0 && sidebarProjects.recent.length === 0 && (
                <button
                  className="do-empty-link"
                  onClick={() => openQuickProject()}
                  type="button"
                >
                  {tr("Create your first project", "Crea tu primer proyecto")}
                </button>
              )}
            </div>
          </div>

          {tablesEnabled ? (
          <div className="do-sidebar-section" data-testid="sidebar-tables">
            <div className="do-section-head">
              <button
                aria-expanded={sidebarSections.tables}
                className="do-section-toggle"
                onClick={() => toggleSidebarSection("tables")}
                type="button"
              >
                <ChevronDown
                  className={sidebarSections.tables ? "" : "is-collapsed"}
                  size={13}
                />
                <span>{t("tables.sidebar")}</span>
              </button>
              <button
                aria-label={t("tables.new")}
                onClick={() => openCreateTableWizard()}
                type="button"
              >
                + {t("tables.newShort")}
              </button>
            </div>
            {sidebarSections.tables && (
              <div className="do-project-list">
                {visibleTables.length === 0 ? (
                  <button
                    className="do-empty-link"
                    onClick={() => openSystemTemplateGallery()}
                    type="button"
                  >
                    {t("tables.empty.tables")}
                  </button>
                ) : (
                  visibleTables.map((table) => (
                    <div
                      className={`do-project-row ${
                        lens.kind === "tables" && lens.tableId === table.id ? "is-active" : ""
                      }`}
                      key={table.id}
                    >
                      <button
                        className="do-project-context"
                        data-testid={`open-table-${table.id}`}
                        onClick={() => {
                          navigate(`/tables/${encodeURIComponent(table.id)}`);
                          setSidebarOpen(false);
                        }}
                        title={table.name}
                        type="button"
                      >
                        <span
                          aria-hidden
                          className="cw-tables-sidebar-swatch"
                          style={{ background: table.color || "var(--accent)" }}
                        />
                        <span className="do-project-title">{table.name}</span>
                        {table.recordCount > 0 ? <small>{table.recordCount}</small> : null}
                      </button>
                    </div>
                  ))
                )}
                <button
                  className="do-empty-link"
                  data-testid="tables-from-template"
                  onClick={() => openSystemTemplateGallery()}
                  type="button"
                >
                  {t("tables.fromTemplate")}
                </button>
              </div>
            )}
          </div>
          ) : null}

          <div className="do-sidebar-section do-management">
            <div className="do-section-head">
              <button
                aria-controls="workspace-tools-links"
                aria-expanded={sidebarSections.management}
                className="do-section-toggle"
                data-testid="nav-management-toggle"
                onClick={() => toggleSidebarSection("management")}
                type="button"
              >
                <ChevronDown className={sidebarSections.management ? "" : "is-collapsed"} size={13} />
                <span>{tr("Workspace tools", "Herramientas del espacio")}</span>
              </button>
            </div>
            {sidebarSections.management && (
              <nav aria-label={tr("Workspace tools", "Herramientas del espacio")} className="do-section-body" id="workspace-tools-links">
                <WorkspaceNavLink active={activeDestination} id="relationships" onClick={() => setSidebarOpen(false)} />
                {canViewFinance && <WorkspaceNavLink active={activeDestination} id="costs" onClick={() => setSidebarOpen(false)} />}
                <WorkspaceNavLink
                  active={activeDestination}
                  badge={invoiceAttentionCount > 0 ? <em className="do-nav-badge">{invoiceAttentionCount}</em> : undefined}
                  id="invoices"
                  label={billingEnabled ? tr("Billing", "Facturación") : undefined}
                  onClick={() => setSidebarOpen(false)}
                  to={billingEnabled ? "/billing" : undefined}
                />
              </nav>
            )}
          </div>

          <div className="do-sidebar-section do-conversations">
            <div className="do-section-head">
              <button
                aria-expanded={sidebarSections.conversations}
                className="do-section-toggle"
                onClick={() => toggleSidebarSection("conversations")}
                type="button"
              >
                <ChevronDown
                  className={sidebarSections.conversations ? "" : "is-collapsed"}
                  size={13}
                />
                <span>{tr("Conversations", "Conversaciones")}</span>
              </button>
              {sidebarSections.conversations && <span className="do-section-actions">
                <button
                  aria-label={tr("Search conversations", "Buscar conversaciones")}
                  onClick={() => setSearchOpen((open) => !open)}
                  type="button"
                >
                  <Search size={13} />
                </button>
                <button
                  aria-label={tr("New conversation", "Nueva conversación")}
                  className="do-new-conversation-inline"
                  data-testid="new-conversation"
                  disabled={creatingConversation}
                  onClick={createConversation}
                  title={tr("New conversation", "Nueva conversación")}
                  type="button"
                >
                  {creatingConversation ? (
                    <Loader2 className="spin" size={13} />
                  ) : (
                    <Plus size={13} />
                  )}
                </button>
              </span>}
            </div>
            {sidebarSections.conversations && (
            <>
            {searchOpen && (
              <input
                aria-label={tr("Search conversations", "Buscar conversaciones")}
                autoFocus
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("headerSearch")}
                value={search}
              />
            )}
            {filteredConversations
              .slice(0, chatsExpanded || search.trim() ? 50 : 5)
              .map((conversation) => (
                <div
                  className={`do-conversation-row ${conversation.id === conversationId ? "is-active" : ""}`}
                  key={conversation.id}
                >
                  <button
                    className="do-conversation-main"
                    onClick={() => {
                      setConversationId(conversation.id);
                      const projectIds = conversationProjectIds(conversation);
                      const taskIds = conversationTaskIds(conversation);
                      navigate(
                        projectIds.length === 1 && taskIds.length === 0
                          ? `/work/projects/${projectIds[0]}`
                          : "/home",
                      );
                      setSidebarOpen(false);
                    }}
                    type="button"
                  >
                    {conversationProjectIds(conversation).length > 0 ? (
                      <Folder size={13} />
                    ) : conversationTaskIds(conversation).length > 0 ? (
                      <ListTodo size={13} />
                    ) : conversation.isChiefOfStaff ? (
                      <Sparkles size={13} />
                    ) : (
                      <MessageSquare size={13} />
                    )}
                    <span className="do-conversation-title">
                      {conversation.title || "New conversation"}
                    </span>
                  </button>
                  <div className="do-conversation-meta">
                    <small>
                      {conversationScopeLabel(conversation, projects, tasks)} ·{" "}
                      {timeAgo(
                        conversation.updatedAt || conversation.createdAt,
                      )}
                    </small>
                    <span className="do-conversation-actions">
                      <button
                        aria-label={`Archive ${conversation.title || "conversation"}`}
                        className="do-conversation-action"
                        onClick={() => void archiveConversation(conversation)}
                        type="button"
                      >
                        <Archive size={11} />
                      </button>
                      {!conversation.isChiefOfStaff && (
                        <button
                          aria-label={`Delete ${conversation.title || "conversation"}`}
                          className="do-conversation-action is-danger"
                          onClick={() => void deleteConversation(conversation)}
                          type="button"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            {!search.trim() && filteredConversations.length > 5 && (
              <button
                className="do-expand-chats"
                onClick={() => setChatsExpanded((expanded) => !expanded)}
                type="button"
              >
                <ChevronDown
                  className={chatsExpanded ? "is-up" : ""}
                  size={13}
                />
                <span>
                  {chatsExpanded
                    ? "Show less"
                    : `Show ${filteredConversations.length - 5} more`}
                </span>
              </button>
            )}
            </>
            )}
          </div>
          </div>
        </div>

        <nav className="do-nav-admin" aria-label={tr("Workspace administration", "Administración del espacio")}>
          <WorkspaceNavLink
            active={activeDestination}
            badge={accessRequests.length > 0 ? <em className="do-menu-badge">{accessRequests.length}</em> : undefined}
            id="settings"
            onClick={() => setSidebarOpen(false)}
          />
          <button
            className="do-nav-item do-mobile-advanced"
            data-testid="nav-help"
            onClick={() => {
              setComposer("Help me understand Certo Work navigation: ");
              navigate("/home");
              setSidebarOpen(false);
            }}
            type="button"
          >
            <HelpCircle size="sm" />
            <span>{t("navHelp")}</span>
          </button>
        </nav>

        <div className="do-account">
          <button
            aria-expanded={workspaceOpen}
            aria-haspopup="menu"
            aria-label={tr("Workspace and account", "Espacio y cuenta")}
            onClick={() => setWorkspaceOpen((open) => !open)}
            type="button"
          >
            <span className="do-avatar">
              {memberAvatar(currentWorkspaceMember || {})}
            </span>
            <span>
              <strong>{memberLabel(currentWorkspaceMember || { status: "active" })}</strong>
              <small>{workspace?.name || "Certo Work"}</small>
            </span>
            <MoreHorizontal size={15} />
          </button>
          {workspaceOpen && (
            <div className="do-account-menu" data-testid="workspace-switcher-menu" role="menu">
              <span className="do-account-menu-label">{tr("Workspaces", "Espacios de trabajo")}</span>
              {workspaces.map((item) => (
                <button
                  className={item.id === workspace?.id ? "is-current" : ""}
                  data-testid={`switch-workspace-${item.id}`}
                  key={item.id}
                  onClick={() => {
                    setWorkspaceOpen(false);
                    if (item.id !== workspace?.id) setWorkspace(item);
                  }}
                  type="button"
                >
                  {item.name}
                </button>
              ))}
              <div className="do-account-menu-preference">
                <span>{tr("Text size", "Tamaño del texto")}</span>
                <TextSizeControl compact />
              </div>
              <button
                onClick={() => {
                  setPanel("settings");
                  setWorkspaceOpen(false);
                  navigate("/settings");
                }}
                type="button"
              >
                <Settings size={14} /> {tr("Admin & settings", "Administración y ajustes")}
                {accessRequests.length > 0 && (
                  <em className="do-menu-badge">{accessRequests.length}</em>
                )}
              </button>
              <button onClick={logOut} type="button">
                {tr("Sign out", "Cerrar sesión")}
              </button>
            </div>
          )}
        </div>
        </div>
      </aside>

      <main className="do-main">
        <header className="do-header">
          <button
            aria-controls="workspace-sidebar"
            aria-expanded={sidebarOpen}
            aria-label={t("openNav")}
            className="do-icon-button do-menu-button"
            onClick={() => setSidebarOpen(true)}
            title={t("openNav")}
            type="button"
          >
            <Menu size={18} />
          </button>
          <div className="do-breadcrumb do-breadcrumb-path">
            <AppBreadcrumbs
              segments={[
                {
                  label: workspace?.name || tr("Workspace", "Espacio de trabajo"),
                  onClick: () => navigate("/home"),
                },
                ...(centerView === "portfolio"
                  ? [{ label: t("navProjects") }]
                  : []),
                ...(lens.kind === "my-work"
                  ? [
                      {
                        label: t("navMyWork"),
                        onClick: () => navigate("/my-work"),
                      },
                      ...(lens.section === "inbox"
                        ? [{ label: tr("Inbox", "Bandeja") }]
                        : lens.section === "quick"
                          ? [{ label: tr("Quick list", "Lista rápida") }]
                        : lens.section === "focus"
                          ? [{ label: tr("Focus", "Enfoque") }]
                        : lens.section === "waiting"
                          ? [{ label: tr("Waiting", "En espera") }]
                          : lens.section === "today"
                            ? [{ label: t("myWorkToday") }]
                            : lens.section === "this_week"
                              ? [{ label: t("myWorkThisWeek") }]
                              : lens.section === "week"
                                ? [{ label: tr("Events", "Eventos") }]
                                : lens.section === "captured"
                                  ? [{ label: tr("Captured", "Capturas") }]
                                  : lens.section === "reviews"
                                    ? [{ label: tr("Reviews", "Revisiones") }]
                                    : [{ label: tr("My items", "Mis ítems") }]),
                    ]
                  : []),
                ...(lens.kind === "requests"
                  ? [
                      {
                        label: tr("Requests", "Solicitudes"),
                        onClick: () => navigate("/requests"),
                      },
                      ...(lens.section === "mine"
                        ? [{ label: tr("Mine", "Mías") }]
                        : lens.section === "waiting"
                          ? [{ label: tr("Waiting", "En espera") }]
                          : lens.section === "resolved"
                            ? [{ label: tr("Resolved", "Resueltas") }]
                            : lens.section === "new"
                              ? [{ label: tr("New request", "Nueva solicitud") }]
                              : lens.section === "reports"
                                ? [{ label: tr("Bugs and ideas", "Errores e ideas") }]
                                : [{ label: tr("Inbox", "Bandeja") }]),
                    ]
                  : []),
                ...(lens.kind === "notes"
                  ? [{ label: t("navNotes") }]
                  : []),
                ...(lens.kind === "routines"
                  ? [{ label: t("navRutinas") }]
                  : []),
                ...(lens.kind === "agents"
                  ? [
                      {
                        label: t("navAgents"),
                        onClick: () => navigate("/agents"),
                      },
                      ...(lens.section === "activity"
                          ? [{ label: tr("Activity", "Actividad") }]
                          : []),
                    ]
                  : []),
                ...(lens.kind === "invoices" ? [{ label: billingEnabled ? tr("Billing", "Facturación") : t("navInvoices") }] : []),
                ...(lens.kind === "relationships"
                  ? [{ label: tr("Relationships", "Relaciones") }]
                  : []),
                ...(lens.kind === "timesheets" || lens.kind === "workload" ? [
                  { label: tr("Team Work", "Trabajo en equipo"), onClick: () => navigate("/team-work") },
                  { label: lens.kind === "workload" || lens.section === "planning" ? tr("Team planning", "Planificación del equipo") : lens.section === "reporting" ? tr("Team reporting", "Reportes del equipo") : tr("My time", "Mi tiempo") },
                ] : []),
                ...(lens.kind === "tables" || lens.kind === "tables-dashboard" ? [{ label: activeTable?.name || tr("Tables", "Tablas") }] : []),
                ...(lens.kind === "feedback"
                  ? [
                      {
                        label: tr("Requests", "Solicitudes"),
                        onClick: () => navigate("/requests/reports"),
                      },
                      ...(lens.section === "queue" ? [{ label: tr("Queue", "Cola") }] : []),
                    ]
                  : []),
                ...(activeProject
                  ? [
                      {
                        label: t("navProjects"),
                        onClick: () => {
                          setSelectedWorkItemId(null);
                          navigate("/projects");
                        },
                      },
                      {
                        label: entityTitle(activeProject),
                        onClick: () => {
                          setSelectedWorkItemId(null);
                          openProjectRecord(activeProject);
                        },
                      },
                    ]
                  : lens.kind === "home"
                    ? [{ label: t("navHome") }]
                    : lens.kind === "approvals"
                      ? [{ label: t("navApprovals") }]
                      : lens.kind === "settings"
                        ? [{ label: t("navSettings") }]
                        : centerView === "conversation"
                          ? [{ label: currentContextLabel || "Odysseus" }]
                          : []),
                ...(selectedWorkItem
                  ? [{ label: entityTitle(selectedWorkItem) }]
                  : []),
              ]}
            />
          </div>
          <div className="do-header-center">
            <button
              aria-label={tr("Search workspace", "Buscar en el espacio")}
              className="do-top-search"
              onClick={() => setCommandPaletteOpen(true)}
              title={tr("Search workspace (⌘K)", "Buscar en el espacio (⌘K)")}
              type="button"
            >
              <Search size={15} />
              <span>{t("headerSearch")}</span>
              <kbd>⌘K</kbd>
            </button>
          </div>
          <div className="do-header-actions">
            <AssignmentNotificationsBell
              onOpenTask={(taskId) => {
                setSelectedWorkItemId(taskId);
                navigate("/my-work");
              }}
              userId={user?.uid}
            />
            <button
              aria-label="Odysseus"
              className={`do-ody-btn ${odysseusPanelOpen ? "is-active" : ""}`}
              data-testid="header-odysseus"
              onClick={() => void toggleOdysseusPanel()}
              title="Odysseus (⌘J)"
              type="button"
            >
              <Sparkles size={14} />
              <span className="do-ody-label">Odysseus</span>
            </button>
            {mobileCore && (
              <>
                <button
                  aria-label={t("productCollab")}
                  className="do-icon-button"
                  data-testid="header-collab"
                  onClick={() =>
                    navigate(
                      lens.kind === "project"
                        ? collabProjectPath(lens.projectId)
                        : "/collab",
                    )
                  }
                  title={t("productCollab")}
                  type="button"
                >
                  <MessageSquare size={15} />
                </button>
                <button
                  aria-label={t("navSettings")}
                  className={`do-icon-button ${lens.kind === "settings" ? "is-active" : ""}`}
                  data-testid="header-settings"
                  onClick={() => navigate("/settings")}
                  title={t("navSettings")}
                  type="button"
                >
                  <Settings size={15} />
                </button>
              </>
            )}
            <div className="do-create-menu" ref={createMenuRef}>
              <button
                aria-expanded={createMenuOpen}
                aria-haspopup="menu"
                aria-label={t("headerCreate")}
                className="cw-btn cw-btn-secondary cw-btn-sm"
                onClick={() => setCreateMenuOpen((open) => !open)}
                title={t("headerCreate")}
                type="button"
              >
                <Plus size={15} />
                <span>{t("headerCreate")}</span>
              </button>
              {createMenuOpen && createPortal(
                <>
                  <button
                    aria-label={tr("Close create menu", "Cerrar menú de creación")}
                    className="do-create-menu-backdrop"
                    onClick={() => setCreateMenuOpen(false)}
                    type="button"
                  />
                  <div
                    className="do-create-menu-list"
                    role="menu"
                    style={{ top: createMenuPos.top, right: createMenuPos.right }}
                  >
                    <button onClick={() => { setCreateMenuOpen(false); setQuickCaptureOpen(true); }} type="button">
                      {tr("Work item", "Ítem de trabajo")}
                    </button>
                    <button onClick={() => { setCreateMenuOpen(false); setNoteQuickCaptureOpen(true); }} type="button">
                      {tr("Note", "Nota")}
                    </button>
                    <button onClick={() => { setCreateMenuOpen(false); openQuickProject(); }} type="button">
                      {t("createProject")}
                    </button>
                    <button className="do-mobile-advanced" onClick={() => { setCreateMenuOpen(false); uiStore.openMagicProject(); }} type="button">
                      {t("createMagicProject")}
                    </button>
                    <button onClick={() => { setCreateMenuOpen(false); navigate("/requests/new"); }} type="button">
                      {tr("Request", "Solicitud")}
                    </button>
                    <button className="do-mobile-advanced" onClick={() => { setCreateMenuOpen(false); navigate("/report-bug"); }} type="button">
                      {t("createBug")}
                    </button>
                    <button className="do-mobile-advanced" onClick={() => { setCreateMenuOpen(false); navigate("/feature-request"); }} type="button">
                      {t("createFeature")}
                    </button>
                  </div>
                </>,
                document.body,
              )}
            </div>
          </div>
        </header>

        {dataSyncIssue && (
          <div className="do-data-sync-banner" data-testid="data-sync-warning" role="alert">
            <span>
              {dataSyncIssue === "quota"
                ? "Certo Work has reached its data usage limit. This error does not delete records; the last loaded view may be incomplete until Firebase is available again."
                : "Certo Work cannot refresh data right now. This error does not delete records; the last loaded view may be incomplete."}
            </span>
            <button
              onClick={() => {
                setDataSyncIssue(null);
                setDataRetryVersion((version) => version + 1);
              }}
              type="button"
            >
              Retry sync
            </button>
          </div>
        )}

        <UndoToast />
        <CloseGuardDialog onOpenItem={(id) => openWorkOrRecord(id)} />
        {selectedWorkItem && showsWorkspaceItemDialog(lens, {
          home: centerView === "conversation" && !isFocusedConversation && isItemModalV2Enabled(),
          focusAllowed: runAllowed, history: !!historyTab,
          groupedMyWork,
          workspaceItem: !!workspace?.id && selectedWorkItem.workspaceId === workspace.id && !isCertoRunItem(selectedWorkItem),
        }) && createPortal(
          <ItemModal
            item={selectedWorkItem}
            itemKey={String(
              selectedWorkItem.projectKey ||
                selectedWorkItem.key ||
                selectedWorkItem.id ||
                "",
            ).slice(0, 24)}
            layout={homeItemLayout}
            onArchive={() =>
              void updateProjectTask(selectedWorkItem.id, {
                status: "archived",
                archivedAt: new Date().toISOString(),
              })
            }
            onAskOdysseus={() => {
              void openOdysseusPanel({
                kind: "item",
                entityId: String(selectedWorkItem.id),
                label: entityTitle(selectedWorkItem),
              });
            }}
            onChangeType={(kind) =>
              void updateProjectTask(selectedWorkItem.id, {
                workItemType: kind,
                itemType: kind,
              })
            }
            onClose={() => openWorkOrRecord(null)}
            onDuplicate={() => {
              void addProjectTask(
                String(selectedWorkItem.projectId || ""),
                `Copy of ${entityTitle(selectedWorkItem)}`,
                "backlog",
                {
                  workItemType: selectedWorkItem.workItemType || selectedWorkItem.itemType || "task",
                  description: selectedWorkItem.description || "",
                  priority: selectedWorkItem.priority ?? null,
                  parentId: selectedWorkItem.parentId || null,
                },
              ).then((createdId) => {
                if (createdId) openWorkOrRecord(createdId);
              });
            }}
            onCreateControlledOption={createControlledOption}
            onLayoutChange={setHomeItemLayout}
            onOpenCollab={
              selectedWorkItem.projectId
                ? () => navigate(collabProjectPath(String(selectedWorkItem.projectId)))
                : undefined
            }
            onOpenParent={(id) => openWorkOrRecord(id)}
            onUpdateTask={updateProjectTask}
            parentEditor={<span />}
            projects={projects}
            sprints={sprints}
            tags={categories}
            tasks={tasks}
            workspaceMembers={workspaceMembers}
            notebookEntries={notebookEntries}
            workspaceTables={visibleTables}
            workspaceRecords={workspaceRecords}
            onOpenNote={(noteId) => {
              setSelectedWorkItemId(null);
              navigate(`/notes?note=${encodeURIComponent(noteId)}`);
            }}
            onOpenRecord={(tableId, recordId) => {
              setSelectedWorkItemId(null);
              navigate(
                `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
              );
            }}
          />,
          document.body,
        )}
        {notice && (
          <Toast kind={noticeKind} onDismiss={() => setNotice("")}>
            {notice}
          </Toast>
        )}

        {location.pathname.replace(/\/+$/, "") === "/admin/members" ||
        location.pathname.replace(/\/+$/, "") === "/workspace/members" ? (
          <MembersAdminRoute members={workspaceMembers || []} />
        ) : centerView === "conversation" ? (
          lens.kind === "home" && !isFocusedConversation ? (
            <>
              <div className="do-thread-viewport">
                <Suspense fallback={<div className="do-panel-empty">Loading home…</div>}>
                <HomeRouteLazy
                  accessRequests={accessRequests}
                  activityItems={odiseusActivity}
                  actor={personalActor}
                  dayPlanItems={dayPlanScoreItems}
                  focusScore={dayPlan.score.value}
                  userId={user?.uid || ""}
                  workspaceId={workspace?.id || ""}
                  onApprove={(item) => {
                    if (item) void processReview(item, "approve");
                  }}
                  onOpenApprovals={() => navigate("/approvals")}
                  onOpenToday={() => navigate("/my-work/today")}
                  onOpenMyWork={(filter) => navigate(filter === "today" ? "/my-work/today" : filter === "week" ? "/my-work/this-week" : "/my-work")}
                  onOpenItem={(itemId) => openWorkOrRecord(itemId)}
                  onOpenRecord={(tableId, recordId) => {
                    navigate(
                      `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
                    );
                  }}
                  onOpenOdysseus={(opts) => {
                    void openOdysseusPanel({
                      kind: "day",
                      entityId: null,
                      label: "Mi día",
                    });
                    if (opts?.prompt) {
                      window.dispatchEvent(
                        new CustomEvent("certo:odysseus-seed-prompt", {
                          detail: { prompt: opts.prompt },
                        }),
                      );
                    }
                  }}
                  onOpenProject={(projectId) => {
                    const project =
                      getProjectsSnapshot().find((entry) => entry.id === projectId) ||
                      projects.find((entry) => entry.id === projectId);
                    if (project) openProjectRecord(project);
                  }}
                  onRespondRequest={() => setPanel("workspace")}
                  onReviewFriday={() => navigate("/my-work/reviews")}
                  onStartRitual={(session) => void openRitualSession(session)}
                  records={workspaceRecords}
                  reviewItems={reviewItems}
                  routineSessions={ritualSessions}
                  tables={visibleTables}
                  userName={
                    user?.displayName ||
                    workspaceMembers.find((member) => member.userId === user?.uid)
                      ?.displayName ||
                    user?.email ||
                    "there"
                  }
                  weeklyPlanSession={weeklyPlanSession}
                />
                </Suspense>
                {activeRitual && getManifest(activeRitual.recipeId) ? (
                  <RitualRunner
                    manifest={getManifest(activeRitual.recipeId)!}
                    onClose={() => setActiveRitual(null)}
                    onFinished={(result) => void chainOrRefreshRitual(result)}
                    open
                    session={activeRitual}
                  />
                ) : null}
              </div>
            </>
          ) : (
          <>
            <div className="do-thread-viewport">
              <div className="do-thread">
                {contextualMessages.length === 0 && !submitting ? (
                  <section className="do-opening">
                    {isFocusedConversation ? (
                      <div className="do-welcome">
                        <OdysseusMark size="lg" />
                        <span className="do-context-eyebrow">
                          FOCUSED · {currentContextLabel}
                        </span>
                        <h1>{t("odiseusFocusedPrompt")}</h1>
                        <p>
                          {routeOrPrimaryProject
                            ? routeOrPrimaryProject.outcome ||
                              routeOrPrimaryProject.description ||
                              `${projectTasks.length} open tasks in this context.`
                            : `${projectTasks.length} open items are connected to this conversation.`}
                        </p>
                      </div>
                    ) : (
                      <>
                        {!isFocusedConversation && (
                          <HomeAttention
                            projects={projects}
                            tasks={tasks}
                            risks={risks}
                            reviewItems={reviewItems}
                            todayTasks={personalTodayTasks}
                            onOpenProject={openProjectRecord}
                            onOpenApprovals={() => setPanel("approvals")}
                            onAsk={setComposer}
                            activityItems={odiseusActivity}
                          />
                        )}
                        <OdysseusAgentHome
                          examples={openingPrompts}
                          onExample={(prompt) => sendMessage(prompt)}
                          pendingApprovals={reviewItems.length}
                          onTalk={startVoiceCall}
                        />
                      </>
                    )}

                    {isFocusedConversation && (
                      <div className="do-project-pulse">
                        <span>{projectTasks.length} open in context</span>
                        <span>{currentContextLabel}</span>
                        {routeOrPrimaryProject && (
                          <button
                            onClick={() =>
                              openProjectRecord(routeOrPrimaryProject)
                            }
                            type="button"
                          >
                            Project console
                          </button>
                        )}
                      </div>
                    )}

                    {isFocusedConversation && (
                      <div className="do-prompt-list">
                        {openingPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            onClick={() => sendMessage(prompt)}
                            type="button"
                          >
                            <span>{prompt}</span>
                            <ArrowUp size={14} />
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                ) : (
                  <>
                    {isFocusedConversation && (
                      <div className="do-inline-context">
                        {directContextProjectIds.length > 0 ? (
                          <Folder size={12} />
                        ) : (
                          <ListTodo size={12} />
                        )}
                        <strong>{currentContextLabel}</strong>
                        <span>{projectTasks.length} open</span>
                        <button
                          aria-label="Edit conversation context"
                          onClick={() => setPanel("projects")}
                          type="button"
                        >
                          <ChevronDown size={12} />
                        </button>
                      </div>
                    )}
                    {contextualMessages.map((message) => (
                      <article
                        className={`do-message is-${message.role}`}
                        key={message.id}
                      >
                        {message.role === "user" ? (
                          <UserMessage text={message.content} />
                        ) : (
                          <div className="do-assistant-message">
                            <div className="do-assistant-mark">
                              <OdysseusMark size="sm" />
                            </div>
                            <div className="do-assistant-content">
                              <RichText text={message.content} />
                              {message.offline && <span className="do-safe-mode">safe mode</span>}
                              {message.citations &&
                                message.citations.length > 0 && (
                                  <div className="do-citations">
                                    {message.citations.map((citation) => (
                                      <span
                                        key={`${citation.type}-${citation.id}`}
                                      >
                                        {citation.title}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              {message.odiseusRun?.steps?.length ? (
                                <OdysseusWorkLog
                                  steps={message.odiseusRun.steps}
                                />
                              ) : null}
                              {message.odiseusRun?.artifact ? (
                                <OdysseusArtifactCard
                                  meta="Generated by Odysseus"
                                  summary={
                                    message.odiseusRun.artifact.summary ||
                                    undefined
                                  }
                                  title={message.odiseusRun.artifact.title}
                                  onOpen={
                                    message.odiseusRun.artifact.body
                                      ? () =>
                                          setComposer(
                                            `Here is the report you prepared:\n\n${message.odiseusRun.artifact.body}`,
                                          )
                                      : undefined
                                  }
                                />
                              ) : null}
                              {message.actionPlan?.status !== "rejected" && (
                                <ActionProposal
                                  activeProject={
                                    primaryProject || activeProject || null
                                  }
                                  message={message}
                                  onReject={rejectPlan}
                                  onStage={async (message) => {
                                    await stagePlan(message);
                                  }}
                                  projects={projects}
                                />
                              )}
                              {message.suggestedChips && (
                                <div className="do-chips">
                                  {message.suggestedChips.map((chip) => {
                                    const label = proposalChipLabel(
                                      chip,
                                      message.actionPlan,
                                      projects,
                                      primaryProject || activeProject || null,
                                    );
                                    return (
                                      <button
                                        key={chip}
                                        onClick={() => sendMessage(label)}
                                        type="button"
                                      >
                                        {label}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </article>
                    ))}
                    {(submitting || streamed) && (
                      <article className="do-message is-assistant">
                        <div className="do-assistant-message">
                          <div className="do-assistant-mark">
                            <OdysseusMark size="sm" />
                          </div>
                          <div className="do-assistant-content">
                            {streamed ? (
                              <RichText text={streamed} />
                            ) : (
                              <OdysseusWorkLog steps={liveOdysseusSteps} working />
                            )}
                          </div>
                        </div>
                      </article>
                    )}
                  </>
                )}
                <div ref={endRef} />
              </div>
            </div>

            <div className="do-composer-wrap">
              {actionMenuOpen && (
                <div className="do-quick-actions">
                  <button
                    onClick={() => setComposer("Capture this as a task: ")}
                    type="button"
                  >
                    <Inbox size={15} />
                    <span>
                      <strong>Capture</strong>
                      <small>Turn a thought into a clear task</small>
                    </span>
                  </button>
                  <button
                    onClick={() =>
                      sendMessage(
                        "Plan my day realistically using the 2 must-dos and up to 8 should-dos method.",
                      )
                    }
                    type="button"
                  >
                    <CalendarDays size={15} />
                    <span>
                      <strong>Plan today</strong>
                      <small>Choose work that fits the day</small>
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      setActionMenuOpen(false);
                      goCenterView("notes");
                    }}
                    type="button"
                  >
                    <BookOpen size={15} />
                    <span>
                      <strong>Open notes</strong>
                      <small>Notebook, section, notes and handwriting</small>
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      setActionMenuOpen(false);
                      openProjectWizard("context");
                    }}
                    type="button"
                  >
                    <WandSparkles size={15} />
                    <span>
                      <strong>Project Wizard</strong>
                      <small>Create or update a project safely</small>
                    </span>
                  </button>
                  <button
                    onClick={() => setComposer("Help me create a project for ")}
                    type="button"
                  >
                    <Folder size={15} />
                    <span>
                      <strong>Freeform project note</strong>
                      <small>Talk it through before creating</small>
                    </span>
                  </button>
                </div>
              )}
              {isFocusedConversation && (
                <div className="do-composer-context">
                  {directContextProjectIds.length > 0 ? (
                    <Folder size={12} />
                  ) : (
                    <ListTodo size={12} />
                  )}
                  <span>{currentContextLabel}</span>
                  <button
                    aria-label="Edit conversation context"
                    onClick={() => setPanel("projects")}
                    type="button"
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
              )}
              <div className="do-composer">
                <textarea
                  aria-label="Message Certo Work"
                  data-testid="message-composer"
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={
                    isFocusedConversation
                      ? `Give Odysseus a job for ${currentContextLabel}…`
                      : "Give Odysseus a job…"
                  }
                  ref={composerRef}
                  rows={1}
                  value={input}
                />
                <div className="do-composer-foot">
                  <div>
                    <button
                      aria-label="Open quick actions"
                      className={actionMenuOpen ? "is-active" : ""}
                      onClick={() => setActionMenuOpen((open) => !open)}
                      type="button"
                    >
                      <Plus size={16} />
                    </button>
                    {voiceSupported && (
                      <button
                        aria-label={
                          isListening ? "Stop listening" : "Start voice input"
                        }
                        className={isListening ? "is-listening" : ""}
                        onClick={() =>
                          isListening
                            ? recognitionRef.current?.stop()
                            : recognitionRef.current?.start()
                        }
                        type="button"
                      >
                        {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                      </button>
                    )}
                    <button
                      aria-label="Talk with Odysseus"
                      className={voiceCallOpen ? "is-active" : ""}
                      onClick={startVoiceCall}
                      type="button"
                    >
                      <Phone size={16} />
                    </button>
                  </div>
                  <button
                    aria-label="Send message"
                    className="do-send"
                    disabled={!input.trim() || submitting}
                    onClick={() => sendMessage()}
                    type="button"
                  >
                    {submitting ? (
                      <Loader2 className="spin" size={16} />
                    ) : (
                      <ArrowUp size={17} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
          )
        ) : centerView === "approvals" ? (
          <ApprovalsPage
            history={reviewHistory}
            onDecide={(item, decision) => void processReview(item, decision)}
            onEdit={(item) => {
              navigate("/home");
              setComposer(`Edit this pending change before applying it: ${item.title || "Change"}\n\n${item.why || item.action || ""}`);
            }}
            pending={reviewItems}
          />
        ) : centerView === "items" ? (
          <div className={`do-my-work-shell ${lens.kind === "my-work" && lens.section === "today" ? "is-today" : ""} ${itemRouteUsesDailyPlan && !focusRoute && !quickRoute ? "is-daily-plan" : ""}`} data-testid="my-work-shell">
            {lens.kind === "my-work" && !dailyPlanEnabled && !runAllowed && !quickRoute ? (
              <DailyPlanOptIn compact={Boolean(mobileCore)} />
            ) : null}
            {lens.kind === "my-work" && (
              <div className="do-my-work-navigation">
                <WorkspaceViewNav
                  active={lens.section}
                  items={[
                    ...(runAllowed ? [{ id: "focus", label: tr("Focus", "Enfoque"), to: WORK_FOCUS_PATH, testId: "my-work-focus-tab" }] : []),
                    { id: "quick", label: tr("Quick list", "Lista rápida"), to: QUICK_WORK_PATH, testId: "my-work-quick-tab" },
                    ...(itemRouteUsesDailyPlan ? [{ id: "assigned", label: tr("My items", "Mis ítems"), to: "/my-work" }] : [
                    { id: "today", label: t("myWorkToday"), to: "/my-work/today", testId: "my-work-today-tab" },
                    { id: "assigned", label: tr("My items", "Mis ítems"), to: "/my-work" },
                    { id: "inbox", label: t("myWorkInbox"), to: "/my-work/inbox" },
                    { id: "waiting", label: t("myWorkWaiting"), to: "/my-work/waiting" },
                    { id: "this_week", label: t("myWorkThisWeek"), to: "/my-work/this-week", testId: "my-work-this-week-tab" },
                    { id: "week", label: tr("Events", "Eventos"), to: "/my-work/week", testId: "my-work-week-tab" },
                    { id: "captured", label: tr("Captured", "Capturas"), to: "/my-work/captured", testId: "my-work-captured-tab" },
                    { id: "reviews", label: tr("Reviews", "Revisiones"), to: "/my-work/reviews", testId: "my-work-reviews-tab" },
                    ]),
                  ]}
                  label={tr("My Work views", "Vistas de Mi trabajo")}
                />
                {user && workspace && <StartWorkingButton onClick={() => startWork()} />}
                {!focusRoute && !quickRoute && !dailyPlanEnabled && isOverviewEnabled() && (
                  <button aria-pressed={showMyWorkOverview} className="cw-btn cw-btn-ghost cw-btn-sm" onClick={() => setShowMyWorkOverview((visible) => !visible)} type="button">
                    {tr("Overview", "Resumen")}
                  </button>
                )}
              </div>
            )}
            {lens.kind === "my-work" && !focusRoute && !quickRoute && isOverviewEnabled() && showMyWorkOverview && user?.uid ? (
              <MyWorkOverview
                actor={personalActor}
                members={workspaceMembers}
                projects={projects}
                tasks={tasks}
                userId={user.uid}
              />
            ) : null}
            {lens.kind === "my-work" && lens.section === "reviews" && user?.uid && workspace?.id ? (
              <RevisionesView
                onOpenNote={() => navigate("/notes")}
                userId={user.uid}
                workspaceId={workspace.id}
              />
            ) : null}
            {lens.kind === "my-work" && lens.section === "captured" && (
              <div className="do-capture-ingest" data-testid="capture-ingest">
                <CaptureIngestForm onCapture={(subject, body) => void ingestCapturedEmail(subject, body)} />
              </div>
            )}
            {lens.kind === "my-work" && lens.section === "today" && !dailyPlanEnabled && (
              <>
                <DayHeader
                  keyItemTitle={keyItemTitle}
                  locale={dayLocale}
                  onCloseDay={() => void openCloseDayRitual()}
                  onPickKey={(itemId) => void dayPlan.setKey(itemId)}
                  pickerItems={keyPickerItems}
                  plan={dayPlan.plan}
                  score={dayPlan.score}
                />
                <MyWorkTodayPanel
                  keyItemId={dayPlan.plan?.keyItemId || null}
                  locale={dayLocale}
                  onOpenWeek={() => navigate("/my-work/week")}
                  onPrepareEvent={(event) => {
                    void openOdysseusPanel({
                      kind: "event",
                      entityId: event.id,
                      label: event.title,
                    });
                  }}
                  onSelectItem={openWorkOrRecord}
                  onSetKey={(itemId) => void dayPlan.setKey(itemId)}
                  onUpdateTask={updateProjectTask}
                  tasks={myWorkTasks}
                />
              </>
            )}
            {quickRoute ? (
              workspace && user ? (
                <div className="do-work-focus-content">
                  <Suspense fallback={<div className="do-panel-empty">{tr("Loading quick list…", "Cargando lista rápida…")}</div>}>
                    <QuickWorkLazy key={`${user.uid}:${workspace.id}`} workspaceId={workspace.id}
                      items={quickWorkTasks} tags={categories} onOpen={openWorkOrRecord}
                      onCreate={(title, patch) => addProjectTask("", title, "backlog", {
                        ...patch, visibility: "private", workItemType: "pbi",
                      })}
                      onUpdate={updateProjectTask} />
                  </Suspense>
                </div>
              ) : null
            ) : focusRoute || lens.kind === "certo-run" ? (
              runAllowed && focusRoute && workspace && user ? (
                <div className="do-work-focus-content"><Suspense fallback={<div className="do-panel-empty">{tr("Loading Focus…", "Cargando Enfoque…")}</div>}>
                  {historyTab ? (
                    <div className="do-work-focus-history">
                      <button type="button" className="cw-btn cw-btn-ghost cw-btn-sm" onClick={() => navigate(WORK_FOCUS_PATH)}>
                        {tr("← Back to Focus", "← Volver a Enfoque")}
                      </button>
                      <CertoRunDeskLazy
                        embedded
                        initialQueueMode={runHistoryQueue(location.search)}
                        onBack={() => navigate(WORK_FOCUS_PATH)}
                        onTab={(next) => navigate(workFocusHistoryPath(next))}
                        tab={historyTab}
                        user={{ uid: user.uid, displayName: user.displayName, email: user.email, emailVerified: user.emailVerified }}
                        workspaceId={workspace.id}
                        workspaceName={workspace.name}
                      />
                    </div>
                  ) : (
                    <WorkFocusLazy key={`${user.uid}:${workspace.id}`}
                      uid={user.uid} workspaceId={workspace.id} items={tasks} projects={projects}
                      mine={myWorkTasks as Array<Record<string, unknown> & { id: string }>} onOpenItem={openWorkOrRecord} />
                  )}
                </Suspense></div>
              ) : null
            ) : lens.kind === "my-work" && lens.section === "week" && !itemRouteUsesDailyPlan ? (
              <WeekGrid
                onPrepareEvent={(event) => {
                  void openOdysseusPanel({
                    kind: "event",
                    entityId: event.id,
                    label: event.title,
                  });
                }}
                projects={projects}
                tasks={tasks}
              />
            ) : lens.kind === "my-work" &&
              (lens.section === "reviews" || lens.section === "captured") ? null : itemRouteUsesDailyPlan ? (
            <DailyPlanOverlay
              items={myWorkTasks as Array<{ id: string } & Record<string, unknown>>}
              listRenderer={({ renderRowExtra }) => (
                <MyWorkViewsSurface
                  actorEmail={user?.email || ""}
                  actorId={user?.uid || ""}
                  actorMemberId={personalActor.memberId || null}
                  compact
                  onGroupedListChange={setGroupedMyWork}
                  ctxExtras={{
                    navigate: (to) => navigate(to),
                    openOdysseus: (scope) => {
                      void openOdysseusPanel({
                        kind: scope.entityType === "task" ? "item" : "item",
                        entityId: scope.entityId,
                        label: scope.entityId,
                      });
                    },
                    toast: (msg) => setNotice(msg),
                  }}
                  listBody={{
                    hierarchyTasks: tasks,
                    notebookEntries,
                    onAddTask: async (...args) => addProjectTask(...args),
                    onAsk: (prompt) => {
                      setComposer(prompt);
                      goCenterView("conversation");
                    },
                    onAskOdysseus: (item) => {
                      void openOdysseusPanel({
                        kind: "item",
                        entityId: String((item as { id?: string }).id || ""),
                        label: entityTitle(item),
                      });
                    },
                    onCreateControlledOption: createControlledOption,
                onCreateProject: createNamedProject,
                onRenameControlledOption: (group, option, name) =>
                  renameControlledOption(group, { id: option.id, name: option.name, group }, name),
                onRenameWorkCategory: renameWorkCategory,
                    onCreateSprint: createSprint,
                    onInviteAssigneeEmail: canManageMembers
                      ? async (email: any) => {
                          await inviteWorkspaceMember(email);
                        }
                      : undefined,
                    onOpenFinanceLine: (financeLineId) => {
                      setHighlightFinanceLineId(financeLineId);
                      navigate(`/projects?financeLine=${encodeURIComponent(financeLineId)}`);
                    },
                    onOpenNote: (noteId) => {
                      setSelectedWorkItemId(null);
                      navigate(`/notes?note=${encodeURIComponent(noteId)}`);
                    },
                    onOpenProjectConsole: openProjectRecord,
                    onOpenRecord: (tableId, recordId) => {
                      setSelectedWorkItemId(null);
                      navigate(
                        `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
                      );
                    },
                    onSelectItem: (id) => {
                      if (id) openWorkOrRecord(id);
                      else setSelectedWorkItemId(null);
                    },
                    onUpdateSprint: updateSprint,
                    renderRowExtra: renderRowExtra as any,
                    selectedItemId: selectedWorkItemId,
                    sprints,
                    tags: categories,
                    workspaceRecords,
                    workspaceTables: visibleTables,
                  }}
                  members={workspaceMembers}
                  onOpenCollab={(projectId) => navigate(collabProjectPath(projectId))}
                  onOpenItem={(id) => openWorkOrRecord(id)}
                  onUpdateTask={updateProjectTask}
                  preferredSystemViewId={
                    lens.kind === "my-work" && lens.section === "today"
                      ? "system:my-work:today"
                      : lens.kind === "my-work" && lens.section === "this_week"
                        ? "system:my-work:week"
                        : null
                  }
                  projects={projects}
                  tasks={myWorkViewTasks as Array<Record<string, unknown> & { id: string }>}
                  workspaceId={workspace?.id || ""}
                />
              )}
              onNotice={(msg) => setNotice(msg)}
              onOpenItem={(id) => openWorkOrRecord(id)}
              onUpdateTask={updateProjectTask}
              projects={projects}
              workspaceId={workspace?.id || ""}
            />
            ) : (
            <Suspense fallback={<div className="do-panel-empty">Loading My Work…</div>}>
            <MyWorkRouteLazy
              actorEmail={user?.email || ""}
              actorId={user?.uid || ""}
              actorMemberId={personalActor.memberId || null}
              onGroupedListChange={setGroupedMyWork}
              ctxExtras={{
                navigate: (to: string) => navigate(to),
                openOdysseus: (scope: { entityType?: string; entityId: string }) => {
                  void openOdysseusPanel({
                    kind: "item",
                    entityId: scope.entityId,
                    label: scope.entityId,
                  });
                },
                toast: (msg: string) => setNotice(msg),
              }}
              listBody={{
                hierarchyTasks: undefined,
                notebookEntries,
                onAddTask: async (...args: [any, any, any?, any?]) =>
                  addProjectTask(...args),
                onAsk: (prompt: string) => {
                  setComposer(prompt);
                  goCenterView("conversation");
                },
                onAskOdysseus: (item: any) => {
                  void openOdysseusPanel({
                    kind: "item",
                    entityId: String((item as { id?: string }).id || ""),
                    label: entityTitle(item),
                  });
                },
                onCreateControlledOption: createControlledOption,
                onCreateProject: createNamedProject,
                onRenameControlledOption: (group, option, name) =>
                  renameControlledOption(group, { id: option.id, name: option.name, group }, name),
                onRenameWorkCategory: renameWorkCategory,
                onCreateSprint: createSprint,
                onInviteAssigneeEmail: canManageMembers
                  ? async (email: any) => {
                      await inviteWorkspaceMember(email);
                    }
                  : undefined,
                onOpenFinanceLine: (financeLineId: string) => {
                  setHighlightFinanceLineId(financeLineId);
                  navigate(`/projects?financeLine=${encodeURIComponent(financeLineId)}`);
                },
                onOpenNote: (noteId: string) => {
                  setSelectedWorkItemId(null);
                  navigate(`/notes?note=${encodeURIComponent(noteId)}`);
                },
                onOpenProjectConsole: openProjectRecord,
                onOpenRecord: (tableId: string, recordId: string) => {
                  setSelectedWorkItemId(null);
                  navigate(
                    `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
                  );
                },
                onSelectItem: (id: string | null) => {
                  if (id) openWorkOrRecord(id);
                  else setSelectedWorkItemId(null);
                },
                onUpdateSprint: updateSprint,
                selectedItemId: selectedWorkItemId,
                sprints,
                tags: categories,
                workspaceRecords,
                workspaceTables: visibleTables,
              }}
              onOpenCollab={(projectId: string) => navigate(collabProjectPath(projectId))}
              onOpenItem={(id: string) => openWorkOrRecord(id)}
              onUpdateTask={updateProjectTask}
              preferredSystemViewId={
                lens.kind === "my-work" && lens.section === "today"
                  ? "system:my-work:today"
                  : lens.kind === "my-work" && lens.section === "this_week"
                    ? "system:my-work:week"
                    : null
              }
              sectionTasks={myWorkViewTasks}
              workspaceId={workspace?.id || ""}
            />
            </Suspense>
            )}
          </div>
        ) : centerView === "relationships" ? (
          <Suspense fallback={<div className="do-panel-empty">{tr("Loading relationship map…", "Cargando mapa de relaciones…")}</div>}>
            <RelationshipMapLazy
              onCreateItem={async ({ projectId, title, kind, parent, root }) => {
                const relationshipPatch =
                  root.lens === "people"
                    ? { stakeholderIds: [root.id], requesterName: root.label }
                    : root.lens === "client"
                      ? { clientEntity: root.label, client: root.label }
                      : root.lens === "delivery"
                        ? { deliveryEntity: root.label, bpo: root.label }
                        : {};
                const id = await addProjectTask(projectId, title, "backlog", {
                  ...relationshipPatch,
                  ...parentLinkPatch(parent),
                  workItemType: kind,
                  type: kind,
                  itemType: kind,
                });
                if (id) setNotice(tr("Item created in the map.", "Ítem creado en el mapa."));
                return id;
              }}
              onCreateProject={async (name, root) => {
                const id = await createNamedProject(name);
                if (!id) return id;
                const patch =
                  root.lens === "client"
                    ? { clientEntity: root.label, client: root.label }
                    : root.lens === "delivery"
                      ? { deliveryEntity: root.label, bpo: root.label }
                      : {};
                if (Object.keys(patch).length) await updateProject(id, patch);
                setNotice(tr("Project connected.", "Proyecto conectado."));
                return id;
              }}
              onNotice={setNotice}
              onOpenItem={(id) => openWorkOrRecord(id)}
              onOpenProject={openProjectRecord}
              projects={projects}
              tasks={tasks}
              canManageStakeholders={canManageMembers}
              userId={user?.uid || ""}
              workspaceId={workspace?.id || ""}
            />
          </Suspense>
        ) : centerView === "invoices" ? (
          billingEnabled ? (
            <Suspense fallback={<div className="do-panel-empty">Loading billing…</div>}>
            <BillingScreenLazy
              uid={user?.uid}
              workspaceId={workspace?.id || ""}
              workspaceName={workspace?.name || "Workspace"}
            />
            </Suspense>
          ) : (
          <div data-testid="invoices-legacy">
            <div
              style={{
                margin: "12px 16px 0",
                padding: "12px 14px",
                borderRadius: 12,
                display: "flex",
                gap: 12,
                alignItems: "center",
                justifyContent: "space-between",
                background: "color-mix(in srgb, var(--accent) 8%, transparent)",
              }}
            >
              <div>
                <strong style={{ display: "block" }}>Billing</strong>
                <span className="do-panel-intro" style={{ margin: 0 }}>
                  List / board / calendar / chart, invoice numbering, CSV & reminders.
                </span>
              </div>
              <button
                className="do-button"
                data-testid="enable-billing"
                disabled={!user?.uid}
                onClick={() => {
                  if (!user?.uid) return;
                  void enableBilling(user.uid).then(() => navigate("/billing"));
                }}
                type="button"
              >
                Try Billing
              </button>
            </div>
          <InvoiceCenter
            busyId={invoiceBusyId}
            canOperate={canOperateInvoiceQueue}
            invoices={invoiceDocuments}
            onOpenProject={(projectId) => {
              const project = projects.find((item) => item.id === projectId);
              if (project) openProjectRecord(project);
            }}
            onPush={pushPendingInvoice}
            onUpdateStatus={updateInvoiceStatus}
            pending={pendingInvoiceQueue}
          />
          </div>
          )
        ) : centerView === "requests" ? (
          <RequestsCenter
            allTasks={tasks}
            projects={projects}
            messages={workItemMessages}
            onChangeSection={(section) => {
              if (section === "inbox") navigate("/requests");
              else navigate(`/requests/${section}`);
            }}
            onCopyPortalLink={(ticket) => {
              const token = String(ticket?.portalToken || "").trim();
              if (!token || typeof navigator === "undefined") return;
              void navigator.clipboard.writeText(requestPortalAbsoluteUrl(token));
              setNotice("Requester portal link copied.");
            }}
            onCreateRelatedWork={createRelatedWorkFromTicket}
            onCreateTicket={createRequestTicket}
            onEnsurePortal={ensureRequestPortal}
            onOpenRelatedWork={(id) => {
              setSelectedWorkItemId(id);
              navigate("/my-work");
            }}
            onSelect={setSelectedRequestId}
            onSendMessage={sendRequestMessage}
            onUpdateTicket={async (id, patch) => {
              await updateProjectTask(id, patch);
              await syncRequestPortal(id);
            }}
            section={lens.kind === "requests" ? lens.section : "reports"}
            reportsView={
              <FeedbackCenter
                canManage={canManageMembers}
                initialKind={lens.kind === "feedback" && lens.intent ? lens.intent : "bug"}
                mode={canManageMembers ? "combined" : "submit"}
                onConvert={convertFeedbackToPbi}
                onOpenItem={(taskId) => {
                  setSelectedWorkItemId(taskId);
                  navigate("/my-work");
                }}
                onOpenQueue={() => navigate("/requests/reports")}
                onSubmit={submitFeedbackReport}
                onUpdateStatus={updateFeedbackStatus}
                projects={projects}
                reports={canManageMembers ? feedbackReports : feedbackReports.filter((item) => item.userId === user?.uid)}
              />
            }
            selectedId={selectedRequestId}
            tickets={requestTickets}
            viewerId={user?.uid}
            viewerName={
              memberPublicLabel(currentWorkspaceMember || {}) ||
              user?.displayName ||
              undefined
            }
          />
        ) : centerView === "routines" ? (
          lens.kind === "routines" && lens.build && lens.routineId ? (
            <RoutineBuilder routineId={lens.routineId} />
          ) : (
          <RoutinesHome
            selectedRoutineId={
              lens.kind === "routines" ? lens.routineId || null : null
            }
          />
          )
        ) : centerView === "agents" ? (
          lens.kind === "agents" && lens.section === "builder" && isAgentsJobsEnabled() ? (
            isPhone ? (
              <AgentsMobileContinueCard />
            ) : (
              <AgentBuilderPage
                ownerUserId={user?.uid || ""}
                workspaceId={workspace?.id || ""}
              />
            )
          ) : lens.kind === "agents" && lens.section === "templates" && isAgentsJobsEnabled() ? (
            <AgentTemplatesGallery
              ownerUserId={user?.uid || ""}
              workspaceId={workspace?.id || ""}
            />
          ) : lens.kind === "agents" && lens.section === "usage" && isAgentsJobsEnabled() ? (
            <AgentsUsagePage workspaceId={workspace?.id || ""} />
          ) : agentBuilderOpen && !isAgentsJobsEnabled() ? (
            <AgentBuilderDraft
              onChange={setAgentOutcomeDraft}
              onContinue={() => {
                setNotice(
                  `Draft Agent captured: “${agentOutcomeDraft.trim().slice(0, 80)}”. Publish + Hermes provision comes next.`,
                );
                setAgentBuilderOpen(false);
                setAgentOutcomeDraft("");
              }}
              outcome={agentOutcomeDraft}
            />
          ) : (
            <AgentsArea
              activityItems={odiseusActivity}
              areaTitle="Agentes"
              flagOffFallback="agents"
              initialTab="agents"
              pendingApprovals={reviewItems.length}
              routines={agentRoutines}
              viewerUserId={user?.uid}
              workspaceName={workspace?.name || undefined}
              onCreateAgent={() => {
                if (isAgentsJobsEnabled()) navigate("/agents/new");
                else setAgentBuilderOpen(true);
              }}
              onOpenActivity={() => navigate("/agents/activity")}
              onOpenApprovals={() => setPanel("approvals")}
              onOpenAutomations={() => navigate("/rutinas")}
              onOpenOdysseus={() => void openChiefOfStaff()}
              onRoutinesChanged={() => {
                if (!workspace?.id || !user?.uid) return;
                void listRoutinesForWorkspace(workspace.id, user.uid)
                  .then(setAgentRoutines)
                  .catch(() => undefined);
              }}
            />
          )
        ) : centerView === "strategy" ? (
          <StrategyCenter
            goals={strategicGoals}
            keyResults={strategicMeasures}
            onAsk={(prompt) => {
              setComposer(prompt);
              goCenterView("conversation");
            }}
            projects={projects}
            records={strategicRecords}
            tasks={tasks}
            workspaceMembers={workspaceMembers}
          />
        ) : centerView === "portfolio" ? (
          <Suspense
            fallback={
              <div className="do-panel-empty" data-testid="projects-route-loading">
                <strong>Loading projects…</strong>
              </div>
            }
          >
          <ProjectsRouteSuspense
            actorId={user?.uid || ""}
            canViewFinance={canViewFinance}
            highlightFinanceLineId={highlightFinanceLineId}
            initialPortfolioView={
              portfolioViewFromUrl ||
              (highlightFinanceLineId ? "economics" : undefined)
            }
            onArchiveProject={archiveProject}
            onArchiveProjects={archiveProjects}
            onDeleteProject={deleteProject}
            onRestoreProject={restoreProject}
            onPermanentlyDeleteProject={permanentlyDeleteProject}
            onPermanentlyDeleteProjects={permanentlyDeleteProjects}
            onClose={() => goCenterView("conversation")}
            onAsk={(prompt) => {
              setComposer(prompt);
              goCenterView("conversation");
            }}
            onNewProject={() => openQuickProject()}
            onAddFinanceTask={async (projectId, title, status, patch) =>
              addProjectTask(projectId, title, status, patch || {})
            }
            onCreateControlledOption={createControlledOption}
            onFinanceHighlightConsumed={() => {
              setHighlightFinanceLineId(null);
              const params = new URLSearchParams(location.search);
              if (params.has("financeLine")) {
                params.delete("financeLine");
                navigate(
                  `${location.pathname}${params.toString() ? `?${params}` : ""}`,
                  { replace: true },
                );
              }
            }}
            onPortfolioViewChange={(next) => {
              const params = new URLSearchParams(location.search);
              if (next === "economics") {
                params.set("view", "economics");
              } else {
                params.set("view", next === "dashboard" ? "dashboard" : "list");
                params.delete("financeLine");
              }
              const path =
                location.pathname.replace(/\/+$/, "") === "/finance" ||
                location.pathname.replace(/\/+$/, "") === "/costs" ||
                location.pathname.replace(/\/+$/, "") === "/financials"
                  ? "/projects"
                  : location.pathname;
              navigate(`${path}${params.toString() ? `?${params}` : ""}`, {
                replace: true,
              });
            }}
            onOpenProject={openProjectRecord}
            onOpenWorkItem={(taskId) => {
              navigate(`/my-work${searchWithItem("", taskId)}`);
            }}
            onUpdateProject={updateProject}
            onNotice={setNotice}
            onApplyProjectTemplate={applyProjectTemplate}
            onCreateProjectTemplate={createProjectTemplate}
            onDeleteProjectTemplate={deleteProjectTemplate}
            costTemplates={costTemplates}
            onCreateCostTemplate={createCostTemplate}
            onUpdateCostTemplate={updateCostTemplate}
            projectTemplates={projectTemplates}
            risks={risks}
            tags={categories}
            workspaceId={workspace?.id || ""}
          />
          </Suspense>
        ) : centerView === "project" ? (
          (resolvedConsoleProject || projectConsoleId || (lens.kind === "project" ? lens.projectId : null)) ? (
            <Suspense fallback={<div className="do-panel-empty">Loading project…</div>}>
            <ProjectRouteLazy
              projectId={String(
                resolvedConsoleProject?.id ||
                  projectConsoleId ||
                  (lens.kind === "project" ? lens.projectId : ""),
              )}
              conversationId={conversationId}
              costTemplates={costTemplates}
              currentUser={user}
              canViewFinance={canViewFinance}
              initialTab={projectConsoleInitialTab}
              onStartWorking={startWork}
              knowledgeItems={knowledgeItems}
              onAddDocument={(payload: any) =>
                addProjectDocument(
                  String(resolvedConsoleProject?.id || projectConsoleId),
                  payload,
                )
              }
              onAddRisk={(title: any, patch: any) =>
                addProjectRisk(
                  String(resolvedConsoleProject?.id || projectConsoleId),
                  title,
                  patch,
                )
              }
              onAddTask={async (title: any, status: any, patch: any) =>
                addProjectTask(
                  String(resolvedConsoleProject?.id || projectConsoleId),
                  title,
                  status,
                  patch,
                )
              }
              onArchiveProject={archiveProject}
              onCreateCostTemplate={createCostTemplate}
              onCreateControlledOption={createControlledOption}
              onCreateProject={createNamedProject}
              onRenameControlledOption={renameControlledOption}
              onRenameWorkCategory={renameWorkCategory}
              onInviteAssigneeEmail={
                canManageMembers
                  ? async (email: any) => {
                      await inviteWorkspaceMember(email);
                    }
                  : undefined
              }
              onCreateShareLink={async () => {
                if (!user || !workspace) return;
                const projectId = String(
                  resolvedConsoleProject?.id || projectConsoleId || "",
                );
                const project =
                  resolvedConsoleProject ||
                  getProjectsSnapshot().find((row) => row.id === projectId);
                if (!project) return;
                const allTasks = getTasksSnapshot();
                const token = createShareToken();
                const snapshot = sanitizeStatusReportSnapshot(
                  buildProjectStatusReport(
                    project,
                    allTasks.filter((item) => item.projectId === projectId),
                    risks.filter((item) => item.projectId === projectId),
                    milestones.filter((item) => item.projectId === projectId),
                  ),
                );
                await setDoc(doc(db, "project_status_shares", token), {
                  userId: user.uid,
                  workspaceId: workspace.id,
                  projectId,
                  token,
                  snapshot,
                  revoked: false,
                  createdAt: serverTimestamp(),
                });
                const url = `${window.location.origin}/report/${token}`;
                setNotice("Read-only status link created.");
                return url;
              }}
              onConnectGoogleDrive={connectProjectDrive}
              onCreateProjectFolder={() => {
                if (resolvedConsoleProject) createProjectDriveFolder(resolvedConsoleProject);
              }}
              onSelectDriveRoot={selectDriveRoot}
              driveFolders={driveFolders}
              driveRoot={driveRoot}
              driveConnected={Boolean(storedDriveAccessToken() || driveRoot)}
              driveMessage={driveMessage}
              onCreateSprint={createSprint}
              onDeleteProject={deleteProject}
              onRestoreProject={restoreProject}
              onPermanentlyDeleteProject={permanentlyDeleteProject}
              onAsk={(prompt: any) => {
                setComposer(prompt);
                goCenterView("conversation");
              }}
              onAskOdysseus={(item: any) => {
                void openOdysseusPanel({
                  kind: "item",
                  entityId: String(item.id),
                  label: entityTitle(item),
                });
              }}
              onUpdateProject={updateProject}
              onUpdateCostTemplate={updateCostTemplate}
              onUpdateSprint={updateSprint}
              onUpdateTask={updateProjectTask}
              sprints={sprints.filter(
                (sprint) =>
                  sprint.projectId ===
                  (resolvedConsoleProject?.id || projectConsoleId),
              )}
              tags={categories}
              workspace={workspace}
              workspaceTeams={workspaceTeams}
              workspaceTables={visibleTables}
              onOpenTable={(tableId: any) => navigate(`/tables/${encodeURIComponent(tableId)}`)}
              onCreateTableForProject={(projectId: any) => {
                openCreateTableWizard(projectId);
              }}
            />
            </Suspense>
          ) : (
            <div className="do-panel-empty">
              <Folder size={20} />
              <strong>No project selected.</strong>
              <span>Choose a project from the portfolio.</span>
            </div>
          )
        ) : (centerView === "timesheets" || centerView === "workload") && workspace && user ? (
          <Suspense fallback={<div role="status">{tr("Loading time…", "Cargando horas…")}</div>}>
            <TeamWorkLazy key={workspace.id + user.uid} workspaceId={workspace.id} userId={user.uid}
              projects={projects} items={tasks}
              people={teamPeople(workspaceMembers, workspace.id, { id: workspace.ownerId, name: workspace.ownerId === user.uid ? user.displayName || tr("You", "Tú") : tr("Workspace owner", "Propietario del espacio") })}
              manage={workspace.ownerId === user.uid || ["owner", "admin"].includes(String(currentWorkspaceMember?.role || ""))}
              person={user.displayName || undefined} workspaceName={workspace.name}
              reviewTeamTime={workspace.ownerId === user.uid}
              timeAuthors={workspace.ownerId === user.uid ? [...new Map([...workspaceMembers
                .filter(member => member.userId && !member.userId.startsWith("pending:") && (!member.workspaceId || member.workspaceId === workspace.id))
                .map(member => [member.userId!, { id: member.userId!, name: memberPublicLabel(member) || member.userId! }] as const),
                [user.uid, { id: user.uid, name: user.displayName || tr("You", "Tú") }] as const]).values()] : undefined}
              onCreateProject={createNamedProject}
              routeNavigation
              tab={centerView === "workload" ? "planning" : lens.kind === "timesheets" ? lens.section || "time" : "time"}
              onTab={tab => navigate(tab === "time" ? "/team-work" : "/team-work/" + tab)} />
          </Suspense>
        ) : centerView === "notes" ? (
          <NotesWorkspace
            activeProject={routeOrPrimaryProject}
            entries={notebookEntries}
            initialNoteId={new URLSearchParams(location.search).get("note")}
            knowledgeItems={knowledgeItems}
            onAsk={(prompt) => {
              setComposer(prompt);
              goCenterView("conversation");
            }}
            onCreateTask={async ({ title, workItemType, projectId }) => {
              const id = await addProjectTask(projectId || "", title, "backlog", {
                workItemType,
                itemType: workItemType,
                type: workItemType,
              });
              return id;
            }}
            onOpenOdysseus={(scope) => {
              void openOdysseusPanel(scope);
            }}
            onOpenProject={openProjectRecord}
            projects={projects}
            records={workspaceRecords.map((record) => {
              const table = visibleTables.find((row) => row.id === record.tableId);
              return {
                id: record.id,
                title: table
                  ? String(record.values[table.keyColumns.title] ?? "").trim() || table.name
                  : record.id,
                tableId: record.tableId,
                tableName: table?.name || "",
                tableIcon: table?.icon,
              };
            })}
            tasks={tasks}
            workspaceMembers={workspaceMembers}
          />
        ) : centerView === "dashboard" && workspace ? (
          <DirectionPage
            invoices={invoiceDocuments}
            locale={getLocale() === "es" ? "es" : "en"}
            members={workspaceMembers}
            onOpenCosts={() => navigate("/costs")}
            onOpenInvoices={() => navigate("/invoices")}
            onOpenItem={(id) => setSelectedWorkItemId(id)}
            onOpenMyWork={() => navigate("/my-work?filter=overdue")}
            onOpenPerson={() => navigate("/workload")}
            onOpenProject={(id) => {
              const project = projects.find((row) => row.id === id);
              if (project) openProjectRecord(project);
            }}
            onOpenRequests={() => navigate("/requests")}
            onOpenTable={(tableId) =>
              navigate(`/tables/${encodeURIComponent(tableId)}`)
            }
            onOpenTables={() => navigate("/tables")}
            onOpenWorkload={() => navigate("/workload")}
            onOpenProjects={() => navigate("/projects")}
            projects={projects}
            records={workspaceRecords}
            requests={requestTickets}
            risks={risks}
            supportCases={supportCases}
            tables={workspaceTables}
            tasks={tasks}
            userId={user?.uid || ""}
          />
        ) : centerView === "tables-dashboard" && tablesEnabled && workspace ? (
          <DashboardPage
            dashboardId={lens.kind === "tables-dashboard" ? lens.dashboardId : "property-operations"}
            workspaceId={workspace.id}
            onOpenOdysseus={() =>
              void openOdysseusPanel({
                kind: "table",
                entityId: lens.kind === "tables-dashboard" ? lens.dashboardId : "dashboard",
                label: "Dashboard",
              })
            }
          />
        ) : centerView === "tables" && tablesEnabled ? (
          activeTable ? (
            <TablePage
              records={activeTableSharedRecords}
              itemCandidates={openTasks.map((task) => ({
                id: String(task.id),
                title: entityTitle(task),
                projectId: task.projectId ? String(task.projectId) : null,
                projectTitle: task.projectId
                  ? entityTitle(
                      projects.find((project) => project.id === task.projectId) || {},
                    )
                  : "",
                status: String(task.status || ""),
              }))}
              members={workspaceMembers.map((member) => ({
                id: String(member.userId || member.id || ""),
                name:
                  memberPublicLabel(member) ||
                  String(member.displayName || member.email || member.userId || ""),
                email: String(member.email || ""),
              }))}
              projects={projects.map((project) => ({
                id: String(project.id),
                name: entityTitle(project),
                status: String(project.status || ""),
              }))}
              onOpenProject={(projectId) => {
                const project = projects.find((row) => row.id === projectId);
                if (project) openProjectRecord(project);
              }}
              onArchiveTable={() => void archiveWorkspaceTable(activeTable)}
              onDeleteTable={() => deleteWorkspaceTable(activeTable)}
              onLinkTask={(recordId) => {
                const pick = openTasks.slice(0, 40);
                if (!user || !workspace || !pick.length) {
                  setNotice(t("tables.items.noMatches"));
                  return;
                }
                const labels = pick.map(
                  (task, index) =>
                    `${index + 1}. ${entityTitle(task)}${
                      task.projectId ? "" : ` (${t("tables.items.general")})`
                    }`,
                );
                const answer = window.prompt(
                  `${t("tables.panel.linkTask")}\n\n${labels.join("\n")}\n\n#`,
                );
                const index = Number(answer) - 1;
                const task = pick[index];
                if (!task) return;
                void linkRecord({
                  workspaceId: workspace.id,
                  userId: user.uid,
                  tableId: activeTable.id,
                  recordId,
                  target: { type: "task", id: String(task.id) },
                }).then(() =>
                  setNotice(`${t("tables.panel.linkTask")}: ${entityTitle(task)}`),
                );
              }}
              onOpenAutomations={() => navigate("/rutinas")}
              onOpenItem={(itemId) => {
                setSelectedWorkItemId(itemId);
              }}
              onOpenLink={(target) => {
                if (target.type === "task") setSelectedWorkItemId(target.id);
                if (target.type === "project") {
                  const project = projects.find((row) => row.id === target.id);
                  if (project) openProjectRecord(project);
                }
              }}
              onOpenOdysseus={(opts) => {
                void openOdysseusPanel({
                  kind: opts.kind,
                  entityId: opts.entityId,
                  label: opts.label,
                  ...(opts.kind === "record"
                    ? { tableId: activeTable.id }
                    : {}),
                });
                if (opts.prompt) {
                  window.dispatchEvent(
                    new CustomEvent("certo:odysseus-seed-prompt", {
                      detail: { prompt: opts.prompt },
                    }),
                  );
                }
              }}
              onOpenRecord={(id) => {
                const params = new URLSearchParams(location.search);
                if (id) params.set("record", id);
                else params.delete("record");
                const qs = params.toString();
                navigate(
                  `/tables/${encodeURIComponent(activeTable.id)}${qs ? `?${qs}` : ""}`,
                  { replace: true },
                );
              }}
              onPermanentlyDeleteTable={() =>
                permanentlyDeleteWorkspaceTable(activeTable)
              }
              onRestoreTable={() => void restoreWorkspaceTable(activeTable)}
              onTableChange={(next) => {
                setWorkspaceTables((current) =>
                  current.map((row) => (row.id === next.id ? next : row)),
                );
              }}
              recordId={new URLSearchParams(location.search).get("record")}
              table={activeTable}
            />
          ) : (
            <TablesHub
              archivedTables={archivedTables}
              deletedTables={deletedTables}
              onCreate={() => openCreateTableWizard()}
              onDeleteForever={(table) => permanentlyDeleteWorkspaceTable(table)}
              onOpenTable={(tableId) =>
                navigate(`/tables/${encodeURIComponent(tableId)}`)
              }
              onRestore={(table) => void restoreWorkspaceTable(table)}
              onToggleTrash={() => setTablesTrashOpen((open) => !open)}
              showTrash={tablesTrashOpen}
              tables={visibleTables}
            />
          )
        ) : centerView === "tables" && !tablesEnabled ? (
          <div className="do-panel-empty" data-testid="tables-flag-off">
            <WorkspacePageHeader
              description={tr("Use tables to organize structured work and connect it to projects.", "Usa tablas para organizar información y conectarla con proyectos.")}
              title={tr("Tables", "Tablas")}
            />
            <button
              className="do-button"
              data-testid="enable-tables-page"
              disabled={!user?.uid}
              onClick={() => {
                if (!user?.uid) return;
                void enableTables(user.uid);
              }}
              type="button"
            >
              {tr("Enable tables", "Activar tablas")}
            </button>
          </div>
        ) : null}
      </main>

      <nav aria-label={tr("Quick navigation", "Navegación rápida")} className="do-mobile-dock">
        <button
          aria-current={mobileCoreTab(location.pathname) === "home" ? "page" : undefined}
          className={mobileCoreTab(location.pathname) === "home" ? "is-active" : ""}
          onClick={() => navigate("/home")}
          type="button"
        >
          <Home size={16} />
          {t("navHome")}
        </button>
        <button
          aria-current={mobileCoreTab(location.pathname) === "my-work" ? "page" : undefined}
          className={mobileCoreTab(location.pathname) === "my-work" ? "is-active" : ""}
          onClick={() => navigate("/my-work")}
          type="button"
        >
          <CheckCircle2 size={16} />
          {t("navMyWork")}
        </button>
        <button
          aria-current={mobileCoreTab(location.pathname) === "projects" ? "page" : undefined}
          className={mobileCoreTab(location.pathname) === "projects" ? "is-active" : ""}
          onClick={() => navigate("/projects")}
          type="button"
        >
          <Folder size={16} />
          {t("navProjects")}
        </button>
        <button
          aria-current={mobileCoreTab(location.pathname) === "notes" ? "page" : undefined}
          className={mobileCoreTab(location.pathname) === "notes" ? "is-active" : ""}
          onClick={() => navigate("/notes")}
          type="button"
        >
          <BookOpen size={16} />
          {t("navNotes")}
        </button>
      </nav>

      {showPhoneOverlay ? (
        <PhoneOverlayHost
          onStartWorking={startWork}
          dailyPlanSlot={
            dailyPlanEnabled ? (
              <DailyPlanOverlay
                items={myWorkTasks as Array<{ id: string } & Record<string, unknown>>}
                listRenderer={({ renderRowExtra }) => (
                  <MyWorkViewsSurface
                    actorEmail={user?.email || ""}
                    actorId={user?.uid || ""}
                    actorMemberId={personalActor.memberId || null}
                    compact
                    listBody={{
                      hierarchyTasks: tasks,
                      notebookEntries,
                      onAddTask: async (...args) => addProjectTask(...args),
                      onAsk: (prompt) => {
                        setComposer(prompt);
                        goCenterView("conversation");
                      },
                      onAskOdysseus: (item) => {
                        void openOdysseusPanel({
                          kind: "item",
                          entityId: String((item as { id?: string }).id || ""),
                          label: entityTitle(item),
                        });
                      },
                      onCreateControlledOption: createControlledOption,
                onCreateProject: createNamedProject,
                onRenameControlledOption: (group, option, name) =>
                  renameControlledOption(group, { id: option.id, name: option.name, group }, name),
                onRenameWorkCategory: renameWorkCategory,
                      onCreateSprint: createSprint,
                      onInviteAssigneeEmail: canManageMembers
                        ? async (email: any) => {
                            await inviteWorkspaceMember(email);
                          }
                        : undefined,
                      onOpenFinanceLine: (financeLineId) => {
                        setHighlightFinanceLineId(financeLineId);
                        navigate(`/projects?financeLine=${encodeURIComponent(financeLineId)}`);
                      },
                      onOpenNote: (noteId) => {
                        setSelectedWorkItemId(null);
                        navigate(`/notes?note=${encodeURIComponent(noteId)}`);
                      },
                      onOpenProjectConsole: openProjectRecord,
                      onOpenRecord: (tableId, recordId) => {
                        setSelectedWorkItemId(null);
                        navigate(
                          `/tables/${encodeURIComponent(tableId)}?record=${encodeURIComponent(recordId)}`,
                        );
                      },
                      onSelectItem: (id) => {
                        if (id) openWorkOrRecord(id);
                        else setSelectedWorkItemId(null);
                      },
                      onUpdateSprint: updateSprint,
                      renderRowExtra: renderRowExtra as never,
                      selectedItemId: selectedWorkItemId,
                      sprints,
                      tags: categories,
                      workspaceRecords,
                      workspaceTables: visibleTables,
                    }}
                    members={workspaceMembers}
                    onOpenCollab={(projectId) => navigate(collabProjectPath(projectId))}
                    onOpenItem={(id) => openWorkOrRecord(id)}
                    onUpdateTask={updateProjectTask}
                    projects={projects}
                    tasks={myWorkViewTasks as Array<Record<string, unknown> & { id: string }>}
                    workspaceId={workspace?.id || ""}
                  />
                )}
                onNotice={(msg) => setNotice(msg)}
                onOpenItem={(id) => openWorkOrRecord(id)}
                onUpdateTask={updateProjectTask}
                projects={projects}
                workspaceId={workspace?.id || ""}
              />
            ) : undefined
          }
          doneCount={0}
          dueTodayCount={myWorkTasks.filter((t) => {
            const due = String(t.dueDate || t.targetDate || "").slice(0, 10);
            const today = new Date().toISOString().slice(0, 10);
            return due === today;
          }).length}
          greeting={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${(user?.displayName || "there").split(" ")[0]}.`}
          inboxBadge={inboxFeed.needsActionCount + inboxFeed.unreadDmCount}
          inboxRows={inboxFeed.rows}
          conversations={phoneInboxConversations}
          isAdmin={canManageMembers}
          items={openTasks.map((t) => ({
            id: String(t.id),
            title: entityTitle(t),
            status: String(t.status || ""),
            dueDate: (t.dueDate || t.targetDate || null) as string | null,
            projectId: t.projectId ? String(t.projectId) : null,
          }))}
          keyTaskTitle={null}
          myWorkList={() => (
            <MyWorkViewsSurface
              actorEmail={user?.email || ""}
              actorId={user?.uid || ""}
              actorMemberId={personalActor.memberId || null}
              compact
              listBody={{
                hierarchyTasks: tasks,
                notebookEntries,
                onAddTask: async (...args) => addProjectTask(...args),
                onAsk: (prompt) => {
                  setComposer(prompt);
                  goCenterView("conversation");
                },
                onOpenProjectConsole: openProjectRecord,
                onSelectItem: (id) => {
                  if (id) openWorkOrRecord(id);
                  else setSelectedWorkItemId(null);
                },
                selectedItemId: selectedWorkItemId,
                sprints,
                tags: categories,
                workspaceRecords,
                workspaceTables: visibleTables,
              }}
              members={workspaceMembers}
              onUpdateTask={updateProjectTask}
              projects={projects}
              tasks={myWorkViewTasks as Array<Record<string, unknown> & { id: string }>}
              workspaceId={workspace?.id || ""}
            />
          )}
          notes={notebookEntries.map((n) => ({
            id: String((n as { id?: string }).id || ""),
            title: String((n as { title?: string }).title || "Untitled"),
            visibility: String((n as { visibility?: string }).visibility || "personal"),
            updatedAt: (n as { updatedAt?: unknown }).updatedAt,
            projectId: (n as { projectId?: string | null }).projectId
              ? String((n as { projectId?: string | null }).projectId)
              : null,
          }))}
          onCreate={async ({ kind, title }) => {
            if (kind === "project") {
              openQuickProject();
              return;
            }
            if (kind === "note") {
              if (user?.uid && workspace?.id) {
                const ids = await ensurePersonalNotebook(user.uid, workspace.id);
                const createdId = await createNotebookNote({
                  userId: user.uid,
                  workspaceId: workspace.id,
                  notebookId: ids.notebookId,
                  title: title || "Untitled",
                  contentMarkdown: "",
                });
                navigate(`/notes?note=${encodeURIComponent(String(createdId))}`);
              }
              return;
            }
            if (title) sessionStorage.setItem("certo-quick-capture-seed", title);
            setQuickCaptureOpen(true);
          }}
          onNavigate={(to) => navigate(to)}
          onOpenNavigation={() => setSidebarOpen(true)}
          navigationOpen={sidebarOpen}
          onNotice={(msg) => setNotice(msg)}
          onOpenItem={(id) => openWorkOrRecord(id)}
          onOpenNote={(id) => navigate(`/notes?note=${encodeURIComponent(id)}`)}
          onOpenOdysseus={(prompt) => {
            if (lens.kind === "project" && lens.projectId) {
              const p = projects.find((row) => row.id === lens.projectId);
              void openOdysseusPanel({
                kind: "project",
                entityId: lens.projectId,
                label: prompt || entityTitle(p) || "Project",
              });
              return;
            }
            void openOdysseusPanel({
              kind: "day",
              entityId: null,
              label: prompt || workspace?.name || "Workspace",
            });
          }}
          onOpenProject={(id) => navigate(`/work/projects/${id}`)}
          onSignOut={() => void logOut()}
          onSwitchWorkspace={(id) => {
            const next = workspaces.find((w) => w.id === id);
            if (next) void setWorkspace(next);
          }}
          overdueCount={myWorkTasks.filter((t) => {
            const due = String(t.dueDate || t.targetDate || "").slice(0, 10);
            const today = new Date().toISOString().slice(0, 10);
            return due && due < today && String(t.status || "").toLowerCase() !== "done";
          }).length}
          pathname={location.pathname}
          plannedCount={0}
          projects={projects.map((p) => ({
            id: String(p.id),
            title: entityTitle(p),
            stage: String((p as { stage?: string }).stage || (p as { status?: string }).status || ""),
            health: String((p as { health?: string }).health || ""),
            owner: String(
              (p as { owner?: string }).owner ||
                (p as { ownerName?: string }).ownerName ||
                "",
            ),
            updatedAt: (p as { updatedAt?: unknown }).updatedAt,
            nextCheckpoint: (p as { nextCheckpoint?: unknown }).nextCheckpoint,
          }))}
          tables={visibleTables.map((t) => ({
            id: t.id,
            name: t.name,
            recordCount: t.recordCount,
            icon: t.icon,
          }))}
          userEmail={user?.email || ""}
          userId={user?.uid || ""}
          userName={user?.displayName || user?.email || "You"}
          workspaceId={workspace?.id}
          workspaceName={workspace?.name || "Workspace"}
          workspaces={workspaces.map((w) => ({ id: w.id, name: w.name || w.id }))}
        />
      ) : null}

      {createPortal(
        <OdysseusVoiceCall
          activeProject={primaryProject || activeProject}
          liveSteps={liveOdysseusSteps}
          onApplyPlans={applyVoicePlans}
          onClose={closeVoiceCall}
          onTranscribe={async (blob) => {
            if (!user) return "";
            const token = await user.getIdToken();
            return transcribeVoiceAudio({ token, userId: user.uid, blob });
          }}
          onWrapUp={(transcript) =>
            sendMessage(buildVoiceWrapUpMessage(transcript), {
              voiceSession: true,
              voiceWrapUp: true,
            })
          }
          open={voiceCallOpen}
          projects={projects}
        />,
        document.body,
      )}

      <aside
        className={`do-panel ${panel ? "is-open" : ""} ${panel === "project" ? "is-project-console" : ""}`}
        aria-hidden={!panel}
      >
        <div className="do-panel-head">
          <div>
            <span>
              {panel === "today"
                ? "FOCUS"
                : panel === "projects"
                  ? "CONTEXT"
                  : panel === "project"
                    ? "PROJECT"
                    : panel === "skills"
                      ? "AUTOMATIONS"
                      : panel === "digest"
                        ? "UPDATES"
                        : panel === "workspace" || panel === "settings"
                          ? "ADMIN"
                          : "CONTROL"}
            </span>
            <h2>
              {panel === "today"
                ? "Today"
                : panel === "projects"
                  ? "Conversation context"
                  : panel === "project"
                    ? "Project console"
                    : panel === "skills"
                      ? "Automations"
                      : panel === "digest"
                        ? "Updates"
                        : panel === "workspace"
                          ? getLocale() === "es" ? "Personas y equipos" : "People & teams"
                        : panel === "settings"
                          ? location.pathname.includes("integrations")
                            ? getLocale() === "es" ? "Integraciones y calendarios" : "Integrations & calendars"
                            : location.pathname.includes("preferences")
                              ? getLocale() === "es" ? "Preferencias" : "Preferences"
                              : location.pathname.includes("data")
                                ? getLocale() === "es" ? "Datos y etiquetas" : "Data & labels"
                                : getLocale() === "es" ? "Cuenta y perfil" : "Account & profile"
                          : "Pending changes"}
            </h2>
          </div>
          <button
            aria-label="Close panel"
            onClick={() => setPanel(null)}
            type="button"
          >
            <X size={17} />
          </button>
        </div>

        <div className="do-panel-body">
          {(panel === "settings" || panel === "workspace") && (
            <nav className="cw-settings-nav" aria-label="Settings sections">
              <small>{getLocale() === "es" ? "Espacio" : "Workspace"}</small>
              <button className={panel === "workspace" ? "is-active" : ""} onClick={() => navigate("/workspace")} type="button">{getLocale() === "es" ? "Personas y equipos" : "People & teams"}</button>
              <button className={location.pathname.includes("integrations") ? "is-active" : ""} onClick={() => navigate("/settings/integrations")} type="button">{getLocale() === "es" ? "Integraciones y calendarios" : "Integrations & calendars"}</button>
              <button className={location.pathname === "/settings/data" ? "is-active" : ""} onClick={() => navigate("/settings/data")} type="button">{getLocale() === "es" ? "Datos y etiquetas" : "Data & labels"}</button>
              <small>{getLocale() === "es" ? "Tú" : "You"}</small>
              <button className={location.pathname === "/settings" ? "is-active" : ""} onClick={() => navigate("/settings")} type="button">{getLocale() === "es" ? "Cuenta y perfil" : "Account & profile"}</button>
              <button className={location.pathname === "/settings/preferences" ? "is-active" : ""} onClick={() => navigate("/settings/preferences")} type="button">{getLocale() === "es" ? "Preferencias" : "Preferences"}</button>
            </nav>
          )}
          {panel === "project" &&
            (resolvedConsoleProject || projectConsoleId ? (
              <Suspense fallback={<div className="do-panel-empty">Loading project…</div>}>
              <ProjectRouteLazy
                projectId={String(resolvedConsoleProject?.id || projectConsoleId)}
                conversationId={conversationId}
                costTemplates={costTemplates}
                onStartWorking={startWork}
                knowledgeItems={knowledgeItems}
                onAddRisk={(title: any, patch: any) =>
                  addProjectRisk(
                    String(resolvedConsoleProject?.id || projectConsoleId),
                    title,
                    patch,
                  )
                }
                onAddTask={async (title: any, status: any, patch: any) =>
                  addProjectTask(
                    String(resolvedConsoleProject?.id || projectConsoleId),
                    title,
                    status,
                    patch,
                  )
                }
                onArchiveProject={archiveProject}
                onCreateCostTemplate={createCostTemplate}
                onCreateControlledOption={createControlledOption}
                onCreateProject={createNamedProject}
                onRenameControlledOption={renameControlledOption}
                onRenameWorkCategory={renameWorkCategory}
                onInviteAssigneeEmail={
                  canManageMembers
                    ? async (email: any) => {
                        await inviteWorkspaceMember(email);
                      }
                    : undefined
                }
                onDeleteProject={deleteProject}
                onRestoreProject={restoreProject}
                onPermanentlyDeleteProject={permanentlyDeleteProject}
                onAsk={setComposer}
                onAskOdysseus={(item: any) => {
                  void openOdysseusPanel({
                    kind: "item",
                    entityId: String(item.id),
                    label: entityTitle(item),
                  });
                }}
                onUpdateProject={updateProject}
                onUpdateCostTemplate={updateCostTemplate}
                onUpdateTask={updateProjectTask}
                sprints={sprints.filter(
                  (sprint) =>
                    sprint.projectId ===
                    (resolvedConsoleProject?.id || projectConsoleId),
                )}
                tags={categories}
                workspaceTeams={workspaceTeams}
                workspaceTables={visibleTables}
                onOpenTable={(tableId: any) => {
                  setPanel(null);
                  navigate(`/tables/${encodeURIComponent(tableId)}`);
                }}
                onCreateTableForProject={(projectId: any) => {
                  setPanel(null);
                  openCreateTableWizard(projectId);
                }}
              />
              </Suspense>
            ) : (
              <div className="do-panel-empty">
                <Folder size={20} />
                <strong>No project selected.</strong>
                <span>
                  Choose a project from the sidebar, then open its console.
                </span>
              </div>
            ))}

          {panel === "today" && (
            <>
              <p className="do-panel-intro">
                Only the work that may need your attention now.
              </p>
              <div className="do-panel-list">
                {(isFocusedConversation ? projectTasks : todayTasks)
                  .slice(0, 10)
                  .map((task) => (
                    <button
                      key={task.id}
                      onClick={() =>
                        setComposer(
                          `Help me move this task forward: ${entityTitle(task)}`,
                        )
                      }
                      type="button"
                    >
                      <Circle size={13} />
                      <span>
                        <strong>{entityTitle(task)}</strong>
                        <small>
                          {priorityLabel(task.priority)}
                          {task.projectId
                            ? ` · ${entityTitle(projects.find((project) => project.id === task.projectId))}`
                            : ""}
                        </small>
                      </span>
                      <ChevronRight size={13} />
                    </button>
                  ))}
                {(isFocusedConversation ? projectTasks : todayTasks).length ===
                  0 && (
                  <div className="do-panel-empty">
                    <CheckCircle2 size={20} />
                    <strong>Nothing urgent here.</strong>
                    <span>
                      Use the conversation to decide what deserves focus.
                    </span>
                  </div>
                )}
              </div>
              <button
                className="do-panel-primary"
                onClick={() =>
                  sendMessage(
                    "Plan my day realistically using my current work and available capacity.",
                  )
                }
                type="button"
              >
                <Sparkles size={15} /> Plan with Certo Work
              </button>
            </>
          )}

          {panel === "projects" && (
            <>
              <p className="do-panel-intro">
                A conversation can stay general or focus on one or several
                projects and tasks.
              </p>
              <div className="do-panel-list do-context-options">
                <button
                  className={!isFocusedConversation ? "is-selected" : ""}
                  onClick={() => updateConversationContext([], [], true)}
                  type="button"
                >
                  <Sparkles size={14} />
                  <span>
                    <strong>{ODISEUS_NAME} · general</strong>
                    <small>
                      Coordinate and manage anything in the workspace
                    </small>
                  </span>
                  {!isFocusedConversation ? (
                    <Check size={13} />
                  ) : (
                    <ChevronRight size={13} />
                  )}
                </button>
                <span className="do-context-section-label">Projects</span>
                {activeProjects.map((project) => {
                  const count = openTasks.filter(
                    (task) => task.projectId === project.id,
                  ).length;
                  const selected = directContextProjectIds.includes(project.id);
                  return (
                    <button
                      className={selected ? "is-selected" : ""}
                      key={project.id}
                      onClick={() =>
                        updateConversationContext(
                          selected
                            ? directContextProjectIds.filter(
                                (id) => id !== project.id,
                              )
                            : [...directContextProjectIds, project.id],
                          contextTaskIds,
                        )
                      }
                      type="button"
                    >
                      <Folder size={14} />
                      <span>
                        <strong>{entityTitle(project)}</strong>
                        <small>
                          {count} open task{count === 1 ? "" : "s"}
                        </small>
                      </span>
                      {selected ? <Check size={13} /> : <Plus size={13} />}
                    </button>
                  );
                })}
                <span className="do-context-section-label">Items</span>
                <input
                  aria-label="Find items for this conversation"
                  onChange={(event) => setContextTaskSearch(event.target.value)}
                  placeholder="Find an item"
                  value={contextTaskSearch}
                />
                {openTasks
                  .filter(
                    (task) =>
                      !contextTaskSearch.trim() ||
                      `${entityTitle(task)} ${entityTitle(projects.find((project) => project.id === task.projectId))}`
                        .toLowerCase()
                        .includes(contextTaskSearch.toLowerCase()),
                  )
                  .sort(
                    (left, right) =>
                      Number(contextTaskIds.includes(right.id)) -
                      Number(contextTaskIds.includes(left.id)),
                  )
                  .slice(0, 15)
                  .map((task) => {
                    const selected = contextTaskIds.includes(task.id);
                    return (
                      <button
                        className={selected ? "is-selected" : ""}
                        key={task.id}
                        onClick={() =>
                          updateConversationContext(
                            directContextProjectIds,
                            selected
                              ? contextTaskIds.filter((id) => id !== task.id)
                              : [...contextTaskIds, task.id],
                          )
                        }
                        type="button"
                      >
                        <ListTodo size={14} />
                        <span>
                          <strong>{entityTitle(task)}</strong>
                          <small>
                            {task.projectId
                              ? entityTitle(
                                  projects.find(
                                    (project) => project.id === task.projectId,
                                  ),
                                )
                              : "No project"}
                          </small>
                        </span>
                        {selected ? <Check size={13} /> : <Plus size={13} />}
                      </button>
                    );
                  })}
              </div>
              {routeOrPrimaryProject && (
                <button
                  className="do-panel-primary"
                  onClick={() => openProjectRecord(routeOrPrimaryProject)}
                  type="button"
                >
                  <Folder size={15} /> Open project console
                </button>
              )}
              <button
                className="do-panel-primary"
                onClick={() => setPanel(null)}
                type="button"
              >
                <Check size={15} /> Done
              </button>
              <button
                className="do-panel-secondary"
                onClick={() => {
                  setPanel(null);
                  goCenterView("portfolio");
                }}
                type="button"
              >
                Project portfolio
              </button>
            </>
          )}

          {panel === "skills" && (
            <>
              <p className="do-panel-intro">
                Skills are reusable operating moves. You can invoke them from
                here, from the + menu, or by typing /project wizard.
              </p>
              <div className="do-panel-list do-skill-list">
                {DELIVEREE_SKILLS.map((skill) => (
                  <button
                    key={skill.id}
                    onClick={() => {
                      setPanel(null);
                      openProjectWizard("create");
                    }}
                    type="button"
                  >
                    <WandSparkles size={14} />
                    <span>
                      <strong>{skill.title}</strong>
                      <small>{skill.summary}</small>
                    </span>
                    <ChevronRight size={13} />
                  </button>
                ))}
              </div>
              <div className="do-panel-empty do-skill-next">
                <Sparkles size={20} />
                <strong>One skill first. Good.</strong>
                <span>
                  Project Wizard is the foundation. Later we can add PRD
                  Builder, Sprint Planner, Risk Review, and Codex Handoff as
                  real skills.
                </span>
              </div>
              <OdysseusSchedules onRunNow={(prompt) => sendMessage(prompt)} />
            </>
          )}

          {panel === "digest" && (
            <>
              <p className="do-panel-intro">
                Ask Certo Work for reminders and summaries from the same flow.
                Email delivery is saved as a request until an email service is
                connected.
              </p>
              <div className="do-panel-list">
                <button
                  onClick={() => saveDigestRequest("email_reminder")}
                  type="button"
                >
                  <Mail size={14} />
                  <span>
                    <strong>Email reminder</strong>
                    <small>
                      Draft a reminder from current work and mark delivery as
                      pending integration
                    </small>
                  </span>
                  <ChevronRight size={13} />
                </button>
                <button
                  onClick={() => saveDigestRequest("daily_digest")}
                  type="button"
                >
                  <CalendarDays size={14} />
                  <span>
                    <strong>Daily digest</strong>
                    <small>
                      Prepare today’s tasks, priorities, risks, and follow-ups
                    </small>
                  </span>
                  <ChevronRight size={13} />
                </button>
                <button
                  onClick={() => saveDigestRequest("weekly_summary")}
                  type="button"
                >
                  <ListTodo size={14} />
                  <span>
                    <strong>Weekly summary</strong>
                    <small>
                      Prepare a week-level digest by project, priority, and date
                    </small>
                  </span>
                  <ChevronRight size={13} />
                </button>
              </div>
              <div className="do-panel-empty do-skill-next">
                <ShieldCheck size={20} />
                <strong>No fake sending.</strong>
                <span>
                  Requests are saved now. Actual automatic emails need a
                  configured provider such as Gmail, SendGrid, Resend, or
                  Postmark.
                </span>
              </div>
            </>
          )}

          {panel === "settings" && location.pathname.startsWith("/settings/integrations") ? (
            <div className="do-panel-settings" data-testid="settings-integrations-panel">
              <Integrations />
              <CaptureSettingsPanel
                address={captureAddress}
                busy={captureBusy}
                onEnsureAddress={ensureCaptureAddress}
                onEnsureTeamAddress={ensureTeamCaptureAddress}
                onRotateAlias={rotateCaptureAlias}
                teamAddresses={teamCaptureAddresses}
                userEmail={user?.email}
                userName={user?.displayName}
              />
            </div>
          ) : null}

          {panel === "settings" && !location.pathname.startsWith("/settings/integrations") && (
            <div className="do-panel-settings">
              <nav className="do-admin-tabs" aria-label="Admin sections">
                <button className="is-active" type="button">
                  <Settings size={14} /> Account
                </button>
                <button onClick={() => setPanel("workspace")} type="button">
                  <Users size={14} /> People
                </button>
                <button
                  data-testid="settings-open-integrations"
                  onClick={() => navigate("/settings/integrations")}
                  type="button"
                >
                  <CalendarDays size={14} /> Integrations
                </button>
                <button onClick={() => setPanel("workspace")} type="button">
                  <Inbox size={14} /> Support
                </button>
                <button type="button">
                  <ListTodo size={14} /> Data
                </button>
              </nav>
              {location.pathname === "/settings" && <section className="do-workspace-admin-card" id="settings-profile">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">{tr("Public profile", "Perfil público")}</span>
                  <strong>{tr("Alias and icon", "Nombre e ícono")}</strong>
                </div>
                <p className="do-panel-intro">
                  {tr("Teammates only see your alias and emoji. Your email stays private.", "Tus compañeros solo ven tu nombre y emoji. Tu correo permanece privado.")}
                </p>
                <AliasProfileEditor
                  alias={aliasDraft}
                  emoji={emojiDraft}
                  onAliasChange={setAliasDraft}
                  onEmojiChange={setEmojiDraft}
                />
                <button
                  disabled={!normalizeAlias(aliasDraft)}
                  onClick={saveAliasProfile}
                  type="button"
                >
                  {tr("Save alias", "Guardar nombre")}
                </button>
              </section>}
              {location.pathname === "/settings/preferences" && <section className="do-workspace-admin-card" id="settings-language">
                <div className="do-workspace-admin-head">
                  <strong>{getLocale() === "es" ? "Idioma" : "Language"}</strong>
                </div>
                <p className="do-panel-intro">{getLocale() === "es" ? "Elige el idioma de tu espacio de trabajo." : "Choose the language for your workspace."}</p>
                <select aria-label={getLocale() === "es" ? "Idioma" : "Language"} value={displayLocale} onChange={(event) => {
                  const next = event.target.value as Locale;
                  setLocale(next);
                  setDisplayLocale(next);
                  if (currentWorkspaceMember?.id) {
                    void updateDoc(doc(db, "workspace_members", currentWorkspaceMember.id), { locale: next, updatedAt: serverTimestamp() });
                  }
                }}>
                  <option value="en">English</option>
                  <option value="es">Español</option>
                </select>
              </section>}
              {location.pathname === "/settings/preferences" && !tablesEnabled && (
                <section className="do-workspace-admin-card">
                  <div className="do-workspace-admin-head">
                    <strong>{tr("Tables", "Tablas")}</strong>
                  </div>
                  <p className="do-panel-intro">
                    {tr("Optional. Organize structured information in tables linked to your work.", "Opcional. Organiza información estructurada en tablas vinculadas a tu trabajo.")}
                  </p>
                  <button className="do-button" onClick={() => navigate("/tables")} type="button">
                    {tr("About tables", "Acerca de las tablas")}
                  </button>
                </section>
              )}
              {location.pathname === "/settings/data" && isPureAiWorkspace(workspace) && workspace?.ownerId === user?.uid ? (
                <section className="do-workspace-admin-card" data-testid="pure-ai-clear-projects">
                  <div className="do-workspace-admin-head">
                    <span className="do-kicker">Pure AI portfolio</span>
                    <strong>Pricing sync &amp; clear</strong>
                  </div>
                  <p className="do-panel-intro">
                    Sync from Pricing_Data_Portafolio_IA_2026 (TRANSACTIONS BY PROJECT): fuzzy-match
                    projects, map BPO→delivery / Client→client, replace finance cost lines, create
                    missing projects, and prefix unmatched Certo projects with X. Clear deletes all
                    projects first if you need a clean slate. My Work without a project stays.
                    El acceso de Regina/César/Rafael/Edgar está en el recuadro azul de arriba.
                  </p>
                  <div className="do-inline-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="do-button"
                      data-testid="pure-ai-pricing-sync-btn"
                      disabled={pricingSyncBusy || clearPureAiBusy || portfolioFollowersBusy}
                      onClick={() => void syncPureAiPricingFromSheet()}
                      type="button"
                    >
                      <Receipt size={14} />
                      {pricingSyncBusy
                        ? "Syncing…"
                        : `Sync pricing (${pricingPortfolioProjectCount()} projects)`}
                    </button>
                    <button
                      className="do-button"
                      data-testid="pure-ai-clear-projects-btn"
                      disabled={clearPureAiBusy || pricingSyncBusy || portfolioFollowersBusy}
                      onClick={() => void clearPureAiPortfolioProjects()}
                      type="button"
                    >
                      <Trash2 size={14} />
                      {clearPureAiBusy ? "Clearing…" : "Delete all Pure AI projects"}
                    </button>
                  </div>
                </section>
              ) : null}
              {location.pathname === "/settings/data" && canManageMembers ? (
                <section className="do-workspace-admin-card" data-testid="restore-creator-assignees">
                  <div className="do-workspace-admin-head">
                    <span className="do-kicker">Data repair</span>
                    <strong>
                      {getLocale() === "es" ? "Restaurar creators como assignees" : "Restore creator assignees"}
                    </strong>
                  </div>
                  <p className="do-panel-intro">
                    {getLocale() === "es"
                      ? "Parchea tareas con createdBy pero sin assignee. Ya no corre en cada snapshot — solo on-demand."
                      : "Patches tasks that have createdBy but no assignee. No longer runs on every snapshot — on-demand only."}
                  </p>
                  <button
                    className="do-button"
                    data-testid="restore-creator-assignees-btn"
                    disabled={restoreCreatorAssigneesBusy}
                    onClick={() => void restoreCreatorAssigneesOnDemand()}
                    type="button"
                  >
                    <Users size={14} />
                    {restoreCreatorAssigneesBusy
                      ? getLocale() === "es"
                        ? "Restaurando…"
                        : "Restoring…"
                      : getLocale() === "es"
                        ? "Restaurar creators"
                        : "Restore creators"}
                  </button>
                </section>
              ) : null}
              {location.pathname === "/settings" && <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Account security</span>
                  <strong>{user?.email || "Signed-in account"}</strong>
                </div>
                <p className="do-panel-intro">
                  {passwordProviderMessage(
                    user?.providerData.map((provider) => provider.providerId),
                  )}
                </p>
                <button
                  disabled={
                    !canChangePasswordForProvider(
                      user?.providerData.map((provider) => provider.providerId),
                    )
                  }
                  onClick={requestPasswordReset}
                  type="button"
                >
                  Send password reset
                </button>
              </section>}
              {location.pathname === "/settings/preferences" && <section className="do-settings-appearance">
                <div>
                  <span>{tr("Appearance", "Apariencia")}</span>
                  <h2>{tr("Text size", "Tamaño del texto")}</h2>
                  <p>
                    {tr("Choose how dense or readable Certo Work feels on this device.", "Elige la densidad y legibilidad de Certo Work en este dispositivo.")}
                  </p>
                </div>
                <TextSizeControl />
              </section>}
              {location.pathname === "/settings/preferences" && isAssistantAccessUiEnabled() && user && workspace ? (
                <AssistantAccessPanel
                  getIdToken={() => user.getIdToken()}
                  workspaceId={workspace.id}
                  workspaceName={workspace.name || "Workspace"}
                />
              ) : null}
              {location.pathname === "/settings/preferences" && <AppleWidgetSettings
                busy={widgetBusy}
                enabled={Boolean(widgetToken)}
                error={widgetError}
                onEnable={() => void enableAppleWidget()}
                onRevoke={() => void revokeAppleWidget()}
                token={widgetToken}
              />}
              {location.pathname === "/settings/data" && <ControlledListsSettings
                categories={categories}
                onBack={() => setPanel(null)}
                onCreateOption={createControlledOption}
                onDeleteOption={deleteControlledOption}
                onRenameOption={renameControlledOption}
                projects={projects}
                tasks={tasks}
              />}
              {location.pathname === "/settings/data" && <details className="cw-admin-disclosure">
                <summary>Labs <span>Available workspace modules</span></summary>
                <FeatureLabsPanel onOpen={(path) => navigate(path)} />
              </details>}
            </div>
          )}

          {panel === "workspace" && (
            <>
              <nav className="do-admin-tabs" aria-label="Admin sections">
                <button onClick={() => setPanel("settings")} type="button">
                  <Settings size={14} /> Account
                </button>
                <button className="is-active" type="button">
                  <Users size={14} /> People
                </button>
                <button type="button">
                  <Inbox size={14} /> Support
                </button>
                <button onClick={() => setPanel("settings")} type="button">
                  <ListTodo size={14} /> Data
                </button>
              </nav>
              <p className="do-panel-intro">Invite people, manage access, and organize teams in {workspace?.name || "this workspace"}.</p>

              <details className="cw-admin-disclosure">
                <summary>Workspace details <span>Rename, switch, or create a workspace</span></summary>
              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Current workspace</span>
                  <strong>{workspace?.name || "Workspace"}</strong>
                </div>
                <label>
                  Workspace name
                  <input
                    onChange={(event) =>
                      setWorkspaceNameDraft(event.target.value)
                    }
                    onKeyDown={(event) =>
                      event.key === "Enter" && updateWorkspaceProfile()
                    }
                    value={workspaceNameDraft}
                  />
                </label>
                <button onClick={updateWorkspaceProfile} type="button">
                  Save workspace
                </button>
              </section>

              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Switch</span>
                  <strong>
                    {workspaces.length}/{WORKSPACE_LIMIT} workspaces
                  </strong>
                </div>
                <div className="do-workspace-switcher-list">
                  {workspaces.map((item) => (
                    <button
                      className={item.id === workspace?.id ? "is-active" : ""}
                      key={item.id}
                      onClick={() =>
                        item.id !== workspace?.id && setWorkspace(item)
                      }
                      type="button"
                    >
                      <span className="do-avatar">{initials(item.name)}</span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {item.ownerId === user?.uid ? "Owner" : "Member"}
                        </small>
                      </span>
                      {item.id === workspace?.id ? (
                        <Check size={13} />
                      ) : (
                        <ChevronRight size={13} />
                      )}
                    </button>
                  ))}
                </div>
                {canManageMembers ? (
                  <button
                    data-testid="settings-start-clean"
                    onClick={() => setCleanSlateOpen(true)}
                    type="button"
                  >
                    Start clean
                  </button>
                ) : null}
                <div className="do-workspace-create-row">
                  <input
                    disabled={!canCreateWorkspace(workspaces.length)}
                    onChange={(event) =>
                      setNewWorkspaceName(event.target.value)
                    }
                    onKeyDown={(event) =>
                      event.key === "Enter" && createWorkspace()
                    }
                    placeholder={
                      canCreateWorkspace(workspaces.length)
                        ? "New workspace name"
                        : "Workspace limit reached"
                    }
                    value={newWorkspaceName}
                  />
                  <button
                    disabled={
                      !newWorkspaceName.trim() ||
                      !canCreateWorkspace(workspaces.length)
                    }
                    onClick={createWorkspace}
                    type="button"
                  >
                    <Plus size={13} /> Create
                  </button>
                </div>
              </section>
              </details>

              {canManageMembers && (
              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Invite</span>
                  <strong>Access control</strong>
                </div>
                {!emailInvitesConfigured && (
                  <p className="do-invite-delivery-banner is-warn">
                    Email invitations are unavailable right now. You can still create an invite and copy its link to share directly.
                  </p>
                )}
                {emailInvitesConfigured && (
                  <p className="do-invite-delivery-banner">
                    Invitations expire after 7 days. Pending invites show delivery status and offer reminders or a new link.
                  </p>
                )}
                <div className="do-workspace-create-row">
                  <input
                    onChange={(event) => setInviteEmail(event.target.value)}
                    onKeyDown={(event) =>
                      event.key === "Enter" && inviteWorkspaceMember()
                    }
                    placeholder="person@company.com"
                    value={inviteEmail}
                  />
                  <select
                    aria-label="Invite role"
                    onChange={(event) =>
                      setInviteRole(
                        event.target.value as "admin" | "member" | "viewer",
                      )
                    }
                    value={inviteRole}
                  >
                    {WORKSPACE_ROLES.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={!inviteEmail.trim()}
                    onClick={() => void inviteWorkspaceMember()}
                    type="button"
                  >
                    Invite
                  </button>
                </div>
                <div className="do-role-help">
                  {WORKSPACE_ROLES.map((role) => (
                    <span key={role.value}>
                      <strong>{role.label}</strong>
                      {role.help}
                    </span>
                  ))}
                </div>
              </section>
              )}

              {canGrantPureAiFollowers ? (
                <section className="do-workspace-admin-card" data-testid="pure-ai-grant-followers-workspace">
                  <div>
                    <strong>{getLocale() === "es" ? "Acceso al portafolio Pure AI" : "Pure AI portfolio access"}</strong>
                    <p>{getLocale() === "es" ? "Actualiza el acceso de Regina, César, Rafael y Edgar a los proyectos de Pure AI." : "Refresh Regina, César, Rafael and Edgar's access to Pure AI projects."}</p>
                  </div>
                  <button
                    className="do-button do-pure-ai-followers-btn"
                    data-testid="pure-ai-grant-followers-btn"
                    disabled={portfolioFollowersBusy || pricingSyncBusy || clearPureAiBusy}
                    onClick={() => void grantPureAiAdminFollowers()}
                    type="button"
                  >
                    <Users size={14} />
                    {portfolioFollowersBusy
                      ? getLocale() === "es" ? "Actualizando…" : "Updating…"
                      : getLocale() === "es" ? "Actualizar acceso" : "Refresh access"}
                  </button>
                </section>
              ) : null}

              {(canOperateInvoiceQueue || canManageMembers) && <details className="cw-admin-disclosure">
                <summary>Other workspace tools <span>Invoices and SupportOps</span></summary>
              {canOperateInvoiceQueue && (
              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Invoices</span>
                  <strong>
                    {pendingInvoiceQueue.length} ready to push
                    {" · "}
                    {invoiceDocuments.filter((item) => isInvoiceOverdue(item)).length} overdue
                  </strong>
                </div>
                <p className="do-panel-intro">
                  Push pending project invoices into the AP queue. Finance marks billed, sent,
                  approved, paid, rejected, void, or problem. Clients can confirm payment from a portal link.
                </p>
                <button onClick={() => navigate("/invoices")} type="button">
                  Open invoice queue
                </button>
              </section>
              )}

              {canManageMembers && (
              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Requests · earlier reports</span>
                  <strong>
                    {feedbackReports.filter((item) => isOpenFeedback(item.status)).length} open
                    {" "}report
                    {feedbackReports.filter((item) => isOpenFeedback(item.status)).length === 1 ? "" : "s"}
                  </strong>
                </div>
                <p className="do-panel-intro">
                  Review reports created before the unified Requests inbox and convert accepted ones into backlog PBIs.
                </p>
                <button
                  onClick={() => navigate("/requests/reports")}
                  type="button"
                >
                  Open earlier reports
                </button>
              </section>
              )}
              </details>}

              {isBetaApprover && <details className="cw-admin-disclosure" open={accessRequests.length > 0}>
              <summary>Beta access <span>{accessRequests.length} pending</span></summary>
              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Beta access</span>
                  <strong>
                    {accessRequests.length} pending request
                    {accessRequests.length === 1 ? "" : "s"}
                  </strong>
                </div>
                <p className="do-panel-intro">
                  People who request beta access by email appear here. Approve
                  only the users you want to join the current workspace.
                </p>
                <div className="do-member-list do-access-request-list">
                  {accessRequests.map((request) => (
                    <article key={request.id}>
                      <span className="do-avatar">
                        {request.displayName?.trim()
                          ? initials(request.displayName)
                          : "?"}
                      </span>
                      <div>
                        <strong>
                          {normalizeAlias(request.displayName) ||
                            (canSeeMemberEmails
                              ? normalizeInviteEmail(request.email || request.emailLower || "")
                              : "") ||
                            "Pending user"}
                        </strong>
                        <small>
                          {canSeeMemberEmails
                            ? normalizeInviteEmail(request.email || request.emailLower || "") || "No email"
                            : "Access request"}
                          {" · "}
                          {request.provider || "email/password"} ·{" "}
                          {timeAgo(request.requestedAt || request.updatedAt)}
                        </small>
                      </div>
                      <select
                        aria-label={`Approval role for ${request.email || "request"}`}
                        defaultValue="member"
                        onChange={(event) => {
                          const value = event.target.value as
                            | "admin"
                            | "member"
                            | "viewer";
                          event.currentTarget.dataset.role = value;
                        }}
                      >
                        {WORKSPACE_ROLES.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                      <div className="do-access-request-actions">
                        <button
                          onClick={(event) => {
                            const role =
                              (event.currentTarget.parentElement
                                ?.previousElementSibling as HTMLSelectElement | null)
                                ?.value || "member";
                            approveAccessRequest(
                              request,
                              role as "admin" | "member" | "viewer",
                            );
                          }}
                          type="button"
                        >
                          Approve
                        </button>
                        <button
                          className="is-danger"
                          onClick={() => rejectAccessRequest(request)}
                          type="button"
                        >
                          Reject
                        </button>
                      </div>
                    </article>
                  ))}
                  {accessRequests.length === 0 && (
                    <div className="do-panel-empty">
                      <ShieldCheck size={20} />
                      <strong>No pending beta requests.</strong>
                      <span>
                        New email/password requests will appear here for
                        approval.
                      </span>
                    </div>
                  )}
                </div>
              </section>
              </details>}

              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Members</span>
                  <strong>{directoryMembers.length} people</strong>
                </div>
                <div className="do-member-list">
                  {directoryMembers.map((member) => {
                    const isOwner =
                      isWorkspaceOwnerRole(member.role) ||
                      member.userId === workspace?.ownerId;
                    const email = memberVisibleEmail(member, canSeeMemberEmails);
                    const label = memberManageLabel(member, canSeeMemberEmails);
                    return (
                      <article key={member.id}>
                        <span className="do-member-avatar">
                          {memberAvatar(member)}
                        </span>
                        <div className="do-member-identity">
                          <strong data-testid="member-directory-name">{label}</strong>
                          <small>
                            {memberStatusLabel(member.status)}
                            {member.userId === user?.uid ? " · You" : ""}
                            {email && email !== label.toLowerCase() ? ` · ${email}` : ""}
                          </small>
                        </div>
                        <div className="do-member-actions">
                          {isOwner ? (
                            <em>Owner</em>
                          ) : (
                            <select
                              aria-label={`Role for ${label}`}
                              onChange={(event) =>
                                updateMemberRole(
                                  member,
                                  event.target.value as
                                    | "admin"
                                    | "member"
                                    | "viewer",
                                )
                              }
                              value={String(member.role || "member")}
                            >
                              {WORKSPACE_ROLES.map((role) => (
                                <option key={role.value} value={role.value}>
                                  {role.label}
                                </option>
                              ))}
                            </select>
                          )}
                          {!isOwner && canManageMembers && (
                            <>
                              <label className="do-member-finance">
                                <input
                                  checked={Boolean(member.financeAccess)}
                                  onChange={() => toggleMemberFinanceAccess(member)}
                                  type="checkbox"
                                />
                                Finance
                              </label>
                              <button
                                className="do-member-remove"
                                onClick={() => removeWorkspaceMember(member)}
                                type="button"
                              >
                                <UserMinus size={13} /> Remove
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {directoryMembers.length === 0 && (
                    <div className="do-panel-empty">
                      <Users size={20} />
                      <strong>No members yet.</strong>
                      <span>
                        Invite your team to assign work and collaborate by
                        workspace.
                      </span>
                    </div>
                  )}
                </div>
                <div className="do-pending-invites">
                  <div className="do-workspace-admin-head">
                    <span className="do-kicker">Pending acceptance</span>
                    <strong>{pendingInvites.length} waiting to join</strong>
                  </div>
                  {pendingInvites.length > 0 && (
                    <p className="do-invite-delivery-banner">
                      These people were invited by email and have not accepted yet.
                      Names in Teams or on tasks are not the same as a pending invite.
                    </p>
                  )}
                  {pendingInvites.map((row) => {
                    const invite = row.invite;
                    const delivery = inviteDeliveryLabel(
                      row.deliveryStatus || invite?.emailDeliveryStatus,
                      invite?.emailDeliveryError,
                    );
                    const due = dueInviteReminder(invite);
                    const remindersSent = Number(invite?.reminderCount || 0) || 0;
                    return (
                      <article className="do-pending-invite-row" key={row.key}>
                        <div>
                          <strong>
                            {canSeeMemberEmails ? row.email : "Pending invite"}
                          </strong>
                          <small>
                            {roleLabel(row.role)} · Pending acceptance
                            {canSeeMemberEmails ? ` · ${delivery}` : ""}
                            {remindersSent > 0 ? ` · ${remindersSent} reminder${remindersSent === 1 ? "" : "s"}` : ""}
                            {due ? ` · reminder due (${due.kind.replace(/_/g, " ")})` : ""}
                            {invite && inviteIsExpired(invite) ? " · expired" : ""}
                          </small>
                          {canSeeMemberEmails && invite?.emailDeliveryError ? (
                            <small className="do-invite-delivery-error">{invite.emailDeliveryError}</small>
                          ) : null}
                        </div>
                        {canManageMembers && (
                          <div className="do-pending-invite-actions">
                            <button
                              onClick={() => void resendWorkspaceInvite(row)}
                              type="button"
                            >
                              <Mail size={13} /> Resend
                            </button>
                            <button
                              onClick={() => void confirmInviteDelivery(row)}
                              type="button"
                            >
                              Confirm delivery
                            </button>
                            {invite?.inviteToken && (
                              <button
                                onClick={() => void copyInviteLink(invite)}
                                type="button"
                              >
                                Copy link
                              </button>
                            )}
                            <button
                              onClick={() => void copyInviteMessage(invite || { email: row.email })}
                              type="button"
                            >
                              Copy message
                            </button>
                            <button
                              className="do-member-remove"
                              onClick={() =>
                                invite
                                  ? revokeWorkspaceInvite(invite)
                                  : row.member
                                    ? removeWorkspaceMember(row.member)
                                    : undefined
                              }
                              type="button"
                            >
                              Remove invite
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                  {pendingInvites.length === 0 && (
                    <div className="do-panel-empty">
                      <Mail size={20} />
                      <strong>No pending invites.</strong>
                      <span>New invites show the person’s email here until they join.</span>
                    </div>
                  )}
                </div>
                {assignedWithoutInvite.length > 0 && (
                  <div className="do-orphan-assignees">
                    <div className="do-workspace-admin-head">
                      <span className="do-kicker">Assigned without invite</span>
                      <strong>{assignedWithoutInvite.length} names</strong>
                    </div>
                    <p className="do-invite-delivery-banner is-warn">
                      These names appear on work items, but they were never invited by email.
                      That is why Luis / Werlyn / Miranda-style names can show up with no “pending invite”
                      and no inbox message — assignment alone does not send mail. Invite each person with their real email below.
                    </p>
                    <ul className="do-orphan-assignee-list">
                      {assignedWithoutInvite.map((name) => (
                        <li key={name}>
                          <strong>{name}</strong>
                          <button
                            onClick={() => {
                              setInviteEmail("");
                              setNotice(
                                `Enter ${name}'s email in Invite above, then click Invite so they get the Certo Work email and appear under Pending invites.`,
                              );
                            }}
                            type="button"
                          >
                            Needs email invite
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section className="do-workspace-admin-card">
                <div className="do-workspace-admin-head">
                  <span className="do-kicker">Teams</span>
                  <strong>{workspaceTeams.length} teams</strong>
                </div>
                <p className="do-invite-delivery-banner">
                  Group people by team to organize project ownership and collaboration.
                </p>
                <div className="do-workspace-create-row">
                  <input
                    onChange={(event) => setNewTeamName(event.target.value)}
                    onKeyDown={(event) =>
                      event.key === "Enter" && createWorkspaceTeam()
                    }
                    placeholder="Engineering, Ops, Leadership…"
                    value={newTeamName}
                  />
                  <button
                    disabled={!newTeamName.trim()}
                    onClick={createWorkspaceTeam}
                    type="button"
                  >
                    <Plus size={13} /> Team
                  </button>
                </div>
                <div className="do-team-list">
                  {workspaceTeams.map((team) => {
                    const emailNamed = isEmailNamedTeam(team);
                    return (
                    <article className={emailNamed ? "is-email-named-team" : undefined} key={team.id}>
                      <strong>{team.name || "Team"}</strong>
                      <small>
                        {emailNamed
                          ? "Looks like an email, not a team — convert to invite"
                          : `${(team.memberEmails || []).length} member${
                              (team.memberEmails || []).length === 1 ? "" : "s"
                            }`}
                      </small>
                      {emailNamed && canManageMembers ? (
                        <div className="do-pending-invite-actions">
                          <button
                            onClick={() => void convertEmailNamedTeamToInvite(team)}
                            type="button"
                          >
                            <Mail size={13} /> Convert to invite
                          </button>
                          <button
                            className="do-member-remove"
                            onClick={() => void removeWorkspaceTeam(team)}
                            type="button"
                          >
                            Remove mistaken team
                          </button>
                        </div>
                      ) : (
                      <div>
                        {workspaceMembers
                          .filter(
                            (member) =>
                              String(member.status || "active") !== "removed" &&
                              !isInvitedMember(member),
                          )
                          .map((member) => {
                            const email = normalizeInviteEmail(
                              member.email || member.emailLower || "",
                            );
                            const selected = (team.memberEmails || [])
                              .map((item) => normalizeInviteEmail(item))
                              .includes(email);
                            return (
                              <button
                                className={selected ? "is-selected" : ""}
                                key={`${team.id}-${member.id}`}
                                onClick={() => toggleTeamMember(team, member)}
                                type="button"
                              >
                                {memberManageLabel(member, canSeeMemberEmails)}
                              </button>
                            );
                          })}
                      </div>
                      )}
                    </article>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {panel === "approvals" && (
            <>
              <p className="do-panel-intro">
                Nothing enters your workspace until you say so.
              </p>
              <div className="do-approval-list">
                {reviewItems.map((item) => {
                  const duplicateProject =
                    String(item.type || "") === "project"
                      ? findMatchingProject(
                          projects,
                          item.proposed || {},
                          item.projectId || primaryProject?.id || "",
                        )
                      : null;
                  const displayType = duplicateProject
                    ? "project_update"
                    : item.type || "change";
                  const displayTitle = duplicateProject
                    ? `Update existing project: ${duplicateProject.title || duplicateProject.name || item.title}`
                    : item.title;
                  const displayReason = duplicateProject
                    ? "Certo Work recognized that this project already exists. Applying this will update the current project record, not create a duplicate."
                    : item.why || item.action || "Proposed in conversation";
                  return (
                    <div className="do-approval-item" key={item.id}>
                      <span className="do-kicker">{displayType}</span>
                      <strong>{displayTitle}</strong>
                      <p>{displayReason}</p>
                      <div>
                        <button
                          onClick={() => processReview(item, "dismiss")}
                          type="button"
                        >
                          Discard
                        </button>
                        <button
                          onClick={() => {
                            setPanel(null);
                            setComposer(
                              `Edit this pending change before applying it: ${displayTitle}\n\n${displayReason}`,
                            );
                          }}
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => processReview(item, "approve")}
                          type="button"
                        >
                          <Check size={13} /> Apply
                        </button>
                      </div>
                    </div>
                  );
                })}
                {reviewItems.length === 0 && (
                  <div className="do-panel-empty">
                    <CheckCircle2 size={20} />
                    <strong>No pending changes.</strong>
                    <span>
                      New suggestions will appear here before they change your
                      workspace.
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {judgment && panel === "today" && judgment.signals.length > 0 && (
          <div className="do-panel-judgment">
            <ShieldCheck size={15} />
            <span>
              <strong>
                {judgment.verdict === "stop"
                  ? "A conflict needs attention"
                  : "A planning signal"}
              </strong>
              <small>{judgment.signals[0].detail}</small>
            </span>
          </div>
        )}
      </aside>

      {cleanSlateOpen && (
        <div
          aria-label="Start clean Certo Work"
          aria-modal="true"
          className="do-clean-layer"
          role="dialog"
        >
          <section className="do-clean-modal">
            <header>
              <span className="do-kicker">Clean start</span>
              <h2>Reset Certo Work content</h2>
              <button
                aria-label="Close clean start"
                onClick={() => setCleanSlateOpen(false)}
                type="button"
              >
                <X size={17} />
              </button>
            </header>
            <p>
              This clears your current Certo Work records: projects, work items,
              tags, conversations, knowledge, pending changes, habits, workouts,
              reports, and delivery records. Your sign-in stays active.
            </p>
            <div className="do-clean-counts">
              <span>
                <strong>{projects.length}</strong> projects
              </span>
              <span>
                <strong>{tasks.length}</strong> items
              </span>
              <span>
                <strong>{conversations.length}</strong> conversations
              </span>
              <span>
                <strong>{reviewItems.length}</strong> pending
              </span>
            </div>
            <label>
              Type CLEAR to confirm
              <input
                autoFocus
                onChange={(event) => setCleanConfirmText(event.target.value)}
                value={cleanConfirmText}
              />
            </label>
            <footer>
              <button onClick={() => setCleanSlateOpen(false)} type="button">
                Cancel
              </button>
              <button
                disabled={
                  cleanConfirmText.trim().toUpperCase() !== "CLEAR" || cleaning
                }
                onClick={resetWorkspaceData}
                type="button"
              >
                {cleaning ? "Clearing..." : "Start clean"}
              </button>
            </footer>
          </section>
        </div>
      )}

      <ModalHost
        contextProject={routeOrPrimaryProject}
        projects={activeProjects}
        onCreateProject={createProjectFromWizard}
        onCreateQuickProject={createQuickProject}
        onUpdateProject={updateProjectFromWizard}
        onCreateMagicProject={createMagicProject}
      />
      <CreateTableWizard
        open={createTableWizardOpen}
        initialProjectId={createTableProjectId}
        onClose={() => {
          setCreateTableWizardOpen(false);
          setCreateTableProjectId(null);
        }}
        onCreated={(table) => {
          setWorkspaceTables((current) =>
            current.some((row) => row.id === table.id)
              ? current
              : [table, ...current],
          );
          setCreateTableWizardOpen(false);
          setCreateTableProjectId(null);
          navigate(`/tables/${encodeURIComponent(table.id)}`);
          setSidebarOpen(false);
        }}
      />
      {systemTemplateGalleryOpen && workspace && user ? (
        <div
          className="cw-tables-modal-scrim"
          data-testid="system-template-modal"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(31,36,48,.4)",
            zIndex: 90,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 16,
              maxWidth: 840,
              width: "100%",
              maxHeight: "90vh",
              overflow: "auto",
              boxShadow: "0 16px 48px rgba(31,36,48,.18)",
            }}
          >
            <SystemTemplateGallery
              workspaceId={workspace.id}
              userId={user.uid}
              onClose={() => setSystemTemplateGalleryOpen(false)}
              onProvisioned={(tableIds, dashboardId) => {
                const first = Object.values(tableIds)[0];
                if (first) navigate(`/tables/${encodeURIComponent(first)}`);
                else if (dashboardId) navigate(`/dashboards/${encodeURIComponent(dashboardId)}`);
                setSystemTemplateGalleryOpen(false);
                setSidebarOpen(false);
              }}
            />
          </div>
        </div>
      ) : null}

      {needsAlias && (
        <div className="do-alias-gate" role="dialog" aria-modal="true" aria-label="Choose a public alias">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveAliasProfile();
            }}
          >
            <span className="do-kicker">Required</span>
            <h2>Choose a public alias</h2>
            <p>
              Teammates assign work using your alias and icon. Your email stays
              private and will not be shown in Certo Work.
            </p>
            <AliasProfileEditor
              alias={aliasDraft}
              emoji={emojiDraft}
              onAliasChange={setAliasDraft}
              onEmojiChange={setEmojiDraft}
            />
            <button disabled={!normalizeAlias(aliasDraft)} type="submit">
              Save alias and continue
            </button>
          </form>
        </div>
      )}
    </div>
  );

  return (
    <RoutineHostProvider>
      {activeStartWork && !onCollab && <Suspense fallback={null}>
        <StartWorkingDialogLazy
          key={startWorkSessionKey}
          sessionKey={startWorkSessionKey}
          scopeLabel={activeStartWork.label || (activeStartWork.projectId ? tr("Project", "Proyecto") : tr("My Work", "Mi trabajo"))}
          items={tasks.filter(isInFocusScope)}
          hierarchyItems={tasks.filter(item => item.workspaceId === activeStartWork.workspaceId && !isCertoRunItem(item))}
          projects={projects.filter(project => project.workspaceId === activeStartWork.workspaceId)}
          events={calendarEventsForAi}
          calendarConnected={startWorkCalendarAccounts.length > 0}
          request={requestFocusSuggestion}
          onApply={applyFocusChange}
          onOpenItem={id => { setStartWorkScope(null); openWorkOrRecord(id); }}
          onClose={() => setStartWorkScope(null)}
        />
      </Suspense>}
      {workOpened ? (
        <div aria-hidden={onCollab} className="do-product-pane" hidden={onCollab}>
          {workPane}
        </div>
      ) : null}
      {collabOpened ? (
        <div aria-hidden={!onCollab} className="do-product-pane" hidden={!onCollab}>
          <CollabArea
            projectId={collabProjectIdFromLocation(location.pathname, location.search)}
            workspaceId={workspace?.id}
            workspaceName={workspace?.name}
            userId={user?.uid}
            userName={user?.displayName || user?.email?.split("@")[0] || undefined}
            onOpenOdysseus={() => void openOdysseusPanel()}
          />
        </div>
      ) : null}
    </RoutineHostProvider>
  );
}
