/**
 * What the signed-in user may see and do (website admin API: users and permissions).
 * The SCRIPT is what really enforces this (it answers `forbidden`); the dashboard only hides what would be refused.
 *
 * - No `user` in the login reply (a script from before users existed) = the owner: everything is allowed.
 * - Sections: registrations, content, coaches, feedback → 'none' | 'view' | 'edit'. Extra flags: reveal, export.
 * - Owner only: users, admin log, notification emails, and the chatbot section (the chatbot has its own password).
 */
import { state } from '../state.js?v=9';

const LEVEL = { none: 0, view: 1, edit: 2 };
export const SECTIONS = ['registrations', 'content', 'coaches', 'feedback'];

export const currentUser = () => state.auth.user || null;
export const isOwner = () => { const u = currentUser(); return !u || u.role === 'owner'; };

/** can('content') = may view; can('content', 'edit') = may edit. Always false when the website scripts are off. */
export function can(section, level = 'view') {
  if (state.auth.site !== 'on') return false;
  if (isOwner()) return true;
  const have = currentUser().perms?.[section] || 'none';
  return (LEVEL[have] ?? 0) >= LEVEL[level];
}

export const canReveal = () => state.auth.site === 'on' && (isOwner() || !!currentUser().reveal);
export const canExport = () => state.auth.site === 'on' && (isOwner() || !!currentUser().export);
/** True when the website script knows about users (its login answered with a `user`). */
export const hasUsers = () => !!currentUser();
