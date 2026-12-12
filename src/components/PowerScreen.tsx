/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Power, User } from 'lucide-react';
import { playSound } from '../utils/soundEffects';
import { resolvePublicAssetUrl } from '../utils/githubHosting';
import { Win11Logo, renderAppIcon } from './Win11Icons';
import { Win11Spinner } from './Win11Spinner';
import {
  OpenAppSummary,
  formatClosingAppsHeading,
  getForceActionLabel,
  getPowerCurtainStatusLabel,
  shouldShowClosingAppsScreen,
} from '../utils/win11PowerFlow';

export type PowerFlowState = 'active' | 'shutdown' | 'off' | 'restart' | 'sleep';

type InternalPhase =
  | 'active'
  | 'sleeping_fade'
  | 'sleeping'
  | 'waking'
  | 'closing_apps'
  | 'shutting_down'
  | 'fade_to_off'
  | 'off'
  | 'restarting'
  | 'restart_blackout'
  | 'booting'
  | 'welcome'
  | 'welcome_fade_out';

interface PowerScreenProps {
  state: PowerFlowState;
  wallpaper?: string;
  accentColor?: string;
  accountName?: string;
  openApps?: OpenAppSummary[];
  onCancelPower?: () => void;
  onTurnOn: () => void;
  onWakeUp: () => void;
  soundsEnabled?: boolean;
}

