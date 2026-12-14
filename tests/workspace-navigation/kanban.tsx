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
const archivedProject = { id: "archived", title: "Retired project", status: "archived" };
const secondCategoryProject = { id: "operations", title: "Operations project", workCategory: "Internal Operations" };
const historyTasks = [
  { id: "old-epic", title: "Archived epic", status: "archived", workItemType: "epic", projectId: project.id },
  { id: "old-feature", title: "Deleted feature", status: "todo", deletedAt: "2026-12-12", workItemType: "feature", projectId: project.id },
  { id: "hidden-pbi", title: "Open item in retired project", status: "todo", workItemType: "pbi", projectId: archivedProject.id },
  { id: "orphan-1", title: "Loose item one", status: "todo", workItemType: "pbi", projectId: "missing-1" },
  { id: "orphan-2", title: "Loose item two", status: "todo", workItemType: "pbi", projectId: "missing-2" },
];
const myProjects = [
  project,
  ...(params.has("history") ? [archivedProject] : []),
  ...(params.has("category-blocks") ? [secondCategoryProject] : []),
];
const myTasks = [
  ...tasks,
  ...(params.has("history") ? historyTasks : []),
  ...(params.has("category-blocks") ? [{
    id: "ops-work", title: "Review operations", status: "todo", workItemType: "pbi", projectId: secondCategoryProject.id,
  }] : []),
];
const noop = () => undefined;

function Fixture() {
  const [selectedItemId, setSelected] = useState<string | null>(null);
  const actions = { selectedItemId, onSelectItem: setSelected, onAsk: noop, onAddTask: noop, onOpenProjectConsole: noop };
  return <main style={{ height: "100dvh", overflow: "auto" }}>
    <output data-testid="selected-card">{selectedItemId}</output>
    {params.has("my-work")
      ? <MyWorkViewsSurface actorId="fixture-user" workspaceId="fixture-workspace" projects={myProjects} tasks={myTasks}
          listBody={{ ...actions, hierarchyTasks: myTasks }} onUpdateTask={noop} />
      : <WorkItemsCenter activeProject={project} projects={[project]} tasks={tasks} forceMode="kanban"
          {...actions} onUpdateTask={noop} />}
  </main>;
}

createRoot(document.getElementById("root")!).render(<MemoryRouter><Fixture /></MemoryRouter>);
