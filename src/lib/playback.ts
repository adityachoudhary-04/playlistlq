export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;
export const SPEED_STEP = 0.01;
export const PRESET_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4] as const;
export const COMPARISON_SPEEDS = [0.5, 1, 1.25, 1.5, 1.75, 2, 3, 4] as const;

export function validSpeed(speed: number) {
  return Number.isFinite(speed) && speed >= MIN_SPEED && speed <= MAX_SPEED;
}

export function parseSpeed(input: string): number | null {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null;
  const speed = Number(input);
  return validSpeed(speed) ? speed : null;
}
