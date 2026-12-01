import { resolveDelivereeLens, type DelivereeLens } from "./delivereeRoutes";
import { localize } from "./localize";
import type { Locale } from "./i18n";

export const WORKSPACE_DESTINATIONS = {
  home: { path: "/home", en: "Home", es: "Inicio" },
  "my-work": { path: "/my-work", en: "My Work", es: "Mi trabajo" },
  projects: { path: "/projects", en: "Projects", es: "Proyectos" },
  "team-work": { path: "/team-work", en: "Team Work", es: "Trabajo en equipo" },
  notes: { path: "/notes", en: "Notes", es: "Notas" },
  requests: { path: "/requests", en: "Requests", es: "Solicitudes" },
  approvals: { path: "/approvals", en: "Approvals", es: "Aprobaciones" },
  rutinas: { path: "/rutinas", en: "Routines", es: "Rutinas" },
  "certo-run": { path: "/run", en: "Certo Run", es: "Certo Run" },
  relationships: { path: "/relationships", en: "Relationships", es: "Relaciones" },
  costs: { path: "/projects?view=economics", en: "Costs", es: "Costos" },
  invoices: { path: "/invoices", en: "Invoices", es: "Facturas" },
  tables: { path: "/tables", en: "Tables", es: "Tablas" },
  settings: { path: "/settings", en: "Settings", es: "Ajustes" },
  inbox: { path: "/inbox", en: "Inbox", es: "Bandeja" },
} as const;

export type WorkspaceDestination = keyof typeof WORKSPACE_DESTINATIONS;

export const DAILY_DESTINATIONS = ["home", "my-work", "projects", "team-work", "notes"] as const;
export const COORDINATION_DESTINATIONS = ["requests", "approvals", "rutinas"] as const;

export function destinationLabel(id: WorkspaceDestination, locale: Locale) {
  const item = WORKSPACE_DESTINATIONS[id];
  return localize(locale, item.en, item.es);
}

/** Retain query links created by the former phone-only My Work segments. */
export function workspaceLens(pathname: string, search: string, dailyPlanEnabled = false): DelivereeLens {
  const lens = resolveDelivereeLens(pathname);
  if (dailyPlanEnabled || lens.kind !== "my-work" || lens.section !== "assigned") return lens;
  const view = new URLSearchParams(search).get("view");
  if (view === "today") return { kind: "my-work", section: "today" };
  if (view === "events") return { kind: "my-work", section: "week" };
  return lens;
}

export function activeWorkspaceDestination(
  lens: DelivereeLens,
  search = "",
  { canViewFinance = false, runAllowed = false }: { canViewFinance?: boolean; runAllowed?: boolean } = {},
): WorkspaceDestination | null {
  switch (lens.kind) {
    case "home":
    case "my-work":
    case "notes":
    case "requests":
    case "approvals":
    case "settings":
    case "inbox":
    case "relationships":
    case "invoices":
    case "tables":
      return lens.kind;
    case "work":
      return lens.section === "portfolio" && canViewFinance && new URLSearchParams(search).get("view") === "economics"
        ? "costs"
        : "projects";
    case "project":
      return "projects";
    case "timesheets":
    case "workload":
      return "team-work";
    case "routines":
    case "agents":
      return "rutinas";
    case "feedback":
      return "requests";
    case "tables-dashboard":
      return "tables";
    case "more":
      return lens.section === "workspace" ? "settings" : null;
    case "certo-run":
      return runAllowed ? "certo-run" : null;
    default:
      return null;
  }
}

// Phone-specific pages are only used when they represent the actual URL.
// All other destinations keep their real content in the responsive shell.
export function usesPhoneHomeLayout(pathname: string, search = "") {
  const lens = resolveDelivereeLens(pathname);
  if (lens.kind === "home" || lens.kind === "inbox") return true;
  if (search) return false;
  return (
    lens.kind === "notes" ||
    (lens.kind === "work" && lens.section === "portfolio" && !/^(\/finance|\/costs|\/financials)\/?$/.test(pathname)) ||
    (lens.kind === "project" && lens.tab === "overview")
  );
}
