/** Kept apart from lib/data/library.ts (server-only) so client components can import the type. */
export type LibraryStatus = 'ok' | 'not-configured' | 'unavailable';
