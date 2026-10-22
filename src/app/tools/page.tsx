import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { STUDY_TOOLS, STUDY_TOOL_GROUPS } from '@/data/studyTools';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader, Section } from '@/components/ui/Layout';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'Study tools',
  description:
    'Attendance, SGPA and CGPA calculators, a scientific calculator, a study timer, the academic calendar and a practice quiz for MNNIT students.',
};

export default function ToolsHubPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Study tools"
        title="Tools for the semester"
        description="Small utilities that run entirely in your browser. No account is needed and nothing you enter is stored."
        breadcrumbs={[{ label: 'Study tools' }]}
      />

      <Notice title="About the numbers">
        Grading scales, attendance thresholds and conversion factors in these tools are common assumptions, not rules confirmed with the institute.
        Treat results as estimates.
      </Notice>

      {STUDY_TOOL_GROUPS.map((group) => {
        const tools = STUDY_TOOLS.filter((t) => t.group === group.id);
        return (
          <Section key={group.id} title={group.title} description={group.description}>
            <ul className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2', tools.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
              {tools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <li key={tool.href}>
                    <Link href={tool.href} className="group block h-full rounded-card">
                      <article className="flex h-full flex-col rounded-card border border-line bg-surface p-5 shadow-card transition-[border-color,box-shadow] group-hover:border-indigo-300 group-hover:shadow-raised">
                        <div className="flex items-center justify-between">
                          <span className="flex h-10 w-10 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-line-strong transition-colors group-hover:text-indigo-600" aria-hidden="true" />
                        </div>
                        <h3 className="mt-4 text-base font-semibold text-ink">{tool.title}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{tool.description}</p>
                        {tool.caveat && <p className="mt-auto pt-4 text-xs leading-relaxed text-ink-muted">{tool.caveat}</p>}
                      </article>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        );
      })}
    </Page>
  );
}
