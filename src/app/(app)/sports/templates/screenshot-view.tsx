'use client';

import { TeamName } from '@/components/cis/team-name';
import { useEffect, useId, useRef, useState } from 'react';
import { PrimaryButton, SecondaryButton } from '@/components/cis/button';
import { DIVISION_NAME, formatClockMeridiem, formatDay } from '@/lib/competition/labels';
import type { Division, SheetData } from '@/lib/season-template';
import { MatchLabels } from './match-labels';

async function scheduleImage(article: HTMLElement, filename: string): Promise<File> {
  const [{ default: html2canvas }] = await Promise.all([import('html2canvas'), document.fonts.ready]);
  const canvas = await html2canvas(article, {
    backgroundColor: null,
    scale: 2,
    logging: false,
  });
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(new File([blob], filename, { type: 'image/png' }));
    else reject(new Error('Could not encode schedule image'));
  }, 'image/png'));
}

function downloadImage(image: File) {
  const url = URL.createObjectURL(image);
  const link = document.createElement('a');
  link.href = url;
  link.download = image.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function ScreenshotView({ plan, division, week, teamColors, buttonLabel = 'Screenshot view' }: {
  plan: SheetData; division: Division; week: number | null; teamColors: Record<string, string | null>; buttonLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const article = useRef<HTMLElement>(null);
  const title = useId();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ plan: SheetData; teamColors: typeof teamColors; filename: string; file: File | null }>();
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState('');
  const filename = `cis-${division}-${week === null ? 'off' : `week-${week}`}-${plan.date || 'schedule'}.png`;
  const current = result?.plan === plan && result.teamColors === teamColors && result.filename === filename ? result : undefined;
  const image = current?.file;

  // Have the file ready on tap so the native share sheet can use the click's
  // transient activation, including on browsers that expire it after an await.
  useEffect(() => {
    if (!open || !article.current) return;
    let active = true;
    const finish = (file: File | null) => {
      if (active) setResult({ plan, teamColors, filename, file });
    };
    void scheduleImage(article.current, filename).then(finish, () => finish(null));
    return () => { active = false; };
  }, [open, plan, teamColors, filename]);

  async function shareImage(file: File) {
    setMessage('');
    try {
      const data = { files: [file] };
      if (!navigator.share || !navigator.canShare?.(data)) {
        downloadImage(file);
        setMessage('File sharing is unavailable here. The image was downloaded so you can share it from another app.');
        return;
      }
      setSharing(true);
      await navigator.share(data);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage('Could not share the image. Use Save image to download it.');
      }
    } finally {
      setSharing(false);
    }
  }

  return <>
    <SecondaryButton onClick={() => {
      dialog.current?.showModal();
      setOpen(true);
    }}>{buttonLabel}</SecondaryButton>
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onClose={() => {
        setOpen(false);
        setResult(undefined);
        setMessage('');
      }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-cis-page p-0 text-cis-ink"
    >
      <div className="mx-auto max-w-[560px] space-y-2 px-3 pb-5 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <button
          type="button"
          className="min-h-11 px-2 text-cis-sm font-bold underline focus-visible:outline-cis-action"
          onClick={() => dialog.current?.close()}
        >Back to templates</button>

        <article ref={article} aria-label="Weekly schedule" className="overflow-hidden rounded-cis-sheet bg-cis-paper-light">
          <header className="border-b-4 border-cis-sport px-4 py-3">
            <p className="text-cis-sm font-bold">{DIVISION_NAME[division]} · {week === null ? 'Off week' : `Week ${week}`}</p>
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
                      {hasTeams && <MatchLabels courts={plan.courts} labels={row.matchLabels} fullCourt={row.fullCourt} />}
                    </td>
                    {hasTeams ? (row.fullCourt ? plan.courts.slice(0, 1) : plan.courts).map((_, court) => {
                      const home = (row.teams[court * 2] ?? '').trim();
                      const away = (row.teams[court * 2 + 1] ?? '').trim();
                      return <td key={court} colSpan={row.fullCourt ? plan.courts.length : 1} className="break-words border-l border-cis-rule px-2 py-2 text-center font-semibold">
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
        <div className="flex flex-wrap justify-center gap-2 py-2">
          <SecondaryButton type="button" disabled={!image || sharing} onClick={() => {
            if (image) downloadImage(image);
          }}>Save image</SecondaryButton>
          <PrimaryButton type="button" disabled={!image || sharing} onClick={() => {
            if (image) void shareImage(image);
          }}>Share</PrimaryButton>
        </div>
        <p role="status" className="text-center text-cis-sm">
          {!current ? 'Preparing image…' : image ? message : 'Could not prepare the image. Reopen Screenshot view to try again.'}
        </p>
      </div>
    </dialog>
  </>;
}
