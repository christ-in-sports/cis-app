import { interpret } from './interpret';
import { parseQuestion } from './questions';

function model(kind: string, subject = '', sport = '') {
  return JSON.stringify({ kind, subject, sport });
}

it('maps a paraphrase to a bounded server lookup', () => {
  const query = interpret(model('kid-attendance', 'Maya Jones'), 'Did Maya Jones miss any days?');
  expect(parseQuestion(query!)).toEqual({ kind: 'kid-attendance', name: 'maya jones' });
});

it('uses the previous question to resolve a sport follow-up', () => {
  const previous = interpret(model('record', 'Eagles'), 'How have the Eagles been doing?');
  expect(parseQuestion(previous!)).toEqual({ kind: 'record', team: 'eagles', sport: 'all sports' });
  const query = interpret(model('record', 'Eagles', 'basketball'), 'What about basketball?', previous!);
  expect(parseQuestion(query!)).toEqual({ kind: 'record', team: 'eagles', sport: 'basketball' });
});

it.each([
  model('unsupported'),
  model('servant', 'Invented Name'),
  model('kid-team', '%'),
  model('delete'),
  'not JSON',
  '{"kind":"servant-count","subject":"","sport":"","role":"director"}',
])('drops unsupported or ungrounded output %s', (raw) => {
  expect(interpret(raw, 'Tell me a joke')).toBeNull();
});
