import Papa from 'papaparse';
import { DIVISION_NAME } from './competition/labels';
import { FULL_COURT, type Division, type SheetData } from './season-template';

export function scheduleCsv(weeks: readonly { division: Division; week: number | null; plan: SheetData }[]): string {
  const fields = ['Division', 'Week', 'Date', 'Sport or event', 'Start', 'End', 'Activity',
    'Area 1', 'Home 1', 'Away 1', 'Game 1', 'Area 2', 'Home 2', 'Away 2', 'Game 2', 'Location'];
  const data = weeks.flatMap(({ division, week, plan }, index) => {
    const prefix = [DIVISION_NAME[division], week, plan.date, plan.sport];
    const rows = plan.rows.map(row => [
      ...prefix, row.start, row.end, row.teams.some(team => team.trim()) ? 'Sports games' : row.activity,
      row.fullCourt ? FULL_COURT : plan.courts[0], row.teams[0], row.teams[1], row.matchLabels?.[0] ?? '',
      row.fullCourt ? '' : plan.courts[1] ?? '', row.teams[2], row.teams[3], row.matchLabels?.[1] ?? '', plan.location ?? '',
    ]);
    if (!rows.length) rows.push([...prefix, '', '', '', plan.courts[0], '', '', '', plan.courts[1] ?? '', '', '', '', plan.location ?? '']);
    if (index > 0) rows.unshift(fields.map(() => ''));
    return rows;
  });
  return '\uFEFF' + Papa.unparse({ fields, data }, { escapeFormulae: true });
}
