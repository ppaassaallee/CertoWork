import { useState } from "react";
import { createRoot } from "react-dom/client";
import { StartWorkingDialog } from "../../src/features/start-working/StartWorking";
import { StartWorkingButton } from "../../src/features/start-working/StartWorkingButton";
import { setLocale } from "../../src/lib/i18n";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
setLocale(params.has("es") ? "es" : "en");

function Fixture() {
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState("");
  return <>
    <StartWorkingButton onClick={() => setOpen(true)} />
    <output data-testid="focus-update">{changed}</output>
    {open && <StartWorkingDialog sessionKey="focus-fixture" scopeLabel="My Work"
      items={[
        { id: "work", title: "Write the brief", estimateMinutes: 20, projectId: "v", parentId: "feature", workItemType: "pbi" },
        { id: "second", title: "Get the sponsor’s decision", estimateMinutes: 20, projectId: "v", parentId: "feature", workItemType: "pbi" },
        { id: "waiting", title: "Await data", status: "blocked", projectId: "v", parentId: "feature" },
      ]}
      hierarchyItems={[{ id: "epic", title: "Customer portal", workItemType: "epic", projectId: "v" }, { id: "feature", parentId: "epic", title: "Intake flow", workItemType: "feature", projectId: "v" }]}
      projects={[{ id: "v", title: "Vanguard" }]}
      events={[]} calendarConnected={false}
      onClose={() => setOpen(false)}
      request={async (kind, text) => {
        if (params.has("offline")) throw new Error("offline");
        return kind === "focus_plan" ? text.includes("sponsor")
          ? { steps: [{ id: "second", next: "Ask the sponsor to choose one intake option.", reason: "It unblocks the team.", minutes: 20 }] }
          : { steps: [{ id: "work", next: "Review the opening paragraph with the project owner.", reason: "It goes out today.", minutes: 20 }] }
          : { status: "in_progress", followUp: "Check the revised numbers", comment: "The opening is drafted." };
      }}
      onApply={async (id, change) => setChanged(`${id}/${change.kind}/${change.value}`)}
    />}
  </>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
