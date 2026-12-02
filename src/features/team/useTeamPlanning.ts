import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { weekDates, type TimeTarget } from "../time/model";
import { reportingToday } from "./reportingCalendar";
import { useTeamViewPreference } from "./useViewPreference";
import { teamStore } from "../../lib/team/storage";
import {
  EMPTY_PLAN,
  scopeKey,
  validCapacity,
  validRaci,
  workload,
  WEEKLY_PRODUCTIVE_MINUTES,
  fitsWeeklyAllocation,
  type Allocation,
  type Capacity,
  type Person,
  type Plan,
  type Raci,
} from "./model";
export type PlanningProps = {
  workspaceId: string;
  userId: string;
  people: Person[];
  projects: TimeTarget[];
  items: TimeTarget[];
  manage: boolean;
  person?: string;
  workspaceName?: string;
  repository?: ReturnType<typeof teamStore>;
};
export function useTeamPlanning({
  workspaceId,
  userId,
  people,
  projects,
  items,
  manage,
  repository,
}: PlanningProps) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const store = useMemo(
    () => repository || teamStore(workspaceId, userId, manage),
    [repository, workspaceId, userId, manage],
  );
  const [week, setWeek] = useTeamViewPreference(workspaceId, userId, "planning-week", () => weekDates(reportingToday())[0]);
  const [plan, setPlan] = useState<Plan>(EMPTY_PLAN);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useTeamViewPreference(workspaceId, userId, "planning-project", "");
  const [search, setSearch] = useTeamViewPreference(workspaceId, userId, "planning-search", "");
  const [cell, setCell] = useState<{
    personId: string;
    projectId: string;
  } | null>(null);
  const [draft, setDraft] = useState<Allocation | null>(null);
  const [raci, setRaci] = useState<Raci | null>(null);
  const [raciReady, setRaciReady] = useState(false);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unit, setUnit] = useState<"hours" | "percent">("hours");
  const [amount, setAmount] = useState("");
  const [capacityHours, setCapacityHours] = useState({
    minutes: "40",
    unavailable: "0",
    reserve: "0",
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const raciRequest = useRef(0);
  const load = async () => {
    const version = ++request.current;
    setLoading(true);
    setError("");
    setPlan(EMPTY_PLAN);
    try {
      const next = await store.load(week);
      if (version === request.current) setPlan(next);
    } catch (cause) {
      if (version === request.current)
        setError(cause instanceof Error ? cause.message : "load");
    } finally {
      if (version === request.current) setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, [store, week]);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const availablePeople = manage
    ? people
    : people.filter((p) => p.id === userId);
  const shownPeople = availablePeople.filter((p) =>
    p.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const shownProjects = projects.filter((p) => !filter || p.id === filter);
  const allocationsByCell = useMemo(() => {
    const index = new Map<string, Allocation[]>();
    for (const row of plan.allocations) {
      const key = JSON.stringify([row.personId, row.projectId]);
      index.set(key, [...(index.get(key) || []), row]);
    }
    return index;
  }, [plan.allocations]);
  const totals = availablePeople.map((p) => workload(p.id, plan));
  const totalHours = totals.reduce((n, p) => n + p.planned, 0);
  const over = totals.filter(
    (p) => p.remaining !== null && p.remaining < 0,
  ).length;
  const totalAvailable = totals.reduce((n, p) => n + p.available, 0);
  const inCell = cell
    ? plan.allocations.filter(
        (a) => a.personId === cell.personId && a.projectId === cell.projectId,
      )
    : [];
  const close = () => {
    if (busy) return;
    raciRequest.current++;
    setCell(null);
    setDraft(null);
    setCapacity(null);
    setRaci(null);
    setError("");
    setConfirmDelete(false);
  };
  const open = Boolean(cell || capacity);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => {
      dialog.current?.close();
      previous?.focus();
    };
  }, [open]);
  const emptyRaci = (
    activity: string,
    itemId: string,
    personId: string,
    projectId: string,
    id: string,
  ): Raci => ({
    id,
    projectId,
    itemId,
    activity,
    accountable: personId,
    responsible: [personId],
    consulted: [],
    informed: [],
    revision: 0,
  });
  const edit = (row?: Allocation) => {
    if (!cell) return;
    setConfirmDelete(false);
    setError("");
    setUnit("hours");
    setAmount(row ? String(row.minutes / 60) : "");
    setDraft(
      row || {
        id: "",
        personId: cell.personId,
        projectId: cell.projectId,
        itemId: "",
        activity: "",
        minutes: 0,
        contribution: "direct",
        scopeId: "",
        revision: 0,
      },
    );
    setRaci(null);
    setRaciReady(false);
  };
  // RACI is canonical per project/activity, not a second per-person copy.
  useEffect(() => {
    if (!draft || !draft.activity.trim()) {
      setRaci(null);
      setRaciReady(false);
      return;
    }
    const version = ++raciRequest.current;
    setRaciReady(false);
    setRaci(null);
    const timeout = window.setTimeout(
      () =>
        void (async () => {
          try {
            const id = await scopeKey(
              draft.projectId,
              draft.itemId,
              draft.activity,
            );
            const saved = await store.raci(id);
            if (version === raciRequest.current) {
              setRaci(
                saved ||
                  emptyRaci(
                    draft.activity,
                    draft.itemId,
                    draft.personId,
                    draft.projectId,
                    id,
                  ),
              );
              setRaciReady(true);
            }
          } catch {
            if (version === raciRequest.current) setError("raci_load");
          }
        })(),
      250,
    );
    return () => {
      window.clearTimeout(timeout);
      raciRequest.current++;
    };
  }, [draft?.activity, draft?.itemId, draft?.projectId, store]);
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(tr("Saved", "Guardado"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "save");
    } finally {
      setBusy(false);
    }
  }
  const minutesFromInput = () => {
    if (!/^\d+(?:[.,]\d{1,3})?$/.test(amount)) return null;
    const n = Number(amount.replace(",", "."));
    const base = cell ? workload(cell.personId, plan).available : null;
    if (unit === "percent" && base === null) return null;
    return Math.round(unit === "percent" ? ((base || 0) * n) / 100 : n * 60);
  };
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (capacity) {
      const values = Object.fromEntries(
        Object.entries(capacityHours).map(([key, value]) => [
          key,
          Math.round(Number(value.replace(",", ".")) * 60),
        ]),
      );
      const next = { ...capacity, ...values };
      if (
        Object.values(capacityHours).some(
          (s) => !/^\d+(?:[.,]\d{1,3})?$/.test(s),
        ) ||
        !validCapacity(next) || next.minutes > WEEKLY_PRODUCTIVE_MINUTES
      ) {
        setError("capacity");
        return;
      }
      await perform(async () => {
        await store.capacity(week, next);
        setPlan((p) => ({
          ...p,
          capacities: [
            ...p.capacities.filter((c) => c.id !== next.id),
            { ...next, revision: next.revision + 1 },
          ],
        }));
        setCapacity(null);
      });
      return;
    }
    const minutes = minutesFromInput();
    if (
      !draft ||
      !raci ||
      !raciReady ||
      minutes === null ||
      minutes < 0 ||
      minutes > 10080 ||
      !validRaci(raci, people) ||
      ![
        raci.accountable,
        ...raci.responsible,
        ...raci.consulted,
        ...raci.informed,
      ].includes(draft.personId)
    ) {
      setError("validation");
      return;
    }
    if (!fitsWeeklyAllocation(plan, draft.personId, draft.id, minutes)) {
      setError("over_capacity");
      return;
    }
    await perform(async () => {
      const saved = await store.save(
        week,
        { ...draft, minutes, scopeId: raci.id },
        raci,
        people.map((p) => p.id),
      );
      setPlan((p) => ({
        ...p,
        allocations: [...p.allocations.filter((a) => a.id !== saved.id), saved],
      }));
      setDraft(null);
      setRaci(null);
      setAmount("");
    });
  }
  const errorText = error.includes("conflict")
    ? tr(
        "Someone changed this plan. Close, refresh and try again; your change was not saved.",
        "Alguien cambió el plan. Cierra, actualiza y reintenta; tu cambio no se guardó.",
      )
    : error === "over_capacity"
      ? tr("This would exceed available weekly capacity, counting every project. Reduce the hours or move work to someone with room.", "Esto superaría la capacidad semanal disponible contando todos los proyectos. Reduce las horas o mueve trabajo a una persona con disponibilidad.")
    : error === "capacity"
      ? tr(
          "Use 0–44 working hours. Time off plus reserve cannot exceed working hours.",
          "Usa de 0 a 44 horas laborales. Las ausencias y la reserva no pueden superar las horas laborales.",
        )
      : error === "validation"
        ? tr(
            "Enter hours and include this person in RACI: one A, at least one R, up to 6 people / 8 roles. C/I cannot overlap other roles.",
            "Ingresa horas e incluye a esta persona en RACI: una A, al menos una R, hasta 6 personas / 8 roles. C/I no pueden coincidir con otros roles.",
          )
        : error === "plan_limit"
          ? tr(
              "This week exceeds the safe loading limit. No partial plan is shown.",
              "Esta semana supera el límite de carga. No se muestra un plan parcial.",
            )
          : tr(
              "Could not load or save. Check your connection and permissions, then refresh. Nothing was confirmed as saved.",
              "No se pudo cargar o guardar. Revisa conexión y permisos y actualiza. No se confirmó el guardado.",
            );
  const projectName = (id: string) =>
    projects.find((p) => p.id === id)?.title ||
    projects.find((p) => p.id === id)?.name ||
    tr("Unavailable project", "Proyecto no disponible");
  const formatWeek = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  });

  return {
    matrixPreferenceKey: `certo-team-layout:${workspaceId}:${userId}`,
    workspaceId,
    userId,
    people,
    projects,
    items,
    manage,
    repository,
    locale,
    tr,
    store,
    week,
    setWeek,
    plan,
    setPlan,
    loading,
    setLoading,
    busy,
    setBusy,
    error,
    setError,
    notice,
    setNotice,
    filter,
    setFilter,
    search,
    setSearch,
    cell,
    setCell,
    draft,
    setDraft,
    raci,
    setRaci,
    raciReady,
    setRaciReady,
    capacity,
    setCapacity,
    confirmDelete,
    setConfirmDelete,
    unit,
    setUnit,
    amount,
    setAmount,
    capacityHours,
    setCapacityHours,
    dialog,
    request,
    raciRequest,
    load,
    names,
    availablePeople,
    shownPeople,
    shownProjects,
    allocationsByCell,
    totals,
    totalHours,
    over,
    totalAvailable,
    inCell,
    close,
    open,
    emptyRaci,
    edit,
    perform,
    minutesFromInput,
    save,
    errorText,
    projectName,
    formatWeek,
  };
}
export type PlanningView = ReturnType<typeof useTeamPlanning>;
