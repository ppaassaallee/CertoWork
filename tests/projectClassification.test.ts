import assert from "node:assert/strict";
import test from "node:test";
import { buildProjectAdapter } from "../src/features/views/adapters/projectAdapter";
import { buildTaskAdapter } from "../src/features/views/adapters/taskAdapter";
import { applyView } from "../src/lib/views/apply";
import {
  classificationKey, classificationOptions, classificationPatch, classificationValue,
  CLASSIFICATION_NONE, CLASSIFICATION_NO_PROJECT, CLASSIFICATION_UNAVAILABLE,
} from "../src/lib/projectClassification";

const noop = () => undefined;
const ctx = { userId: "viewer" };
const deps = { actorId: ctx.userId, workspaceId: "one" };
const projects = [
  { id: "a", title: "A", workspaceId: "one", workCategory: "Client Delivery", serviceLine: "RPA" },
  { id: "b", title: "B", workspaceId: "one", workCategory: "Product Development", productService: "rpa" },
  { id: "c", title: "C", workspaceId: "one", projectType: "Product Development", serviceLine: "Speech Analytics" },
  { id: "unclassified", title: "Unclassified project", workspaceId: "one" },
];

test("tag grouping displays names, keeps one row per project, and filters on secondary tags", () => {
  const rows = [
    { id: "a", tagIds: ["tag-managed", "tag-secondary"] },
    { id: "b", tagIds: ["r4wUnresolvedReference12345"] },
  ];
  const adapter = buildProjectAdapter({
    ...deps, tagCatalog: [{ id: "tag-managed", name: "Delivery" }, { id: "tag-secondary", name: "Internal" }],
    onUpdateProject: noop, onArchiveProject: noop, onOpenProject: noop,
  });
  const view = { ...adapter.defaultView("projects-list"), groupBy: "tags" };
  const result = applyView(rows, adapter, view, ctx);
  assert.deepEqual(result.groups.map(({ key, rows }) => [key, rows.length]), [["Delivery", 1], ["__none__", 1]]);
  assert.equal(result.rows.length, 2);
  for (const value of ["tag-secondary", "Internal"]) {
    const filtered = applyView(rows, adapter, { ...view, filters: [{ columnId: "tags", op: "eq", value }] }, ctx);
    assert.deepEqual(filtered.rows.map((row) => row.id), ["a"]);
  }
});

test("project type and product are independent; phase and legacy guesses are not classifications", () => {
  const project = { id: "d", serviceLine: "Software", projectType: "client application", productPhase: "Build" };
  assert.equal(classificationKey(project, "project_type"), CLASSIFICATION_NONE);
  assert.equal(classificationValue(project, "product_service"), "Software");
  assert.equal(classificationValue(projects[2], "project_type"), "Product Development");
  assert.equal(classificationKey(projects[0], "product_service"), classificationKey(projects[1], "product_service"));
  assert.notEqual(classificationKey(projects[0], "project_type"), classificationKey(projects[1], "project_type"));
});

test("canonical labels and explicit clearing preserve unrelated project fields", () => {
  assert.deepEqual(classificationPatch("product_service", "  rpa ", projects), { productService: "RPA" });
  assert.deepEqual(classificationPatch("project_type", " product development ", projects), {
    workCategory: "Product Development", portfolioCategory: "Product Development",
  });
  assert.equal(classificationKey({ ...projects[0], ...classificationPatch("product_service", "", projects) }, "product_service"), CLASSIFICATION_NONE);
  assert.equal(classificationKey({ ...projects[2], ...classificationPatch("project_type", "", projects) }, "project_type"), CLASSIFICATION_NONE);
  assert.throws(() => classificationPatch("project_type", "a".repeat(101), projects), /classification_too_long/);
});

test("bilingual option labels do not change saved view identifiers", () => {
  const en = classificationOptions(projects, "project_type");
  const es = classificationOptions(projects, "project_type", (_en, es) => es, true);
  assert.equal(en.find((option) => option.label === "Client Delivery")?.id,
    es.find((option) => option.label === "Entrega a clientes")?.id);
  assert.equal(es.find((option) => option.id === CLASSIFICATION_NO_PROJECT)?.label, "Sin proyecto");
  assert.equal(es.find((option) => option.id === CLASSIFICATION_NONE)?.label, "Sin clasificar");
});

test("Projects groups by type while filtering by product, using reusable saved keys", () => {
  const adapter = buildProjectAdapter({ ...deps, classificationProjects: projects, onUpdateProject: noop, onArchiveProject: noop, onOpenProject: noop });
  const view = {
    ...adapter.defaultView("projects-list"),
    groupBy: "project_type",
    filters: [{ columnId: "product_service", op: "eq" as const, value: "value:rpa" }],
  };
  const result = applyView(projects, adapter, JSON.parse(JSON.stringify(view)), ctx);
  assert.deepEqual(result.groups.map(({ label, rows }) => [label, rows.map((row) => row.id)]),
    [["Client Delivery", ["a"]], ["Product Development", ["b"]]]);
});

test("My Work inherits only the linked project's classification, without copying fields to items", () => {
  const rows = [
    { id: "epic", projectId: "a", workspaceId: "one" },
    { id: "feature", parentId: "epic" },
    { id: "pbi", parentId: "feature" },
    { id: "subtask", parentId: "pbi", productService: "Not a project value" },
    { id: "moved", projectId: "b", parentId: "epic" },
    { id: "no-project" },
    { id: "uncategorized", projectId: "unclassified" },
    { id: "unavailable", projectId: "foreign" },
    { id: "outside", workspaceId: "two", projectId: "a" },
    { id: "outside-child", parentId: "outside" },
    { id: "cycle-a", parentId: "cycle-b" },
    { id: "cycle-b", parentId: "cycle-a" },
  ];
  const adapter = buildTaskAdapter({
    ...deps, projects: [...projects, { id: "foreign", workspaceId: "two", productService: "Private value" }],
    classificationHierarchy: rows, onUpdateTask: noop,
  });
  const product = adapter.columns.find((column) => column.id === "product_service")!;
  const type = adapter.columns.find((column) => column.id === "project_type")!;
  assert.deepEqual(rows.slice(0, 5).map(product.read), Array(5).fill("value:rpa"));
  assert.equal(type.read(rows[4]), "value:product development");
  assert.deepEqual(rows.slice(5).map(product.read), [
    CLASSIFICATION_NO_PROJECT, CLASSIFICATION_NONE, CLASSIFICATION_UNAVAILABLE,
    CLASSIFICATION_NO_PROJECT, CLASSIFICATION_NO_PROJECT, CLASSIFICATION_NO_PROJECT, CLASSIFICATION_NO_PROJECT,
  ]);
  assert.ok(!product.options?.().some(({ label }) => label === "Private value"));
  assert.equal(product.write, undefined);
});
