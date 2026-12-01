import type { ComponentType, MouseEventHandler, ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen, CalendarDays, CheckCircle2, Folder, Gauge, Home, Inbox,
  LayoutGrid, Network, Receipt, Settings, ShieldCheck, Sparkles,
} from "../../components/ui/Icon";
import { localize } from "../../lib/localize";
import { useLocale } from "../../lib/useLocale";
import {
  COORDINATION_DESTINATIONS, DAILY_DESTINATIONS, destinationLabel, WORKSPACE_DESTINATIONS,
  type WorkspaceDestination,
} from "../../lib/workspaceNavigation";

const ICONS: Record<WorkspaceDestination, ComponentType<{ size: "sm"; "aria-hidden": true }>> = {
  home: Home, "my-work": CheckCircle2, projects: Folder, "team-work": CalendarDays,
  notes: BookOpen, requests: Inbox, approvals: ShieldCheck, rutinas: Sparkles,
  "certo-run": Gauge, relationships: Network, costs: LayoutGrid, invoices: Receipt,
  settings: Settings, tables: LayoutGrid, inbox: Inbox,
};

export function WorkspaceNavLink({
  id,
  active,
  badge,
  label: labelOverride,
  to,
  onClick,
}: {
  id: WorkspaceDestination;
  active: WorkspaceDestination | null;
  badge?: ReactNode;
  label?: string;
  to?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const locale = useLocale();
  const label = labelOverride ?? destinationLabel(id, locale);
  const Icon = ICONS[id];
  return (
    <Link
      aria-current={active === id ? "page" : undefined}
      aria-label={label}
      className={`do-nav-item is-${id}${active === id ? " is-active" : ""}`}
      data-testid={id === "settings" ? "nav-admin-settings" : `nav-${id}`}
      onClick={onClick}
      title={label}
      to={to ?? WORKSPACE_DESTINATIONS[id].path}
    >
      <Icon aria-hidden size="sm" />
      <span className="do-nav-item-label">{label}</span>
      {badge}
    </Link>
  );
}

export function WorkspaceNavigation({
  active, onNavigate, runAllowed, badges,
}: {
  active: WorkspaceDestination | null;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
  runAllowed: boolean;
  badges: Partial<Record<WorkspaceDestination, ReactNode>>;
}) {
  const locale = useLocale();
  const work = localize(locale, "Work", "Trabajo");
  const coordination = localize(locale, "Coordination", "Coordinación");
  const link = (id: WorkspaceDestination) => (
    <WorkspaceNavLink active={active} badge={badges[id]} id={id} key={id} onClick={onNavigate} />
  );
  return (
    <nav aria-label={localize(locale, "Workspace navigation", "Navegación del espacio")} className="do-nav-primary">
      <div className="do-nav-group" role="group" aria-label={work}>
        <div aria-hidden="true" className="do-nav-group-title">{work}</div>
        {DAILY_DESTINATIONS.map(link)}
      </div>
      <div className="do-nav-group" role="group" aria-label={coordination}>
        <div aria-hidden="true" className="do-nav-group-title">{coordination}</div>
        {COORDINATION_DESTINATIONS.map(link)}
      </div>
      {runAllowed && <div className="do-nav-group is-personal">
        <div aria-hidden="true" className="do-nav-group-title">{localize(locale, "Personal", "Personal")}</div>
        {link("certo-run")}
      </div>}
    </nav>
  );
}
