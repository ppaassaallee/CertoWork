import { ancestorCandidateIds, normalizeItemId } from "./itemHierarchy";
import { normalizeWorkCategory, WORK_CATEGORIES } from "./workClassification";
import type { ColumnDef } from "./views/types";

export const PROJECT_CLASSIFICATION_FIELDS = ["project_type", "product_service"] as const;
export type ClassificationField = (typeof PROJECT_CLASSIFICATION_FIELDS)[number];
type Row = { id: string; workspaceId?: unknown };
export type ClassifiedProject = Row & {
  workCategory?: unknown;
  portfolioCategory?: unknown;
  categoryGroup?: unknown;
  projectType?: unknown;
  productService?: unknown;
  serviceLine?: unknown;
};
type Translate = (en: string, es: string) => string;
const english: Translate = (en) => en;
export const CLASSIFICATION_NONE = "unclassified";
export const CLASSIFICATION_NO_PROJECT = "no-project";
export const CLASSIFICATION_UNAVAILABLE = "project-unavailable";
export const CLASSIFICATION_MAX_LENGTH = 100;

const builtInSpanish = {
  "Client Delivery": "Entrega a clientes",
  "Product Development": "Desarrollo de producto",
  "Internal Operations": "Operaciones internas",
  "Research & Innovation": "Investigación e innovación",
  "Personal / Errand": "Personal / Recados",
} as const;

const clean = (value: unknown) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
const valueKey = (value: string) => `value:${value.normalize("NFC").toLowerCase()}`;

export function isClassificationField(field: unknown): field is ClassificationField {
  return PROJECT_CLASSIFICATION_FIELDS.some((id) => id === field);
}

export function projectClassificationVisibleFields(columns: readonly { id: string }[]) {
  return columns.map(({ id }) => id).filter(isClassificationField);
}

export function classificationFieldLabel(field: ClassificationField, tr: Translate = english) {
  return field === "project_type" ? tr("Project type", "Tipo de proyecto") : tr("Product / service", "Producto / servicio");
}

export function classificationValue(project: ClassifiedProject, field: ClassificationField): string {
  if (field === "product_service") {
    // Explicit null means clear, not “restore the legacy service line”.
    return project.productService === undefined ? clean(project.serviceLine) : clean(project.productService);
  }
  if (project.workCategory === null) return "";
  const raw = clean(project.workCategory) || clean(project.portfolioCategory) ||
    clean(project.categoryGroup) || normalizeWorkCategory(project.projectType);
  return normalizeWorkCategory(raw) || raw;
}

export function classificationKey(project: ClassifiedProject, field: ClassificationField) {
  const value = classificationValue(project, field);
  return value ? valueKey(value) : CLASSIFICATION_NONE;
}

export function classificationOptions(
  projects: readonly ClassifiedProject[], field: ClassificationField, tr: Translate = english, includeUnlinked = false,
) {
  const options = new Map<string, string>();
  const values = new Map<string, string>();
  for (const category of field === "project_type" ? WORK_CATEGORIES : []) {
    options.set(valueKey(category), tr(category, builtInSpanish[category]));
    values.set(valueKey(category), category);
  }
  for (const project of projects) {
    const value = classificationValue(project, field);
    if (!value) continue;
    const key = valueKey(value);
    if (!options.has(key)) {
      options.set(key, value);
      values.set(key, value);
    }
  }
  const sorted = [...options].sort(([, a], [, b]) => a.localeCompare(b));
  sorted.push([CLASSIFICATION_NONE, tr("Unclassified", "Sin clasificar")]);
  if (includeUnlinked) sorted.push(
    [CLASSIFICATION_NO_PROJECT, tr("No project", "Sin proyecto")],
    [CLASSIFICATION_UNAVAILABLE, tr("Project unavailable", "Proyecto no disponible")],
  );
  return sorted.map(([id, label]) => ({ id, label, value: values.get(id) || "", tone: "neutral" }));
}

export function classificationPatch(field: ClassificationField, raw: string, projects: readonly ClassifiedProject[]) {
  const value = clean(raw);
  if (value.length > CLASSIFICATION_MAX_LENGTH) throw new Error("classification_too_long");
  const existing = projects.map((project) => classificationValue(project, field))
    .find((entry) => value && valueKey(entry) === valueKey(value));
  const next = field === "project_type"
    ? normalizeWorkCategory(value) || existing || value
    : existing || value;
  return field === "project_type"
    ? { workCategory: next || null, portfolioCategory: next || null }
    : { productService: next || null };
}

export function classificationColumns<R>(
  projects: readonly ClassifiedProject[],
  read: (row: R, field: ClassificationField) => string,
  tr: Translate = english,
  includeUnlinked = false,
): ColumnDef<R>[] {
  return PROJECT_CLASSIFICATION_FIELDS.map((id) => {
    const options = classificationOptions(projects, id, tr, includeUnlinked);
    return {
      id, label: classificationFieldLabel(id, tr), type: "dropdown",
      width: 150, filterable: true, groupable: true,
      options: () => options, read: (row) => read(row, id),
    };
  });
}

/** Resolve legacy children using only rows the caller is allowed to see. */
export function makeItemProjectResolver<T extends Row>(rows: readonly T[], workspaceId: string) {
  const inScope = (row: Row) => !row.workspaceId || row.workspaceId === workspaceId;
  const byId = new Map(rows.filter(inScope).map((row) => [row.id, row]));
  return (item: Row & { projectId?: unknown }) => {
    const seen = new Set([item.id]);
    let current: (Row & { projectId?: unknown }) | undefined = item;
    while (current && inScope(current)) {
      const projectId = normalizeItemId(current.projectId);
      if (projectId) return projectId;
      const parent = ancestorCandidateIds(current).find((id) => byId.has(id));
      if (!parent || seen.has(parent)) return "";
      seen.add(parent);
      current = byId.get(parent);
    }
    return "";
  };
}
