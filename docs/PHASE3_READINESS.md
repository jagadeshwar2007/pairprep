# Phase 3 readiness: backend and authentication

State after the Phase 2 redesign, the stable subject-ID migration and the follow-up UI pass. No backend, auth or Drive code exists yet; this lists where those pieces should plug in.

## Where each integration attaches

| Need | Current placeholder | What to change |
|---|---|---|
| Resource data | `DEMO_RESOURCES` in `src/data/resourcesData.ts`, imported directly by `src/app/page.tsx`, the semester page, the subject page, `SearchModal` and `ResourceLibrary` | Introduce one data-access function and replace those 5 imports. Library filtering/sorting is already pure (`src/lib/library.ts`) and works on any `ResourceItem[]`, so it can run on server results unchanged |
| Document viewing (Drive) | `getViewerSource` in `src/components/resources/ResourceViewer.tsx` (only same-site PDFs) | Add a `kind` for Drive and a branch in `getViewerSource`. The dialog, card and layout around the viewer do not change. Validate Drive URLs on the server and keep the iframe sandboxed |
| Real vs demo, verification | `isDemo`, `verified` and `subjectMapping` on each resource; `getResourceStatus` / `getSubjectMatchStatus` in `src/lib/resourceStatus.ts` decide what the UI may say; `VerificationBadge` renders it | Real resources set `isDemo: false`. "Verified" appears only when `verified` is true and the subject match is not `unresolved` (tested). Set `verified` only from the administrator approval step |
| Sign in | No sign-in action is shown, because accounts do not exist. `src/components/layout/AuthModal.tsx` is kept (unmounted) as the placeholder | Add a Sign in action to `Navbar` and replace the modal body with the provider's flow |
| Contribute | `src/components/submit/SubmissionForm.tsx` checks the entry with `validateSubmission` (`src/lib/submissionValidation.ts`, tested) and says nothing was submitted. File upload is shown as unavailable; a https link is required | Wire `handleSubmit` to the backend and re-run the same validation on the server. Enable upload when storage exists |
| Reports | `ReportResourceModal` says reports are not stored | Wire `handleSubmit` and drop the "preview" notices |
| Admin / review | `src/app/admin/page.tsx` is an information-only "Review workspace": the planned role model (manually authorised, scoped reviewers with comments; mandatory administrator approval), an empty queue and catalog health computed from the data. No actions, no access control, `noindex` | Add server-side authentication and role checks first, then the queue and review actions. Keep reviewer scope and administrator approval enforced on the server, not only in the UI |
| Notifications | `ToastProvider` / `useToast` already mounted in the root layout | Use `notify()` for save/approve/error feedback |

## Things to decide before storing data

- **Subject ids are now permanent and opaque** (`sub_` + 10 base32 characters, stored in the CSV as `subject_uid`; see `docs/PHASE3A_MIGRATION_PLAN.md`). They are safe to use as Firestore document ids. Old ids remain in `legacyIds` and `data/subject-id-aliases.json`. Do not start storing data keyed by subject id until this migration is deployed and stable, because after that point ids must be treated as irreversible.
- Resources and practice questions now carry `subjectMapping.status` (`unverified` or `unresolved`; never `verified` yet). Eight resources and three questions on the CSE semester 2 "Data Structures" record are `unresolved` until it is decided which of the two same-titled records (`CSN12401`, `CSN12101`) they belong to.
- **Library URL state** (`?q=&branch=&year=&semester=&subject=&type=&sort=`) is client-side. If results move to the server, `parseFilters` / `serializeFilters` can be reused as the contract.
- **Library page is client-rendered inside a Suspense boundary** (needed for `useSearchParams` on a prerendered route), so its first paint is a skeleton and it needs JavaScript. Server-rendering results would fix both.
- **Data-quality gaps** (missing codes, incomplete semesters) are listed in `docs/DATA_QUALITY.md`.

## Not covered by automated tests

The Phase 2 browser checks (below) were run with a throwaway script and are not in the repository. If Phase 3 is going to change these flows, consider adding Playwright to the project first.
