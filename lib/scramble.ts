/**
 * Scrambles ASCII digits left-to-right into a target formatted string (e.g. "1.250.000")
 * while keeping length and non-digit separators intact so layout width never shifts.
 */
export function scrambleFormattedNumber(target: string, progress: number, tick: number): string {
  if (!target || progress >= 1) return target;
  const digitPositions: number[] = [];
  for (let i = 0; i < target.length; i += 1) {
    const code = target.charCodeAt(i);
    if (code >= 48 && code <= 57) digitPositions.push(i);
  }
  const totalDigits = digitPositions.length;
  if (totalDigits === 0) return target;

  const p = Math.max(0, Math.min(1, progress));
  const step = Math.max(0, Math.floor(tick));
  const chars = target.split('');

  for (let rank = 0; rank < totalDigits; rank += 1) {
    const idx = digitPositions[rank];
    const lockAt = totalDigits <= 1 ? 0.88 : 0.22 + (rank / (totalDigits - 1)) * 0.68;
    if (p >= lockAt) continue;
    const origDigit = target.charCodeAt(idx) - 48;
    chars[idx] = String((origDigit + step + rank * 3 + 7) % 10);
  }

  return chars.join('');
}
