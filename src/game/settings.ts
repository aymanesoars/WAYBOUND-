/**
 * Persistent player settings for WAYBOUND: remappable keyboard bindings,
 * atmospheric intro soundtrack mix, custom audio intro-loop trim, and mouse sensitivity.
 */

export type ActionBindingId =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'jump'
  | 'sprint'
  | 'fire'
  | 'interact'
  | 'castUltimate'
  | 'overlayAll'
  | 'compare'
  | 'pause';

export type KeyBindings = Record<ActionBindingId, string>;

export interface GameSettings {
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number;   // 0..1
  mouseSensitivity: number; // 0.3..2.0
  customIntroOnly: boolean; // loop only the instrumental opening before vocals
  customIntroEndSec: number; // seconds (5..90)
  bindings: KeyBindings;
}

export const DEFAULT_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  fire: 'KeyF',
  interact: 'KeyE',
  castUltimate: 'KeyQ',
  overlayAll: 'KeyV',
  compare: 'KeyC',
  pause: 'KeyP',
};

export const DEFAULT_SETTINGS: GameSettings = {
  musicEnabled: true,
  musicVolume: 0.28,
  sfxVolume: 0.65,
  mouseSensitivity: 1.0,
  customIntroOnly: true,
  customIntroEndSec: 32,
  bindings: { ...DEFAULT_BINDINGS },
};

export const BINDING_LABELS: Array<{ id: ActionBindingId; label: string }> = [
  { id: 'forward', label: 'Move Forward' },
  { id: 'backward', label: 'Move Backward' },
  { id: 'left', label: 'Move Left' },
  { id: 'right', label: 'Move Right' },
  { id: 'jump', label: 'Jump' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'fire', label: 'Aimed Shot / Hold Charge' },
  { id: 'interact', label: 'Interact / Talk' },
  { id: 'castUltimate', label: 'Cast Ultimate Route' },
  { id: 'overlayAll', label: 'Toggle 3D All Routes' },
  { id: 'compare', label: 'Algorithm Comparison' },
  { id: 'pause', label: 'Pause Menu' },
];

const STORAGE_KEY = 'waybound.settings.v1';

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'Space';
  if (code === 'ShiftLeft') return 'L-Shift';
  if (code === 'ShiftRight') return 'R-Shift';
  if (code === 'ControlLeft') return 'L-Ctrl';
  if (code === 'ControlRight') return 'R-Ctrl';
  if (code === 'AltLeft') return 'L-Alt';
  if (code === 'AltRight') return 'R-Alt';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'Enter') return 'Enter';
  if (code === 'Escape') return 'Esc';
  return code;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function loadSettings(): GameSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_BINDINGS } };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_BINDINGS } };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const bindings: KeyBindings = { ...DEFAULT_BINDINGS };
    if (parsed.bindings && typeof parsed.bindings === 'object') {
      for (const k of Object.keys(DEFAULT_BINDINGS) as ActionBindingId[]) {
        const val = parsed.bindings[k];
        if (typeof val === 'string' && val.length > 0) {
          bindings[k] = val;
        }
      }
    }
    return {
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
      musicVolume: typeof parsed.musicVolume === 'number' ? clamp(parsed.musicVolume, 0, 1) : DEFAULT_SETTINGS.musicVolume,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? clamp(parsed.sfxVolume, 0, 1) : DEFAULT_SETTINGS.sfxVolume,
      mouseSensitivity:
        typeof parsed.mouseSensitivity === 'number'
          ? clamp(parsed.mouseSensitivity, 0.3, 2.0)
          : DEFAULT_SETTINGS.mouseSensitivity,
      customIntroOnly:
        typeof parsed.customIntroOnly === 'boolean' ? parsed.customIntroOnly : DEFAULT_SETTINGS.customIntroOnly,
      customIntroEndSec:
        typeof parsed.customIntroEndSec === 'number'
          ? clamp(parsed.customIntroEndSec, 5, 90)
          : DEFAULT_SETTINGS.customIntroEndSec,
      bindings,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_BINDINGS } };
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}
