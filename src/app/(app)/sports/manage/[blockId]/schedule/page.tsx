import { BoardHeader } from '@/components/cis/board-shell';
import { blockTitle } from '@/lib/competition/labels';
import { OPENING_GROUP_GAME_COUNT } from '@/lib/competition/fixtures';
import { gameDays } from '@/lib/competition/manage';
import { GAME_WINDOW_START, playingAreas, twoSundaySlots, usesTwoSundayRotation } from '@/lib/competition/playoffs';

import { ScheduleDayForm } from '../../day-forms';
import { loadManagedBlock, manageHref } from '../../guard';

export const dynamic = 'force-dynamic';

export default async function ScheduleDayPage({ params }: { params: Promise<{ blockId: string }> }) {
  const { block, counts, games, teamCount } = await loadManagedBlock((await params).blockId);
  const league = games.filter(g => g.stage === 'league');
  const leagueTeams = new Set(league.flatMap(g => [g.home_team_id, g.away_team_id]).filter(Boolean));
  const twoSundays = block.sport !== 'basketball' && usesTwoSundayRotation(block, leagueTeams.size || teamCount);
  const courts = playingAreas(block.division, block.sport);
  const days = gameDays(league);
  let defaultDate = block.starts_on ?? '';
  if (twoSundays && days.length) {
    const latest = days.at(-1)!;
    defaultDate = latest.date;
    if (days.length === 1 && block.status === 'league' && latest.games >= OPENING_GROUP_GAME_COUNT) {
      const next = new Date(latest.date);
      next.setUTCDate(next.getUTCDate() + 7);
      defaultDate = next.toISOString().slice(0, 10);
    }
  }
  return (
    <>
      <BoardHeader kicker={blockTitle(block.division, block.sport)} title="Schedule a game day" />
      <ScheduleDayForm blockId={block.id} backHref={manageHref(block)} unscheduled={counts.unscheduled} defaultDate={defaultDate}
        defaults={{
          courts,
          startTime: block.division === 'juniors' && block.sport === 'basketball' ? '12:45' : twoSundays ? GAME_WINDOW_START : '09:00',
          slots: twoSundays ? twoSundaySlots(courts, days.length === 0 && block.status === 'league') : 3,
          twoSundays,
        }} />
    </>
  );
}
