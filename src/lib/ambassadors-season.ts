export type SessionGame = {
  minutes: number;
  teams: [string, string, string, string];
  matchLabels: [string, string];
  fullCourt?: boolean;
};

export type SessionActivity = { minutes: number; activity: string };
export type SessionBlock = SessionGame | SessionActivity;

type Pair = readonly [number, number];

function groupGame(minutes: number, first: Pair, second?: Pair): SessionGame {
  const label = (team: number) => team <= 4 ? 'Group A league' : 'Group B league';
  return {
    minutes,
    teams: [`Team ${first[0]}`, `Team ${first[1]}`, second ? `Team ${second[0]}` : '', second ? `Team ${second[1]}` : ''],
    matchLabels: [label(first[0]), second ? label(second[0]) : ''],
  };
}

const basketballLeague = [
  [groupGame(20, [1, 2], [5, 6]), groupGame(20, [3, 4], [5, 7]), groupGame(20, [1, 3], [6, 7])],
  [groupGame(15, [1, 4], [2, 3]), groupGame(15, [2, 4])],
];

const twoAreaLeague = [
  [groupGame(25, [1, 2], [5, 6]), groupGame(25, [1, 3], [5, 7]),
    groupGame(25, [2, 4], [6, 7]), groupGame(20, [1, 4], [2, 3])],
  [groupGame(25, [3, 4])],
];

const oneAreaLeague = [
  [groupGame(15, [1, 2]), groupGame(15, [5, 6]), groupGame(25, [3, 4]),
    groupGame(25, [1, 3]), groupGame(20, [5, 7])],
  [groupGame(15, [1, 4]), groupGame(15, [2, 3]), groupGame(25, [6, 7]), groupGame(25, [2, 4])],
];

export const AMBASSADORS_VOLLEYBALL_MINUTES = 15;

export function ambassadorsBasketballLeague(week: number) {
  return basketballLeague[week];
}

export function ambassadorsSession(sport: string, week: number) {
  const twoAreas = ['Dodgeball', 'Frisbee'].includes(sport);
  const venue = ['Soccer', 'Frisbee'].includes(sport) ? 'Field' : 'Court';
  const volleyball = sport === 'Volleyball';
  const league = twoAreas ? twoAreaLeague[week] : oneAreaLeague[week];
  const volleyballLeague = week === 0 ? league.slice(0, 4)
    : week === 1 ? [oneAreaLeague[0][4], ...league] : [];
  return {
    courts: twoAreas ? [`${venue} 1`, `${venue} 2`] : [`${venue} 1`],
    location: ['Volleyball', 'Dodgeball'].includes(sport) ? 'CYC' : 'School',
    blocks: volleyball ? volleyballLeague.map(block => ({ ...block, minutes: AMBASSADORS_VOLLEYBALL_MINUTES })) : league ?? [],
    playoffMinutes: twoAreas ? (week === 1 ? [20, 20, 25] : [])
      : week === 2 ? (volleyball ? Array(6).fill(AMBASSADORS_VOLLEYBALL_MINUTES) : [15, 15, 15, 15, 20, 20]) : [],
  };
}
