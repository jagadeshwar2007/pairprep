# Phase 3A: subject-ID migration plan (validated by dry run)

Status: **plan for approval. Nothing in the repository was changed except adding documentation** (this file, `docs/phase3a-dryrun/*.txt`, and the earlier audit files). No code, dataset, mapping CSV or test in the repo was modified, nothing was committed or pushed, and no Firebase, auth or Drive code was added.

## 0. How this was validated

The plan was **executed end to end in a throwaway copy** of the repository at
`%TEMP%\dryrun\pairprep` (outside the repo; `node_modules` was temporarily a junction to the real one, which has since been removed and the real `node_modules` checked intact). Everything marked "verified" below was run in that copy:

| Check in the copy | Result |
|---|---|
| Seeding script run, then run again | Second run refuses ("CSV already contains subject_uid") |
| Seeded IDs vs the approved proposal CSV | **0 differences** (446 of 446 identical) |
| Existing CSV cells changed by adding the two new columns | **0** (446 rows; byte-for-byte round-trip guard passed) |
| `tsc --noEmit` | clean |
| `eslint` | clean (0 errors, 0 warnings) |
| Vitest | **99 passed** (the 75 existing, in which 2 test files were edited as described in section 8, plus 24 new) |
| Mutation checks (see section 8) | 3 deliberate breakages, all caught by the new tests |
| `next build` | success, 754 pages |
| Live server: all 446 legacy URLs | **446 of 446** return **308** to the correct new URL, which returns **200** |
| Phase 2 browser script (42 checks) against the migrated build | **42 of 42** pass, 0 console errors |

The scratch copy's own prototype files are kept for review as text in `docs/phase3a-dryrun/` (`.txt` so tooling ignores them): `migrate_subject_uids.js.txt`, `subjectIds.test.ts.txt`, `apply_to_scratch_copy.js.txt`.

One difference between the copy and what would be committed: the copy's `next.config.ts` has an extra `turbopack.root` setting needed only because of the junction. It is **not** part of the plan.

---

## 1. Review of the audit and the mapping CSV

- **446 records preserved.** The CSV has 446 rows; the dataset has 446; every current ID appears exactly once in both directions. Nothing is dropped or merged.
- **446 unique proposed IDs**, all matching `^sub_[a-z2-7]{10}$`, none equal to any current ID.
- Nothing about the audit's conclusions changed. This review **adds findings the audit missed**, each reproduced in the dry run:
  1. **Sort order silently depends on the old ID.** `src/lib/library.ts` breaks ties between records with the same semester and `order` by comparing IDs. Legacy IDs begin with the branch id, so ties were ordered by branch. With opaque IDs the unfiltered subject list would reorder randomly. Fix: tie-break on `branchId` first (identical to the old behaviour). A new test proves the default order is unchanged.
  2. **More tests reference legacy IDs than the audit said.** Besides the `-ord` shape assertion in `tests/resourceData.test.ts`, `tests/library.test.ts` hard-codes `cse-sem2-ord4-csn12401` and `cse-sem4-ord2-csn14401` in 7 places. They must be updated (section 8).
  3. **A library URL parameter carries IDs.** `?subject=<id>` (parsed in `parseFilters`) must accept old values.
  4. **Unknown subject URLs return HTTP 200 with the "not found" page** (a soft 404). This happens in the *current* repo too, so it is pre-existing and not caused by the migration. It is listed under risks.

---

## 2. Is the mapping generator reproducible?

**The tool that produced the proposal was not in the repo** (a temporary script outside it), and it read the *generated TypeScript*. So I verified reproducibility with an **independent implementation** (`migrate_subject_uids.js.txt`) that recomputes the legacy ID **directly from the CSV** with the same formula and then hashes it. It reproduces all 446 proposed IDs exactly.

