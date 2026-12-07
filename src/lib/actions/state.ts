/**
 * Shared result shape for Server Actions. Lives outside the 'use server' files, which may only export async
 * functions.
 */
export type ActionState =
  | { status: 'idle' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

export const IDLE: ActionState = { status: 'idle' };

/**
 * `values` are echoed back so a form can refill its non-secret fields: React resets a form after its action runs.
 * Never include passwords.
 */
export function fail(message: string, fieldErrors?: Record<string, string>, values?: Record<string, string>): ActionState {
  return { status: 'error', message, ...(fieldErrors ? { fieldErrors } : {}), ...(values ? { values } : {}) };
}

export function done(message: string): ActionState {
  return { status: 'success', message };
}

export function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/** Result of creating or editing a submission. Field errors use the form's own field names. */
export type SubmissionActionResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: Partial<Record<string, string>> };
