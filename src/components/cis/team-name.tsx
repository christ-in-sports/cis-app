import type { CSSProperties } from 'react';
import { TEAM_COLORS } from '@/lib/team-colors';

export function TeamName({ name, color }: { name: string; color?: string | null }) {
  const swatch = TEAM_COLORS.find(option => option.value === color?.toLowerCase());
  if (!swatch) return <>{name}</>;
  const style = { '--team-color-light': swatch.value, '--team-color-dark': swatch.dark } as CSSProperties;
  return <span className="cis-team-name" style={style}>{name}</span>;
}
