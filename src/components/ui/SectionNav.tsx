'use client';

import React, { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { TabNav } from './Navigation';

type Item = { href: string; label: string };

/**
 * TabNav for a workspace (reviewer, admin): marks the tab whose path is the longest prefix of the current URL,
 * so `/admin/submissions/123` highlights "Submissions" and `/admin` highlights only "Overview".
 *
 * The URL is only known at request time on dynamic routes, so the tabs render without a highlight in the static
 * shell and the highlight streams in.
 */
export function SectionNav({ items, label }: { items: Item[]; label: string }) {
  return (
    <Suspense fallback={<TabNav label={label} items={items} />}>
      <ActiveSectionNav items={items} label={label} />
    </Suspense>
  );
}

function ActiveSectionNav({ items, label }: { items: Item[]; label: string }) {
  const pathname = usePathname();
  const active = items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return <TabNav label={label} items={items.map((i) => ({ ...i, active: i.href === active }))} />;
}
