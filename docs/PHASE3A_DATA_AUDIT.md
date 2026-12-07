# Phase 3A: Academic data audit and stable subject-ID design

Status: **proposal for review. No application code, dataset or test was changed.** Only this report and `docs/PHASE3A_SUBJECT_ID_MIGRATION_PROPOSAL.csv` were created.

How this was done: the CSV, the generated `src/data/mnnitSubjectsData.ts`, the resource and practice-question data, the generator script, the existing validators and tests were read, and the data was analysed with throwaway scripts (kept outside the repo). Everything below is **internal consistency**. Nothing was checked against the official MNNIT syllabus PDFs that the CSV cites, so "wrong" or "missing" here means "inconsistent or absent in our data", not "wrong in the institute's documents".

---

## 1. Summary

1. **IDs do not depend on CSV row position, but they do depend on the CSV `order` column and on mutable text.** The ID is `{branch}-sem{semester}-ord{order}-{slug(code, or title if no code)}`. Shuffling rows leaves all 446 IDs unchanged (verified). But any of these change an ID: renumbering `order`, inserting a subject mid-semester, filling in a missing code (101 records), fixing a code typo, or editing a title. These are normal data-curation edits, so the current IDs are **not safe to persist** (Firestore, bookmarks, shared URLs).
2. **A course code is not a unique key.** 296 distinct codes exist; 24 are used in more than one branch; 20 records share a code with different titles, credits or L-T-P; 7 groups (15 records) reuse one pool code across several elective slots; 101 records have no code at all.
3. **Data is internally consistent where it matters for links today.** All 16 demo resources and all 5 practice questions point at existing subjects (0 invalid references). The risk is **meaning**, not validity: the 8 resources and 3 questions on Data Structures hang on one of two same-titled CSE semester 2 records, chosen arbitrarily in Phase 1.
4. **Recommended ID design:** an opaque, immutable ID (`sub_` plus 10 random-looking characters) stored in the CSV itself as a `subject_uid` column and never recomputed, with old IDs kept as permanent aliases that redirect. Ambiguity is recorded as flags on the record instead of being resolved by guessing.
5. **Proposal delivered:** a full 446-row mapping (`docs/PHASE3A_SUBJECT_ID_MIGRATION_PROPOSAL.csv`): 230 high confidence, 179 medium, 37 low. All proposed IDs are unique.
6. **Several statements in earlier docs were imprecise** (section 8).

Decisions needed from you are collected in section 9.

---

## 2. Current architecture and ID generation

### 2.1 Pipeline

```
data/mnnit_btech_subjects.csv  --(node scripts/generate_subjects_data.js)-->  src/data/mnnitSubjectsData.ts (committed, generated)
                                                                               |
                          src/data/academicData.ts (re-exports SUBJECTS, BRANCHES, ACADEMIC_YEARS)
                                                                               |
        pages, library search (src/lib/library.ts), SubjectCard, SearchModal, resources, practice questions
```

The generated file is currently **in sync** with the CSV (same 446 IDs, same order). Nothing tests that; it holds only because someone reran the generator.

### 2.2 How the ID is built (`scripts/generate_subjects_data.js`)

```js
const codeOrTitleSlug = slugify(courseCode || title);
const id = `${branchId}-sem${semester}-ord${order}-${codeOrTitleSlug}`;
```

`order` is the CSV's `order` column (a hand-maintained 1..n position within each branch-semester), **not** the physical row index. In the current data `order` is contiguous and unique in all 75 branch-semester groups, which is why IDs are currently unique (446/446).

### 2.3 What changes an ID (measured)

| Edit | Effect |
|---|---|
| Reorder CSV **rows**, leaving the `order` column alone | **No change.** Verified by shuffling all rows and regenerating: identical ID set |
| Insert or reorder a subject within a semester (renumbering `order`) | Every later subject in that semester gets a new ID. Example: inserting one subject at position 2 of CSE semester 3 changes 5 of its 6 IDs |
| Supply a missing course code | ID changes, because the slug switches from title to code. Affects all **101** no-code records |
| Fix a code typo (`CS12105`, `MA-1101`, `HSN16XXX`, ...) | ID changes |
| Edit a title (for no-code records) | ID changes |
| Rename a branch id, or move a subject to another semester | ID changes |

Other properties:

