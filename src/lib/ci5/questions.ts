import { z } from 'zod';

export const questionInput = z.string().trim().min(1).max(200);

export interface Answer {
  text: string;
  link?: { href: string; label: string };
}

export type Question =
  | { kind: 'results'; date: string }
  | { kind: 'record'; team: string; sport: string }
  | { kind: 'next'; team: string }
  | { kind: 'kid-team'; name: string }
  | { kind: 'kid-attendance'; name: string }
  | { kind: 'servant'; name: string }
  | { kind: 'servant-count' }
  | { kind: 'own-kids' }
  | { kind: 'help-sports' }
  | { kind: 'help-attendance' }
  | { kind: 'help-register' }
  | { kind: 'help-servant' }
  | { kind: 'help' };

const person = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,98}[\p{L}\p{M}.]$/u;

export function normalize(text: string): string {
  return text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}

export function parseQuestion(input: string): Question | null {
  const text = normalize(input).replace(/[?!]+$/, '').trimEnd();

  if (/^(?:help|what can (?:you|i) (?:do|ask))$/.test(text)) return { kind: 'help' };
  if (/^(?:how (?:do|can) i|where (?:do|can) i) (?:see|view|find|check) (?:the )?(?:sports )?(?:standings|scores|results|schedule)$/.test(text)) {
    return { kind: 'help-sports' };
  }
  if (/^how (?:do|can) i (?:take|mark|view|check) attendance$/.test(text)) return { kind: 'help-attendance' };
  if (/^how (?:do|can) i register (?:my child|my kid|a kid)$/.test(text)) return { kind: 'help-register' };
  if (/^how (?:do|can) i (?:register as a servant|(?:submit|find|edit) my servant registration)$/.test(text)) {
    return { kind: 'help-servant' };
  }
  if (/^what team (?:is|are) my (?:kids?|child|children) on$/.test(text)) return { kind: 'own-kids' };
  if (/^how many servants (?:are registered|have registered)(?: this season)?$/.test(text)) {
    return { kind: 'servant-count' };
  }

  const results = /^(?:who won|(?:what were the )?(?:scores|results|final scores)(?: were recorded)?) (?:on |for )?(.+)$/.exec(text);
  if (results) return { kind: 'results', date: results[1] };
  const record = /^(?:how (?:are|is) (?:the )?(.+?) doing|(?:what is|what's) (?:the )?(.+?)'s record) in ([\p{L} ]+)$/u.exec(text);
  if (record) return { kind: 'record', team: record[1] ?? record[2], sport: record[3] };
  const next = /^when (?:do|does) (?:the )?(.+?) play next$/.exec(text);
  if (next) return { kind: 'next', team: next[1] };

  const team = /^what team is (.+) on$/.exec(text);
  if (team && person.test(team[1])) return { kind: 'kid-team', name: team[1] };
  const attendance = /^(?:what is|what's|how is) (.+?)'s attendance(?: this season)?$/.exec(text);
  if (attendance && person.test(attendance[1])) return { kind: 'kid-attendance', name: attendance[1] };
  const servant = /^(?:has (.+?) (?:registered(?: as a servant)?|submitted (?:a|their) servant registration)(?: this season)?|is (.+?) registered as a servant(?: this season)?)$/.exec(text);
  const name = servant?.[1] ?? servant?.[2];
  if (name && person.test(name)) return { kind: 'servant', name };
  return null;
}
