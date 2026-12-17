/** Display value with exactly one decimal place (e.g. 12.34 → "12.3", 7 → "7.0"). */
export function oneDecimal(value: number): string {
  return value.toFixed(1);
}