The scheme: `uid = "sub_" + first 10 base32 characters of sha256("pairprep-subject:" + legacyId)` (alphabet `a-z2-7`, 50 bits). It is deterministic, platform-independent (SHA-256 is standard), and gives identical output on repeated runs.

**What it depends on, and why that matters:** the output depends on the legacy ID, which depends on `order`, the code or title, branch and semester. If any of those were edited before seeding, re-running would produce **different** IDs. Reproducibility is therefore only a property of the *one-time seeding step* on the *approved* CSV. It must never be a property of the running system.

## 3. Are the IDs stable enough for long-term use?

**Yes, because stability comes from storage, not from the hash.** After seeding:

- The uid is a plain value in a CSV column. The hash is never consulted again.
- Editing code, title, order, semester or row position cannot change it (verified by six mutation tests, section 8).
- Uniqueness, format and non-reuse are enforced by the generator (it throws) and by tests.

Properties and limits:

| Property | Assessment |
|---|---|
| Collision risk | 50 bits. Birthday probability for 446 IDs is about 9 in 100 billion; for 10,000 subjects about 4 in 100 million. Not relied upon: duplicates are rejected at generation time |
| Opaque / no meaning | Good for permanence. Bad for eyeballing, so records keep readable `legacyIds`, code and title next to them |
| Typos when copied by hand | No check character. A mistyped ID simply fails to resolve. An optional check character is an open decision (section 12) |
| Security | IDs are identifiers, not secrets. They must never be used for access control |
| Tamper risk | A person could hand-edit a uid in the CSV. Guarded by: alias table must agree with the CSV, a pre-migration link fixture, and Git review. Optional extra guard: an immutability check against the previous commit (section 7) |
| Firestore | Slash-free, short, non-sequential. Suitable as a document ID |

**IDs are stored, not regenerated at startup.** Verified three ways: (1) the generated TypeScript contains literal IDs; (2) the generator *reads* `subject_uid` and throws if it is missing, malformed or duplicated; (3) a test scans all of `src/` and fails if any file uses `createHash`, `sha256`, `randomUUID`, `nanoid` or `crypto`. The only code that can compute a uid is the one-time seeding script, which refuses to run once the column exists.

---

## 4. Everywhere old IDs are referenced

Search covered `src`, `tests`, `scripts`, `data`, `public`, config and docs.

