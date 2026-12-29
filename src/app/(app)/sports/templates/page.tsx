import { redirect } from 'next/navigation';
import { getMyRoles } from '@/lib/auth/roles';
import { BoardHeader } from '@/components/cis/board-shell';
import { division } from '@/lib/season-template';
import { loadTemplateWorkbook } from './template-data';
import { Workbook } from './workbook';

export default async function Templates({ searchParams }: { searchParams: Promise<{ division?: string }> }) {
  const { roles, supabase } = await getMyRoles();
  const edit = roles.has('director') || roles.has('program');
  if (!(edit || roles.has('admin') || roles.has('coach') || roles.has('prayer'))) redirect('/');
  return <>
    <BoardHeader sport title="Season templates" />
    <Workbook {...await loadTemplateWorkbook(supabase)} edit={edit} initial={division.catch('juniors').parse((await searchParams).division)} />
  </>;
}
