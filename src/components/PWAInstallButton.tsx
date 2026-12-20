import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'title' | 'settings';
}

export function PWAInstallButton({ variant = 'title' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'title'
      ? 'hud-button-secondary font-display text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase px-5 py-3.5 rounded-md cursor-pointer whitespace-nowrap flex items-center gap-2'
      : 'hud-button-secondary text-xs font-semibold tracking-wider uppercase px-4 py-2 rounded-md cursor-pointer whitespace-nowrap flex items-center gap-1.5';

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        {isInstallable ? 'Install App' : isIOS ? 'Add to iPhone' : 'Install App'}
      </button>

      {showGuide && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(9, 16, 19, 0.78)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Install WAYBOUND"
        >
          <div className="hud-panel rounded-xl w-[min(440px,94vw)] p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#e4c686]">
                  Play Offline & Fullscreen
                </p>
                <h2 className="font-display text-xl font-bold tracking-[0.06em] text-[#f6ecd7]">
                  Install WAYBOUND
                </h2>
              </div>
              <img
                src="/apple-touch-icon.png"
                alt="WAYBOUND icon"
                className="w-11 h-11 rounded-xl border border-[#e2c892]/40 shrink-0"
              />
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-[#e7e0cf] leading-relaxed mb-5">
                <p>To save WAYBOUND on your iPhone or iPad home screen:</p>
                <ol className="list-decimal list-inside space-y-2 text-[#dce6e2]">
                  <li>Open this page in <strong className="text-[#f7dc94]">Safari</strong>.</li>
                  <li>Tap the <strong className="text-[#f7dc94]">Share</strong> button at the bottom of Safari.</li>
                  <li>Scroll down and tap <strong className="text-[#f7dc94]">Add to Home Screen</strong>.</li>
                  <li>Tap <strong className="text-[#f7dc94]">Add</strong> — it launches like an app!</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-[#e7e0cf] leading-relaxed mb-5">
                <div>
                  <div className="font-semibold text-[#f7dc94] mb-1">On PC (Chrome / Edge)</div>
                  <p className="text-xs text-[#cfd8d5]">
                    Open the shared app link in its own tab, then click the <strong className="text-[#f6ecd7]">Install</strong> icon in the address bar (or menu → <em>Save and share → Install WAYBOUND</em>).
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#f7dc94] mb-1">On iPhone / iPad (Safari)</div>
                  <p className="text-xs text-[#cfd8d5]">
                    Tap <strong className="text-[#f6ecd7]">Share</strong> → <strong className="text-[#f6ecd7]">Add to Home Screen</strong> to install the icon and play fullscreen.
                  </p>
                </div>
                <p className="text-[11px] text-[#9eb3ad]">
                  Tip: Use the GitHub button in chat to export the full source code folder to your PC or download it as a ZIP from GitHub.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="hud-button-primary w-full py-2.5 rounded-md text-xs font-bold tracking-wider uppercase cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