| # | Location | Kind | Occurrences | Action |
|---|---|---|---|---|
| 1 | `data/mnnit_btech_subjects.csv` | source of truth (derived IDs today) | 446 rows | Add `subject_uid` and `legacy_id` columns |
| 2 | `src/data/mnnitSubjectsData.ts` | generated | 446 `id` values | Regenerate; adds `legacyIds` |
| 3 | `scripts/generate_subjects_data.js` | ID **derivation** (`id = branch-sem-ord-slug`) | 1 formula | Replace by reading `subject_uid`; make logic importable |
| 4 | `src/data/resourcesData.ts` | 16 resource seeds | 16 `subjectId` | Remap via alias table, same commit |
| 5 | `src/data/practiceQuestionsData.ts` | 5 question seeds + 3 `PRACTICE_SUBJECTS` entries (quiz filter buttons) | 8 | Remap |
| 6 | `src/types/index.ts` | comment shows legacy example; need new optional fields | 1 | Update comment, add `legacyIds`, `subjectMapping` |
| 7 | Route `src/app/resources/[year]/[branch]/[semester]/[subjectId]/page.tsx` | URL segment; `generateStaticParams` emits `sub.id` | dynamic | **No code change**: it uses `subject.id`, so it emits the new IDs automatically |
| 8 | Links built from IDs: `SubjectCard`, `SearchModal`, `ResourceCard`, `ResourcePreviewModal` ("copy subject link") | hrefs | 5 | **No change** (all use `subject.id` / `resource.subjectId`) |
| 9 | `src/lib/library.ts` | `?subject=` parsing; sort tie-break by id | 2 | Add legacy translation; change tie-break (section 1, finding 1) |
| 10 | `src/components/resources/ResourceLibrary.tsx` | subject `<select>` values and `?subject=` state | 3 | **No change** (consumes IDs opaquely; benefits from the `parseFilters` translation) |
| 11 | `src/app/submit/page.tsx` | `<option value={s.id}>` | 1 | **No change**. Note for Phase 3B: submissions will store this value, so they will store uids |
| 12 | `src/components/practice/QuizSession.tsx` | filters by `subjectId` from `PRACTICE_SUBJECTS` | 1 | **No change** (follows item 5) |
| 13 | `src/lib/dataValidation.ts` | joins resources and questions on `subjectId` | 4 | **No change** |
| 14 | `next.config.ts` | nothing today | 0 | Add generated 308 redirects |
| 15 | `tests/library.test.ts` | legacy IDs hard-coded | 7 | Update (section 8) |
| 16 | `tests/resourceData.test.ts` | asserts the legacy `-ord` shape | 1 | Replace with the new-format assertion (needs your approval) |
| 17 | `tests/dataValidation.test.ts` | synthetic IDs `cse-sem3-ord1-abc` | 3 | **No change**: self-contained fixtures |
| 18 | Docs: `docs/DATA_QUALITY.md`, `docs/PHASE3_READINESS.md`, `docs/PHASE3A_*`, `PAIRPREP_FEATURE_AUDIT.md` | prose mentions | 5 files | Correct wording (audit section 8); the audit and CSV keep legacy IDs on purpose |
| 19 | `src/app/admin/page.tsx` | `sub-1…3` | n/a | Unrelated (local sample submissions) |
| 20 | Outside the repo | any shared link, bookmark, or deployed URL | unknown | Covered by permanent redirects |

Checked and **not** present: `localStorage` / cookies / session data holding subject IDs, a sitemap, `robots`, analytics. The URL segments `year`, `branch` and `semester` come from the record's attributes, not from the id, so they are unaffected.

Replacing IDs only in the subject dataset would break (4), (5), (9)'s tie-break, the redirect layer, and tests (15) and (16), which is why the plan changes them together.

---

## 5. Ambiguity handling (nothing silently resolved)

- **The two Data Structures records stay separate.** `cse-sem2-ord4-csn12401` → `sub_aqje32oxeo`; `cse-sem2-ord5-csn12101` → `sub_tvbyqupzwo`. Both exist as distinct records after migration (test).
- **No link is re-pointed.** The migration only *renames* each subject ID. The 11 Data Structures links stay on the same record they have today (`sub_aqje32oxeo`), and a test proves none moved to `sub_tvbyqupzwo`. A fixture captured from the current repo (`tests/fixtures/pre-migration-links.json`: 16 resources, 5 questions) is the ground truth.
- **Every link gets an explicit status and none is `verified`.** New optional field `subjectMapping: { status: "unverified" | "unresolved" | "verified", note? }` on resources and practice questions. A test fails if any entry is `verified`.

### Unresolved-mapping register

| Item | Linked records | Status | Reason |
|---|---|---|---|
| U1 | Resources `res-ds-notes-01`, `res-ds-midsem-2025`, `res-ds-endsem-2024`, `res-ds-lab-manual`, `res-ds-pyq-compilation`, `res-ds-syllabus`, `res-ds-practice-sheets`, `res-ds-reference-cheat` | **unresolved** → `sub_aqje32oxeo` | Two same-titled CSE sem 2 records (`CSN12401`, `CSN12101`); undecided which is "Data Structures" |
| U2 | Questions `pq-ds-01`, `pq-ds-02`, `pq-ds-03` | **unresolved** → `sub_aqje32oxeo` | Same |
| U3 | `res-phys-notes-01` → `sub_oywszgryjk` | unverified | `PHN12502` is "Physics" in CSE but "Engineering Physics" in ME and PIE (title variants of one code) |
| U4 | `res-math1-notes-01`, `res-math1-endsem-2024`, `pq-math-01` → `sub_h54b7zo6ik` | unverified | `MAN11101` exists in 6 branches; these attach to the CSE record only |
| U5 | `res-os-*`, `pq-os-01` → `sub_s7k2q56ezg`; `res-dbms-*` → `sub_vcpvg46zuc`; `res-thermo-notes-01` → `sub_47gx4n77fc` | unverified | No ambiguity found, but nothing has been confirmed by a person either |