- Uniqueness depends on `order` being unique per group. Nothing enforces that in the CSV; only the generated file's tests catch it afterwards.
- 8 IDs are very long because composite titles are slugged, e.g. `ece-sem1-ord3-professional-communication-introduction-to-ai-and-machine-learning`. Not a correctness problem, but they make poor URLs and Firestore document IDs.
- Every consumer treats the ID as an opaque key but the **format is hard-coded in one test**: `tests/resourceData.test.ts` asserts `id.startsWith("{branch}-sem{n}-ord")`.

### 2.4 Where IDs are used today

- Route param: `/resources/[year]/[branch]/[semester]/[subjectId]` (`generateStaticParams` emits all 446).
- Library URL filter: `?subject=<id>`.
- `DEMO_RESOURCES` seeds and `DEMO_PRACTICE_QUESTIONS` seeds (`subjectId`), and `PRACTICE_SUBJECTS`.
- Links in `SubjectCard`, `ResourceCard`, `SearchModal`, `ResourcePreviewModal` ("copy subject link").
- Unknown to us: any link already shared externally (the repo is on GitHub; if a deployment exists, its URLs contain these IDs).

### 2.5 The generator's own validation is weak

The report embedded in the generated file says `duplicateRecordsCount: 0`. That check only fires when branch, semester, code **and** title are identical, so it misses every duplicate described in section 3. Its "incomplete semesters" list is **typed into the generator**, not computed. Treat that embedded report as a note, not a check.

---

## 3. Data-quality findings

### 3.1 Missing course codes: 101 of 446

