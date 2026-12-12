import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { WorkItemsCenter } from "../../src/components/WorkItemsCenter";
import { MyWorkViewsSurface } from "../../src/features/views/MyWorkViewsSurface";
import { setLocale } from "../../src/lib/i18n";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
setLocale(params.has("es") ? "es" : "en");
const project = { id: "fixture", title: "Sample project", workCategory: "Client Delivery", serviceLine: "RPA" };
const tasks = [
  { id: "epic", title: "New customer portal", status: "backlog", workItemType: "epic" },
  { id: "feature", title: "Customer onboarding", status: "in_progress", workItemType: "feature", parentId: "epic", description: "Guide new customers from invitation to their first request." },
  { id: "pbi", title: "Invite a customer", status: "todo", workItemType: "pbi", parentId: "feature" },
  { id: "sub", title: "Write invitation copy", status: "todo", workItemType: "subtask", parentId: "pbi" },
  { id: "standalone", title: "Review competitor portals", status: "backlog", workItemType: "pbi" },
].map(item => ({ ...item, projectId: project.id }));
const noop = () => undefined;

function Fixture() {
  const [selectedItemId, setSelected] = useState<string | null>(null);
  const actions = { selectedItemId, onSelectItem: setSelected, onAsk: noop, onAddTask: noop, onOpenProjectConsole: noop };
  return <main style={{ height: "100dvh", overflow: "auto" }}>
    <output data-testid="selected-card">{selectedItemId}</output>
    {params.has("my-work")
      ? <MyWorkViewsSurface actorId="fixture-user" workspaceId="fixture-workspace" projects={[project]} tasks={tasks}
          listBody={{ ...actions, hierarchyTasks: tasks }} onUpdateTask={noop} />
      : <WorkItemsCenter activeProject={project} projects={[project]} tasks={tasks} forceMode="kanban"
          {...actions} onUpdateTask={noop} />}
  </main>;
}

createRoot(document.getElementById("root")!).render(<MemoryRouter><Fixture /></MemoryRouter>);
