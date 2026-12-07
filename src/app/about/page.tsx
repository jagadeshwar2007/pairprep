import React from 'react';
import Link from 'next/link';
import { BookOpen, ShieldCheck, Wrench } from 'lucide-react';
import { BRANCHES, SUBJECTS } from '@/data/academicData';
import { Card } from '@/components/ui/Card';
import { buttonClass } from '@/components/ui/Button';
import { Page, PageHeader, Section } from '@/components/ui/Layout';
import { ProcessList } from '@/components/ui/Navigation';

export const metadata = {
  title: 'About',
  description: 'What PairPrep is, how resources are reviewed before they are published, and who does what.',
};

const PILLARS = [
  {
    icon: BookOpen,
    title: 'Organised by your course',
    text: `${SUBJECTS.length} subjects across ${BRANCHES.length} branches, arranged by year, semester and subject so you find material for the course you are actually taking.`,
  },
  {
    icon: ShieldCheck,
    title: 'Reviewed before it is published',
    text: 'Students contribute. A reviewer checks every contribution and an administrator approves it. Nothing reaches the library without both.',
  },
  {
    icon: Wrench,
    title: 'Tools that work without an account',
    text: 'Attendance, SGPA and CGPA calculators, a study timer, the academic calendar and practice questions are open to everyone.',
  },
];

const ROLES = [
  {
    name: 'Student contributor',
    can: 'Submits a resource, reads review feedback, edits it when changes are requested, and follows its status.',
    cannot: 'Cannot see other students’ pending submissions or publish anything.',
  },
  {
    name: 'Reviewer',
    can: 'Reviews submissions in the branches or subjects an administrator assigned, comments, asks for changes and recommends a decision.',
    cannot: 'Cannot publish, cannot review outside their assigned areas, and cannot review their own submissions.',
  },
  {
    name: 'Administrator',
    can: 'Authorises reviewers, gives the final approval for every publication, and handles reports about published resources.',
    cannot: 'Cannot approve their own submissions or publish anything a reviewer has not recommended.',
  },
];

export default function AboutPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="About PairPrep"
        title="Built for Better Learning."
        description="PairPrep is a student-built library of notes, papers and study tools for B.Tech students at MNNIT Allahabad."
        breadcrumbs={[{ label: 'About' }]}
      />

      <div className="grid gap-4 md:grid-cols-3">
        {PILLARS.map(({ icon: Icon, title, text }) => (
          <Card key={title} className="p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-ink">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{text}</p>
          </Card>
        ))}
      </div>

      <Section title="How a resource reaches the library">
        <Card className="p-5 sm:p-6">
          <ProcessList
            steps={[
              { title: 'A student submits it', description: 'With a link to the document and the subject it belongs to. It stays private.' },
              {
                title: 'A reviewer checks it',
                description: 'Reviewers are authorised by an administrator for specific branches or subjects. They can ask the contributor for changes.',
              },
              { title: 'A reviewer recommends it', description: 'A recommendation is not a publication. It goes to the administrators.' },
              { title: 'An administrator approves it', description: 'Only then does it appear in the library, marked as reviewed.' },
            ]}
          />
        </Card>
      </Section>

      <Section title="Who does what">
        <div className="grid gap-4 md:grid-cols-3">
          {ROLES.map((r) => (
            <Card key={r.name} className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-ink">{r.name}</h3>
              <p className="text-sm text-ink-muted">{r.can}</p>
              <p className="border-t border-line pt-3 text-sm text-ink-muted">{r.cannot}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="Good to know">
        <Card className="space-y-3 p-5 text-sm leading-relaxed text-ink-muted sm:p-6">
          <p>
            PairPrep is an independent student project. It is not affiliated with or endorsed by MNNIT Allahabad.
          </p>
          <p>
            The subject catalog comes from published curriculum documents and still has gaps: some subjects have no course code, and a few semesters
            are missing for some branches. Grading and attendance rules in the tools are assumptions; check them with your department.
          </p>
          <p>
            Reviewed means a reviewer and an administrator looked at it. It does not mean the institute endorses it, so compare everything with your
            current syllabus.
          </p>
        </Card>
      </Section>

      <div className="flex flex-wrap gap-3">
        <Link href="/resources" className={buttonClass('primary')}>
          Browse the library
        </Link>
        <Link href="/community" className={buttonClass('outline')}>
          Contribute and review
        </Link>
      </div>
    </Page>
  );
}