| By type | Count | | By branch | Count (of that branch's rows) |
|---|---|---|---|---|
| core | 64 | | Electrical (EE) | 23 of 25 |
| eaa (Extra Academic Activity) | 24 | | Civil | 20 of 46 |
| elective_slot | 8 | | Biotech | 16 |
| project | 3 | | ECE | 15 |
| audit | 2 | | ECM | 14 |
| | | | PIE 5, Materials 5, ME 2, CSE 1 | |

Examples: "Extra Academic Activity-B" (15 records, no code), "Mathematics-II" (4), "Environment and Climate Change" (3), and **all EE core subjects** ("Electrical Machines-I", "Control System-I", "Power System-I", ...). Many carry a note such as "Group-wise alternation; code not given", so the source itself may not print a code. **Codes must not be inferred from other branches.**

### 3.2 Malformed, range or incomplete codes: 71

| Kind | Count | Examples |
|---|---|---|
| Range or list of codes in one cell | 66 | `EAN11700-EAN11710`, `MEN15251-MEN15279`, `CEN12400/CEN12401/CEN12402`, `MEN17351/MEN17352` |
| Incomplete / truncated | 4 | `HSN16XXX` (ECE sem 6, note "Code incomplete in source"), `CHN16260+` (CHE sem 6, three records) |
| Non-standard format | 1 | `MA-1101` (EE sem 1; flagged "as printed in syllabus page") |

Range codes describe a **pool or slot**, not one course. They are not course identifiers.

### 3.3 Duplicate and shared course codes

**Within one branch-semester: 15 records in 7 groups**, all elective-pool placeholders sharing a pool code:
ME sem 5 (2), ME sem 6 (2), PIE sem 5 (2), PIE sem 6 (2), CHE sem 5 (2), CHE sem 6 (3, code `CHN16260+`), Materials sem 5 (2). Example: `MEN15251-MEN15279` is on both "Core Elective Course-2" and "Core Elective Course-3".

**Across branches: 24 distinct codes appear in 2 or more branches.** Classification of the 64 records involved:

| Class | Records | Meaning |
|---|---|---|
| Shared, consistent | 36 | Same title, credits and L-T-P (e.g. `MAN11101` Mathematics-I in 6 branches) |
| Shared, title variants only | 8 | e.g. `PHN12502` "Physics" (CSE) vs "Engineering Physics" (ME, PIE) |
| Shared, **conflicting** metadata | 20 | Different credits, L-T-P or unrelated titles |

Concrete conflicts:

- `MAN12107`: "Computer based Numerical and Statistical Techniques", 3 credits, 2-0-2 (ME, PIE) **and** "Mathematics-II", 4 credits, 3-1-0 (ECM).
- `CHN11102` "Engineering Thermodynamics": 2-1-0 (Chemical) vs 3-0-0 (ECM).
- `HSN16603` Soft Skills: 3-0-0 (ME, PIE) vs 2-0-1 (Materials); title differs ("Soft Skill and Personality Development" vs "Soft Skills and ...").
- `AMN16351`: "Group Project", 3 credits, 0-0-6 (ECM) vs "Group Project / Research Project-II", 2 credits, 0-0-4 (Materials).
- `CSN12401`: "Data Structures" (CSE) vs a four-way alternating slot "Data Structures / Intro to Simulation Tools / Engineering Innovation and Design / Intro to Engineering and Design" (ECM).
- `HSN11600`, `IDN11600`, `CYN11502`: same code, differently worded titles across branches.

**Conclusion: a course code does not identify a subject** in this dataset, neither globally nor within a branch.

### 3.4 Duplicate and ambiguous names

- **Same title twice in one semester (1 case):** CSE semester 2, "Data Structures" as `CSN12401` (order 4) and `CSN12101` (order 5), both 2-0-2, 3 credits. The source note on one says "source lists Data Structures twice (CSN12401 and CSN12101)" and on the other "Core Engineering Essentials Course-III; duplicate title as printed". Whether they are two courses, a theory/lab pair, or a printing error is **unknown**.
- **Same title in different semesters of one branch (21 groups):** mostly alternating slots ("Extra Academic Activity-B" in sems 3-7 for ECM) and Chemical's "Physics / Chemistry" / "Engineering Graphics / Workshop..." pairs that repeat by design.
- **Same title under several codes:** 41 titles map to more than one code.
- **Alternating or choice slots: 73 records** have a title containing " / " or a note like "Group-wise alternation" / "Choose one". These are slots where a student takes one of several courses, not single courses.
- **Placeholder slot types:** 55 `elective_slot` and 39 `eaa` records are slots rather than named courses.

### 3.5 Coverage by branch and semester (subject count)

| Branch | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 |
|---|---|---|---|---|---|---|---|---|
| CSE | 8 | 7 | 6 | 6 | 5 | 5 | 5 | **1** |
| ECE | 8 | 7 | 8 | 7 | 7 | 6 | 5 | **1** |
| CE | 8 | 7 | 7 | 7 | 6 | 7 | 3 | **1** |
| ME | 8 | 7 | 7 | 8 | 6 | 7 | 5 | **1** |
| PIE | 8 | 7 | 8 | 8 | 6 | 7 | 5 | **1** |
| Biotech | 8 | 7 | 7 | 6 | 6 | 7 | 4 | **1** |
| ECM | 7 | 8 | 8 | 8 | 7 | 7 | 5 | **1** |
| Materials | 8 | 7 | 7 | 6 | 7 | 7 | 6 | **1** |
| CHE | 8 | 7 | 6 | 6 | 5 | 6 | **none** | **none** |
| EE | 6 | 7 | 6 | 5 | **1** | **none** | **none** | **none** |

- **Missing entirely:** CHE semesters 7-8; EE semesters 6-8. EE semester 5 has a single subject.
- **Semester 8 has exactly one record** in 8 branches (14 credits in each). Plausibly a project slot, but nothing in the data confirms it.
- All `year` values agree with `ceil(semester/2)`. One record has 0 credits: `ece-sem1-ord7-environment-and-climate-change` (audit, "0 credits as printed").

### 3.6 Mixed curriculum versions

`effective_from` is **one value per branch**: 8 branches 2022-23, ECM 2023-24, Materials 2024-25, with 10 different source PDFs (one per branch). So the dataset is one curriculum version per branch and cannot represent a later revision of the same branch. A future revision needs a defined answer to "same subject ID or new one?" (section 5.5).

### 3.7 Linked data: resources and practice questions

**All references are valid:** 0 resources and 0 practice questions point at a missing subject. (`validateResources`, `validatePracticeQuestions` and `tests/resourceData.test.ts` enforce this today.)

| Subject (current id) | Code | Resources | Questions | Ambiguity |
|---|---|---|---|---|
| `cse-sem2-ord4-csn12401` Data Structures | CSN12401 | **8** | **3** | **High.** Sibling `cse-sem2-ord5-csn12101` has the same title; code also used by an alternating ECM slot. Which record is "the" Data Structures is a guess made in Phase 1 |
| `cse-sem2-ord1-phn12502` Physics | PHN12502 | 1 | 0 | Medium. Same code titled "Engineering Physics" in ME and PIE |
| `cse-sem1-ord2-man11101` Mathematics-I | MAN11101 | 2 | 1 | Low risk for identity (identical in 6 branches), but resources are attached to the **CSE record only**, so other branches' Mathematics-I pages show none |
| `cse-sem4-ord2-csn14401` Operating System | CSN14401 | 2 | 1 | None found |
| `cse-sem5-ord2-csn15401` Database Management System | CSN15401 | 2 | 0 | None found |
| `me-sem1-ord5-men11101` Engineering Thermodynamics | MEN11101 | 1 | 0 | None found |

Other observations:

- The demo resource and question **content** (e.g. "Endsem 2023-24") is placeholder text. Titles are marked `[Demo]`; no real paper exists. Whether a question genuinely fits its subject was never checked.
- `src/app/admin/page.tsx` contains hard-coded sample submissions with **codes that exist nowhere in the dataset** (`CS13101`, `ME13101`, `CS15101`) and **made-up student names and registration numbers** ("Aakash Verma (Reg. 20234012)", ...). They are unrelated to subject IDs but are fabricated institutional-looking data.
- The submit page lets a contributor type a **free-text custom subject**, which is by definition an unmapped subject.

### 3.8 Unverified academic assumptions in the application

| Assumption | Where | Current UI treatment |
|---|---|---|
| Grade points A+ 10, A 9, B+ 8, B 7, C 6, D 4, F 0 | `src/lib/academicMath.ts` (`GRADE_POINTS`) | Labelled "assumed scale" |
| CGPA to percentage = CGPA x 9.5 | `CgpaCalculator.tsx` lines ~180-190 | Labelled a rough estimate, not official |
| Attendance default 75%, presets 75/80/85; fallback to 75 for invalid input | `AttendanceCalculator.tsx` (26, 102), `computeAttendance` | Labelled "assumption, not an official rule" |
| 8 semesters maximum; credits input capped at 35 | `CgpaCalculator.tsx` (24, 119) | Not labelled |
| Default demo values presented as if real: GPA course names/credits/grades ("Data Structures and Algorithms" 4 cr A+, "Digital Logic & Computer Org" ...) and CGPA semester SGPAs/credits (8.4/22, 8.8/22, 9.1/24, 8.9/24) | `GpaCalculator.tsx` (18-24), `CgpaCalculator.tsx` | **Not labelled.** A student could read them as typical values |
| Academic calendar dates, 77/71 instructional days | `academicCalendarData.ts` | Described as transcribed; some events say "Needs Manual Verification" |
| Year descriptions ("Open electives, major degree project (BTP), industrial training seminars..." for year 4) and branch descriptions | `academicData.ts`, generator `BRANCH_CONFIG` | Authored by us; presented as plain description |
| Credits and L-T-P taken from the CSV, including 4 rows noted "Detailed syllabus says 4 credits" | CSV | Not cross-checked against the PDFs |
| Practice questions are generic and correct | `practiceQuestionsData.ts` | Labelled sample/generic; correctness not fact-checked |

---

## 4. Existing tests and validators (what they do and do not cover)

Covered today (`tests/resourceData.test.ts`, `tests/dataValidation.test.ts`, `src/lib/dataValidation.ts`): unique subject IDs; 446 records kept; known branch and year/semester consistency; ID has the `{branch}-sem{n}-ord` shape; resources and questions reference existing subjects; resource denormalised fields agree with the subject; demo labelling; local file existence; answers in range.

**Not covered:**

- Generated file in sync with the CSV.
- ID stability (row shuffle, edits).
- Any detection of duplicate or shared codes, duplicate titles, missing codes, range codes, or coverage gaps. These are only prose in `docs/DATA_QUALITY.md`.
- Alias or migration mappings (none exist).
- Resources attached to placeholder or alternating slots.

---

## 5. Recommended stable-ID strategy

### 5.1 Requirements (from the brief) and what they imply

| Requirement | Implication |
|---|---|
| Not dependent on row numbers or positions | Drop `order` from the identity. Keep it only as a display sort key |
| Existing resources and questions keep their subject | Old ID to new ID mapping must be complete, one-to-one and applied in one change |
| Duplicates and ambiguity flagged, not merged | Ambiguity is data (flags), never a reason to collapse two records |
| Missing codes not invented | Identity must not need a code. `courseCode` stays null |
| Nothing deleted to tidy | All 446 records stay; new fields are added |
| Firestore-ready | Opaque, slash-free, short, non-sequential, never reused |

### 5.2 Options considered

| Option | Stable when a code is filled in? | Unique? | Verdict |
|---|---|---|---|
| A. Keep current scheme | No (101 records), no on reorder of `order` | Only by convention | Rejected |
| B. Readable ID from course code | Yes for coded rows | **No** (24 shared codes, 15 pool duplicates, 101 with no code) | Rejected: code is not a key |
| C. Hash of (branch, semester, code, title) | **No**: any attribute edit changes it | Mostly | Rejected: same weakness as A |
| D. **Opaque ID assigned once and stored in the data** | **Yes** | Yes (validated) | **Recommended** |
| E. Readable but frozen at creation (`cse-s2-csn12401`) | Yes, but becomes stale/misleading after a code fix; collisions for pool slots need suffixes | Needs manual disambiguation | Acceptable fallback if you strongly prefer readable URLs |

### 5.3 Recommended design (Option D)

**Identity.** Each CSV row gets a `subject_uid` column, e.g. `sub_aqje32oxeo`: the prefix `sub_` plus 10 characters from `a-z2-7`. The generator **reads** it and **never computes** it. The CSV row, not the array position, carries the identity, so reordering rows, renumbering `order`, filling a code or correcting a title cannot change it.

**What a uid means:** one curriculum slot of one branch in one curriculum version (what is today one CSV row). It is immutable.

Rules:

1. Never recompute or edit an existing uid.
2. Filling a code, fixing a typo, retitling, or changing credits keeps the uid.
3. Moving a subject to another semester keeps the uid (the semester is an attribute). Moving it to another branch is a new record.
4. A change of curriculum version for the same slot creates a **new** uid, linked by an optional `supersedes` field. (Open question Q4.)
5. Retired uids are never reused. They are listed in a tombstone list so a deletion cannot silently re-point old links.
6. Uniqueness, format and non-reuse are enforced by tests and by the generator.

**One-time seeding.** To make the migration reproducible and reviewable, the first set of uids is derived from the legacy IDs: `sub_` + first 10 base32 chars of `sha256("pairprep-subject:" + legacyId)`. That derivation is used **once**, written into the CSV, and then frozen; later rows get a fresh random uid from a helper command that checks for collisions. The 446 proposed values (all unique) are in the CSV deliverable. They are illustrative: if you pick a different format, the same table is regenerated.

**Aliases.** `data/subject-id-aliases.json` maps every legacy ID to its uid (446 entries, a bijection). Old URLs (`.../cse-sem2-ord4-csn12401`) are redirected permanently to the new ones, and `?subject=<legacy>` is translated. The file is also the record that stops a uid from disappearing.

**Data model (also the Firestore shape).** Document `subjects/{uid}`:

| Field | Notes |
|---|---|
| `id` (= doc id) | the uid |
| `legacyIds[]` | previous IDs |
| `branchId`, `semester`, `yearId` | structural attributes (mutable) |
| `courseCode` | string or **null**; never invented |
| `codeStatus` | `present` / `missing` / `range_or_list` / `incomplete` / `nonstandard` |
| `title`, `credits`, `ltp`, `type`, `note` | as today |
| `sortOrder` | the old `order`, display only |
| `flags[]` | machine-readable ambiguity, see below |
| `confidence` | `high` / `medium` / `low` |
| `slotKind` | `course` / `elective_pool` / `eaa` / `project` / `audit`, plus an `alternating` flag |
| `attachable` | whether resources may be attached without a human deciding the mapping |
| `curriculum` | `{ effectiveFrom, sourceUrl }` |

Firestore notes: random IDs avoid sequential-key hotspots and contain no `/`; filtering by `branchId` + `semester` needs a composite index; resources store `subjectId = uid` and may keep denormalised snapshots, as the code already does through `hydrateResource`.

**Flags** (computed by the generator and also stored; all names appear in the proposal CSV): `missing_code`, `range_or_list_code`, `incomplete_code`, `nonstandard_code`, `flagged_in_source`, `code_shared_within_semester`, `code_shared_across_branches_consistent`, `code_shared_with_title_variants`, `code_shared_with_conflicting_metadata`, `duplicate_title_within_semester`, `alternating_or_choice_slot`, `placeholder_slot_type_*`, `zero_credits`.

**Confidence rules** used in the proposal: *low* = any of duplicate title in semester, flagged in source, conflicting shared code, incomplete or non-standard code, code shared within a semester. *medium* = missing code, range code, alternating slot, title variants, zero credits. *high* = none of the above.

### 5.4 Allowed ambiguity is declared, not silent

A checked-in `data/known-ambiguities.json` lists each ambiguous record with a reason and, when known, a decision. Tests fail if a **new** ambiguity appears that is not listed, or a listed one no longer exists. That makes every duplicate a deliberate, visible decision instead of something a cleanup can hide or a generator can silently merge.

### 5.5 Shared courses and curriculum versions (design only)

Mathematics-I is the same course in 6 branches, but each branch has its own record, so a resource attached to the CSE record is invisible to ME students. A **canonical course layer** could fix that: an optional `courseGroupId` that links records only when the code is present, the metadata is identical, and a human has confirmed it. It must never be inferred from the code alone (section 3.3). Recommendation: **do not build it in 3B**; just keep `courseCode` and `codeStatus` clean so it can be added later without changing uids.

---

## 6. How the application should handle each case

| Case | Recommended handling |
|---|---|
| **Missing course code** (101) | Keep the record with `courseCode: null`. UI already shows "Code not listed"; keep that wording. Identity is the uid, so resources can attach normally. Searchable by title only. Never synthesise a code. Provide an admin/maintainer backlog list. Adding the code later is an attribute edit and does not change the uid |
| **Range, list or incomplete codes** (71) and **pool or alternating slots** | Treat as slots (`slotKind`), not courses. Display as "Elective pool" or "Choose one of ...". `attachable: false` until a maintainer maps a resource to a real course, so a resource cannot be attached to "Core Elective Course-2" by accident |
| **Duplicate or shared codes** | Never key, join or deduplicate on code. Search by code returns all matches with branch and semester shown. Conflicting cases carry `code_shared_with_conflicting_metadata` and a "check with your department" hint |
| **Duplicate names** (CSE sem 2 Data Structures) | Keep both records. Disambiguate in the UI with code and note, e.g. "Data Structures (CSN12401)" and "Data Structures (CSN12101, listed twice in source)". Do not merge. Log in `known-ambiguities.json` |
| **Unverified academic rules** | Move all assumptions (grade points, x 9.5, 75% and presets, 35-credit cap, default sample values) into one `assumptions` module with `verified: false` and `source: null`. Tools read from it and render the existing "assumption" notice from the same place. Replace invented default sample values with empty or clearly neutral rows. Never describe a value as official until a source is recorded |
| **Resource whose subject mapping is uncertain** | Add `subjectMapping: { status: "confirmed" | "uncertain", note }` to resources. Uncertain ones are hidden from the public library or shown with a banner, and appear in a review list. Free-text "custom subject" submissions go to an `unmapped` queue and are never auto-attached. The 8+3 Data Structures demo items should be marked `uncertain` until a maintainer decides which record is the course |

---

## 7. Proposed migration approach

The full table is **`docs/PHASE3A_SUBJECT_ID_MIGRATION_PROPOSAL.csv`** (446 rows). Columns: `current_id`, `proposed_stable_id`, `branch`, `semester`, `csv_order`, `course_code`, `code_status`, `subject_name`, `flags`, `confidence`, `linked_demo_resources`, `linked_practice_questions`, `migration_notes`.

Summary: 446 rows, 446 unique proposed IDs; **230 high, 179 medium, 37 low** confidence. 274 records have a standard code, 101 none, 66 are ranges or lists, 4 incomplete, 1 non-standard.

Records with linked demo data (these must be remapped in the same change):

| Current id | Proposed id | Code | Linked | Confidence | Flags |
|---|---|---|---|---|---|
| `cse-sem1-ord2-man11101` | `sub_h54b7zo6ik` | MAN11101 | 2 res / 1 q | high | `code_shared_across_branches_consistent` |
| `cse-sem2-ord1-phn12502` | `sub_oywszgryjk` | PHN12502 | 1 res | medium | `code_shared_with_title_variants` |
| `cse-sem2-ord4-csn12401` | `sub_aqje32oxeo` | CSN12401 | **8 res / 3 q** | **low** | `duplicate_title_within_semester`, `code_shared_with_title_variants` |
| `cse-sem4-ord2-csn14401` | `sub_s7k2q56ezg` | CSN14401 | 2 res / 1 q | high | none |
| `cse-sem5-ord2-csn15401` | `sub_vcpvg46zuc` | CSN15401 | 2 res | high | none |
| `me-sem1-ord5-men11101` | `sub_47gx4n77fc` | MEN11101 | 1 res | high | none |

The 37 low-confidence records are the ones most worth human review before data enters a database: 15 pool-code duplicates (12 in ME/PIE/CHE/Materials plus the 3 incomplete `CHN16260+` slots), 17 records whose shared code has conflicting metadata (e.g. `MAN12107`, `CHN11102`, `HSN16603`, `AMN16351`), 3 flagged in the source (`cs12105`, `csn12101`, `ma-1101`), the incomplete `hsn16xxx`, and the CSE Data Structures record `csn12401`.

### Phases (nothing here has been done)

1. **Seed** (this proposal): confirm the ID format and the table.
2. **Convert** (next implementation step, section 11): add `subject_uid` to the CSV, make the generator read it, regenerate, add aliases, remap resource and practice-question seeds in the same commit.
3. **Redirect**: old URLs and `?subject=` values resolve through the alias file.
4. **Freeze**: tests prevent any uid from changing or disappearing.
5. **Only then** proceed to Firestore (Phase 3B/3C), using the uid as document ID.

Safety properties of the conversion: it is mechanical and reversible (the alias file is the inverse map); no record is deleted or merged; no code is added or changed; the UI shows the same subjects, titles and counts, and only the ID strings in URLs differ.

---

## 8. Corrections to earlier documentation

These are in `docs/DATA_QUALITY.md` / `docs/PHASE3_READINESS.md` and should be fixed in the next step:

1. They say reordering CSV rows changes IDs. **Imprecise:** row order does not matter; the `order` column, the code (or title when no code), and branch/semester do.
2. `DATA_QUALITY.md` says "8 records share a code with another record in the same branch and semester". The correct figure is **15 records in 7 groups**, all pool placeholders.
3. The "duplicate course codes" description should also state the cross-branch conflicts in section 3.3, which were not previously reported.
4. The embedded `MNNIT_SUBJECTS_VALIDATION_REPORT` (0 duplicates; hard-coded incomplete semesters) should not be cited as evidence of data health.

---

## 9. Risks and unresolved questions

**Decisions needed**

- **Q1. ID format.** Opaque `sub_xxxxxxxxxx` (recommended) or frozen readable IDs (Option E)? Opaque IDs make URLs less descriptive; the redirect layer and page titles mitigate that.
- **Q2. Data Structures pair.** Are `CSN12401` and `CSN12101` two courses, a theory/lab pair, or one course printed twice? This needs the source PDF. Until answered, the 8 resources and 3 questions on `CSN12401` are `uncertain`.
- **Q3. Alternating and pool slots.** Keep each slot as one record (recommended now), or split alternatives into separate subjects later? Splitting would create new uids and is a separate decision.
- **Q4. Curriculum versions.** When a branch's syllabus is revised, new uid (recommended) or the same uid with a version history?
- **Q5. Shared courses.** Build the canonical course layer later (recommended) or sooner, to share Mathematics-I resources across branches?
- **Q6. Source of truth for missing codes.** The CSV cites per-branch PDFs. Who verifies codes against them? I did not.
- **Q7. Published URLs.** Has any URL containing a current ID been shared or deployed? That decides how long the redirect layer must live (recommended: forever).

**Risks**

- The remap touches data, routes and tests at once. Partial application would orphan resources, so it must be a single reviewed change with the tests below.
- Redirects: 446 aliases need a generated redirect map; static pre-rendering and the Next.js configuration in use must be checked first (this version's behaviour differs from older Next.js, per `AGENTS.md`).
- `tests/resourceData.test.ts` asserts the legacy ID shape. It must be changed to assert the new shape on uids and the legacy shape on `legacyIds`. That edit replaces an assertion rather than removing coverage, but you should approve it explicitly.
- The `?subject=` library parameter and the "copy subject link" feature expose IDs to users, so aliasing must cover both.
- Low-confidence records may turn out to be wrong in the CSV itself once checked against the PDFs; the design absorbs that (attribute edits keep the uid), but the flags and `known-ambiguities.json` will need updating.
- Nothing in this audit verifies the CSV against MNNIT's documents. Treat all content claims as unverified until that is done.

---

## 10. Tests required before migration

To be written in the next step. Items marked (existing) already exist.

**ID stability and integrity**

1. Generated file is in sync with the CSV (IDs, count, field values). *New.*
2. **Row shuffle:** shuffle CSV rows, regenerate, assert every uid and its attributes are unchanged. *New* (requires the generator's core logic to be an importable pure function).
3. **Edit invariance:** filling a missing code, fixing a typo, retitling, changing credits, and renumbering `sortOrder` do not change the uid. *New.*
4. Every record has a `subject_uid` matching `^sub_[a-z2-7]{10}$`; all unique. *New.* (Replaces the legacy-shape assertion, see risks.)
5. **Legacy aliases:** the alias file has exactly 446 entries, is one-to-one, every target exists, and every legacy ID matches the legacy scheme applied to the pre-migration CSV. *New.*
6. **No reuse, no loss:** no uid in the aliases or tombstone list is missing from the data (unless tombstoned), and tombstoned uids are never reissued. *New.*
7. Unique subject IDs and 446 records retained. *(existing)*

**Ambiguity detection**

8. Fixtures prove the detectors find: missing code, range or list code, incomplete code, non-standard code, code shared within a semester, code shared across branches (consistent / title variants / conflicting), duplicate title within a semester, alternating slot. *New.*
9. **Known-ambiguities allowlist is exact:** every detected ambiguity is listed with a reason, and every listed entry still exists. A new duplicate fails CI until someone records a decision. *New.*
10. No record has an invented code: `courseCode` is either empty (`null`) or literally present in the CSV source. *New.*
11. Coverage matrix snapshot: the current gaps (CHE 7-8, EE 6-8, EE sem 5, sem 8 singletons) are an explicit, reviewed allowlist, so a gap cannot appear or disappear unnoticed. *New.*

**Links**

12. Every resource references an existing subject (uid). *(existing, adapted to uids)*
13. Every practice question references an existing subject. *(existing, adapted)*
14. Resource denormalised fields still agree with the subject. *(existing)*
15. No resource or question is attached to a subject with `attachable: false`, and every resource on a low-confidence subject carries `subjectMapping.status = "uncertain"`. *New.*
16. **Migration mapping:** applying the alias map to the pre-migration resource and question seeds reproduces exactly the post-migration seeds (same resources, same subjects, nothing orphaned). *New.*

**Routes and UI**

17. Every uid has a generated page; every legacy URL resolves to a redirect to the correct uid (checked against the generated redirect list). *New.*
18. `?subject=<legacy>` is translated to the uid. *New.*
19. Existing library, search and browser flows still pass. *(existing tests, plus the Phase 2 browser checks re-run)*

**Assumptions**

20. Every entry in the assumptions module has `verified: false` and no fabricated `source`, and the tool UIs render the "assumption" notice from it. *New.*

---

## 11. Changes planned for the next implementation step (not started)

**Data**
- `data/mnnit_btech_subjects.csv`: add `subject_uid` column populated from the approved proposal. No row deleted, no code added or altered.
- `data/subject-id-aliases.json` (new): legacy ID to uid, plus a tombstone list.
- `data/known-ambiguities.json` (new): each detected ambiguity with a reason (decisions left blank where unknown).

**Generator and generated data**
- `scripts/generate_subjects_data.js`: split into an importable pure builder plus a thin file writer; read `subject_uid`; emit `id = uid`, `legacyIds`, `codeStatus`, `flags`, `confidence`, `slotKind`, `attachable`, `sortOrder` (formerly `order`); compute the validation report from the data instead of hard-coding it; fail on a missing or duplicate uid.
- `src/data/mnnitSubjectsData.ts`: regenerated.
- `src/types/index.ts`: new optional `Subject` fields.

**Linked data**
- `src/data/resourcesData.ts`, `src/data/practiceQuestionsData.ts`: remap `subjectId` through the alias table in the same commit; add `subjectMapping` to resources, marking the Data Structures items `uncertain`.

**Routing**
- `next.config.ts` (or equivalent): generated redirects from legacy IDs. `src/lib/library.ts`: translate legacy `?subject=` values.

**UI (minimal, no redesign)**
- `SubjectCard` and the subject page: disambiguate duplicate titles; show a short "slot, not a single course" note for pool and alternating records. Existing "Code not listed" wording kept.

**Tests**
- Add the tests in section 10; update the one legacy-shape assertion in `tests/resourceData.test.ts` (with your approval).

**Docs**
- Correct `docs/DATA_QUALITY.md` and `docs/PHASE3_READINESS.md` (section 8).

**Not part of the next step:** Firebase, authentication, Firestore, Drive, the shared-course layer, splitting alternating slots, changing any academic value, removing the invented defaults in the calculators and admin sample data (listed here as follow-ups; I would do them as a separate small change once you approve).
