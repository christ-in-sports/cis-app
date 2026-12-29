'use client';
import { TeamName } from '@/components/cis/team-name';
import { useEffect, useState, useTransition } from 'react';
import { Sheet, SheetHeading } from '@/components/cis/sheet';
import { Field, FieldError, SelectInput, TextInput } from '@/components/cis/form';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { PlayoffFormatSelect } from '@/components/cis/playoff-format-select';
import type { PlayoffFormat } from '@/lib/competition/bracket';
import { DIVISION_NAME, formatShortDate, formatClockMeridiem, plural } from '@/lib/competition/labels';
import { FULL_COURT, isAmbassadorsBasketball, seasonPlan, seasonWeekNumber, sheet, activity, templateTeamCount, type Division, type SheetData, type Slot } from '@/lib/season-template';
import type { AmbassadorsBasketballPlan } from '@/lib/ambassadors-season';
import { effectiveWeek, showFixtures, type TemplateDraw } from '@/lib/competition/template-sync';
import { scheduleCsv } from '@/lib/season-template-export';
import { saveWeek } from './actions';
import { MatchLabels } from './match-labels';
import { ScreenshotView } from './screenshot-view';

const divisions = ['juniors', 'ambassadors'] as const;
type Saved = { division: string; week: number; plan: SheetData; revision: string };
const cell = 'min-h-11 w-full bg-transparent px-1 text-center focus:bg-cis-paper focus:outline-cis-action';
const border = 'border border-cis-rule';
const link = 'min-h-11 px-2 font-bold underline disabled:opacity-50';

