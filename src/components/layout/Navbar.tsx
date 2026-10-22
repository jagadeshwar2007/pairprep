'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, Menu, X, GraduationCap } from 'lucide-react';
import { SearchModal } from './SearchModal';
import { cn } from '@/lib/utils';

/*
 * There is deliberately no "Sign in" action: accounts do not exist yet. When authentication lands,
 * add it here (AuthModal.tsx is kept as the placeholder for that work).
 */

/** `also` lists other path prefixes that should highlight the same item (calendar and quiz live under Study tools). */
const NAV_LINKS: Array<{ href: string; label: string; also?: string[] }> = [
  { href: '/resources', label: 'Resources' },
  { href: '/subjects', label: 'Subjects' },
  { href: '/tools', label: 'Study tools', also: ['/calendar', '/practice'] },
  { href: '/submit', label: 'Contribute' },
];

export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn('flex min-h-10 items-center gap-2.5', className)} aria-label="PairPrep home">
      <span className="flex h-8 w-8 items-center justify-center rounded-control bg-indigo-700 text-white">
        <GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight text-ink">PairPrep</span>
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // The mobile menu is "open" only for the page it was opened on, so navigating closes it.
  const mobileMenuOpen = menuFor === pathname;

  // "/" opens search, unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isActive = (link: (typeof NAV_LINKS)[number]) =>
    [link.href, ...(link.also ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Brand />

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link) ? 'page' : undefined}
                className={cn(
                  'rounded-control px-3 py-2 text-sm font-medium transition-colors',
                  isActive(link) ? 'bg-indigo-50 text-indigo-800' : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <button
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 min-w-[11rem] items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-sm text-ink-muted transition-colors hover:border-indigo-300 hover:text-ink md:flex cursor-pointer"
            aria-label="Search the library"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="flex-1 text-left">Search</span>
            <kbd className="rounded border border-line bg-surface-muted px-1.5 font-mono text-[10px] text-ink-muted">/</kbd>
          </button>

          <div className="flex items-center gap-1 md:hidden">
            <button
              onClick={() => setSearchOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted cursor-pointer"
              aria-label="Search the library"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              onClick={() => setMenuFor(mobileMenuOpen ? null : pathname)}
              className="flex h-11 w-11 items-center justify-center rounded-control text-ink hover:bg-surface-muted cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav id="mobile-nav" aria-label="Mobile" className="animate-fade-in border-t border-line bg-surface px-4 pb-5 pt-2 md:hidden">
            <ul className="space-y-0.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={isActive(link) ? 'page' : undefined}
                    className={cn(
                      'flex h-12 items-center rounded-control px-3 text-[15px] font-medium',
                      isActive(link) ? 'bg-indigo-50 text-indigo-800' : 'text-ink hover:bg-surface-muted'
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
