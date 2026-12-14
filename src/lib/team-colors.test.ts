import { teamTextColors } from './team-colors';

it('keeps a readable custom color and adjusts white and black for their respective themes', () => {
  expect(teamTextColors('#006060')?.light).toBe('#006060');
  expect(teamTextColors('#ffffff')?.light).not.toBe('#ffffff');
  expect(teamTextColors('#000000')?.dark).not.toBe('#000000');
  expect(teamTextColors('red')).toBeNull();
  expect(teamTextColors(null)).toBeNull();
});
