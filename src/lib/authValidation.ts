/** Pure checks shared by the auth forms (client, for instant feedback) and the Server Actions (authoritative). */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt, which Supabase Auth uses, ignores bytes past 72
export const DISPLAY_NAME_MAX = 80; // profiles.display_name constraint

export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'Enter your email address.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validateDisplayName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Enter the name to show on your account.';
  if (name.length > DISPLAY_NAME_MAX) return `Keep it under ${DISPLAY_NAME_MAX} characters.`;
  return null;
}

export function validateNewPassword(password: string, confirm: string): { password?: string; confirmPassword?: string } {
  const errors: { password?: string; confirmPassword?: string } = {};
  if (password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (new TextEncoder().encode(password).length > PASSWORD_MAX) errors.password = 'That password is too long.';
  else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) errors.password = 'Use at least one letter and one number.';
  if (!errors.password && password !== confirm) errors.confirmPassword = 'The passwords do not match.';
  return errors;
}
