/**
 * Roster management -- payments, consent, kid and registration edits, attaching
 * a kid to a parent, and the CSV import -- is Director-only (docs/decisions.md,
 * 2026-12-29). Admin can view the roster but not manage it. RLS is the boundary.
 */
import { checkAnyRole, type RoleCheck } from '@/lib/auth/roles';

export interface DirectorCheck {
  supabase: RoleCheck['supabase'];
  userId: string | null;
  isDirector: boolean;
}

/**
 * Resolves the caller's identity and whether they hold the `director` role.
 *
 * Reads `user_roles`, the primitive `has_role()` is defined in terms of, so this
 * check stays aligned with the RLS policies it mirrors. See `checkAnyRole`.
 */
export async function checkDirector(): Promise<DirectorCheck> {
  const { supabase, userId, hasRole } = await checkAnyRole(['director']);
  return { supabase, userId, isDirector: hasRole };
}
