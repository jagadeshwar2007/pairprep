'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, ChevronDown, ClipboardCheck, FileStack, LayoutDashboard, LogOut, Settings, ShieldCheck } from 'lucide-react';
import { signOutAction } from '@/lib/actions/auth';
import { cn } from '@/lib/utils';

export interface AccountMenuProps {
  label: string;
  email: string | null;
  isAdmin: boolean;
  isReviewer: boolean;
  unread: number;
}

/** The signed-in account button and its menu. Rendered by AccountNav (a Server Component) with real account data. */
export function AccountMenu({ label, email, isAdmin, isReviewer, unread }: AccountMenuProps) {
  const pathname = usePathname();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname; // navigating closes the menu
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenFor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenFor(null);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = label.trim().charAt(0).toUpperCase() || '?';
  const items = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/my-submissions', label: 'My submissions', icon: FileStack },
    { href: '/notifications', label: 'Notifications', icon: Bell, count: unread },
    { href: '/account', label: 'Account settings', icon: Settings },
  ];
  const workspaces = [
    ...(isReviewer ? [{ href: '/reviewer', label: 'Reviewer workspace', icon: ClipboardCheck }] : []),
    ...(isAdmin ? [{ href: '/admin', label: 'Admin console', icon: ShieldCheck }] : []),
  ];

  const itemClass =
    'flex h-10 w-full items-center gap-2.5 rounded-control px-2.5 text-sm text-ink transition-colors hover:bg-surface-muted cursor-pointer';

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpenFor(open ? null : pathname)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${label}${unread ? `, ${unread} unread notifications` : ''}`}
        className="flex h-11 items-center gap-2 rounded-control px-1.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted md:h-9 cursor-pointer"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-indigo-700 text-sm font-semibold text-white">
          {initial}
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-rose-600" aria-hidden="true" />
          )}
        </span>
        <span className="hidden max-w-[8rem] truncate lg:inline">{label}</span>
        <ChevronDown className={cn('hidden h-4 w-4 text-ink-muted transition-transform md:block', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute right-0 top-full z-50 mt-2 w-64 animate-fade-in rounded-card border border-line bg-surface p-1.5 shadow-overlay"
        >
          <div className="border-b border-line px-2.5 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-semibold text-ink">{label}</p>
            {email && <p className="truncate text-xs text-ink-muted">{email}</p>}
          </div>
          <nav aria-label="Account" className="py-1">
            {items.map(({ href, label: text, icon: Icon, count }) => (
              <Link key={href} href={href} className={itemClass} aria-current={pathname === href ? 'page' : undefined}>
                <Icon className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                <span className="flex-1">{text}</span>
                {count ? (
                  <span className="rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold tabular-nums text-white">{count}</span>
                ) : null}
              </Link>
            ))}
            {workspaces.length > 0 && <div className="my-1 border-t border-line" />}
            {workspaces.map(({ href, label: text, icon: Icon }) => (
              <Link key={href} href={href} className={itemClass}>
                <Icon className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                {text}
              </Link>
            ))}
          </nav>
          <form action={signOutAction} className="border-t border-line pt-1">
            <button type="submit" className={itemClass}>
              <LogOut className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
