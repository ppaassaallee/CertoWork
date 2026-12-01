import type { ReactNode } from "react";
import { Filter, Layers, Settings2, Users, LayoutGrid } from "../../components/ui/Icon";
import type { SavedView } from "../../lib/views/types";
import { t } from "../../lib/i18n";
import { localize } from "../../lib/localize";
import { useLocale } from "../../lib/useLocale";
import { WorkspaceViewNav } from "../../components/ui/WorkspacePage";

export function ViewsBar({
  views,
  activeViewId,
  onSelect,
  onCreate,
  onOpenCustomizer,
  filterCount = 0,
  sortLabel,
  groupLabel,
  accessory,
}: {
  views: SavedView[];
  activeViewId: string;
  onSelect(viewId: string): void;
  onCreate(): void;
  onOpenCustomizer(section?: "filter" | "sort" | "group" | "customize"): void;
  filterCount?: number;
  sortLabel?: string;
  groupLabel?: string;
  accessory?: ReactNode;
}) {
  const locale = useLocale();
  return (
    <div className="cw-views-bar" data-testid="views-bar">
      <div className="cw-views-tabs">
        <WorkspaceViewNav
          active={activeViewId}
          items={views.map((view) => ({
            id: view.id,
            label: <>{view.scope === "team" ? <Users aria-hidden size={12} /> : null}{view.name}</>,
            onSelect: () => onSelect(view.id),
          }))}
          label={localize(locale, "Saved views", "Vistas guardadas")}
        />
        <button className="cw-views-tab-add" onClick={onCreate} type="button">
          + {t("views.new")}
        </button>
      </div>
      <div className="cw-views-bar-tools">
        {accessory}
        <button
          aria-label={t("views.filter")}
          data-testid="views-filter"
          onClick={() => onOpenCustomizer("filter")}
          title={t("views.filter")}
          type="button"
        >
          <Filter size={13} />
          {t("views.filter")}
          {filterCount > 0 ? ` ${filterCount}` : ""}
        </button>
        <button
          aria-label={t("views.sort")}
          data-testid="views-sort"
          onClick={() => onOpenCustomizer("sort")}
          title={t("views.sort")}
          type="button"
        >
          <Layers size={13} />
          {t("views.sort")}
          {sortLabel ? ` ${sortLabel}` : ""}
        </button>
        <button
          aria-label={t("views.group")}
          data-testid="views-group"
          onClick={() => onOpenCustomizer("group")}
          title={t("views.group")}
          type="button"
        >
          <LayoutGrid size={13} />
          {t("views.group")}
          {groupLabel ? ` ${groupLabel}` : ""}
        </button>
        <button aria-label={t("views.customize")} data-testid="views-customize" onClick={() => onOpenCustomizer("customize")} type="button">
          <Settings2 size={13} />
          {t("views.customize")}
        </button>
      </div>
    </div>
  );
}