**Not decided and not designed here:** how the UI should present `unresolved` items. In this migration the status is data only; nothing in the UI changes. A display rule needs a separate approval.

---

## 6. Proposed migration algorithm

All steps land in **one commit** on a branch, after tagging the pre-migration state.

**Preconditions:** working tree clean; `npm test`, `tsc`, `lint` and `build` green; tag `pre-subject-uid-migration`.

1. **Seed once** (`node scripts/migrate_subject_uids.js`):
   1. Parse the CSV. Abort if a `subject_uid` column already exists.
   2. Abort unless the CSV round-trips through parse/unparse byte for byte (so no existing row is reformatted).
   3. For each row compute `legacy_id` with the frozen old formula, then `uid = seed(legacy_id)`. Abort on a duplicate legacy ID or any uid collision.
   4. Append columns `subject_uid`, `legacy_id` (CRLF preserved). Write `data/subject-id-aliases.json`.
2. **Generator:** `build(csvText)` becomes an importable function; the file-writing part runs only when executed directly. `id` is read from `subject_uid` (throws if missing, malformed or duplicated); `legacyIds` is read from `legacy_id`. `order` is untouched and keeps its display-sort role.
3. **Regenerate** `src/data/mnnitSubjectsData.ts`.
4. **Remap seeds:** replace every `subjectId` and `PRACTICE_SUBJECTS` entry using the alias table; keep a `// was <legacy id>` comment; add `subjectMapping` per section 5.
5. **Redirects:** `next.config.ts` builds 446 permanent (308) rules from the alias file: `/resources/:year/:branch/:semester/<legacy>` → `.../<uid>`.
6. **Library:** `resolveSubjectId()` translates legacy `?subject=` values; tie-break uses `branchId`.
7. **Tests** per section 8.
8. **Verify:** `tsc`, `lint`, `npm test`, `next build`, then a live pass over all 446 legacy URLs and the browser script.
9. **Docs:** correct statements listed in section 4, row 18.

**Properties:** idempotent (refuses to run twice); no row removed or merged; no code added or edited; no cell of the original CSV altered; the UI shows the same subjects, titles and counts, differing only in the ID text in URLs.

---

## 7. Data structures

**CSV** (two columns appended at the end, so existing column positions are unchanged):

| Column | Meaning |
|---|---|
| `subject_uid` | Permanent ID, `^sub_[a-z2-7]{10}$`. Source of truth. Never edited |
| `legacy_id` | The pre-migration ID, frozen |

**`data/subject-id-aliases.json`:**

```json
{
  "schema": 1,
  "scheme": "sub_ + 10 base32 chars, seeded once from sha256(\"pairprep-subject:\" + legacyId), then frozen",
  "aliases": { "cse-sem2-ord4-csn12401": "sub_aqje32oxeo" },
  "retired": []
}
```

`aliases` is a one-to-one map from every legacy ID to its uid (derived from the CSV columns, and tested to agree with them). `retired` lists uids that must never be reissued.

**Generated record:** `id` (uid), `legacyIds: string[]`, and every existing field unchanged.

**Optional extra guard (not in the dry run):** a script that compares the current CSV against the base branch and fails if any previously existing uid vanished, changed branch, or lost its `legacy_id`. It makes accidental or silent edits visible in CI. Listed as a decision (section 12).

**Fields added for later phases but not populated now:** the audit's `flags`, `confidence`, `slotKind`, `attachable`, `codeStatus`. They are deliberately **out of scope** for the uid migration so it stays small and reversible.

