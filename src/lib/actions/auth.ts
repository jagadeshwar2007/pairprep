'use server';

import { redirect } from 'next/navigation';
import { readSupabaseConfig } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/links';
import { siteOrigin } from '@/lib/site';
import { validateEmail, validateNewPassword, validateDisplayName } from '@/lib/authValidation';
import { done, fail, field, type ActionState } from './state';

/*
 * Email + password authentication through Supabase Auth. Sessions live in cookies managed by @supabase/ssr.
 * Messages never reveal whether an email address has an account (sign-up, reset and resend all answer the same way).
 */

const NOT_CONFIGURED = 'Accounts are not connected on this copy of PairPrep yet.';

export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!readSupabaseConfig().ok) return fail(NOT_CONFIGURED);
  const email = field(formData, 'email').trim();
  const password = field(formData, 'password');
  const next = safeNextPath(field(formData, 'next'));

  const fieldErrors: Record<string, string> = {};
  const emailError = validateEmail(email);
  if (emailError) fieldErrors.email = emailError;
  if (!password) fieldErrors.password = 'Enter your password.';
  const values = { email };
  if (Object.keys(fieldErrors).length) return fail('Check the highlighted fields.', fieldErrors, values);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      return fail('Confirm your email address first. Use the link we sent you, or ask for a new one on the confirmation page.', undefined, values);
    }
    if (/invalid login credentials/i.test(error.message)) return fail('That email and password do not match an account.', undefined, values);
    if (/rate limit|too many/i.test(error.message)) return fail('Too many attempts. Wait a minute and try again.', undefined, values);
    return fail('Could not sign you in. Try again in a moment.', undefined, values);
  }
  redirect(next);
}

export async function signUpAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!readSupabaseConfig().ok) return fail(NOT_CONFIGURED);
  const displayName = field(formData, 'displayName').trim();
  const email = field(formData, 'email').trim();
  const password = field(formData, 'password');
  const confirm = field(formData, 'confirmPassword');

  const fieldErrors: Record<string, string> = {};
  const nameError = validateDisplayName(displayName);
  if (nameError) fieldErrors.displayName = nameError;
  const emailError = validateEmail(email);
  if (emailError) fieldErrors.email = emailError;
  const passwordError = validateNewPassword(password, confirm);
  if (passwordError.password) fieldErrors.password = passwordError.password;
  if (passwordError.confirmPassword) fieldErrors.confirmPassword = passwordError.confirmPassword;
  const values = { displayName, email };
  if (Object.keys(fieldErrors).length) return fail('Check the highlighted fields.', fieldErrors, values);

  const supabase = await createServerSupabaseClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
      // Read by the handle_new_user trigger to set the profile's display name.
      data: { full_name: displayName },
    },
  });
  if (error) {
    if (/password/i.test(error.message)) return fail('Choose a stronger password.', { password: error.message }, values);
    if (/rate limit|too many/i.test(error.message)) return fail('Too many sign-up attempts. Wait a few minutes and try again.', undefined, values);
    if (/signups not allowed|disabled/i.test(error.message)) return fail('New accounts are not being accepted right now.', undefined, values);
    return fail('Could not create the account. Try again in a moment.', undefined, values);
  }
  // With email confirmation off, Supabase signs the user in immediately.
  if (data.session) redirect('/dashboard');
  redirect('/check-email');
}

export async function resendConfirmationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!readSupabaseConfig().ok) return fail(NOT_CONFIGURED);
  const email = field(formData, 'email').trim();
  const emailError = validateEmail(email);
  if (emailError) return fail(emailError, { email: emailError }, { email });

  const supabase = await createServerSupabaseClient();
  const origin = await siteOrigin();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/dashboard` },
  });
  if (error && /rate limit|too many|seconds/i.test(error.message)) return fail('Please wait a minute before asking for another email.', undefined, { email });
  return done('If that address has an unconfirmed account, a new confirmation email is on its way.');
}

export async function requestPasswordResetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!readSupabaseConfig().ok) return fail(NOT_CONFIGURED);
  const email = field(formData, 'email').trim();
  const emailError = validateEmail(email);
  if (emailError) return fail(emailError, { email: emailError }, { email });

  const supabase = await createServerSupabaseClient();
  const origin = await siteOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error && /rate limit|too many|seconds/i.test(error.message)) return fail('Please wait a minute before asking for another email.', undefined, { email });
  return done('If an account uses that address, a link to choose a new password is on its way. It works once and expires.');
}

/** Sets a new password for the signed-in user (after a reset link, or from account settings). */
export async function updatePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!readSupabaseConfig().ok) return fail(NOT_CONFIGURED);
  const password = field(formData, 'password');
  const confirm = field(formData, 'confirmPassword');
  const errors = validateNewPassword(password, confirm);
  if (errors.password || errors.confirmPassword) return fail('Check the highlighted fields.', errors as Record<string, string>);

  const supabase = await createServerSupabaseClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return fail('Your reset link has expired. Ask for a new one.');

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/different from the old|same/i.test(error.message)) return fail('Choose a password you have not used for this account.', { password: 'Use a new password.' });
    if (/reauthentication|nonce/i.test(error.message)) return fail('For security, sign out and use “Forgot password” to change it.');
    if (/password/i.test(error.message)) return fail('Choose a stronger password.', { password: error.message });
    return fail('Could not update the password. Try again.');
  }
  return done('Your password has been updated.');
}

export async function signOutAction(): Promise<void> {
  if (readSupabaseConfig().ok) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  }
  redirect('/');
}
