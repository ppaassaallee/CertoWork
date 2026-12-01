import { resolveDelivereeLens } from "./delivereeRoutes";

export const MOBILE_CORE_MAX_WIDTH = 760;

export const MOBILE_CORE_TABS = [
  { id: "home", label: "Home", path: "/home" },
  { id: "my-work", label: "My Work", path: "/my-work" },
  { id: "projects", label: "Projects", path: "/projects" },
  { id: "notes", label: "Notes", path: "/notes" },
] as const;

export function isMobileCoreViewport(width = typeof window === "undefined" ? 1024 : window.innerWidth) {
  return width <= MOBILE_CORE_MAX_WIDTH;
}

export function mobileCoreTab(pathname: string): (typeof MOBILE_CORE_TABS)[number]["id"] | null {
  const lens = resolveDelivereeLens(pathname);
  if (lens.kind === "notes") return "notes";
  if (lens.kind === "my-work") return "my-work";
  if (lens.kind === "work" || lens.kind === "project") return "projects";
  return lens.kind === "home" ? "home" : null;
}