export const PowerScreen: React.FC<PowerScreenProps> = ({
  state,
  wallpaper = '/assets/bloom_light.jpg',
  accountName = 'User',
  openApps = [],
  onCancelPower,
  onTurnOn,
  onWakeUp,
  soundsEnabled = false,
}) => {
  const [phase, setPhase] = useState<InternalPhase>('active');
  const [closingSnapshot, setClosingSnapshot] = useState<OpenAppSummary[]>([]);
  const [sleepHintVisible, setSleepHintVisible] = useState<boolean>(false);
  const [powerHintVisible, setPowerHintVisible] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const sleepHintTimerRef = useRef<number | null>(null);
  const powerHintTimerRef = useRef<number | null>(null);
  const wakingTriggeredRef = useRef<boolean>(false);
  const openAppsRef = useRef<OpenAppSummary[]>(openApps);
  openAppsRef.current = openApps;

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (sleepHintTimerRef.current !== null) {
      window.clearTimeout(sleepHintTimerRef.current);
      sleepHintTimerRef.current = null;
    }
    if (powerHintTimerRef.current !== null) {
      window.clearTimeout(powerHintTimerRef.current);
      powerHintTimerRef.current = null;
    }
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const beginPureBlackShutdown = () => {
    clearAllTimers();
    setPhase('shutting_down');
    schedule(() => setPhase('fade_to_off'), 2200);
    schedule(() => setPhase('off'), 2750);
  };

  const beginPureBlackRestart = () => {
    clearAllTimers();
    setPhase('restarting');
    schedule(() => setPhase('restart_blackout'), 1900);
    schedule(() => setPhase('booting'), 2350);
    schedule(() => setPhase('welcome'), 4150);
    schedule(() => setPhase('welcome_fade_out'), 5050);
    schedule(() => {
      playSound('startup', soundsEnabled);
      onTurnOn();
    }, 5380);
  };

  const triggerWake = () => {
    if (wakingTriggeredRef.current) return;
    wakingTriggeredRef.current = true;
    clearAllTimers();
    setSleepHintVisible(false);
    setPhase('waking');
    schedule(() => {
      onWakeUp();
    }, 220);
  };

  const handlePowerOnClick = () => {
    clearAllTimers();
    setPowerHintVisible(false);
    setPhase('booting');
    schedule(() => setPhase('welcome'), 1800);
    schedule(() => setPhase('welcome_fade_out'), 2700);
    schedule(() => {
      playSound('startup', soundsEnabled);
      onTurnOn();
    }, 3030);
  };

  const handleCancelClosing = () => {
    clearAllTimers();
    setClosingSnapshot([]);
    setPhase('active');
    onCancelPower?.();
  };

  const handleForceProceed = () => {
    if (state === 'restart') {
      beginPureBlackRestart();
    } else {
      beginPureBlackShutdown();
    }
  };

  useEffect(() => {
    clearAllTimers();
    wakingTriggeredRef.current = false;
    setSleepHintVisible(false);
    setPowerHintVisible(false);

    if (state === 'active') {
      setClosingSnapshot([]);
      setPhase('active');
      return;
    }

    if (state === 'sleep') {
      setPhase('sleeping_fade');
      schedule(() => setPhase('sleeping'), 520);
      return clearAllTimers;
    }

    if (state === 'shutdown' || state === 'restart') {
      const currentOpen = openAppsRef.current;
      if (shouldShowClosingAppsScreen(currentOpen, state)) {
        setClosingSnapshot(currentOpen);
        setPhase('closing_apps');
        schedule(() => {
          if (state === 'restart') {
            beginPureBlackRestart();
          } else {
            beginPureBlackShutdown();
          }
        }, 2600);
        return clearAllTimers;
      }

      if (state === 'restart') {
        beginPureBlackRestart();
      } else {
        beginPureBlackShutdown();
      }
      return clearAllTimers;
    }

    if (state === 'off') {
      setPhase('off');
    }

    return clearAllTimers;
  }, [state]);

  // Allow Escape to cancel the "Closing apps and shutting down" interruption screen
  useEffect(() => {
    if (phase !== 'closing_apps') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleCancelClosing();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [phase]);

  // Wake smoothly on any key press when sleeping
  useEffect(() => {
    if (phase !== 'sleeping' && phase !== 'sleeping_fade') return;
    const handleKeyWake = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      triggerWake();
    };
    window.addEventListener('keydown', handleKeyWake, true);
    return () => window.removeEventListener('keydown', handleKeyWake, true);
  }, [phase]);

  // Allow pressing Space or Enter when powered off to boot Windows 11
  useEffect(() => {
    if (phase !== 'off') return;
    const handleKeyPowerOn = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        handlePowerOnClick();
      }
    };
    window.addEventListener('keydown', handleKeyPowerOn, true);
    return () => window.removeEventListener('keydown', handleKeyPowerOn, true);
  }, [phase]);

  const handleSleepPointerMove = () => {
    if (phase !== 'sleeping') return;
    setSleepHintVisible(true);
    if (sleepHintTimerRef.current !== null) {
      window.clearTimeout(sleepHintTimerRef.current);
    }
    sleepHintTimerRef.current = window.setTimeout(() => {
      setSleepHintVisible(false);
    }, 2400);
  };

  const handleOffPointerMove = () => {
    if (phase !== 'off') return;
    setPowerHintVisible(true);
    if (powerHintTimerRef.current !== null) {
      window.clearTimeout(powerHintTimerRef.current);
    }
    powerHintTimerRef.current = window.setTimeout(() => {
      setPowerHintVisible(false);
    }, 3200);
  };

  if (phase === 'active') return null;

  const resolvedWallpaper = resolvePublicAssetUrl(wallpaper);
  const displayName = accountName.trim() || 'User';

  // 1. Sleep Screen: authentic Windows 11 smooth backlight dim to pure black standby
  if (phase === 'sleeping_fade' || phase === 'sleeping' || phase === 'waking') {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="Windows 11 is sleeping. Click or press any key to wake up."
        data-power-phase={phase}
        onClick={triggerWake}
        onMouseMove={handleSleepPointerMove}
        className={`fixed inset-0 z-[110] bg-black flex flex-col items-center justify-end pb-12 select-none font-sans cursor-pointer ${
          phase === 'sleeping_fade'
            ? 'win11-sleep-dim-in'
            : phase === 'waking'
            ? 'win11-sleep-wake-out'
            : 'opacity-100'
        }`}
      >
        <p
          className={`text-[12.5px] font-normal tracking-[0.01em] text-white/45 transition-opacity duration-300 pointer-events-none ${
            phase === 'sleeping' && sleepHintVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          Click or press any key to wake
        </p>
      </div>
    );
  }

  // 2. Closing Apps Screen: Authentic Windows 11 dark translucent Acrylic session-end overlay
  if (phase === 'closing_apps') {
    const actionKind: 'shutdown' | 'restart' = state === 'restart' ? 'restart' : 'shutdown';
    const visibleApps = closingSnapshot.slice(0, 4);
    const hiddenCount = Math.max(0, closingSnapshot.length - visibleApps.length);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={formatClosingAppsHeading(closingSnapshot.length, actionKind)}
        data-power-phase="closing_apps"
        data-testid="win11-closing-apps-screen"
        className="fixed inset-0 z-[110] bg-black/78 backdrop-blur-2xl text-white flex flex-col items-center justify-center px-6 select-none font-sans win11-power-curtain-in"
      >
        <div className="w-full max-w-[540px] flex flex-col items-start">
          <div className="flex items-center gap-3.5 mb-6">
            <Win11Spinner size={24} strokeWidth={2.8} color="#ffffff" trackColor="rgba(255,255,255,0.16)" />
            <h2 className="text-[22px] font-light tracking-[0.005em] text-white">
              {formatClosingAppsHeading(closingSnapshot.length, actionKind)}
            </h2>
          </div>

          <ul className="w-full flex flex-col gap-3.5 mb-7 pl-1">
            {visibleApps.map((app) => (
              <li key={app.id} className="flex items-center gap-3.5">
                <div className="w-8 h-8 flex items-center justify-center shrink-0">
                  {renderAppIcon(app.appId, 28)}
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-medium text-white truncate">
                    {app.title}
                  </div>
                  <div className="text-[12.5px] text-white/65">
                    Closing app and saving state...
                  </div>
                </div>
              </li>
            ))}
            {hiddenCount > 0 && (
              <li className="pl-[46px] text-[12.5px] text-white/60">
                And {hiddenCount} more {hiddenCount === 1 ? 'app' : 'apps'}
              </li>
            )}
          </ul>

          <p className="text-[13.5px] text-white/75 leading-relaxed mb-7">
            To go back and save your work, click Cancel and finish what you need to.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              data-testid="win11-force-power-btn"
              onClick={handleForceProceed}
              className="h-9 px-5 rounded-[4px] bg-white/[0.14] hover:bg-white/[0.22] active:bg-white/[0.1] border border-white/30 text-[13.5px] font-normal text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {getForceActionLabel(actionKind)}
            </button>
            <button
              type="button"
              data-testid="win11-cancel-power-btn"
              onClick={handleCancelClosing}
              className="h-9 px-6 rounded-[4px] bg-white/[0.06] hover:bg-white/[0.14] active:bg-white/[0.04] border border-white/25 text-[13.5px] font-normal text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Shutting down / Restarting: Authentic Windows 11 22H2/24H2 pure pitch-black full-screen curtain + crisp white progressive ring + Segoe UI status
  if (
    phase === 'shutting_down' ||
    phase === 'fade_to_off' ||
    phase === 'restarting' ||
    phase === 'restart_blackout'
  ) {
    const isRestartFlow = phase === 'restarting' || phase === 'restart_blackout';
    const isDimmingOut = phase === 'fade_to_off' || phase === 'restart_blackout';
    const label = getPowerCurtainStatusLabel(isRestartFlow ? 'restart' : 'shutdown');

    return (
      <div
        role="status"
        aria-live="assertive"
        data-power-phase={phase}
        data-testid="win11-power-curtain"
        className="fixed inset-0 z-[110] bg-black text-white flex flex-col items-center justify-center select-none font-sans overflow-hidden win11-power-curtain-in"
      >
        <div
          className={`relative z-10 flex flex-col items-center gap-[20px] transition-all ease-[cubic-bezier(0.4,0,0.2,1)] ${
            isDimmingOut
              ? 'opacity-0 scale-[0.985] duration-400'
              : 'opacity-100 scale-100 duration-200 win11-fade-zoom'
          }`}
        >
          <Win11Spinner size={40} strokeWidth={3.1} color="#ffffff" trackColor="transparent" />
          <h2 className="text-[21px] font-normal tracking-[0.008em] text-white/95">
            {label}
          </h2>
        </div>
      </div>
    );
  }

  // 4. Booting Screen: Authentic Windows 11 22H2/24H2 pure black UEFI boot screen (4-pane logo + lower progressive ring)
  if (phase === 'booting') {
    return (
      <div
        data-power-phase="booting"
        data-testid="win11-boot-screen"
        className="fixed inset-0 z-[110] bg-black text-white flex flex-col items-center justify-center select-none font-sans"
      >
        <div className="flex flex-col items-center win11-boot-logo-in">
          <div className="-mt-10 mb-24">
            <Win11Logo size={92} />
          </div>
          <Win11Spinner size={36} strokeWidth={3} color="#ffffff" trackColor="transparent" />
        </div>
      </div>
    );
  }

  // 5. Welcome Screen: Authentic Windows 11 blurred Bloom wallpaper + circular avatar + accountName + progressive ring
  if (phase === 'welcome' || phase === 'welcome_fade_out') {
    const isFadingOut = phase === 'welcome_fade_out';
    return (
      <div
        data-power-phase={phase}
        className={`fixed inset-0 z-[110] flex flex-col items-center justify-center select-none font-sans text-white overflow-hidden ${
          isFadingOut ? 'win11-welcome-dissolve' : 'win11-power-curtain-in'
        }`}
      >
        <div
          aria-hidden="true"
          style={{ backgroundImage: `url(${resolvedWallpaper})` }}
          className="absolute inset-0 bg-cover bg-center scale-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-black/42 backdrop-blur-3xl"
        />
        <div className="relative z-10 flex flex-col items-center win11-fade-zoom">
          <div className="w-32 h-32 rounded-full bg-white/[0.14] border border-white/25 shadow-[0_18px_42px_rgba(0,0,0,0.45)] flex items-center justify-center mb-4 backdrop-blur-md">
            <User size={60} strokeWidth={1.5} className="text-white/95" />
          </div>
          <h2 className="text-[26px] font-medium tracking-[-0.01em] mb-5 text-white drop-shadow-sm">
            {displayName}
          </h2>
          <div className="flex items-center gap-3">
            <Win11Spinner size={22} strokeWidth={2.8} color="#ffffff" trackColor="rgba(255,255,255,0.18)" />
            <span className="text-[16px] font-light tracking-[0.01em] text-white/95">Welcome</span>
          </div>
        </div>
      </div>
    );
  }

  // 6. Powered Off: Authentic pitch-black display with a subtle bottom monitor hardware power button & standby LED
  if (phase === 'off') {
    return (
      <div
        data-power-phase="off"
        data-testid="win11-powered-off-screen"
        onMouseMove={handleOffPointerMove}
        className="fixed inset-0 z-[110] bg-black flex flex-col items-center justify-end pb-9 select-none font-sans"
      >
        <div className="flex flex-col items-center gap-3">
          <span
            className={`text-[12px] font-light tracking-[0.015em] text-white/45 transition-opacity duration-300 pointer-events-none ${
              powerHintVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            Press power button or Space to turn on
          </span>
          <button
            type="button"
            data-testid="win11-power-on-btn"
            onClick={handlePowerOnClick}
            aria-label="Power on PC"
            title="Power on Windows 11"
            className="group relative flex flex-col items-center gap-2 px-5 py-2.5 rounded-full bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-[#60cdff]/55 text-white/55 hover:text-white transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <Power size={18} strokeWidth={1.9} className="transition-colors duration-200 group-hover:text-[#60cdff]" />
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full bg-amber-400/75 group-hover:bg-[#60cdff] shadow-[0_0_8px_rgba(251,191,36,0.65)] group-hover:shadow-[0_0_10px_rgba(96,205,255,0.9)] transition-all duration-200"
            />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
