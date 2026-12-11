import type { ReactNode } from 'react';
import { servantAttendanceAccess } from './data';

export default async function ServantAttendanceLayout({ children }: { children: ReactNode }) {
  await servantAttendanceAccess();
  return children;
}
