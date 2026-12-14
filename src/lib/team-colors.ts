// The saved value is the light-theme swatch. Dark swatches keep the same hue
// readable against the dark sheets.
export const TEAM_COLORS = [
  { label: 'Red', value: '#a52637', dark: '#ff9bab' },
  { label: 'Orange', value: '#98420d', dark: '#ffb580' },
  { label: 'Gold', value: '#755500', dark: '#f0cb68' },
  { label: 'Green', value: '#23683c', dark: '#8bd7a4' },
  { label: 'Teal', value: '#006666', dark: '#82d9d4' },
  { label: 'Blue', value: '#2459a1', dark: '#a5caff' },
  { label: 'Purple', value: '#6e4396', dark: '#d8b5ff' },
  { label: 'Pink', value: '#983a72', dark: '#f6add8' },
] as const;
