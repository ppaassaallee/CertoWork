import { useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, useLocation, useNavigate } from "react-router-dom";
import { RequestsCenter } from "../../src/components/RequestsCenter";
import { InvoiceCenter } from "../../src/components/InvoiceCenter";
import { WorkspaceNavigation } from "../../src/features/shell/WorkspaceNavigation";
import { WorkspaceViewNav } from "../../src/components/ui/WorkspacePage";
import { ApprovalsPage } from "../../src/features/approvals/ApprovalsPage";
import { ProjectPageHeader } from "../../src/features/projects/chrome/ProjectPageChrome";
import { PhoneAppChrome } from "../../src/mobile/PhoneAppChrome";
import { MobileChromeProvider } from "../../src/mobile/MobileChromeContext";
import { resolveDelivereeLens, showsWorkspaceItemDialog } from "../../src/lib/delivereeRoutes";
import { activeWorkspaceDestination, usesPhoneHomeLayout } from "../../src/lib/workspaceNavigation";
import { setLocale } from "../../src/lib/i18n";
import { WorkFocusView } from "../../src/features/work-focus/WorkFocus";
import { nextFocusIds } from "../../src/features/work-focus/model";
import type { FocusItem } from "../../src/features/work-focus/model";
import { QuickWork } from "../../src/features/quick-work/QuickWork";
import { ItemModal } from "../../src/features/items/ItemModal";
import { GroupedItemsList } from "../../src/features/lists/GroupedItemsList";
import "../../src/index.css";
import "../../src/mobile/ui/mobile-ui.css";
import "../../src/mobile/phone-shell.css";

setLocale(new URLSearchParams(location.search).get("locale") === "es" ? "es" : "en");
const tickets = [
  { id: "a", key: "RQ-1", title: "Update client access", requesterName: "Ana M.", ticketStatus: "new" },
  { id: "b", key: "RQ-2", title: "Confirm delivery date", requesterName: "Ben T.", ticketStatus: "waiting" },
  { id: "c", key: "RQ-3", title: "Resolve duplicate import", requesterName: "Claire C.", ticketStatus: "resolved" },
];
const none = () => undefined;
const focusItems = [
  { id: "epic", title: "Platform launch", workItemType: "epic", workspaceId: "w", projectId: "platform" },
  { id: "feature", title: "Onboarding flow", workItemType: "feature", parentId: "epic", workspaceId: "w" },
  { id: "pbi", title: "Account setup", workItemType: "pbi", parentId: "feature", workspaceId: "w" },
  { id: "subtask", title: "Write help copy", workItemType: "subtask", parentId: "pbi", workspaceId: "w" },
  ...Array.from({ length: 30 }, (_, i) => ({ id: `other-${i}`, title: `Work item ${i}`, workspaceId: "w", workItemType: "task" })),
  { id: "foreign", title: "Private other tenant", workspaceId: "unrelated" },
];