---

## 8. Test coverage

Dry-run results: **99 of 99 pass.** Your required validations map as follows.

| Your requirement | Test (in `subjectIds.test.ts` unless noted) |
|---|---|
| All 446 records remain present | "keeps all 446 records, each with a well-formed unique id"; generated data in sync with the CSV (ids, order, bytes) |
| All proposed IDs unique | same test (446 unique, format checked) |
| Every mapping points to an existing subject | "complete one-to-one map from legacy ids to existing subjects"; "agrees with the CSV columns and with each subject record"; "no retired id is reused" |
| Resource and question references preserved or flagged | "every pre-migration link maps through the alias table to the current link (nothing re-pointed)" (uses the fixture); "every reference points at an existing subject"; "nothing is marked verified; every link carries an explicit mapping status" |
| Old IDs resolve to the correct new IDs | `resolveSubjectId` test; "legacy `?subject=` selects the same subject"; "next.config redirects every legacy subject url permanently to the right new url" (446 rules); **live**: 446 of 446 URLs 308 → 200 |
| IDs unchanged when CSV order changes | "row order" (shuffled rows) and "the CSV order column" (every `order` value replaced) |
| …when the title changes | "subject titles" |
| …when the course code changes | "adding a missing course code" (test-only value, never written to real data), "correcting an existing course code", plus "moving a subject to another semester" |
| Known duplicates handled explicitly | "never merges records" (both Data Structures records exist, different IDs); "the Data Structures links are flagged unresolved and stay on the original record" |
| Generator rejects bad identity data | missing, malformed, duplicate `subject_uid` each throw |
| Behaviour that must not change | "default subject ordering is identical to the pre-migration ordering"; "application source never derives ids at runtime" |
| Existing tests continue to pass | The 75 existing tests all pass; see edits below |

**Edits to existing tests (need your explicit approval):**
- `tests/library.test.ts`: the 7 hard-coded legacy IDs are replaced by a `uidOf(legacyId)` lookup through the alias file. Assertions are unchanged.
- `tests/resourceData.test.ts`: the assertion that IDs start with `{branch}-sem{n}-ord` is replaced by "matches `^sub_[a-z2-7]{10}$`". This is a replaced assertion for the new, approved format, not a removal of coverage; the legacy shape is covered by the alias tests.
- No test is deleted or weakened otherwise.

**Mutation checks** (the tests must fail when the design is broken): (1) making the generator derive IDs from order/code/title again failed the generated-data sync test and five of the six stability tests; (2) re-pointing one Data Structures resource to the other record failed two link tests. Each was reverted and the suite returned to 99 green.

**Not covered by the dry run:** the host's redirect-count limit (unknown), CDN caching of redirects, the CI immutability script, behaviour after Firestore exists.

---

## 9. Files that would change in implementation

Measured by comparing the migrated scratch copy with the repo (excluding the scratch-only `turbopack.root`):

| File | Change |
|---|---|
| `data/mnnit_btech_subjects.csv` | +2 columns on every row (446 lines touched, **0** existing cells altered) |
| `data/subject-id-aliases.json` | **new** |
| `scripts/migrate_subject_uids.js` | **new**, one-time, refuses to re-run |
| `scripts/generate_subjects_data.js` | ~30 lines: importable `build()`, read `subject_uid`/`legacy_id`, throw on bad identity |
| `src/data/mnnitSubjectsData.ts` | regenerated (all IDs, plus `legacyIds`) |
| `src/data/resourcesData.ts` | ~48 lines: 16 `subjectId`s + `subjectMapping` |
| `src/data/practiceQuestionsData.ts` | ~21 lines: 5 `subjectId`s, 3 `PRACTICE_SUBJECTS`, `subjectMapping` |
| `src/types/index.ts` | ~12 lines: `legacyIds?`, `subjectMapping?`, types |
| `src/lib/library.ts` | ~11 lines: `resolveSubjectId`, `?subject=` translation, tie-break |
| `next.config.ts` | ~10 lines: `redirects()` from the alias file |
| `tests/subjectIds.test.ts` | **new**, 24 tests |
| `tests/fixtures/pre-migration-links.json` | **new**, captured from the current repo |
| `tests/library.test.ts`, `tests/resourceData.test.ts` | edited as above |
| `docs/DATA_QUALITY.md`, `docs/PHASE3_READINESS.md`, `README.md` (optional) | wording corrections |

