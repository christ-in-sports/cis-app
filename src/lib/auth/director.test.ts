/** @jest-environment node */
import { checkAnyRole } from './roles';
import { checkDirector } from './director';
jest.mock('./roles', () => ({ checkAnyRole: jest.fn() }));

const asRole = (role: string) =>
  jest.mocked(checkAnyRole).mockImplementation(
    async (allowed) =>
      ({ userId: 'me', hasRole: (allowed as readonly string[]).includes(role), supabase: {} }) as Awaited<
        ReturnType<typeof checkAnyRole>
      >,
  );

it('allows a Director to manage the roster', async () => {
  asRole('director');
  expect(await checkDirector()).toEqual({ userId: 'me', isDirector: true, supabase: {} });
  expect(checkAnyRole).toHaveBeenCalledWith(['director']);
});

it.each(['admin', 'program', 'coach', 'parent'])('refuses %s', async (role) => {
  asRole(role);
  expect((await checkDirector()).isDirector).toBe(false);
});