function Fixture() {
  const { pathname, search } = useLocation();
  const lens = resolveDelivereeLens(pathname);
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(new URLSearchParams(search).get("ticket"));
  const [sent, setSent] = useState("");
  const [view, setView] = useState("active");
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [openDetail, setOpenDetail] = useState("");
  const [quickItems, setQuickItems] = useState<FocusItem[]>([
    { id:"call", title:"Return a call", workspaceId:"w", estimateHours:2/60 },
    { id:"pickup", title:"Pick up the parcel", workspaceId:"w", gtdContext:"@errands" },
    { id:"renew", title:"Renew the pass", workspaceId:"w", quickActionKind:"reminder", dueDate:"2099-01-01" },
    { id:"vendor", title:"Check vendor reply", workspaceId:"w" },
  ]);
  const phone = matchMedia("(max-width: 760px)").matches;
  const usePhone = phone && usesPhoneHomeLayout(pathname, search);
  const allowRun = new URLSearchParams(location.search).get("role") === "run-fixture";
  const active = activeWorkspaceDestination(lens, search, { runAllowed: allowRun });
  const detail = [...quickItems, ...focusItems].find(item => item.id === openDetail);
  const groupedMyWork = lens.kind === "my-work" && new URLSearchParams(search).has("grouped");
  return (
    <div className={`do-shell ${phone ? "is-mobile-core" : ""} ${usePhone ? "is-phone-shell" : ""}`}>
      <aside className={`do-sidebar ${navOpen ? "is-open" : ""}`} id="workspace-sidebar">
        <div className="do-panel-col">
          <div className="do-brand-row"><strong>Northwind Studio</strong></div>
          <div className="do-sidebar-scroll">
            <WorkspaceNavigation active={active} badges={{ requests: <em className="do-nav-badge">2</em> }} onNavigate={() => setNavOpen(false)} />
          </div>
        </div>
      </aside>
      {usePhone ? (
        <MobileChromeProvider>
          <div className="m-root m-phone-overlay">
            <PhoneAppChrome
              onNavigate={navigate}
              onOpenCreate={none}
              onOpenNavigation={() => setNavOpen(true)}
              navigationOpen={navOpen}
              onOpenOdysseus={none}
              onOpenProfile={none}
              onOpenSearch={none}
              pathname={pathname}
            />
            <p>Home fixture</p>
          </div>
        </MobileChromeProvider>
      ) : (
        <main className="do-main">
          <header className="do-header">
            {phone && <button type="button" onClick={() => setNavOpen(true)}>Open navigation</button>}
            <span>Northwind Studio · {active || "Workspace"}</span>
          </header>
          {groupedMyWork ? (
            <GroupedItemsList items={[{ id:"pbi", title:"Account setup", status:"Backlog" }]} onOpen={setOpenDetail} onComplete={setSent} />
          ) : lens.kind === "my-work" && lens.section === "quick" ? (
            <div className="do-my-work-shell"><div className="do-work-focus-content">
              <QuickWork workspaceId="w" items={quickItems} tags={[]} onOpen={setOpenDetail}
                onCreate={async (title, patch) => {
                  const id = `quick-${quickItems.length}`;
                  setQuickItems(items => [...items, { id, title, workspaceId:"w", ...patch }]);
                  return id;
                }}
                onUpdate={async (id, patch) => setQuickItems(items => items.map(item => item.id === id ? { ...item, ...patch } : item))} />
            </div></div>
          ) : lens.kind === "my-work" && lens.section === "focus" && allowRun ? (
            <div className="do-my-work-shell">
              <div className="do-work-focus-content">
                <WorkFocusView workspaceId="w" items={focusItems} mine={focusItems.slice(2, 3)}
                  projects={[{ id: "platform", title: "Release" }]} onOpenItem={id => {
                    setSent(id);
                    if (new URLSearchParams(location.search).has("detail")) setOpenDetail(id);
                  }}
                  focus={{ ids: focusIds, loading: false, failed: false, save: async (id, add) => {
                    const next = nextFocusIds(focusIds, id, add);
                    if (next === null) return false;
                    setFocusIds(next);
                    return true;
                  } }} />
              </div>
            </div>
          ) : lens.kind === "requests" ? (
            <RequestsCenter
              onChangeSection={(section) => navigate(section === "inbox" ? "/requests" : `/requests/${section}`)}
              onCreateRelatedWork={none}
              onCreateTicket={none}
              onSelect={setSelected}
              onSendMessage={async (id, body, visibility) => {
                await new Promise((resolve) => window.setTimeout(resolve, 350));
                if (body === "reject-fixture") throw new Error("Simulated failure");
                setSent(`${id}:${visibility}:${body}`);
              }}
              onUpdateTicket={none}
              projects={[{ id: "platform", title: "Platform release" }]}
              reportsView={<p>Report history fixture</p>}
              section={lens.section}
              selectedId={selected}
              tickets={new URLSearchParams(search).has("ticket") ? tickets.filter((item) => item.id === "c") : tickets}
            />
          ) : lens.kind === "approvals" ? (
            <ApprovalsPage
              history={[{ id: "2", title: "Reviewed: release checklist", status: "approved" }]}
              onDecide={none}
              onEdit={none}
              pending={[{ id: "1", title: "Set date for validation", why: "A date is needed before the release can proceed." }]}
            />
          ) : lens.kind === "invoices" ? (
            <InvoiceCenter canOperate={false} invoices={[]} pending={[]} onPush={none} onUpdateStatus={none} />
          ) : lens.kind === "project" ? (
            <ProjectPageHeader
              description={lens.projectId === "long" ? ("This project brings the support team and delivery team together to make handoffs clear and accountable. ").repeat(12) : "Release the new account dashboard."}
              healthLabel="On track"
              healthTone="green"
              moreMenu={null}
              moreOpen={false}
              onToggleMore={none}
              project={{ id: lens.projectId, name: "Platform release" }}
              titleEditor={<h1>Platform release</h1>}
            />
          ) : lens.kind === "work" ? (
            <WorkspaceViewNav active={view} items={[
              { id: "active", label: "Active", onSelect: () => setView("active") },
              { id: "all", label: "All projects", onSelect: () => setView("all") },
            ]} label="Saved views" />
          ) : <h1>{lens.kind === "certo-run" && !allowRun ? "Module unavailable" : `Route fixture: ${pathname}`}</h1>}
          <output data-testid="sent-reply">{sent}</output>
          {detail && showsWorkspaceItemDialog(lens, { home:false, focusAllowed:allowRun, history:false, groupedMyWork, workspaceItem:detail.workspaceId === "w" }) &&
            <ItemModal item={detail} projects={[]} tasks={[...quickItems, ...focusItems]} tags={[]} workspaceMembers={[]} sprints={[]}
              layout="panel" onClose={() => setOpenDetail("")} parentEditor={<span />} onArchive={none} onChangeType={none} onUpdateTask={none} />}
        </main>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<HashRouter><Fixture /></HashRouter>);