**Unchanged:** every page, component, style and UI element. No Firebase, auth, Firestore or Drive.

---

## 10. Rollback strategy

1. **Before deployment (the supported rollback):** the migration is one commit; `git revert` restores the previous IDs, data and tests exactly. The tag `pre-subject-uid-migration` marks the starting point. `legacy_id` stays in the CSV, so the old IDs are always recoverable even without Git.
2. **After public deployment, rolling back IDs is NOT safe.** The redirects are permanent (308), which browsers and search engines cache. Reverting to legacy IDs would leave cached `legacy → uid` redirects pointing at pages that no longer exist. After deployment the only safe direction is forward: keep the uid routes alive and fix problems in place.
3. **After any uid is stored outside the repo (Firestore, Drive metadata, user data), IDs must be treated as irreversible.** For this reason, do **not** begin Firebase work until the migration has been deployed and observed stable.
4. If a defect is found in the new tests or alias data before deployment, fix forward on the branch; do not edit uids by hand.

---

## 11. Risks

| Risk | Mitigation |
|---|---|
| Redirect volume: 446 rules in `next.config` | Works with the current Next.js build (verified). **The hosting platform's own redirect limit was not checked** and must be confirmed before deployment |
| 308 is cached permanently by browsers | Intended; see rollback rule 2 |
| Soft 404: unknown subject URLs return 200 with the not-found UI | Pre-existing; unchanged by this plan. A separate fix may be wanted |
| Hand edits to the CSV uid column | Format, uniqueness, alias-agreement and fixture tests; optional CI immutability check |
| Test edits replace an assertion | Needs your explicit approval (section 8) |
| `subjectMapping` could be misread as an approval | Values are `unverified`/`unresolved` only; a test forbids `verified` |
| Ordering regression | Tie-break fixed and covered by a test |
| Resources on the Data Structures pair stay ambiguous | Documented in the register; no data is guessed |
| Nothing here validates the CSV against official MNNIT documents | Unchanged from the audit; separate task |

---

## 12. Unresolved decisions

1. **Approve the test edits** listed in section 8.
2. **Approve adding `subjectMapping`** to resources and questions in the same commit, or defer it to a separate commit.
3. **Optional check character** at the end of each uid to catch hand-typing errors (changes the approved `sub_` + 10 format, so it needs your decision; default: no).
4. **CI immutability script** (compare against the base branch): include in this step or later? Default: include, since it is the main guard against silent uid edits.
5. **Hosting redirect limit**: who confirms it, and what is the deployment target?
6. **Have any URLs with legacy IDs been shared or deployed?** Affects how long redirects must live (recommended: forever).
7. **Data Structures pair** (`CSN12401` vs `CSN12101`): still undecided and requires the source PDF. Until then U1 and U2 stay `unresolved`.
8. **UI treatment of `unresolved` items**: separate approval.
9. **Soft-404 fix**: in scope for a later cleanup or ignore?
10. Whether `order` should be renamed `sortOrder` now (not in the dry run, since renaming would touch pages and tests) or in a later step.

---

## 13. What I need from you to proceed

Please confirm: items 1, 2, 3, 4 above, and that the implementation may modify exactly the files in section 9. After approval the order of work is: tag, implement per section 6 on a branch, run the verification in section 6 step 8, and report before anything is committed.
