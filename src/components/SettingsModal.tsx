import { useEffect, useRef, useState } from 'react';
import {
  BINDING_LABELS,
  DEFAULT_BINDINGS,
  DEFAULT_SETTINGS,
  formatKeyCode,
  type ActionBindingId,
  type GameSettings,
} from '../game/settings';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: GameSettings;
  customTrackName: string | null;
  onChange: (next: GameSettings) => void;
  onLoadCustomMusic: (file: File) => void;
  onClearCustomMusic: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  customTrackName,
  onChange,
  onLoadCustomMusic,
  onClearCustomMusic,
  onClose,
}: SettingsModalProps) {
  const [rebinding, setRebinding] = useState<ActionBindingId | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!rebinding) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebinding(null);
        return;
      }
      onChange({
        ...settings,
        bindings: {
          ...settings.bindings,
          [rebinding]: e.code,
        },
      });
      setRebinding(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [rebinding, settings, onChange]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6"
      style={{ background: 'rgba(9, 16, 19, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Game settings"
    >
      <div className="hud-panel rounded-xl w-[min(780px,95vw)] max-h-[90vh] overflow-y-auto p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 border-b border-[#e2c892]/20 pb-4 mb-5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#e4c686]">
              Preferences & Controls
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[0.06em] text-[#f6ecd7]">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-button-secondary px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Audio & Calm Music */}
          <div className="flex flex-col gap-4">
            <h3 className="font-display text-sm font-semibold tracking-wider uppercase text-[#f0d38f]">
              Audio & Music
            </h3>

            <div className="rounded-lg bg-[#0f1d21] border border-[#e2c892]/20 p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#f4ede0]">Calm Background Music</div>
                  <div className="text-[11px] text-[#aebfb9]">
                    {customTrackName ? `Custom: ${customTrackName}` : 'Ambient: Overcast Skin (Intro)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                    settings.musicEnabled
                      ? 'bg-[#214246] text-[#7df0dd] border-[#4adfc0]/60'
                      : 'bg-[#1a2629] text-[#a7b6b2] border-[#e2c892]/25'
                  }`}
                >
                  {settings.musicEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <label className="flex flex-col gap-1 text-xs text-[#cfd8d5]">
                <span className="flex justify-between">
                  <span>Music Volume</span>
                  <span className="tabular-nums text-[#f5d57a]">{Math.round(settings.musicVolume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.musicVolume}
                  onChange={(e) => onChange({ ...settings, musicVolume: parseFloat(e.target.value) })}
                  className="accent-[#e2be76] cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-[#cfd8d5]">
                <span className="flex justify-between">
                  <span>Sound Effects Volume</span>
                  <span className="tabular-nums text-[#f5d57a]">{Math.round(settings.sfxVolume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => onChange({ ...settings, sfxVolume: parseFloat(e.target.value) })}
                  className="accent-[#e2be76] cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-[#cfd8d5]">
                <span className="flex justify-between">
                  <span>Mouse Look Sensitivity</span>
                  <span className="tabular-nums text-[#f5d57a]">{settings.mouseSensitivity.toFixed(1)}×</span>
                </span>
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  value={settings.mouseSensitivity}
                  onChange={(e) => onChange({ ...settings, mouseSensitivity: parseFloat(e.target.value) })}
                  className="accent-[#49dfc0] cursor-pointer"
                />
              </label>

              <div className="pt-2 border-t border-[#e2c892]/15 flex flex-col gap-2">
                <span className="text-[11px] text-[#b4c4be]">
                  Play your own calm track (MP3 / WAV / OGG) locally in your browser:
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onLoadCustomMusic(file);
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="hud-button-secondary px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                  >
                    Load Local Audio
                  </button>
                  {customTrackName && (
                    <button
                      type="button"
                      onClick={onClearCustomMusic}
                      className="text-xs text-[#f4936a] hover:underline cursor-pointer"
                    >
                      Use Default
                    </button>
                  )}
                </div>

                <div className="mt-1 pt-2 border-t border-[#e2c892]/10 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#d2ddd8]">Loop Intro Only (Stop before vocals)</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...settings, customIntroOnly: !settings.customIntroOnly })
                      }
                      className={`px-2.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                        settings.customIntroOnly
                          ? 'bg-[#214246] text-[#7df0dd] border-[#4adfc0]/60'
                          : 'bg-[#1a2629] text-[#a7b6b2] border-[#e2c892]/25'
                      }`}
                    >
                      {settings.customIntroOnly ? 'On' : 'Full Song'}
                    </button>
                  </div>
                  {settings.customIntroOnly && (
                    <label className="flex flex-col gap-1 text-[11px] text-[#bfd0ca]">
                      <span className="flex justify-between">
                        <span>Intro Loop Length</span>
                        <span className="tabular-nums text-[#f5d57a]">
                          0:00 – {Math.floor(settings.customIntroEndSec / 60)}:
                          {String(Math.floor(settings.customIntroEndSec % 60)).padStart(2, '0')}
                        </span>
                      </span>
                      <input
                        type="range"
                        min={5}
                        max={90}
                        step={1}
                        value={settings.customIntroEndSec}
                        onChange={(e) =>
                          onChange({
                            ...settings,
                            customIntroEndSec: parseFloat(e.target.value),
                          })
                        }
                        className="accent-[#49dfc0] cursor-pointer"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Remappable Keyboard Controls */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold tracking-wider uppercase text-[#f0d38f]">
                Keyboard Controls
              </h3>
              <button
                type="button"
                onClick={() => onChange({ ...settings, bindings: { ...DEFAULT_BINDINGS } })}
                className="text-[11px] text-[#8fe8dc] hover:underline cursor-pointer"
              >
                Reset Keys
              </button>
            </div>

            <div className="rounded-lg bg-[#0f1d21] border border-[#e2c892]/20 p-3 flex flex-col gap-1.5 max-h-[390px] overflow-y-auto">
              {BINDING_LABELS.map((item) => {
                const isListening = rebinding === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-2 py-1.5 rounded hover:bg-[#192c32]"
                  >
                    <span className="text-xs text-[#dce4e0]">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setRebinding(isListening ? null : item.id)}
                      className={`min-w-[82px] px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer tabular-nums transition-colors ${
                        isListening
                          ? 'bg-[#e2be76] text-[#172122] border-[#fff0c0]'
                          : 'bg-[#1a2f34] text-[#f5ecd7] border-[#e2c892]/35 hover:border-[#f0d28b]'
                      }`}
                    >
                      {isListening ? 'Press Key...' : formatKeyCode(settings.bindings[item.id])}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#e2c892]/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_BINDINGS } })}
              className="text-xs text-[#b4c4be] hover:text-[#f5ecd7] cursor-pointer"
            >
              Reset All Defaults
            </button>
            <PWAInstallButton variant="settings" />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-button-primary px-6 py-2 rounded-md text-xs font-bold tracking-wider uppercase cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
