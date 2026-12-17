import type { PlayoffFormat } from './bracket';
import { OPENING_GROUP_GAME_COUNT } from './fixtures';
import type { BlockRecord, Division } from './types';

export const PLAYOFF_DETAILS: Record<PlayoffFormat, { label: string; description: string }> = {
  traditional: {
    label: 'Traditional playoffs',
    description: 'Seeds enter one championship bracket. Placement games decide the remaining places.',
  },
  placements: {
    label: 'Head-to-head placement games',
    description: 'Matching group finishers play for final places. With one league table, adjacent seeds play each other.',
  },
  tiers: {
    label: 'Top and bottom brackets',
    description: 'The top four play for places 1–4. The remaining teams play for 5th and below.',
  },
};

export const GAME_WINDOW_START = '13:00';
export const COACH_ACTIVITY = 'Coach involvement activity';

export function playingAreas(division: Division, sport: string): number {
  const name = sport.toLowerCase();
  if (division === 'ambassadors') return name === 'dodgeball' ? 2 : 1;
  return name === 'frisbee' ? 1 : 2;
}

export function usesTwoSundayRotation(
  block: Pick<BlockRecord, 'format' | 'league_structure'>,
  teamCount: number
): boolean {
  return block.format === 'league_knockout' && block.league_structure === 'groups' && teamCount === 6;
}

export function twoSundaySlots(courts: number, opening: boolean): number {
  if (opening) return Math.ceil(OPENING_GROUP_GAME_COUNT / courts);
  // Finish both league games before starting the three placement games.
  return Math.ceil(2 / courts) + Math.ceil(3 / courts);
}

export function seasonGameMinutes(division: Division, sport: string): number {
  const name = sport.toLowerCase();
  if (name === 'frisbee') return 12;
  return division === 'ambassadors' && name === 'basketball' ? 10 : 20;
}
