# One place for work and daily focus

Run was a second inbox with a separate dataset. Its queues could describe commitments well, but could not show the existing work hierarchy. **My Work → Focus** is a planning view, not a second type of task.

| Need | Home now |
| --- | --- |
| Decide what matters today | **My Work → Focus**: up to three private priorities for this workspace and calendar day |
| See the broader backlog | Toggle **My items / All visible work**, search by title, type or project, and open the existing item. Each result shows its available parent chain. |
| See deadlines, waiting and meetings | Existing My Work waiting and calendar views |
| Keep decisions, follow-ups, briefs and close history | Linked from Focus. The owner-only Run surface is embedded inside My Work, and old URLs resolve there. Its data and existing delegation remain intact. |
| Work with teams and projects | The existing Projects and Team Work surfaces remain the source of truth. |

## Data and launch

- Native priorities reference existing item IDs. They do not clone items, change assignment or dates, mark work done, or make private work visible to other users. The list derives from the current workspace's already-authorized item store and excludes removed and private Run records.
- Priorities are stored as the current calendar date plus at most three unique IDs, in a private per-user/per-workspace document. No item title or description is copied. Both the UI and Firestore rules preserve the existing verified-owner gate. A transaction protects the cap across devices. No additional listener runs in the general workspace shell.
- Publish the Firestore rules before the frontend. No data migration or new index is needed. Run routes and agent APIs are intentionally retained; removing storage or retiring those APIs is a separate decision after review of old records and automation dependencies.
- After release: pick an Epic, Feature and PBI from one workspace, switch workspaces without seeing those selections, return and confirm they persist; load the old Run queue link and confirm decisions and past items are still available. Repeat mobile scroll and confirm a non-owner cannot load Focus.
