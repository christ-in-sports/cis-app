import type { ReactNode } from 'react';
import { SectionTabs } from '@/components/cis/section-tabs';
import { getMyRoles } from '@/lib/auth/roles';
import { exportOptions } from './exports/options';

export default async function MoreLayout({ children }: { children: ReactNode }) {
  const { roles } = await getMyRoles();
  return <>
    {exportOptions(roles).length > 0 && <SectionTabs label="More sections" items={[
      { href: '/more', label: 'More', exact: true, also: ['/more/servant-profiles'] },
      { href: '/more/exports', label: 'Exports' },
    ]} />}
    {children}
  </>;
}
