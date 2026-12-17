import { Field, SelectInput } from '@/components/cis/form';
import { PLAYOFF_FORMATS, playoffGameCount, type PlayoffFormat } from '@/lib/competition/bracket';
import { plural } from '@/lib/competition/labels';
import { PLAYOFF_DETAILS } from '@/lib/competition/playoffs';

export function PlayoffFormatSelect({ value, onChange, teamCount, disabled }: {
  value: PlayoffFormat;
  onChange: (format: PlayoffFormat) => void;
  teamCount: number;
  disabled?: boolean;
}) {
  return (
    <Field label="Playoff format" hint={PLAYOFF_DETAILS[value].description}>
      {props => <SelectInput {...props} value={value} disabled={disabled}
        onChange={event => onChange(event.target.value as PlayoffFormat)}>
        {PLAYOFF_FORMATS.map(format => {
          const games = playoffGameCount(format, teamCount);
          return <option key={format} value={format}>
            {PLAYOFF_DETAILS[format].label}{games === null ? '' : ` · ${plural(games, 'game')}`}
          </option>;
        })}
      </SelectInput>}
    </Field>
  );
}
