import { blockTitle, formatClockMeridiem, formatDay, plural, sportLabel } from '@/lib/competition/labels';
import { nextGame } from '@/lib/competition/next-game';
import type { SportsData } from '@/lib/competition/read';

import { normalize, type Answer, type Question } from './questions';

type SportsQuestion = Extract<Question, { kind: 'results' | 'record' | 'next' }>;

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function sportsDate(input: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  const words = /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/.exec(input);
  const numeric = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(input);
  if (!iso && !words && !numeric) return null;
  const month = iso ? Number(iso[2]) : numeric ? Number(numeric[1]) :
    MONTHS.findIndex((name) => name === words![1] || name.slice(0, 3) === words![1]) + 1;
  const day = Number(iso?.[3] ?? numeric?.[2] ?? words?.[2]);
  const year = iso?.[1] ?? numeric?.[3] ?? words?.[3];
  const date = new Date(Date.UTC(Number(year ?? 2000), month - 1, day));
  if (date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  const suffix = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return year ? `${year}-${suffix}` : suffix;
}

export function answerSports(question: SportsQuestion, data: SportsData, today: string): Answer {
  const link = { href: '/sports', label: 'Open Sports' };
  if (!data.season) return { text: 'There is no current season.', link };

  const teams = new Map(data.teams.map((team) => [team.id, team.name]));
  const blocks = new Map(data.blocks.map((block) => [block.id, block]));
  const results = new Map(data.results.map((result) => [result.game_id, result]));

  if (question.kind === 'results') {
    const date = sportsDate(question.date);
    if (!date) return { text: 'Which date? Try “Who won on February 7?” or enter a date as YYYY-MM-DD.' };
    const games = data.games.filter((game) => game.scheduled_date?.endsWith(date));
    const finals = games.flatMap((game) => {
      const result = results.get(game.id);
      const block = blocks.get(game.sport_block_id);
      if (game.status !== 'completed' || !result || !block || !game.scheduled_date) return [];
      const winnerId = result.tiebreak_winner_team_id ?? result.winner_team_id;
      const winner = winnerId ? teams.get(winnerId) ?? 'Winner recorded' : 'Draw';
      const home = teams.get(game.home_team_id ?? '') ?? 'Home';
      const away = teams.get(game.away_team_id ?? '') ?? 'Away';
      return [`${blockTitle(block.division, block.sport)} · ${home} ${result.home_total}–${result.away_total} ${away} · ${winnerId ? `${winner} won` : winner}`];
    }).sort();
    if (!finals.length) return { text: games.length ? 'Games were scheduled for that date. There are no final scores yet.' : 'I found no games on that date in the current season.', link };
    return {
      text: [...finals.slice(0, 12), ...(finals.length > 12 ? ['Open Sports for the remaining results.'] : [])].join('\n'),
      link,
    };
  }

  const matching = data.teams.filter((team) =>
    [team.name, `${team.division} ${team.name}`].some((label) => normalize(label) === question.team),
  );
  if (!matching.length) return { text: 'I couldn’t find that team in the current season. Try its name as shown in Sports.', link };
  if (matching.length > 1) {
    return { text: 'I found more than one team with that name. Include the division (Juniors or Ambassadors).', link };
  }
  const [team] = matching;
  const games = data.games.filter((game) => game.home_team_id === team.id || game.away_team_id === team.id);
  if (question.kind === 'next') {
    const next = nextGame({ ...data, games, myTeamIds: [team.id] }, today);
    if (!next || !next.game.scheduled_date) return { text: `I found no upcoming game for ${team.name} with a date and both teams confirmed.`, link };
    const time = next.game.scheduled_time ? ` at ${formatClockMeridiem(next.game.scheduled_time)}` : '';
    const court = next.game.court ? ` · Court ${next.game.court}` : '';
    return {
      text: `${next.home} vs. ${next.away} · ${blockTitle(next.block.division, next.block.sport)} · ${formatDay(next.game.scheduled_date)}${time}${court}.`,
      link: { href: '/sports/schedule', label: 'Open schedule' },
    };
  }

  const sportGames = games.filter((game) => {
    const block = blocks.get(game.sport_block_id);
    return block && (question.sport === 'all sports' ||
      [block.sport, sportLabel(block.sport)].some((sport) => normalize(sport) === question.sport));
  });
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const game of sportGames) {
    const result = results.get(game.id);
    if (game.status !== 'completed' || !result) continue;
    const winner = result.tiebreak_winner_team_id ?? result.winner_team_id;
    if (!winner) draws++;
    else if (winner === team.id) wins++;
    else losses++;
  }
  if (!wins && !losses && !draws) return { text: `I found no final ${question.sport} results for ${team.name} this season.`, link };
  return {
    text: `${team.name} has ${plural(wins, 'win')}, ${plural(losses, 'loss', 'losses')}, and ${plural(draws, 'draw')} in ${question.sport} this season, across games with final scores.`,
    link,
  };
}
