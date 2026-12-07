# Pairprep — MNNIT Academic Platform

> **Your Branch. Your Semester. Your Preparation.**

Pairprep is a centralized academic platform designed for all 4 years and B.Tech branches at **Motilal Nehru National Institute of Technology (MNNIT Allahabad)**. It integrates lecture notes, previous-year question papers (PYQs), midsem/endsem exams, laboratory manuals, question practice sessions, academic calculators, and the official MNNIT Academic Calendar.

---

## 🚀 Tech Stack

* **Framework**: Next.js 16 (App Router)
* **Language**: TypeScript
* **Styling**: Tailwind CSS & custom shadcn-style component architecture
* **Icons**: Lucide React

---

## 🛠️ Getting Started

First, install dependencies (if not already installed):

```bash
npm install
```

Run the local development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to view the application.

---

## Design system

The look is meant to be changed. Everything visual is driven from `src/app/globals.css`:

- **Accent:** the Tailwind `indigo` scale is redefined as a muted ink blue. Change those eleven values to re-colour the whole site.
- **Semantic tokens:** `paper` (page background), `ink` / `ink-muted` (text), `surface` / `surface-muted` (cards, inputs, quiet panels), `line` / `line-strong` (borders; also the default border colour), `rounded-card` / `rounded-control`, `shadow-card` / `shadow-raised` / `shadow-overlay`, and two short animations (`animate-fade-in`, `animate-rise-in`, both disabled under `prefers-reduced-motion`). Shared components use these names rather than hard-coded colours.
- **Type:** Geist for text and a serif display face for headings (`font-display`). Light theme only: `dark:` utilities are inert (they apply only under a `.dark` class that nothing sets).

Shared components are in `src/components/ui/`: `Button` (+ `buttonClass` for link buttons), `Input`, `Select`, `Card`, `Badge`, `Modal` (portal, focus trap, Escape, labelled; `variant="sheet"` for a bottom sheet on phones), `Toast` (`useToast`), `Feedback` (`Notice`, `EmptyState`, `Skeleton`), `Controls` (`SearchField`, `FilterChip`, `Field`), `Navigation` (`TabNav`, `ProcessList`, `CheckList`), `Table` and `Layout` (`Page`, `PageHeader`, `Section`).

**Resource status.** What the interface may say about a resource comes from `src/lib/resourceStatus.ts` and is rendered by `VerificationBadge`: demo entries always show *Demo*, and *Verified* appears only for a real resource whose data says it was verified and whose subject match is not undecided.

## 📦 Project Structure

```text
src/
├── app/                  # Next.js App Router pages and layouts
│   ├── calendar/         # Official MNNIT Academic Calendar (2026-27)
│   ├── resources/        # 5-tier academic hierarchy (Year > Branch > Sem > Subject > Material)
│   ├── practice/         # Question practice and assessment
│   ├── tools/            # Attendance (75% rule), Scientific Calc, Timer, SGPA, CGPA
│   ├── submit/           # Student resource contribution portal
│   └── admin/            # Administrative review and moderation
├── components/           # Reusable UI, layout, academic, and calendar components
├── data/                 # Data catalogs (Academic curricula, resources, official calendar)
├── lib/                  # Pure logic (tested): library search/filter, data validation, expression parser, GPA/attendance math, timer
└── types/                # Strongly-typed TypeScript domain definitions
```

---

## 📜 Build & Verification

```bash
# Type check
npx tsc --noEmit

# Run lint check
npm run lint

# Run unit tests (data model, calculators, timer, calendar)
npm test

# Build production bundle
npm run build
```

## Subject ids

Every subject has a permanent, opaque id (`subject_uid`, format `sub_` + 10 lowercase base32 characters) stored in `data/mnnit_btech_subjects.csv`. The generator reads it; nothing derives ids at runtime. The previous ids are kept in the `legacy_id` column and `data/subject-id-aliases.json`; old subject URLs redirect (308) and legacy `?subject=` values are translated.

- Never edit an existing `subject_uid` or reuse a retired one (list retired ids in `retired` in the alias file).
- Regenerate the subject data after editing the CSV: `node scripts/generate_subjects_data.js`.
- **Immutability check:** `npm run check:subject-uids` verifies the working tree is consistent and that no id issued on the base branch was changed or lost. It needs the base commit locally: it looks for `origin/main`, then `main`, or use `-- --base <ref>` / `SUBJECT_UID_BASE_REF`. Without the base it only warns. **In CI use `npm run check:subject-uids -- --base origin/main --strict` and fetch full history** (for example `actions/checkout` with `fetch-depth: 0`), otherwise a shallow clone fails the check instead of silently skipping it.

## Backend foundation (Supabase)

The database schema, catalog seed, row level security and the Supabase client utilities are in place, but **not yet applied to any project and not yet connected to the pages**: the site still runs on the static catalog and demo resources. See [supabase/README.md](supabase/README.md) for how to apply the migrations to a dedicated project, how the first administrator is created, the authorization model, and what remains. Client code is in `src/lib/supabase/` (browser client, server client, session refresh in `src/proxy.ts`, typed data access).

See [docs/DATA_QUALITY.md](docs/DATA_QUALITY.md) for known gaps in the dataset and demo data, and [docs/PHASE3_READINESS.md](docs/PHASE3_READINESS.md) for where the backend plugs in.
