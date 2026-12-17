import Papa from 'papaparse';
import { DIVISION_NAME } from './competition/labels';
import type { Division, SheetData } from './season-template';

export function scheduleCsv(weeks: readonly { division: Division; week: number; plan: SheetData }[]): string {
  const fields = ['Division', 'Week', 'Date', 'Sport or event', 'Start', 'End', 'Activity',
    'Area 1', 'Home 1', 'Away 1', 'Game 1', 'Area 2', 'Home 2', 'Away 2', 'Game 2'];
  const data = weeks.flatMap(({ division, week, plan }) => {
    const prefix = [DIVISION_NAME[division], week, plan.date, plan.sport];
    if (!plan.rows.length) return [[...prefix, '', '', '', plan.courts[0], '', '', '', plan.courts[1] ?? '', '', '', '']];
    return plan.rows.map(row => [
      ...prefix, row.start, row.end, row.activity,
      plan.courts[0], row.teams[0], row.teams[1], row.matchLabels?.[0] ?? '',
      plan.courts[1] ?? '', row.teams[2], row.teams[3], row.matchLabels?.[1] ?? '',
    ]);
  });
  return '\uFEFF' + Papa.unparse({ fields, data }, { escapeFormulae: true });
}
