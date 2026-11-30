import { NativeSelect } from "../../components/ui/NativeSelect";
import { durationLabel } from "../time/model";
import { workload, type Allocation } from "./model";
import type { PlanningView } from "./useTeamPlanning";
export function PlanningDrawer(props: PlanningView) {
  const {
    dialog,
    close,
    capacity,
    tr,
    names,
    cell,
    projectName,
    busy,
    draft,
    inCell,
    edit,
    items,
    manage,
    save,
    capacityHours,
    setCapacityHours,
    setDraft,
    amount,
    setAmount,
    unit,
    setUnit,
    plan,
    raciReady,
    raci,
    setRaci,
    people,
    error,
    errorText,
    confirmDelete,
    setConfirmDelete,
    perform,
    store,
    week,
    setPlan,
    setError,
  } = props;
  return (
    <dialog
      className="tw-drawer"
      ref={dialog}
      aria-labelledby="tw-drawer-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <span className="tw-eyebrow">
            {capacity
              ? tr("WEEKLY CAPACITY", "CAPACIDAD SEMANAL")
              : tr("PROJECT ALLOCATION", "ASIGNACIÓN AL PROYECTO")}
          </span>
          <h2 id="tw-drawer-title">
            {names.get(capacity?.id || cell?.personId || "")}
          </h2>
          {cell && <p>{projectName(cell.projectId)}</p>}
        </div>
        <button
          aria-label={tr("Close", "Cerrar")}
          disabled={busy}
          onClick={close}
        >
          ×
        </button>
      </header>
      {cell && !draft && (
        <>
          <div className="tw-activity-list">
            {inCell.map((row) => (
              <button
                className="tw-activity"
                key={row.id}
                onClick={() => edit(row)}
              >
                <span>
                  <strong>{row.activity}</strong>
                  <small>
                    {row.contribution === "direct"
                      ? tr("Direct contribution", "Aporte directo")
                      : tr("Indirect contribution", "Aporte indirecto")}{" "}
                    ·{" "}
                    {row.itemId
                      ? items.find((i) => i.id === row.itemId)?.title ||
                        tr("Unavailable item", "Ítem no disponible")
                      : tr("Project activity", "Actividad del proyecto")}
                  </small>
                </span>
                <strong>{durationLabel(row.minutes)} h</strong>
              </button>
            ))}
          </div>
          {manage ? (
            <button className="tw-primary" onClick={() => edit()}>
              {tr("+ Add activity", "+ Agregar actividad")}
            </button>
          ) : (
            <p>
              {tr(
                "Allocations are managed by your workspace owner or admin.",
                "Las asignaciones las gestiona el propietario o administrador.",
              )}
            </p>
          )}
          {!inCell.length && (
            <p>
              {tr(
                "No work allocated here yet.",
                "Todavía no hay trabajo asignado aquí.",
              )}
            </p>
          )}
        </>
      )}
      {(capacity || draft) && (
        <form noValidate onSubmit={(e) => void save(e)}>
          <fieldset disabled={busy || !manage}>
            {capacity ? (
              <>
                <p className="tw-info">
                  {tr(
                    "Set the actual working agreement for this week. 40 hours is only a starting suggestion, not an assumed capacity.",
                    "Configura la jornada real de esta semana. 40 horas es solo una sugerencia inicial, no una capacidad asumida.",
                  )}
                </p>
                {(
                  [
                    ["minutes", tr("Working hours", "Horas laborales")],
                    [
                      "unavailable",
                      tr(
                        "Time off / unavailable hours",
                        "Ausencias / horas no disponibles",
                      ),
                    ],
                    [
                      "reserve",
                      tr(
                        "Protected reserve (hours)",
                        "Reserva protegida (horas)",
                      ),
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      required
                      inputMode="decimal"
                      value={capacityHours[key]}
                      onChange={(e) =>
                        setCapacityHours({
                          ...capacityHours,
                          [key]: e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
              </>
            ) : (
              draft && (
                <>
                  <label>
                    {tr("Activity", "Actividad")}
                    <input
                      autoFocus
                      required
                      maxLength={160}
                      value={draft.activity}
                      onChange={(e) =>
                        setDraft({ ...draft, activity: e.target.value })
                      }
                      placeholder={tr(
                        "e.g. Implementation, QA, mentoring",
                        "Ej. Implementación, QA, mentoría",
                      )}
                    />
                  </label>
                  <label>
                    {tr("Linked item (optional)", "Ítem vinculado (opcional)")}
                    <NativeSelect
                      value={draft.itemId}
                      onChange={(e) =>
                        setDraft({ ...draft, itemId: e.target.value })
                      }
                    >
                      <option value="">
                        {tr("Project-level activity", "Actividad del proyecto")}
                      </option>
                      {items
                        .filter((i) => i.projectId === draft.projectId)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.title || i.name}
                          </option>
                        ))}
                    </NativeSelect>
                  </label>
                  <div className="tw-fields">
                    <label>
                      {tr("Weekly allocation", "Asignación semanal")}
                      <input
                        required
                        inputMode="decimal"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </label>
                    <label>
                      {tr("Unit", "Unidad")}
                      <NativeSelect
                        value={unit}
                        onChange={(e) => {
                          setUnit(e.target.value as "hours" | "percent");
                          setAmount("");
                        }}
                      >
                        <option value="hours">{tr("Hours", "Horas")}</option>
                        <option
                          value="percent"
                          disabled={
                            cell
                              ? workload(cell.personId, plan).available === null
                              : true
                          }
                        >
                          {tr(
                            "% of available capacity",
                            "% de capacidad disponible",
                          )}
                        </option>
                      </NativeSelect>
                    </label>
                  </div>
                  <label>
                    {tr("Contribution", "Aporte")}
                    <NativeSelect
                      value={draft.contribution}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          contribution: e.target
                            .value as Allocation["contribution"],
                        })
                      }
                    >
                      <option value="direct">
                        {tr("Direct · delivery work", "Directo · ejecución")}
                      </option>
                      <option value="indirect">
                        {tr(
                          "Indirect · coordination, reviews, support",
                          "Indirecto · coordinación, revisión, apoyo",
                        )}
                      </option>
                    </NativeSelect>
                  </label>
                  <div className="tw-raci">
                    <h3>
                      {tr("Who does what?", "¿Quién hace qué?")}{" "}
                      <small>RACI</small>
                    </h3>
                    <p>
                      {tr(
                        "Shared across people and weeks. One A; at least one R. R + A may be the same person. Up to 6 people / 8 roles per activity.",
                        "Compartido entre personas y semanas. Una A; al menos una R. Una persona puede ser R + A. Hasta 6 personas / 8 roles por actividad.",
                      )}
                    </p>
                    {!raciReady ? (
                      <p role="status">
                        {tr(
                          "Name the activity to load its RACI…",
                          "Nombra la actividad para cargar su RACI…",
                        )}
                      </p>
                    ) : (
                      raci && (
                        <>
                          <label>
                            {tr(
                              "A · Accountable / final approval",
                              "A · Quien aprueba / rinde cuentas",
                            )}
                            <NativeSelect
                              value={raci.accountable}
                              onChange={(e) =>
                                setRaci({
                                  ...raci,
                                  accountable: e.target.value,
                                })
                              }
                            >
                              {people.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </NativeSelect>
                          </label>
                          <details open>
                            <summary>
                              {tr(
                                "R · Responsible · does the work",
                                "R · Responsable · ejecuta el trabajo",
                              )}
                            </summary>
                            {people.map((p) => (
                              <label className="tw-check" key={p.id}>
                                <input
                                  type="checkbox"
                                  checked={raci.responsible.includes(p.id)}
                                  onChange={(e) =>
                                    setRaci({
                                      ...raci,
                                      responsible: e.target.checked
                                        ? [...raci.responsible, p.id]
                                        : raci.responsible.filter(
                                            (id) => id !== p.id,
                                          ),
                                    })
                                  }
                                />
                                {p.name}
                              </label>
                            ))}
                          </details>
                          {(
                            [
                              [
                                "consulted",
                                tr("C · Consulted", "C · Consultado"),
                              ],
                              ["informed", tr("I · Informed", "I · Informado")],
                            ] as const
                          ).map(([key, label]) => (
                            <details key={key}>
                              <summary>
                                {label} · {raci[key].length}
                              </summary>
                              {people.map((p) => (
                                <label className="tw-check" key={p.id}>
                                  <input
                                    type="checkbox"
                                    checked={raci[key].includes(p.id)}
                                    onChange={(e) =>
                                      setRaci({
                                        ...raci,
                                        [key]: e.target.checked
                                          ? [...raci[key], p.id]
                                          : raci[key].filter(
                                              (id) => id !== p.id,
                                            ),
                                      })
                                    }
                                  />
                                  {p.name}
                                </label>
                              ))}
                            </details>
                          ))}
                        </>
                      )
                    )}
                  </div>
                </>
              )
            )}
          </fieldset>
          {error && (
            <p className="tw-error" role="alert">
              {errorText}
            </p>
          )}
          {confirmDelete && (
            <p role="alert">
              {tr(
                "Remove this allocation? Recorded timesheets and other people's allocations are not changed.",
                "¿Quitar esta asignación? No se cambian las horas registradas ni las asignaciones de otras personas.",
              )}
            </p>
          )}
          <footer>
            {draft?.id && manage && (
              <button
                type="button"
                disabled={busy}
                className="tw-delete"
                onClick={() => {
                  if (!confirmDelete) setConfirmDelete(true);
                  else
                    void perform(async () => {
                      await store.remove(week, draft);
                      setPlan((p) => ({
                        ...p,
                        allocations: p.allocations.filter(
                          (a) => a.id !== draft.id,
                        ),
                      }));
                      setDraft(null);
                      setConfirmDelete(false);
                    });
                }}
              >
                {confirmDelete
                  ? tr("Confirm removal", "Confirmar eliminación")
                  : tr("Remove", "Quitar")}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (draft) {
                  setDraft(null);
                  setError("");
                  setConfirmDelete(false);
                } else close();
              }}
            >
              {tr("Cancel", "Cancelar")}
            </button>
            {manage && (
              <button
                className="tw-primary"
                disabled={busy || confirmDelete || Boolean(draft && !raciReady)}
              >
                {busy
                  ? tr("Saving…", "Guardando…")
                  : tr("Save plan", "Guardar plan")}
              </button>
            )}
          </footer>
        </form>
      )}
    </dialog>
  );
}
