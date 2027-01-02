import Papa from 'papaparse';
import { DIVISION_NAME } from './competition/labels';
import { FULL_COURT, type Division, type SheetData, type Slot } from './season-template';

export function scheduleCsv(weeks: readonly { division: Division; week: number | null; plan: SheetData }[]): string {
  const areaCount = Math.max(2, ...weeks.map(({ plan }) => plan.courts.length));
  const areaHeaders = Array.from({ length: areaCount }, (_, i) =>
    ['Area', 'Home', 'Away', 'Game'].map(label => `${label} ${i + 1}`)).flat();
  const fields = ['Division', 'Week', 'Date', 'Sport or event', 'Start', 'End', 'Activity', ...areaHeaders, 'Location'];
  const data = weeks.flatMap(({ division, week, plan }, index) => {
    const prefix = [DIVISION_NAME[division], week, plan.date, plan.sport];
    const areas = (row?: Slot) => Array.from({ length: areaCount }, (_, i) => [
      row?.fullCourt ? (i === 0 ? FULL_COURT : '') : plan.courts[i] ?? '',
      row?.teams[i * 2] ?? '', row?.teams[i * 2 + 1] ?? '', row?.matchLabels?.[i] ?? '',
    ]).flat();
    const rows = plan.rows.map(row => [
      ...prefix, row.start, row.end, row.teams.some(team => team.trim()) ? 'Sports games' : row.activity,
      ...areas(row), plan.location ?? '',
    ]);
    if (!rows.length) rows.push([...prefix, '', '', '', ...areas(), plan.location ?? '']);
    if (index > 0) rows.unshift(fields.map(() => ''));
    return rows;
  });
  return '\uFEFF' + Papa.unparse({ fields, data }, { escapeFormulae: true });
}
