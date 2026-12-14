import type { CSSProperties } from 'react';
import { teamTextColors } from '@/lib/team-colors';

export function TeamName({ name, color }: { name: string; color?: string | null }) {
  const swatch = teamTextColors(color);
  if (!swatch) return <>{name}</>;
  const style = { '--team-color-light': swatch.light, '--team-color-dark': swatch.dark } as CSSProperties;
  return <span className="cis-team-name" style={style}>{name}</span>;
}
