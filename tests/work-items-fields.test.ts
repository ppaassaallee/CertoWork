import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const workItems = readFileSync(
  resolve("src/components/WorkItemsCenter.tsx"),
  "utf8",
);
const itemViewMemory = readFileSync(
  resolve("src/lib/itemViewMemory.ts"),
  "utf8",
);
const workspace = readFileSync(
  resolve("src/components/DelivereeWorkspace.tsx"),
  "utf8",
);
const projectSurfaces = readFileSync(
  resolve("src/components/ProjectSurfaces.tsx"),
  "utf8",
);

const expectedFields = [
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

test("My Work uses the same unscoped item center as project backlog", () => {
  const myWork = workspace.match(
    /data-testid="my-work-shell"[\s\S]*?<MyWorkViewsSurface[\s\S]*?\/>/,
  );
  assert.ok(myWork, "My Work shell is missing MyWorkViewsSurface");
  assert.match(myWork[0], /tasks=\{myWorkTasks/);
  assert.match(myWork[0], /listBody=\{/);
  assert.match(myWork[0], /hierarchyTasks: tasks/);
  assert.match(myWork[0], /workspaceId=\{workspace/);
  assert.match(workspace, /MyWorkViewsSurface/);
  assert.match(
    readFileSync(resolve("src/features/views/MyWorkViewsSurface.tsx"), "utf8"),
    /WorkItemsCenter/,
  );
  assert.match(
    readFileSync(resolve("src/features/views/MyWorkViewsSurface.tsx"), "utf8"),
    /applyView/,
  );
  assert.match(
    readFileSync(resolve("src/features/views/MyWorkViewsSurface.tsx"), "utf8"),
    /my-work-asana-list/,
  );

  const projectItems = projectSurfaces.match(
    /data-testid="project-items"[\s\S]*?<ProjectItemsViewsSurface[\s\S]*?\/>/,
  );
  assert.ok(projectItems, "project Items tab is missing ProjectItemsViewsSurface");
  assert.match(projectItems[0], /listBody=\{/);
  assert.match(projectItems[0], /tags,/);
  assert.match(projectItems[0], /onCreateControlledOption/);
  assert.match(projectItems[0], /projects=\{workspaceProjects/);
  assert.match(
    readFileSync(resolve("src/features/views/ProjectItemsViewsSurface.tsx"), "utf8"),
    /WorkItemsCenter/,
  );
});

test("project Work tab uses the same Kanban center as Items", () => {
  const projectWork = projectSurfaces.match(
    /data-testid="project-work-kanban"[\s\S]*?<WorkItemsCenter[\s\S]*?\/>/,
  );
  assert.ok(projectWork, "project Work tab is missing WorkItemsCenter");
  assert.match(projectWork[0], /forceMode="kanban"/);
  assert.match(projectWork[0], /activeProject=\{project\}/);
  assert.match(workItems, /forceMode/);
});

test("item field picker exposes every backlog field, including Project", () => {
  assert.doesNotMatch(workItems, /\.slice\(0,\s*6\)/);
  assert.match(workItems, /data-testid="item-fields-button"/);
  assert.match(workItems, /data-testid="item-fields-picker"/);
  assert.match(workItems, /selectableItemColumns\(\)/);
  assert.match(itemViewMemory, /\| "project"/);
  assert.match(itemViewMemory, /\| "sprint"/);
  assert.match(workItems, /ariaLabel=\{`Project for \$\{title\(item\)\}`\}/);
  assert.match(workItems, /ariaLabel=\{`Sprint for \$\{title\(item\)\}`\}/);
  assert.match(workItems, /data-testid="item-attr-icons"/);
  assert.match(workItems, /itemAttributePresent/);
  assert.match(workItems, /const ATTR_ICONS/);
  assert.match(workItems, /data-testid="item-attr-parent"/);
  assert.match(workItems, /data-testid="item-assign-parent"/);
  assert.match(workItems, /data-testid="item-parent-field"/);
  assert.match(workItems, /hierarchyTasks/);
  assert.match(workItems, /allowedParentItems/);

  for (const field of expectedFields) {
    assert.match(
      workItems,
      new RegExp(`\\n\\s*${field}:`),
      `list rows must render the ${field} attribute icon`,
    );
  }
});

test("My Work keeps backlog features that used to require an active project", () => {
  assert.match(workItems, /aria-label="Epics view"/);
  assert.doesNotMatch(
    workItems,
    /\{activeProject && <button aria-label="Epics view"/,
  );
  assert.match(workItems, /<option value="sprint">Sprint<\/option>/);
  assert.match(workItems, /\{onCreateSprint && \(/);
  assert.doesNotMatch(
    workItems,
    /\{activeProject && onCreateSprint && \(/,
  );
});

test("items and project backlog can paste a line-per-PBI list with tabbed subtasks", () => {
  assert.match(workItems, /aria-label="Paste bulk items"/);
  assert.match(workItems, /parseBulkPasteItems/);
  assert.match(workItems, /workItemType: kind/);
  assert.match(workspace, /MyWorkViewsSurface/);
  assert.match(projectSurfaces, /activeProject=\{project\}/);
});

test("items and project backlog sort families by the parent, not each child", () => {
  assert.match(workItems, /sortHierarchyForest/);
  assert.match(workItems, /hierarchyRoot\(item, parentPool\)/);
  assert.match(workItems, /FAMILY_GROUP_BY/);
  assert.match(workItems, /compareVisibleSiblings/);
});

test("items list hides unique keys and shows an inline type icon", () => {
  assert.match(workItems, /do-items-type-flag is-icon is-\$\{kind\}/);
  assert.match(workItems, /data-testid="item-type-flag"/);
  assert.match(workItems, /data-tip=\{workItemLabel\(kind\)\}/);
  assert.match(workItems, /WORK_ITEM_TYPE_ICONS/);
  assert.doesNotMatch(workItems, /do-items-type-flag-label/);
  assert.match(workItems, /do-items-section-head/);
  assert.doesNotMatch(workItems, /workItemLabel\(kind\)\} · \$\{item\.key\}/);
  assert.doesNotMatch(workItems, /item\.key \? `\$\{workItemLabel/);
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(css, /\.do-items-type-flag\.is-icon::after/);
  assert.match(css, /content: attr\(data-tip\)/);
});

test("epic section heads include a complete/reopen control like other rows", () => {
  assert.match(workItems, /data-testid="item-section-head"/);
  assert.match(workItems, /data-testid="item-epic-complete"/);
  assert.match(workItems, /Mark epic done/);
  assert.match(workItems, /toggleDone\(item\)/);
});

test("My Work list fills the shell and scrolls expanded rows", () => {
  const route = readFileSync(resolve("src/routes/MyWorkRoute.tsx"), "utf8");
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(route, /className="do-my-work-route"/);
  assert.match(css, /\.do-my-work-shell > \.do-my-work-route \{[\s\S]*flex:\s*1 1 auto/);
  assert.match(css, /\.do-my-work-shell > \.do-my-work-route \{[\s\S]*min-height:\s*0/);
  assert.match(css, /\.do-my-work-shell \.do-items-workspace \{[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /\.do-my-work-shell \.do-items-layout \{[\s\S]*minmax\(0, 1fr\)/);
});

test("hierarchy remembers expanded epics and can expand or collapse a level", () => {
  assert.match(workItems, /expandedTreeNodes/);
  assert.match(workItems, /isTreeNodeCollapsedState/);
  assert.match(workItems, /readTreeExpandMemory/);
  assert.match(workItems, /writeTreeExpandMemory/);
  assert.match(workItems, /defaultExpandedTreeKeys/);
  assert.match(workItems, /applyTreeLevel/);
  assert.match(workItems, /data-testid="tree-level-bar"/);
  assert.match(workItems, /data-testid="tree-level-select"/);
  assert.match(workItems, /data-testid="tree-expand-level"/);
  assert.match(workItems, /data-testid="tree-collapse-level"/);
  assert.match(workItems, /data-collapsed=\{collapsed \? "true" : "false"\}/);
  assert.match(workItems, /data-testid="item-tree-children"/);
});

test("expanded parents hide completed children unless status filter includes them", () => {
  assert.match(workItems, /matchesStatusFilter/);
  assert.match(workItems, /visibleChildrenOf/);
  assert.match(workItems, /visibleItemIds\.has\(String\(child\.id\)\) && matchesStatusFilter\(child, statusFilter, showCompleted, requestedHistory\)/);
});

test("completing an item animates before the default view removes it", () => {
  assert.match(workItems, /completionAnimationIds/);
  assert.match(workItems, /await new Promise<void>\(\(resolve\) => window\.setTimeout\(resolve, 260\)\)/);
  assert.match(workItems, /is-completing/);
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(css, /@keyframes certo-item-complete/);
});

test("items list shows faded attribute icons instead of field columns", () => {
  assert.match(workItems, /data-testid="item-attr-icons"/);
  assert.match(workItems, /do-item-attr/);
  assert.match(workItems, /is-off/);
  assert.match(workItems, /notionQuickAttrColumns/);
  assert.match(workItems, /"delivery_entity"/);
  assert.match(workItems, /"client_entity"/);
  assert.doesNotMatch(workItems, /data-testid="item-column-resizer"/);
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(css, /\.do-item-attr\.is-off/);
  assert.match(css, /opacity: 0\.16/);
  assert.match(css, /\.do-notion-row-attrs/);
});

test("items list CSS is Asana-like: inline flags, pills, and no boxed fields", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(css, /\.do-items-title \{\s*display: flex/);
  assert.match(css, /\.do-item-attrs/);
  assert.match(css, /\.do-items-status-pill/);
  assert.match(css, /\.do-items-section-head/);
  assert.match(css, /\.do-items-section-head\.do-items-row\.is-icon-list \{\s*[\s\S]*?grid-template-columns: 20px 20px 28px minmax\(0, 1fr\) auto 28px/);
  assert.match(css, /\.do-items-row select,\s*\.do-items-row input \{\s*[\s\S]*?border: 0;/);
  assert.match(css, /\.do-items-row \{\s*[\s\S]*?border-bottom: 1px solid var\(--border\)/);
});

test("items and backlog keep last sort and named views per signed-in user", () => {
  assert.match(workItems, /writeLastItemSession\(viewerId, surface/);
  assert.match(workItems, /readLastItemSession\(viewerId, surface\)/);
  assert.match(workItems, /upsertNamedItemView/);
  assert.match(workItems, /data-testid="item-save-view"/);
  assert.match(workItems, /data-testid="item-view-name"/);
  assert.match(workItems, /Name this view first/);
  assert.doesNotMatch(
    workItems,
    /setGroupBy\(activeProject \? "hierarchy" : "project"\);\s*setPrimarySort\("project"\);\s*setSecondarySort\("priority"\);/,
  );
  assert.doesNotMatch(workItems, /saveItemView\(\); setViewsOpen\(false\)/);
});

test("kanban board uses compact cards, WIP bounce, rules, and flow", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(workItems, /data-testid="kanban-card"/);
  assert.match(workItems, /do-kanban-priority-stripe/);
  assert.match(workItems, /do-kanban-add-task/);
  assert.match(workItems, /data-testid="kanban-column-resizer"/);
  assert.match(workItems, /startKanbanColumnResize/);
  assert.match(workItems, /createKanbanItem/);
  assert.match(workItems, /data-testid="kanban-swimlane"/);
  assert.match(workItems, /data-testid="kanban-board-settings"/);
  assert.match(workItems, /data-testid="kanban-analytics"/);
  assert.match(workItems, /data-testid="kanban-calendar"/);
  assert.match(workItems, /data-testid="kanban-calendar-scale"/);
  assert.match(workItems, /calendarScale === "month"/);
  assert.match(workItems, /data-testid="item-checklist"/);
  assert.match(workItems, /data-testid="item-comments"/);
  assert.match(workItems, /data-testid="kanban-add-rule"/);
  assert.match(workItems, /canAcceptWipDrop/);
  assert.match(workItems, /WIP limit/);
  assert.match(workItems, /Calendar view/);
  assert.match(workItems, /Flow analytics/);
  assert.doesNotMatch(
    workItems,
    /do-kanban-card[\s\S]{0,800}GTD action type for/,
  );
  assert.match(css, /\.do-kanban-priority-stripe/);
  assert.match(css, /\.do-kanban-calendar-month-grid/);
  assert.match(css, /\.do-kanban-calendar-chip/);
  assert.match(css, /\.do-kanban-col-resizer/);
  assert.match(css, /\.do-kanban-column\.is-drop-ok/);
  assert.match(css, /\.do-kanban-cfd-area/);
  assert.match(css, /cursor: col-resize/);
});

test("any item including epics can be deleted with a grey-to-red bin", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(workItems, /data-testid="item-delete"/);
  assert.match(workItems, /softDeletePatch/);
  assert.match(workItems, /restoreItemPatch/);
  assert.match(workItems, /Delete with subtasks/);
  assert.match(workItems, /renderDeleteButton\(item\)/);
  assert.match(workItems, /renderDeleteButton\(selectedItem\)/);
  assert.match(workItems, /renderAttributeIcons\(item\)/);
  assert.match(workItems, /data-testid="item-section-head"/);
  assert.match(workItems, /renderTitleCell\(item, kind, childCount/);
  assert.match(workItems, /data-testid="item-section-head"[\s\S]{0,2000}renderAttributeIcons\(item\)/);
  assert.match(workItems, /data-testid="item-section-head"[\s\S]{0,2000}renderDeleteButton\(item\)/);
  assert.match(workItems, /data-testid="item-section-head"[\s\S]{0,2000}item-epic-complete/);
  assert.doesNotMatch(workItems, /deleteDoc/);
  assert.match(css, /\.do-items-delete \{[\s\S]*?color: var\(--text-muted\)/);
  assert.match(css, /\.do-items-delete:hover[\s\S]*?color: var\(--status-danger\)/);
});

test("list hierarchy nests children under epics and opens an expanded item popup", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(workItems, /data-testid="item-tree-node"/);
  assert.match(workItems, /data-testid="item-tree-toggle"/);
  assert.match(workItems, /hierarchyChildren/);
  assert.match(workItems, /renderForest/);
  assert.match(workItems, /const childPool = parentPool/);
  assert.match(workItems, /visibleChildrenOf/);
  assert.match(workItems, /hierarchyChildren\(childPool, parentIdValue\)/);
  assert.match(workItems, /data-testid="item-expanded-modal"/);
  assert.match(workItems, /createPortal/);
  assert.match(css, /\.do-item-modal-backdrop/);
  assert.match(css, /\.do-item-modal \{/);
});

test("My Work hierarchy expands children from the full pool like Asana project lists", () => {
  assert.match(workItems, /hierarchyTasks/);
  assert.match(workItems, /const parentPool = hierarchyTasks\?\.length \? hierarchyTasks : tasks/);
  assert.match(workItems, /const childPool = parentPool/);
  assert.match(workItems, /hierarchyRoots\(items\)/);
  const taskAdapter = readFileSync(
    resolve("src/features/views/adapters/taskAdapter.ts"),
    "utf8",
  );
  assert.match(taskAdapter, /parentId:/);
  assert.match(taskAdapter, /ancestorCandidateIds/);
  assert.match(workspace, /MyWorkViewsSurface/);
  assert.match(workspace, /tasks=\{myWorkTasks/);
});

test("items and backlog can select all visible rows and bulk-edit assignee, date, and project", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(workItems, /data-testid=\{testId\}/);
  assert.match(workItems, /data-testid="items-select-all-summary"/);
  assert.match(workItems, /renderSelectAll\("items-select-all-bulk"\)/);
  assert.match(workItems, /data-testid="item-bulk-select"/);
  assert.match(workItems, /toggleSelectAllVisible/);
  assert.match(workItems, /<option value="none">Unassigned<\/option>/);
  assert.match(workItems, /bulkAssigneeId === "none" \? "Unassign"/);
  assert.match(workItems, /assigneeIds: \[\],/);
  assert.match(workItems, />Clear date</);
  assert.match(workItems, /<option value="none">\{tr\("Remove from project", "Quitar del proyecto"\)\}<\/option>/);
  assert.match(workItems, /tr\("Assign to project", "Asignar a proyecto"\)/);
  assert.match(css, /\.do-items-select-all/);
  assert.match(css, /\.do-items-select-all-label/);
});

test("portfolio list opens a project from the title or row click", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  const tokens = readFileSync(resolve("src/styles/certo-tokens.css"), "utf8");
  const projectsSurface = readFileSync(
    resolve("src/features/views/ProjectsViewsSurface.tsx"),
    "utf8",
  );
  const projectAdapter = readFileSync(
    resolve("src/features/views/adapters/projectAdapter.ts"),
    "utf8",
  );
  assert.match(projectSurfaces, /ProjectsViewsSurface/);
  assert.match(projectsSurface, /data-testid="projects-views-surface"/);
  assert.match(projectsSurface, /data-testid="projects-asana-list"/);
  assert.match(projectsSurface, /data-testid="project-title-open"/);
  assert.match(projectsSurface, /title="Open project"/);
  assert.match(projectsSurface, /onClick=\{\(\) => onOpenProject\(project\)\}/);
  assert.doesNotMatch(projectsSurface, /Double-click to rename/);
  assert.doesNotMatch(projectsSurface, /role="button"/);
  assert.match(projectsSurface, /is-asana-list/);
  assert.match(projectAdapter, /id: "title"/);
  assert.match(projectAdapter, /id: "open"/);
  assert.match(projectAdapter, /layout: "list"/);
  assert.match(projectAdapter, /tasksByProject/);
  assert.match(projectSurfaces, /onOpenProject=\{onOpenProject\}/);
  assert.match(css, /\.do-command-project-title-open/);
  assert.match(tokens, /\.do-projects-asana-list/);
});

test("type filter matches exact work item kinds only", () => {
  assert.match(workItems, /const matchesType = typeFilter === "all" \|\| itemKind === typeFilter/);
  assert.doesNotMatch(
    workItems,
    /typeFilter === "pbi" && \["pbi", "story", "task", "bug"\]/,
  );
});

test("detail modal can change item type and re-validate parent", () => {
  assert.match(workItems, /data-testid="item-assign-type"/);
  assert.match(workItems, /changeItemType/);
  assert.match(workItems, /allowedParentKinds\(kind\)/);
  assert.match(workItems, /parentLinkPatch\(parentOk \? currentParent : null\)/);
});

test("expanded tree nodes offer an inline add-child control", () => {
  assert.match(workItems, /data-testid="item-inline-add-child"/);
  assert.match(workItems, /do-items-inline-add-btn/);
  assert.match(workItems, /inlineAddOpen/);
  assert.match(workItems, /createInlineChild/);
  assert.match(workItems, /allowedChildKinds/);
  assert.match(workItems, /parentLinkPatch\(parent\)/);
  assert.match(workItems, /focusInlineAdd/);
});

test("add item form exposes optional quick attributes before create", () => {
  assert.match(workItems, /data-testid="item-create-due"/);
  assert.match(workItems, /triggerTestId="item-create-assignee"|data-testid="item-create-assignee"/);
  assert.match(workItems, /data-testid="item-create-priority"/);
  assert.match(workItems, /data-testid="item-create-delivery"/);
  assert.match(workItems, /newDueDate/);
  assert.match(workItems, /newAssigneeId/);
  assert.match(workItems, /newPriority/);
  assert.match(workItems, /newDeliveryEntity/);
  assert.match(workItems, /dueDate: newDueDate \|\| null/);
});

test("toolbar views fields filter sort keep bilingual labels and hover titles", () => {
  assert.match(workItems, /className=\{`do-icon-tool/);
  assert.match(workItems, /title=\{tr\("Views", "Vistas"\)\}/);
  assert.match(workItems, /title=\{tr\("Fields", "Campos"\)\}/);
  assert.match(workItems, /title=\{tr\("Filter", "Filtrar"\)\}/);
  assert.match(workItems, /title=\{tr\("Sort", "Ordenar"\)\}/);
  assert.match(workItems, /<Eye size=\{15\} \/>/);
  assert.match(workItems, /<Settings2 size=\{15\} \/>/);
  assert.match(workItems, /<ArrowUpDown size=\{15\} \/>/);
  assert.match(workItems, /<span>\{tr\("Views", "Vistas"\)\}<\/span>/);
  assert.match(workItems, /<span>\{tr\("Fields", "Campos"\)\}<\/span>/);
  assert.match(workItems, /<span>\{tr\("Sort", "Ordenar"\)\}<\/span>/);
  assert.doesNotMatch(workItems, />Views<\/button>/);
  assert.doesNotMatch(workItems, />Fields<\/button>/);
  assert.doesNotMatch(workItems, />Sort<\/button>/);
});

test("add item quick attributes use icon popovers like item attrs", () => {
  assert.match(workItems, /do-items-create-attrs/);
  assert.match(workItems, /data-testid="item-create-project"/);
  assert.match(workItems, /data-testid="item-create-project-select"/);
  assert.match(workItems, /No project/);
  assert.match(workItems, /data-testid="quick-action-menu"/);
  assert.match(workItems, /t\("items\.remove"\)/);
  assert.match(workItems, /t\("items\.add"\)/);
  assert.match(workItems, /Mover/);
  assert.match(workItems, /myWorkRowActions/);
  assert.doesNotMatch(workItems, /do-item-type-trigger-label/);
  assert.doesNotMatch(workItems, /Owner · Due · More/);
  assert.match(workItems, /const projectId = activeProject\?\.id \|\| newProjectId \|\| ""/);
  assert.match(workItems, /String\(project\.status \|\| ""\)\.toLowerCase\(\) !== "deleted"/);
  assert.match(workItems, /setNewProjectId\(event\.target\.value\);\s*setNewParentId\(""\)/);
  assert.match(workItems, /setNewProjectId\(\(current: string\) => current \|\| baseProjectId \|\| ""\)/);
  assert.match(workItems, /data-testid="item-create-type"/);
  assert.match(workItems, /data-testid="item-create-parent"/);
  assert.match(workItems, /createAttr/);
  assert.match(workItems, /WORK_ITEM_TYPE_ICONS\[newType\]/);
});

test("two-level sort and project/date labels are on My Work and project items", () => {
  const css = readFileSync(resolve("src/index.css"), "utf8");
  assert.match(workItems, /primarySort === "rank"/);
  assert.match(workItems, /Timeline \(date\)/);
  assert.match(workItems, /data-testid="item-project-label"/);
  assert.match(workItems, /data-testid="item-due-label"/);
  assert.match(workItems, /Two-level sort keeps Epic/);
  assert.doesNotMatch(workItems, /renderForest\([\s\S]{0,180}compareManualOrder\)/);
  assert.doesNotMatch(workItems, /isMyWork && section && dragged/);
  assert.match(workItems, /projectItemRequired/);
  assert.match(css, /\.do-item-meta-label/);
});
