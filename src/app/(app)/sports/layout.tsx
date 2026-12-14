import type { ReactNode } from 'react';

import { SportsNav } from '@/components/cis/sports-nav';

import { redirectIfRoleless } from '@/lib/auth/servant-gate';

import { getMyRoles } from '@/lib/auth/roles';
import { LiveRefresh } from './live';

/**
 * What every Sports screen shares inside the app shell: the section tabs above
 * it and the live refresh. "Manage" joins the tabs for Admin and Program Team
 * only; the Manage pages check the role again, and RLS is the boundary.
 *
 * `cis-sport-scope` turns the section's heavy rules logo orange: this whole
 * section is the game.
 */
export default async function SportsLayout({ children }: { children: ReactNode }) {
  await redirectIfRoleless();
  const { roles } = await getMyRoles();
  const manages = roles.has('director') || roles.has('program') || roles.has('admin');
  return (
    <>
      <LiveRefresh />
      <SportsNav canManage={manages} templates={manages || roles.has('coach') || roles.has('prayer')} />
      <div className="cis-sport-scope">{children}</div>
    </>
  );
}
