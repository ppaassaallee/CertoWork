# Team Work: submissions, planning and release

- **Logged time** stays editable. **Submitted time** is a server-generated copy, with immutable versions. A user can explicitly revise a submission before midnight at the end of the reporting month in Guatemala. The original submission timestamp determines whether it was on time.
- Team reporting exports only the latest submitted versions. Receipts created before snapshots are marked “Receipt only”; do not treat missing historical detail as zero recorded hours. The owner can still review the current logged entries separately.
- Moving someone changes a supervisor’s access to detailed hours immediately. For compliance, their previous team keeps prior periods through the current reporting week, and their new team starts the next reporting week. A previous supervisor can see submission status for the old team, not the former report’s hours.
- Planning commits a person-week total alongside each allocation or capacity edit. Legacy allocations are counted on first edit without a batch migration. Existing overload can be reduced, but cannot be increased. No scheduler or always-on listener is required.

## Release

Merge as a single commit so the Team Work authority, Firestore rules and web bundle share a release revision. Deploy Firestore publishes the Team Work callable first, then closes the old client-write paths. Deploy Cloudflare waits for that revision’s backend deployment to pass before publishing the UI. Clients with the previous app already open should refresh before writing.

If the backend deployment fails, retry **Deploy Firestore** on that revision with **deploy_team_work** enabled. After it succeeds, retest or rerun the matching Cloudflare deployment. Do not reopen the old direct-write rules as a workaround: those writes bypass the person-week total and immutable snapshots.

## Local verification

Install root and Functions dependencies. Start the Firestore emulator with this repo’s rules at `127.0.0.1:8097`, project `demo-certo-time`. Run `npm run test:time-security`, `npm run test:team-security`, and `npm run test:weekly-security` with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8097`. The latter two compile Functions and call the same command handler dispatched by the production callable. For navigation and exports, run `npm run test:team-ui` and `npm run test:time-ui`.
