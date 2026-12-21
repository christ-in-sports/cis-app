'use client';

import { TeamName } from '@/components/cis/team-name';
import { useId, useRef } from 'react';
import { SecondaryButton } from '@/components/cis/button';
import { DIVISION_NAME, formatClockMeridiem, formatDay } from '@/lib/competition/labels';
import type { Division, SheetData } from '@/lib/season-template';
import { MatchLabels } from './match-labels';

export function ScreenshotView({ plan, division, week, teamColors, buttonLabel = 'Screenshot view' }: {
  plan: SheetData; division: Division; week: number; teamColors: Record<string, string | null>; buttonLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  return <>
    <SecondaryButton onClick={() => dialog.current?.showModal()}>{buttonLabel}</SecondaryButton>
    <dialog
      ref={dialog}
      aria-labelledby={title}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-cis-page p-0 text-cis-ink"
    >
      <div className="mx-auto max-w-[560px] space-y-2 px-3 pb-5 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <button
          type="button"
          className="min-h-11 px-2 text-cis-sm font-bold underline focus-visible:outline-cis-action"
          onClick={() => dialog.current?.close()}
        >Back to templates</button>

        <article aria-label="Weekly schedule" className="overflow-hidden rounded-cis-sheet bg-cis-paper-light">
          <header className="border-b-4 border-cis-sport px-4 py-3">
            <p className="text-cis-sm font-bold">{DIVISION_NAME[division]} · Week {week}</p>
            <h2 id={title} className="break-words font-cis-display text-cis-display-md">{plan.sport.trim() || 'Schedule'}</h2>
            <p className="text-cis-sm">{plan.date ? formatDay(plan.date) + ', ' + plan.date.slice(0, 4) : 'Date to be set'}</p>
            {plan.location && <p className="text-cis-sm">{plan.location}</p>}
          </header>

          {plan.rows.length === 0 ? (
            <p className="p-4">No activities scheduled.</p>
          ) : (
            <table className="w-full table-fixed text-cis-sm">
              <thead className="bg-cis-paper">
                <tr>
                  <th scope="col" className="w-20 px-2 py-2 text-left">Time</th>
                  <th scope="col" className="w-[25%] px-1 py-2">Match</th>
                  {plan.courts.map((court, index) => (
                    <th scope="col" key={index} className="break-words px-2 py-2">{court.trim() || 'Area ' + (index + 1)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((row, index) => {
                  const hasTeams = row.teams.some(team => team.trim());
                  return <tr key={index} className="border-t border-cis-rule">
                    <td className="px-2 py-2 text-cis-xs tabular-nums">
                      <span className="block">{row.start ? formatClockMeridiem(row.start) : '–'}</span>
                      <span className="block">– {row.end ? formatClockMeridiem(row.end) : '–'}</span>
                    </td>
                    <td className="border-l border-cis-rule px-1 py-2 text-center text-cis-xs font-semibold">
                      {hasTeams && <MatchLabels courts={plan.courts} labels={row.matchLabels} />}
                    </td>
                    {hasTeams ? plan.courts.map((_, court) => {
                      const home = row.teams[court * 2].trim();
                      const away = row.teams[court * 2 + 1].trim();
                      return <td key={court} className="break-words border-l border-cis-rule px-2 py-2 text-center font-semibold">
                        {home || away ? <><TeamName name={home || 'TBD'} color={teamColors[home.toLowerCase()]} /> <span className="font-normal">vs</span> <TeamName name={away || 'TBD'} color={teamColors[away.toLowerCase()]} /></> : '—'}
                      </td>;
                    }) : (
                      <td colSpan={plan.courts.length} className="break-words bg-cis-paper px-3 py-2 text-center font-semibold">{row.activity.trim() || 'Activity to be set'}</td>
                    )}
                  </tr>;
                })}
              </tbody>
            </table>
          )}
        </article>
      </div>
    </dialog>
  </>;
}
