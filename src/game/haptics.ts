export type HapticPattern = 'tap' | 'parry' | 'riposte' | 'hit' | 'guardBreak' | 'flask' | 'horn' | 'bell' | 'stance';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  stance: 12,
  flask: [14, 28, 18],
  parry: [24, 18, 42],
  riposte: [35, 20, 65, 24, 30],
  hit: [38, 18, 22],
  guardBreak: [55, 25, 55],
  horn: [40, 30, 70],
  bell: [28, 45, 55],
};

export function triggerHaptic(pattern: HapticPattern, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore vibration blocks from browsers before user gesture
  }
}
