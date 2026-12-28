import type { SportsData } from '@/lib/competition/read';

import { parseQuestion, type Question } from './questions';
import { answerSports, sportsDate } from './sports';

const data: SportsData = {
  season: { id: 'season', name: '2027', starts_on: null, ends_on: null },
  teams: [
    { id: 'eagles', name: 'Eagles', division: 'juniors', active: true },
    { id: 'hawks', name: 'Hawks', division: 'juniors', active: true },
  ],
  blocks: [{
    id: 'block', season_id: 'season', division: 'juniors', sport: 'basketball',
    format: 'league_knockout', league_structure: null, status: 'knockout',
    starts_on: null, ends_on: null, settings: null,
  }],
  games: [
    {
      id: 'final', sport_block_id: 'block', home_team_id: 'eagles', away_team_id: 'hawks',
      stage: 'league', group_label: null, round: 1, label: 'Game 1', scheduled_date: '2027-02-07',
      scheduled_time: '10:00:00', court: 1, status: 'completed',
      winner_to_game_id: null, winner_to_slot: null, loser_to_game_id: null, loser_to_slot: null,
      winner_place: null, loser_place: null,
    },
    {
      id: 'upcoming', sport_block_id: 'block', home_team_id: 'hawks', away_team_id: 'eagles',
      stage: 'league', group_label: null, round: 2, label: 'Game 2', scheduled_date: '2027-02-14',
      scheduled_time: '10:00:00', court: 2, status: 'scheduled',
      winner_to_game_id: null, winner_to_slot: null, loser_to_game_id: null, loser_to_slot: null,
      winner_place: null, loser_place: null,
    },
  ],
  results: [{
    game_id: 'final', home_total: 36, away_total: 36, winner_team_id: 'eagles',
    tiebreak_winner_team_id: 'eagles', recorded_by: null, recorded_at: '2027-02-07', details: {},
  }],
  places: [],
  myTeamIds: [],
  readAt: '2027-02-08',
};

function ask(input: string) {
  const question = parseQuestion(input);
  if (!question || !['results', 'record', 'next'].includes(question.kind)) throw new Error('Expected a sports question');
  return answerSports(question as Extract<Question, { kind: 'results' | 'record' | 'next' }>, data, '2027-02-08');
}

it('answers who won from a final result, including a tiebreak', () => {
  expect(ask('Who won on February 7?').text).toBe('Juniors basketball · Eagles 36–36 Hawks · Eagles won');
  expect(ask('Who won on February 14?').text).toContain('no final scores yet');
});

it('answers a team’s record and next scheduled game', () => {
  expect(ask('How are the Juniors Eagles doing in basketball?').text).toContain('1 win, 0 losses, and 0 draws');
  expect(ask('When do the Eagles play next?').text).toContain('Hawks vs. Eagles · Juniors basketball · Sunday, Feb 14 at 10:00 AM · Court 2');
});

it.each(['2027-02-29', '2027-04-31', '13/4', 'March 0', 'a random day'])(
  'refuses an invalid or unsupported date (%s)',
  (input) => expect(sportsDate(input)).toBeNull(),
);
