import { BASKETBALL_FIRST_TEMPLATE_VERSION, isAmbassadorsBasketball, juniorRoundRobinSports, seasonPlan, TEAM_INTRODUCTIONS, templateTeamCount, TEMPLATE_VERSION, type SheetData } from '../season-template';
import type { PlayoffFormat } from './bracket';
import type { BlockRecord, GameRecord } from './types';
import type { ScheduleItem } from './plan';
import { toMinutes } from './plan';
import { sportLabel } from './labels';

export type Fixture = Pick<GameRecord, 'id' | 'round' | 'stage' | 'label' | 'group_label' | 'home_team_id' | 'away_team_id'
  | 'scheduled_date' | 'scheduled_time' | 'court' | 'status' | 'winner_to_game_id' | 'loser_to_game_id'>;
export type TemplateDraw = {
  sport: string;
  division: BlockRecord['division'];
  generation: string;
  oneCourtBasketball: boolean;
  format: PlayoffFormat;
  games: Fixture[];
  numbered: string[];
};

export function effectiveWeek(division: BlockRecord['division'], base: SheetData, saved?: SheetData) {
  if (!saved) return base;
  const version = saved.templateVersion ?? 0;
  if (version < (base.templateVersion ?? TEMPLATE_VERSION)) {
    if ((base.templateVersion ?? 0) >= BASKETBALL_FIRST_TEMPLATE_VERSION) return base;
    if (saved.sport !== base.sport || saved.date !== base.date) return base;
    if (division === 'juniors' && (base.sport !== 'Volleyball' || version < 11)) return base;
    if (division === 'ambassadors' && (version < 9 || base.sport === 'Volleyball' ||
      (base.sport === 'Basketball' && saved.rows.some(row => row.activity.trim().toLowerCase() === TEAM_INTRODUCTIONS.toLowerCase())))) return base;
  }
  if (isAmbassadorsBasketball(division, base.sport) && saved.courts.length !== base.courts.length) return base;
  return saved;
}

export function supportsTemplateFixtures(block: Pick<BlockRecord, 'division' | 'sport' | 'format' | 'league_structure'>) {
  if (block.division === 'juniors') {
    if (block.sport === 'basketball') return block.format === 'league_knockout' && block.league_structure === 'groups';
    return juniorRoundRobinSports.includes(sportLabel(block.sport)) &&
      block.format === 'league_knockout' && block.league_structure === 'round_robin';
  }
  if (block.division === 'ambassadors' && block.sport === 'basketball' && block.format === 'knockout') return true;
  return block.league_structure === 'groups';
}

export function templateFormat(division: BlockRecord['division'], sport: string): PlayoffFormat {
  return division === 'juniors' && sport !== 'volleyball' && sport !== 'basketball' ? 'tiers' : 'placements';
}

export function templateDraw(block: Pick<BlockRecord, 'sport' | 'division' | 'format' | 'league_structure'>,
  games: Fixture[]): TemplateDraw | null {
  if (!supportsTemplateFixtures(block)) return null;
  const { division, sport } = block;
  const league = games.filter(g => g.stage === 'league');
  const playoffs = games.filter(g => g.stage !== 'league');
  const oneCourtBasketball = block.format === 'knockout' && division === 'ambassadors' && sport === 'basketball';
  const numbered: string[] = [];
  if (oneCourtBasketball) {
    if (playoffs.length !== 12) return null;
  } else if (block.league_structure === 'round_robin') {
    const ids = new Set(league.flatMap(game => [game.home_team_id, game.away_team_id]));
    if (ids.has(null) || ids.size !== 6 || league.length !== 15 || league.some(game => game.group_label)) return null;
    numbered.push(...[...ids].filter((id): id is string => !!id).sort());
  } else {
    if (block.league_structure !== 'groups') return null;
    const size = templateTeamCount[division] / 2;
    for (const group of ['A', 'B']) {
      const matches = league.filter(g => g.group_label === group);
      const ids = new Set(matches.flatMap(g => [g.home_team_id, g.away_team_id]));
      if (ids.has(null) || ids.size !== size || matches.length !== size * (size - 1) / 2) return null;
      // Start with the drawn first-round pairs. A three-team group has a bye.
      // Break ties by ID so database order and team renames cannot change the draw.
      const opening = matches.filter(g => g.round === 1)
        .sort((a, b) => a.id.localeCompare(b.id));
      const order = new Set([...opening.flatMap(g => [g.home_team_id, g.away_team_id]), ...ids]);
      for (const id of order) if (id) numbered.push(id);
    }
    if (new Set(numbered).size !== templateTeamCount[division]) return null;
  }
  let format = templateFormat(division, sport);
  if (playoffs.length) {
    if (playoffs.some(g => g.label.startsWith('Quarter-final'))) format = 'traditional';
    else format = playoffs.some(g => g.label.startsWith('Semi-final')) ? 'tiers' : 'placements';
  }
  const generation = (oneCourtBasketball ? playoffs : league).map(g => g.id).sort()[0];
  return { sport: sportLabel(sport), division, generation, oneCourtBasketball, format, numbered, games };
}

function leagueLabel(game: Fixture, draw: TemplateDraw) {
  if (draw.division === 'juniors' && draw.sport === 'Basketball' && game.group_label) {
    return game.group_label === 'A' ? 'Group 1 league' : 'Group 2 league';
  }
  return game.group_label ? `Group ${game.group_label} league` : 'League';
}

