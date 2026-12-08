import { compareText, nextSort, sortRows } from './table-sort';

describe('nextSort', () => {
  it('flips the direction when the same column is pressed again', () => {
    expect(nextSort({ key: 'name', dir: 'asc' }, 'name')).toEqual({ key: 'name', dir: 'desc' });
    expect(nextSort({ key: 'name', dir: 'desc' }, 'name')).toEqual({ key: 'name', dir: 'asc' });
  });

  it('starts a new column ascending, or in the direction the column asks for', () => {
    expect(nextSort({ key: 'name', dir: 'desc' }, 'grade')).toEqual({ key: 'grade', dir: 'asc' });
    expect(nextSort({ key: 'name', dir: 'asc' }, 'updated', 'desc')).toEqual({ key: 'updated', dir: 'desc' });
  });
});

describe('sortRows', () => {
  const rows = [
    { name: 'Peter', grade: 9 },
    { name: 'Abanoub', grade: 9 },
    { name: 'Mina', grade: 6 },
  ];
  const byGrade = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.grade - b.grade;
  const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) => compareText(a.name, b.name);

  it('sorts both ways, settling ties by name ascending either way', () => {
    expect(sortRows(rows, byGrade, 'asc', byName).map((r) => r.name)).toEqual(['Mina', 'Abanoub', 'Peter']);
    expect(sortRows(rows, byGrade, 'desc', byName).map((r) => r.name)).toEqual(['Abanoub', 'Peter', 'Mina']);
  });

  it('returns a copy and leaves the input alone', () => {
    const before = rows.map((r) => r.name);
    sortRows(rows, byName, 'asc');
    expect(rows.map((r) => r.name)).toEqual(before);
  });
});

describe('compareText', () => {
  it('ignores case and orders numbers by value', () => {
    expect(['beshoy', 'Abanoub', 'Mina'].sort(compareText)).toEqual(['Abanoub', 'beshoy', 'Mina']);
    expect(['Team 10', 'Team 9'].sort(compareText)).toEqual(['Team 9', 'Team 10']);
  });
});
