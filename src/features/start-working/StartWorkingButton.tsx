import { Play } from "../../components/ui/Icon";
import { useLocale } from "../../lib/useLocale";

export function StartWorkingButton({ onClick }: { onClick: () => void }) {
  const locale = useLocale();
  return <button className="sw-trigger cw-btn cw-btn-ghost cw-btn-sm" onClick={onClick} type="button" data-testid="start-working">
    <Play size={14} aria-hidden="true" /> {locale === "es" ? "Empezar a trabajar" : "Start working"}
  </button>;
}