function findFixture(draw: TemplateDraw, label: string, home: string, away: string) {
  if (label === 'League' || label.endsWith(' league')) {
    const a = draw.numbered[Number(home.match(/^Team (\d+)$/)?.[1]) - 1];
    const b = draw.numbered[Number(away.match(/^Team (\d+)$/)?.[1]) - 1];
    if (!a || !b) return;
    return draw.games.find(g => g.stage === 'league' && label === leagueLabel(g, draw) &&
      ((g.home_team_id === a && g.away_team_id === b) || (g.home_team_id === b && g.away_team_id === a)));
  }
  const name = draw.oneCourtBasketball ? label.replace('Championship semi-final', 'Semi-final')
    .replace('Consolation semi-final', '5th-8th semi-final') : label;
  return draw.games.find(g => g.stage !== 'league' && g.label === name);
}

function matches(plan: SheetData, draw: TemplateDraw) {
  if (plan.sport !== draw.sport) return [];
  if (isAmbassadorsBasketball(draw.division, draw.sport) && draw.oneCourtBasketball !== (plan.courts.length === 1)) return [];
  return plan.rows.flatMap((row, index) => plan.courts.flatMap((_, court) => {
    const label = row.matchLabels?.[court];
    if (!label) return [];
    const game = findFixture(draw, label, row.teams[court * 2], row.teams[court * 2 + 1]);
    return game ? [{ game, index, court, row }] : [];
  }));
}

// Render names only. The editable plan keeps its placeholders even when saved or copied.
export function showFixtures(plan: SheetData, draw: TemplateDraw | undefined, names: Map<string, string>): SheetData {
  if (!draw || plan.resetDraw === draw.generation) return plan;
  const rows = plan.rows.map(row => ({ ...row, teams: [...row.teams] as typeof row.teams }));
  for (const { game, index, court } of matches(plan, draw)) {
    const slot = rows[index];
    // Manually scheduled games take precedence over the intended rotation.
    const assigned = draw.games.find(g => g.scheduled_date === plan.date && g.court === court + 1 &&
      g.scheduled_time?.slice(0, 5) === slot.start);
    if (!assigned && game.scheduled_date) continue;
    const live = assigned ?? game;
    if (assigned && assigned.id !== game.id && slot.matchLabels) {
      slot.matchLabels = [...slot.matchLabels];
      slot.matchLabels[court] = assigned.stage === 'league' ? leagueLabel(assigned, draw) : assigned.label;
    }
    const teams = slot.teams;
    const home = names.get(live.home_team_id ?? '');
    const away = names.get(live.away_team_id ?? '');
    if (home) teams[court * 2] = home;
    if (away) teams[court * 2 + 1] = away;
  }
  return { ...plan, rows };
}

type Reservation = Pick<Fixture, 'scheduled_date' | 'scheduled_time' | 'court'> & {
  id?: string;
  minutes?: number;
  fullCourt?: boolean;
};

export function templateSchedule(draw: TemplateDraw, saved: Map<number, SheetData>,
  block: Pick<BlockRecord, 'starts_on' | 'ends_on'>, occupied: Reservation[]) {
  const basketball = isAmbassadorsBasketball(draw.division, draw.sport) && !draw.oneCourtBasketball ? 'standard' : 'rainy';
  const defaults = seasonPlan(draw.division, { [draw.sport]: draw.format }, basketball);
  const items: ScheduleItem[] = [];
  const reservations = [...occupied];
  const assigned = new Map<string, string>();
  for (const g of draw.games) {
    if (g.scheduled_date && g.scheduled_time) assigned.set(g.id, g.scheduled_date + 'T' + g.scheduled_time.slice(0, 5));
  }
  const durations = new Map<string, number>();
  const slots = defaults.weeks.flatMap((base, index) => {
    const plan = effectiveWeek(draw.division, base, saved.get(index + 1));
    return matches(plan, draw).map(match => ({ ...match, date: plan.date }));
  }).sort((a, b) => a.date.localeCompare(b.date) || a.row.start.localeCompare(b.row.start));
  for (const { game, row } of slots) durations.set(game.id, toMinutes(row.end) - toMinutes(row.start));
  for (const { date, game, row, court } of slots) {
    if ((block.starts_on && date < block.starts_on) || (block.ends_on && date > block.ends_on)) continue;
    if (game.status !== 'scheduled' || game.scheduled_date || assigned.has(game.id)) continue;
    const start = date + 'T' + row.start;
    const waiting = draw.games.some(g => {
      if (g.winner_to_game_id !== game.id && g.loser_to_game_id !== game.id) return false;
      const earlier = assigned.get(g.id);
      return earlier ? earlier >= start : g.status !== 'completed';
    });
    if (waiting) continue;
    const taken = reservations.some(g => {
      if (g.scheduled_date !== date || !g.scheduled_time || (!row.fullCourt && !g.fullCourt && g.court !== court + 1)) return false;
      const reservedStart = toMinutes(g.scheduled_time);
      const length = durations.get(g.id ?? '') ?? g.minutes ?? 1;
      return reservedStart < toMinutes(row.end) && reservedStart + length > toMinutes(row.start);
    });
    if (taken) continue;
    const item = { game_id: game.id, scheduled_date: date, scheduled_time: row.start, court: court + 1 };
    items.push(item);
    reservations.push({ ...item, id: game.id, fullCourt: row.fullCourt });
    assigned.set(game.id, start);
  }
  return items;
}
