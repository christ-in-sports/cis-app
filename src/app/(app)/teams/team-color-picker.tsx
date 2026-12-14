'use client';

import { useState } from 'react';
import { SecondaryButton } from '@/components/cis/button';
import { Field } from '@/components/cis/form';
import { TeamName } from '@/components/cis/team-name';
import { TEAM_COLOR_PATTERN } from '@/lib/team-colors';

export function TeamColorPicker({ name, savedColor }: { name: string; savedColor?: string | null }) {
  const [color, setColor] = useState(savedColor && TEAM_COLOR_PATTERN.test(savedColor) ? savedColor : '');
  return (
    <div className="space-y-2">
      <input type="hidden" name="color" value={color} />
      <Field label="Color" hint="The app adjusts the shade for readability.">
        {props => (
          <div className="flex flex-wrap items-center gap-3">
            <input {...props} type="color" value={color || '#2459a1'}
              className="h-12 w-16 cursor-pointer rounded-cis-chip border-2 border-cis-ink bg-cis-paper p-1"
              onChange={event => setColor(event.target.value)} />
            <SecondaryButton type="button" disabled={!color} onClick={() => setColor('')}>
              Use default
            </SecondaryButton>
          </div>
        )}
      </Field>
      <p className="text-cis-sm text-cis-ink-muted">
        Preview <strong><TeamName name={name} color={color} /></strong>
      </p>
    </div>
  );
}
