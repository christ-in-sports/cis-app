export const TEAM_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function luminance(channels: number[]) {
  const linear = channels.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function channels(hex: string) {
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
}

function readableColor(color: number[], background: string, target: number) {
  const backgroundLuminance = luminance(channels(background));
  // Use the strongest tinted sheet in each theme as the contrast reference.
  // Mix toward black or white only as far as needed for 4.5:1 contrast.
  for (let step = 0; step <= 100; step++) {
    const mixed = color.map(channel => Math.round(channel + (target - channel) * step / 100));
    const textLuminance = luminance(mixed);
    const contrast = target === 0
      ? (backgroundLuminance + 0.05) / (textLuminance + 0.05)
      : (textLuminance + 0.05) / (backgroundLuminance + 0.05);
    if (contrast >= 4.5) return '#' + mixed.map(channel => channel.toString(16).padStart(2, '0')).join('');
  }
  return target === 0 ? '#000000' : '#ffffff';
}

export function teamTextColors(color?: string | null) {
  if (!color || !TEAM_COLOR_PATTERN.test(color)) return null;
  const rgb = channels(color);
  return {
    light: readableColor(rgb, '#fdeBDD', 0),
    dark: readableColor(rgb, '#39271e', 255),
  };
}