export function Workbook({ saved, edit, initial, teams, draws, exportOnly = false }: {
  draws: TemplateDraw[];
  teams: { id: string; name: string; division: string; color?: string | null }[];
  saved: Saved[]; edit: boolean; initial: Division; exportOnly?: boolean }) {
  const [group, setGroup] = useState(initial);
  const [formats, setFormats] = useState<Record<Division, Partial<Record<string, PlayoffFormat>>>>({
    juniors: {}, ambassadors: {},
  });
  const [basketball, setBasketball] = useState<AmbassadorsBasketballPlan>('standard');
  const [index, setIndex] = useState(0);
  const [emptyGame, setEmptyGame] = useState(-1);
  const [options, setOptions] = useState(-1);
  const [draft, setDraft] = useState<{ plan: SheetData; revision: string | null }>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  function divisionPlan(division: Division) {
    const liveFormats = Object.fromEntries(draws.filter(d => d.division === division).map(d => [d.sport, d.format]));
    return seasonPlan(division, { ...liveFormats, ...formats[division] }, basketball);
  }
  const defaults = divisionPlan(group);
  function previewWeeks(division: Division, plans: SheetData[]) {
    return plans.map((plan, i) => {
      const entry = saved.find(s => s.division === division && s.week === i + 1);
      const selected = effectiveWeek(division, plan, entry?.plan);
      return { plan: selected, revision: entry?.revision ?? null, earlier: entry && selected !== entry.plan ? entry.plan : null };
    });
  }
  const weeks = previewWeeks(group, defaults.weeks);
  const week = weeks[index];
  const weekNumber = seasonWeekNumber(index);
  const weekTitle = weekNumber === null ? 'Off week' : `Week ${weekNumber}`;
  const previousWeek = weeks.findLastIndex((_, i) => i < index && seasonWeekNumber(i) !== null);
  const nextWeek = weeks.findIndex((_, i) => i > index && seasonWeekNumber(i) !== null);
  const current = draft ?? week;
  const { plan } = current;
  const names = new Map(teams.map(team => [team.id, team.name]));
  function drawFor(division: Division, weekPlan: SheetData) {
    return draws.find(d => d.division === division && d.sport === weekPlan.sport &&
      (!isAmbassadorsBasketball(division, d.sport) || d.oneCourtBasketball === (weekPlan.courts.length === 1)));
  }
  const draw = drawFor(group, plan);
  const display = showFixtures(plan, draw, names);
  const sport = defaults.weeks[index].sport;
  const format = defaults.playoffFormats[sport];
  const remaining = defaults.unscheduled[sport]?.length ?? 0;
  const two = plan.courts.length === 2;
  const teamColors = Object.fromEntries(teams.filter(team => team.division === group)
    .map(team => [team.name.trim().toLowerCase(), team.color ?? null]));
  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);
  function change(patch: Partial<SheetData>) {
    setDraft({ ...current, plan: { ...plan, ...patch } });
    setError(''); setMessage('');
  }
  function rowChange(i: number, patch: Partial<Slot>) {
    change({ rows: plan.rows.map((r, j) => j === i ? { ...r, ...patch } : r) });
  }
  function go(next: number, division = group) {
    if (draft && !window.confirm('Discard unsaved edits to this week?')) return;
    setDraft(undefined); setEmptyGame(-1); setIndex(next); setOptions(-1); setGroup(division); setMessage(''); setError(''); return true;
  }
  function exportCsv(singleWeek: boolean) {
    const entries = singleWeek
      ? [{ division: group, week: weekNumber, plan: display }]
      : divisions.flatMap(division => {
        const divisionWeeks = division === group ? weeks : previewWeeks(division, divisionPlan(division).weeks);
        return divisionWeeks.map(({ plan: weekPlan }, i) => ({
          division, week: seasonWeekNumber(i), plan: division === group && i === index ? display : showFixtures(weekPlan, drawFor(division, weekPlan), names),
        }));
      });
    const url = URL.createObjectURL(new Blob([scheduleCsv(entries)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = singleWeek ? `cis-${group}-${weekNumber === null ? `off-${plan.date}` : `week-${weekNumber}`}.csv` : 'cis-2027-season-schedule.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function save() {
    const parsed = sheet.safeParse(plan);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    start(async () => {
      try {
        const result = await saveWeek({ division: group, week: index + 1, plan: current.plan, revision: current.revision });
        if (result.error) setError(result.error);
        else { setDraft(undefined); setMessage('Week saved.'); setError(''); }
      } catch { setError('Could not save this week. Check your connection and try again.'); }
    });
  }
  function insert(i: number) {
    const rows = [...plan.rows];
    const [h, m] = (rows[i - 1]?.end ?? '12:30').split(':').map(Number);
    const minutes = h * 60 + m;
    rows.splice(i, 0, activity(minutes, Math.min(minutes + 20, 1439), ''));
    change({ rows });
  }
  const choices = <>
      <div className="grid grid-cols-2 gap-2">
        {divisions.map(d => <SecondaryButton key={d} aria-pressed={group === d}
          className={group === d ? 'bg-cis-action text-cis-ink-on-action hover:bg-cis-action-hover' : ''}
          onClick={() => group !== d && go(index, d)}>{DIVISION_NAME[d]}</SecondaryButton>)}
      </div>
      {format && <PlayoffFormatSelect value={format} teamCount={templateTeamCount[group]} onChange={nextFormat => {
        if (go(index)) setFormats(previous => ({ ...previous, [group]: { ...previous[group], [sport]: nextFormat } }));
      }} />}
      {isAmbassadorsBasketball(group, sport) && <Field label="Basketball schedule">
        {props => <SelectInput {...props} value={basketball} onChange={event => {
          if (go(index)) setBasketball(event.target.value === 'standard' ? 'standard' : 'rainy');
        }}>
          <option value="rainy">Rainy day · full-court bracket</option>
          <option value="standard">Normal · half-court league, full-court playoffs</option>
        </SelectInput>}
      </Field>}
  </>;
  const weekPicker = (
      <Field label="Week">{props => <SelectInput {...props} value={index} onChange={e => go(Number(e.target.value))}>
        {weeks.map(({ plan: p }, i) => <option key={i} value={i}>{seasonWeekNumber(i) ?? 'Off'} · {formatShortDate(p.date)}{p.sport === 'Off' ? '' : ` · ${p.sport}`}</option>)}
      </SelectInput>}</Field>
  );
  const weekDownloads = (
        <div className="flex flex-wrap gap-2">
          <SecondaryButton onClick={() => exportCsv(true)}>Export week CSV</SecondaryButton>
          <ScreenshotView teamColors={teamColors} plan={display} division={group} week={weekNumber} />
        </div>
  );
  if (exportOnly) return <>
    {choices}
    {weekPicker}
    {remaining > 0 && <p>{sport} has {plural(remaining, 'game')} to schedule beyond its template Sundays.</p>}
    <SecondaryButton onClick={() => exportCsv(false)}>Export season CSV</SecondaryButton>
    {weekDownloads}
  </>;

  return <fieldset disabled={pending} className="mx-3.5 min-w-0 space-y-3.5">
    <Sheet className="space-y-3 p-4">
      <p className="text-cis-sm text-cis-ink-muted">{edit
        ? 'Choose a week and save changes to share its schedule with staff.'
        : 'Directors and Program can save changes to the weekly schedules.'}</p>
      {choices}
      {remaining > 0 && <p className="text-cis-sm text-cis-ink-muted">
        {sport} has {plural(remaining, 'game')} to schedule beyond its template Sundays.
      </p>}
      {week.earlier ? <div className="flex flex-wrap items-center gap-2">
        <p className="text-cis-sm text-cis-ink-muted">This week has a schedule saved under the earlier template.</p>
        <ScreenshotView plan={week.earlier} division={group} week={weekNumber} teamColors={teamColors} buttonLabel="View earlier saved week" />
        {edit && !draft && <button className={link} onClick={() => {
          setDraft({ plan: week.earlier!, revision: week.revision });
          setError(''); setMessage('');
        }}>Edit earlier saved week</button>}
      </div> : week.revision ? <p className="text-cis-sm text-cis-ink-muted">This week shows its saved schedule.</p> : null}
      <SecondaryButton onClick={() => exportCsv(false)}>Export season CSV</SecondaryButton>
      <details>
        <summary className="cursor-pointer py-2 font-bold underline">Season at a glance</summary>
        <table className="w-full text-left text-cis-sm">
          <thead><tr><th>Week</th><th>Date</th><th>Sport or event</th></tr></thead>
          <tbody>{weeks.map(({plan:p},i) => <tr key={i} className={i === index ? 'bg-cis-paper font-bold' : 'border-t border-cis-rule'}>
            <td>{seasonWeekNumber(i) ?? '—'}</td><td>{formatShortDate(p.date)}</td>
            <td><button className={link} onClick={e => {
              const details = e.currentTarget.closest('details');
              if (go(i) && details) details.open = false;
            }}>{p.sport}</button></td>
          </tr>)}</tbody>
        </table>
      </details>
      {weekPicker}
      <div className="flex justify-between">
        <button className={link} disabled={previousWeek === -1} onClick={() => go(previousWeek)}>Previous week</button>
        <button className={link} disabled={nextWeek === -1} onClick={() => go(nextWeek)}>Next week</button>
      </div>
    </Sheet>
    <Sheet className="space-y-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SheetHeading>{DIVISION_NAME[group]} · {weekTitle}</SheetHeading>
        {weekDownloads}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date">{props => <TextInput {...props} type="date" readOnly={!edit} value={plan.date} onChange={e => change({ date: e.target.value })} />}</Field>
        <Field label="Sport or event">{props => <TextInput {...props} readOnly={!edit} value={plan.sport} onChange={e => change({ sport: e.target.value })} />}</Field>
        {(plan.location || edit) && <Field label="Location" optional>
          {props => <TextInput {...props} readOnly={!edit} value={plan.location ?? ''} onChange={e => change({ location: e.target.value })} />}
        </Field>}
      </div>
      {edit && <details>
        <summary className="cursor-pointer py-3 font-bold underline">Court settings and templates</summary>
        <div className="space-y-3">
          <Field label="Playing areas">{props => <SelectInput {...props} value={plan.courts.length} onChange={() => {
            if (two && plan.rows.some(row => row.teams[2] || row.teams[3]) && !window.confirm('Remove the second court and its games?')) return;
            change({ courts: two ? [plan.courts[0]] : [...plan.courts, 'Court 2'],
              rows: plan.rows.map(r => ({ ...r, teams: [r.teams[0],r.teams[1],'',''],
                matchLabels: r.matchLabels ? [r.matchLabels[0], ''] : undefined })) });
          }}><option value="1">One</option><option value="2">Two</option></SelectInput>}</Field>
          {plan.courts.map((name, i) => <Field key={i} label={'Area ' + (i + 1)}>{props => <TextInput {...props} value={name} onChange={e => change({ courts: plan.courts.map((n,j) => i === j ? e.target.value : n) })} />}</Field>)}
          <Field label="Copy times, courts and games from">{props => <SelectInput {...props} value="" onChange={e => {
            const source = weeks[Number(e.target.value)].plan;
            if (window.confirm('Replace this schedule and keep the date and sport?')) change({ rows: source.rows, courts: source.courts });
          }}><option disabled value="">Choose a week</option>{weeks.map(({plan:p},i) => i !== index && <option key={i} value={i}>{seasonWeekNumber(i) ?? 'Off'} · {formatShortDate(p.date)} · {p.sport}</option>)}</SelectInput>}</Field>
          <button className={link} onClick={() => {
            if (!window.confirm('Reset this week to its template and show numbered teams? Save the week to share this change.')) return;
            setDraft({ revision: current.revision, plan: { ...defaults.weeks[index], resetDraw: draw?.generation } });
            setError(''); setMessage('');
          }}>Reset week to template</button>
          {draw && <button className={link} onClick={() => change({
            resetDraw: plan.resetDraw === draw.generation ? undefined : draw.generation,
          })}>{plan.resetDraw === draw.generation ? 'Show fixture teams' : 'Show numbered teams'}</button>}
        </div>
      </details>}
      {!plan.rows.length && <p>No activities scheduled.</p>}
      {draw && display !== plan && <p className="text-cis-sm text-cis-ink-muted">Team names follow the fixture draw. Resetting the sport block restores numbered teams.</p>}
      {edit && <p className="text-cis-sm text-cis-ink-muted">Tap a cell to edit. Tab moves across and Enter moves down. Scroll across for all courts and row options. Teams can play up to two games in a row across all courts.</p>}
      <datalist id="team-options">{Array.from({ length: templateTeamCount[group] }, (_, i) =>
        <option key={i} value={'Team ' + (i + 1)} />)}</datalist>
      {!!plan.rows.length && <div className="overflow-x-auto">
        <table className="w-full table-fixed text-center text-cis-sm" style={{ minWidth: two ? 718 : 558 }} onKeyDown={e => {
          const target = e.target;
          if (e.key !== 'Enter' || !(target instanceof HTMLInputElement)) return;
          e.preventDefault();
          let next = target.closest('tr')?.nextElementSibling;
          while (next) {
            const input = next.querySelector<HTMLInputElement>('input[data-col="' + target.dataset.col + '"]');
            if (input) { input.focus(); break; }
            next = next.nextElementSibling;
          }
        }}>
          <thead className="border-b-4 border-cis-ink bg-cis-paper"><tr>
            <th className="w-28 py-3">Start</th><th className="w-28">End</th>
            <th scope="col" className="w-32">Match</th>
            {plan.courts.map((court, i) => <th className="break-words" key={i} colSpan={2}>{court}</th>)}
            {edit && <th className="w-12">Edit</th>}
          </tr></thead>
          <tbody>{plan.rows.map((row, i) => {
            const game = row.teams.some(Boolean) || (emptyGame === i && !row.activity);
            const label = 'Row ' + (i+1) + ' ';
            return <tr key={i}>
              {(['start','end'] as const).map(key => <td className={border} key={key}>
                {edit ? <input className={cell} type="time" aria-label={label + key} data-col={key} value={row[key]} onChange={e => rowChange(i, { [key]: e.target.value })} /> : formatClockMeridiem(row[key])}
              </td>)}
              <td className={border + ' px-1 py-1 text-cis-xs font-bold'}>
                {game && <MatchLabels courts={plan.courts} labels={display.rows[i].matchLabels} fullCourt={row.fullCourt} />}
              </td>
              {game ? display.rows[i].teams.slice(0, two && !row.fullCourt ? 4 : 2).map((team,k) => <td key={k} className={border} colSpan={row.fullCourt && two ? 2 : 1}>
                {edit ? <input className={cell} data-col={k} list="team-options" aria-label={label + (row.fullCourt ? FULL_COURT : plan.courts[Math.floor(k/2)]) + (k%2 ? ' away' : ' home')} value={team} readOnly={team !== row.teams[k]}
                  onFocus={e => e.target.select()} onChange={e => {
                    const teams: Slot['teams'] = [...row.teams]; teams[k] = e.target.value; setEmptyGame(i); rowChange(i, { teams });
                  }} /> : <TeamName name={team} color={teamColors[team.trim().toLowerCase()]} />}
              </td>) : <td className={border} colSpan={two ? 4 : 2}>
                {edit ? <input className={cell} data-col="activity" aria-label={label + 'activity'} value={row.activity} onChange={e => rowChange(i, { activity: e.target.value })} /> : row.activity}
              </td>}
              {edit && <td className={border}><button className={link} aria-label={label + 'options'} onClick={() => setOptions(options === i ? -1 : i)}>•••</button></td>}
            </tr>;
          })}</tbody>
        </table>
      </div>}
      {edit && <>
        {plan.rows[options] && <div className="flex flex-wrap items-center gap-2 bg-cis-paper p-2">
          <strong>Row {options + 1}</strong>
          <button className={link} onClick={() => { insert(options + 1); setOptions(-1); }}>Insert below</button>
          <button className={link} onClick={() => {
            rowChange(options, plan.rows[options].teams.some(Boolean)
              ? { activity: 'Activity', teams: ['','','',''], matchLabels: undefined, fullCourt: undefined }
              : { activity: '', teams: ['Team 1','Team 2','',''] });
            setOptions(-1);
          }}>{plan.rows[options].teams.some(Boolean) ? 'Make activity' : 'Make game'}</button>
          <button className={link + ' text-cis-danger'} onClick={() => { change({ rows: plan.rows.filter((_,i) => i !== options) }); setOptions(-1); }}>Remove row</button>
        </div>}
        <button className={link} onClick={() => insert(plan.rows.length)}>Add row</button>
        {error && <FieldError>{error}</FieldError>}
        <p role="status">{pending ? 'Saving…' : draft ? 'Unsaved changes' : message}</p>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton disabled={!draft} onClick={save}>Save week</PrimaryButton>
          <SecondaryButton disabled={!draft} onClick={() => { setDraft(undefined); setError(''); setOptions(-1); }}>Discard changes</SecondaryButton>
        </div>
      </>}
    </Sheet>
  </fieldset>;
}
