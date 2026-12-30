export type SessionGame = {
  minutes: number;
  teams: [string, string, string, string];
  matchLabels: [string, string];
  fullCourt?: boolean;
};

export type SessionActivity = { minutes: number; activity: string };
export type SessionBlock = SessionGame | SessionActivity;

type Pair = readonly [number, number];

const groupGame = (minutes: number, first: Pair, second?: Pair): SessionGame => ({
  minutes,
  teams: [`Team ${first[0]}`, `Team ${first[1]}`, second ? `Team ${second[0]}` : '', second ? `Team ${second[1]}` : ''],
  matchLabels: [first[0] <= 4 ? 'Group A league' : 'Group B league', second ? 'Group B league' : ''],
});

const placement = (minutes: number, first: number, second?: number): SessionGame => {
  const ranks = ['', '1st', '2nd', '3rd', '4th'];
  const names = ['', 'Final', '3rd place', '5th place', '7th place'];
  const team = (rank: number, group: string) => `Group ${group} ${ranks[rank]}`;
  return {
    minutes,
    teams: [team(first, 'A'), team(first, 'B'), second ? team(second, 'A') : '', second ? team(second, 'B') : ''],
    matchLabels: [names[first], second ? names[second] : ''],
  };
};

// Matchups and playing slots from the 2027 Ambassadors Season Schedules workbook.
const twoAreaSessions: readonly SessionBlock[][] = [
  [groupGame(25, [1, 2], [5, 6]), groupGame(25, [3, 4], [7, 8]),
    groupGame(25, [1, 3], [5, 7]), groupGame(20, [2, 4], [6, 8])],
  [groupGame(25, [1, 4], [5, 8]), groupGame(20, [2, 3], [6, 7]),
    { minutes: 5, activity: 'Finalize group standings / court reset' }, placement(20, 4, 3), placement(25, 2, 1)],
];

const oneAreaSessions: readonly SessionBlock[][] = [
  [groupGame(15, [1, 2]), groupGame(15, [5, 6]), groupGame(25, [3, 4]),
    groupGame(25, [7, 8]), groupGame(20, [1, 3])],
  [groupGame(15, [5, 7]), groupGame(15, [1, 4]), groupGame(25, [6, 8]),
    groupGame(25, [2, 3]), groupGame(20, [5, 8])],
  [groupGame(15, [2, 4]), groupGame(15, [6, 7]), placement(15, 4),
    placement(15, 3), placement(20, 2), placement(20, 1)],
];

const bracketGame = (minutes: number, label: string, home: string, away: string): SessionGame => ({
  minutes, teams: [home, away, '', ''], matchLabels: [label, ''],
});

const rainyBasketball: readonly SessionBlock[][] = [
  [bracketGame(15, 'Quarter-final 1', 'Team 1', 'Team 8'),
    bracketGame(15, 'Quarter-final 2', 'Team 4', 'Team 5'),
    bracketGame(15, 'Quarter-final 3', 'Team 2', 'Team 7'),
    bracketGame(15, 'Quarter-final 4', 'Team 3', 'Team 6'),
    bracketGame(20, 'Consolation semi-final 1', 'Loser QF1', 'Loser QF2'),
    bracketGame(20, 'Championship semi-final 1', 'Winner QF1', 'Winner QF2')],
  [bracketGame(15, 'Consolation semi-final 2', 'Loser QF3', 'Loser QF4'),
    bracketGame(15, 'Championship semi-final 2', 'Winner QF3', 'Winner QF4'),
    bracketGame(15, '7th place', 'Loser Consolation SF1', 'Loser Consolation SF2'),
    bracketGame(15, '5th place', 'Winner Consolation SF1', 'Winner Consolation SF2'),
    bracketGame(20, '3rd place', 'Loser Championship SF1', 'Loser Championship SF2'),
    bracketGame(20, 'Final', 'Winner Championship SF1', 'Winner Championship SF2')],
];

export type AmbassadorsBasketballPlan = 'standard' | 'rainy';
export const AMBASSADORS_VOLLEYBALL_MINUTES = 15;

export function ambassadorsBasketballLeague(week: number, minutes: number): SessionBlock[] {
  const rounds = twoAreaSessions.flatMap(day => day.filter(block => 'matchLabels' in block && block.matchLabels[0].endsWith(' league')));
  return (week === 0 ? rounds.slice(0, 2) : rounds.slice(2)).map(block => ({ ...block, minutes }));
}

export function ambassadorsRainyBasketball(week: number): SessionBlock[] {
  const bracket = rainyBasketball.flat();
  return (week === 0 ? bracket.slice(0, 2) : bracket.slice(2)).map(block => ({ ...block, fullCourt: true }));
}

export function ambassadorsSession(sport: string, week: number) {
  const twoAreas = ['Dodgeball', 'Frisbee'].includes(sport);
  const venue = ['Soccer', 'Frisbee'].includes(sport) ? 'Field' : 'Court';
  const blocks = (twoAreas ? twoAreaSessions : oneAreaSessions)[week] ?? [];
  // Move the fifth opening game to the second Sunday to fit team introductions.
  const volleyball = week === 0 ? blocks.slice(0, 4)
    : week === 1 ? [...oneAreaSessions[0].slice(4), ...blocks] : blocks;
  return {
    courts: twoAreas ? [`${venue} 1`, `${venue} 2`] : [`${venue} 1`],
    location: ['Volleyball', 'Dodgeball'].includes(sport) ? 'CYC' : 'School',
    blocks: sport === 'Volleyball'
      ? volleyball.map(block => 'teams' in block ? { ...block, minutes: AMBASSADORS_VOLLEYBALL_MINUTES } : block)
      : blocks,
  };
}
