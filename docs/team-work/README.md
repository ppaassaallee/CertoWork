# Team Work design and engineering guide

Team Work puts existing personal Timesheets and weekly Team planning in one place. The goal is a reliable allocation matrix, not a second project-management system or an employee productivity ranking.

## Research and benchmark

Targeted review, 30 November 2026. This is not an exhaustive systematic literature review. Vendor capability descriptions are a benchmark, not independent evidence of effectiveness.

| Source | Relevant finding or capability | Decision for Certo |
| --- | --- | --- |
| [Float capacity planning](https://support.float.com/en/articles/13847946-capacity-planning-and-resource-scheduling) | Availability accounts for working arrangements and time off; allocations support hours and percentages. | Explicit weekly capacity and unavailable hours; enter hours or a percentage of available capacity. |
| [Runn capacity management](https://www.runn.io/features/capacity-management) | Availability, utilization and overbooking are visible together. | Person/project matrix with a whole-person load indicator that does not disappear under a project filter. |
| [Clockify estimates and tracked time](https://clockify.me/help/projects/tracking-project-progress) | Estimated and tracked time are different measures. | Planning never manufactures timesheet entries. Keep the existing timesheet editor and PDF reports intact. |
| [PMI RACI definition](https://www.pmi.org/-/media/pmi/documents/registered/pdf/pmbok-standards/pmi-lexicon-pm-terms.pdf?rev=447328d841c249af985d14177ddd5f95) | RACI distinguishes responsible, accountable, consulted and informed involvement. | One accountable person and at least one responsible person per activity; R+A may be the same person. RACI is not a workload calculation. |
| [Khatun, Hiekata and Nakashima, 2024](https://www.jstage.jst.go.jp/article/jamdsm/18/7/18_2024jamdsm0085/_article) | Studies resource buffers through simulation for multi-project allocation under uncertainty. | Protected reserve is an explicit configurable input. No universal reserve percentage is claimed. |
| [Aghileh et al., 2025](https://www.mdpi.com/1999-4893/18/6/314) | Narrative review of uncertainty and resource flexibility in multi-project scheduling. | Transparent human-adjustable allocations, revisited by week, instead of a purportedly optimal automated schedule. |
| [Microsoft Work Trend Index, 2025](https://www.microsoft.com/en-us/worklab/work-trend-index/breaking-down-infinite-workday) | Reports fragmentation and interruptions in knowledge work. | Flag allocation across more than three projects as a product heuristic, not a measured productivity score or research-derived threshold. |
| [Wang, Lim and Loke, 2025](https://pubsonline.informs.org/doi/10.1287/opre.2022.0255) | Researches joint capacity allocation and assignment under uncertainty. | Treat capacity and assignment as related decisions. The study does not validate this particular interface or a utilization target. |

## Concept and UX

One navigation entry: **Team Work / Trabajo en equipo**.

- **Timesheets / Hojas de horas:** existing personal actual time, timer, named sheets, project/item linkage and exports.
- **Team planning / Planificación del equipo:** rows are people, columns are projects, cells are the sum of activity allocations for the selected Monday–Sunday week.
- A cell opens one side drawer. Start with an activity name, optional existing item, hours or percentage, and direct/indirect contribution. Responsibility details stay in the same drawer; optional C/I choices are collapsed.
- The default is 44 productive hours per person per week. Clicking a person allows a lower weekly schedule, unavailable hours and protected reserve.
- The matrix blocks increasing an overload based on the loaded weekly plan and allows reducing existing overload. It counts all projects, including hidden columns. This is a planning UI guard, not a new global capacity invariant for concurrent writers.
- Organize matrix hides, restores and reorders columns and rows without altering assignments. Preferences are local per account and workspace. The footer totals visible people, with project subtotals and a load/capacity total across all projects.
- Horizontal and vertical scrolling, sticky person/header cells, visible keyboard focus and native modal behavior support large matrices and small screens.
- English and Spanish cover labels, empty states, errors and accessible names. No AI translation calls are involved.

### Three journeys

1. Owner/admin: select a week → set a person's capacity → select a project cell → add activity and RACI → save → review total load across all projects.
2. Team member/viewer: open the planning tab → inspect their own allocations and relevant RACI → record actual work through Timesheets. They cannot change the team plan.
3. Weekly review: compare where planned effort goes, resolve overload and protected reserve, then adjust the actual week. No automatic copying or undocumented recurring allocations.

## Calculation contract

All stored quantities are integer minutes.

`Available = Working hours − Unavailable hours − Protected reserve`

`Planned = sum of direct and indirect activity allocations across all projects`

`Remaining = Available − Planned`

`Load percentage = Planned / Available × 100`

Percent inputs use available capacity, not nominal contract hours. Zero capacity with positive allocations shows overload; an unconfigured week uses 44 hours per person. Project totals are calculated from activities, never stored as an additional allocation. Billable/non-billable is a Timesheets concept and is not inferred from direct/indirect contribution.

RACI is canonical for the normalized project/item/activity scope and is shared across weeks. It is not a historical weekly responsibility snapshot. Changing it does not assign tasks, invite users, grant access, send notifications, or create time entries. C and I do not overlap R/A or each other.

## Data and security

- `workspaces/{workspaceId}/team_weeks/{monday}/allocations/{id}`: person, existing project/item, activity, contribution, minutes, canonical scope and revision.
- `.../capacities/{personId}`: working minutes, unavailable minutes, reserve and revision.
- `workspaces/{workspaceId}/team_raci/{sha256scope}`: project/item/activity, one A, R/C/I lists and revision.
- People come from deduplicated joined workspace accounts plus the owner and explicitly added planning-only people. Planning-only people do not create accounts, invites or any other access. Pending invitations and stakeholder tags are not planning accounts.
- Only workspace owners/admins write planning. They can view the workspace plan; members/viewers can query only their own allocations/capacity. RACI participants can read their responsibility record.
- Workspace owners can read saved hours and sheet names in their workspace, without editing another person's entries or reading their timer. Non-owner admins have no blanket timesheet access. The review picker uses the workspace member directory.
- A member can send a snapshot of up to 50 saved entries from their own selected period and sheet(s) to another joined account in the workspace. This is an in-app delivery to **Received**, not an email, approval, or access grant to underlying entries. Only the sender and recipient can read the submitted snapshot.
- Rules validate active people, target tenant/item consistency, minute bounds, role consistency and revisions. Private-item planning uses the existing direct-item access policy.
- Allocation and RACI writes are atomic transactions. Stale allocation/capacity/RACI revisions fail rather than overwrite another manager's change. Duplicate creation of the same person/scope/contribution conflicts rather than silently accumulating.
- A pending save cannot be dismissed with Escape or the close button. Deleting an allocation requires confirmation and does not delete any work item, project, recorded hours or other person's allocation.

## Cost and operating limits

No new service, package dependency, listener, scheduler, AI request or background write. Planning reads only when the planning tab is mounted, a week changes, or the user refreshes. A debounced activity edit reads one canonical RACI record. Reports remain client-generated.

Reads are server-authoritative and bounded to 500 allocations and 200 capacity records per week. An exceeded bound fails visibly rather than displaying partial totals. Each RACI supports six distinct joined people and eight role assignments (R+A can overlap), keeping Firestore's per-request access budget bounded. Larger committees require a different backend validation path, not an unsafe rule relaxation.

No automatic holiday/calendar sync, payroll, approval workflow, billing, bulk scheduling optimizer or team actual-time reporting is included. Team planning permissions are intentionally narrower than general project collaboration.

## Verification and release

- `npm test`: includes calculation, validation, route, canonical-scope and directory tests.
- `npm run test:team-ui`: local fixture only; capacity, activity breakdown, overbooking, filters, weeks, RACI, percentages, removal, bilingual phone layout and pending-save protection.
- Start Firestore emulator for project `demo-certo-time` on `127.0.0.1:8097` with current `firestore.rules`, then `FIRESTORE_EMULATOR_HOST=127.0.0.1:8097 npm run test:team-security`. The script refuses another host and uses synthetic identities only.
- `npm run test:time-ui`, `npm run test:time-security`, `npm run build`, `npm run lint`, `npm run lint:budget` and `node scripts/perf-guards.mjs` cover regressions and release gates.

Publishing requires both application and Firestore deployments. No data migration is required; wait for the Received composite index on `time_submissions` to be ready. `/timesheets` remains an alias; `/team-work` opens Timesheets, `/team-work/planning` and legacy `/workload` open planning. Local automated fixture tests are not proof of an authenticated production browser session.
