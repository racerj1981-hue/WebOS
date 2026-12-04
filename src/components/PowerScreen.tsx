/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Power, User } from 'lucide-react';
import { playSound } from '../utils/soundEffects';
import { resolvePublicAssetUrl } from '../utils/githubHosting';
import { Win11Logo } from './Win11Icons';
import { Win11Spinner } from './Win11Spinner';

export type PowerFlowState = 'active' | 'shutdown' | 'off' | 'restart' | 'sleep';

type InternalPhase =
  | 'active'
  | 'sleeping_fade'
  | 'sleeping'
  | 'waking'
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
  accountName?: string;
  onTurnOn: () => void;
  onWakeUp: () => void;
  soundsEnabled?: boolean;
}

export const PowerScreen: React.FC<PowerScreenProps> = ({
  state,
  wallpaper = '/assets/bloom_light.jpg',
  accountName = 'User',
  onTurnOn,
  onWakeUp,
  soundsEnabled = false,
}) => {
  const [phase, setPhase] = useState<InternalPhase>('active');
  const [sleepHintVisible, setSleepHintVisible] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const sleepHintTimerRef = useRef<number | null>(null);
  const wakingTriggeredRef = useRef<boolean>(false);

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (sleepHintTimerRef.current !== null) {
      window.clearTimeout(sleepHintTimerRef.current);
      sleepHintTimerRef.current = null;
    }
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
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

  useEffect(() => {
    clearAllTimers();
    wakingTriggeredRef.current = false;
    setSleepHintVisible(false);

    if (state === 'active') {
      setPhase('active');
      return;
    }

    if (state === 'sleep') {
      setPhase('sleeping_fade');
      schedule(() => setPhase('sleeping'), 520);
      return clearAllTimers;
    }

    if (state === 'shutdown') {
      setPhase('shutting_down');
      schedule(() => setPhase('fade_to_off'), 1950);
      schedule(() => setPhase('off'), 2600);
      return clearAllTimers;
    }

    if (state === 'restart') {
      setPhase('restarting');
      schedule(() => setPhase('restart_blackout'), 1650);
      schedule(() => setPhase('booting'), 2150);
      schedule(() => setPhase('welcome'), 3950);
      schedule(() => setPhase('welcome_fade_out'), 4850);
      schedule(() => {
        playSound('startup', soundsEnabled);
        onTurnOn();
      }, 5180);
      return clearAllTimers;
    }

    if (state === 'off') {
      setPhase('off');
    }

    return clearAllTimers;
  }, [state]);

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

  const handlePowerOnClick = () => {
    clearAllTimers();
    setPhase('booting');
    schedule(() => setPhase('welcome'), 1800);
    schedule(() => setPhase('welcome_fade_out'), 2700);
    schedule(() => {
      playSound('startup', soundsEnabled);
      onTurnOn();
    }, 3030);
  };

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

  if (phase === 'active') return null;

  const resolvedWallpaper = resolvePublicAssetUrl(wallpaper);
  const displayName = accountName.trim() || 'User';

  // 1. Sleep Screen: authentic Windows 11 smooth backlight dim to pure black standby (no pills or fake LEDs)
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

  // 2. Shutting down / Restarting: Authentic Windows 11 24H2 dark blurred acrylic curtain + progressive white ring
  if (
    phase === 'shutting_down' ||
    phase === 'fade_to_off' ||
    phase === 'restarting' ||
    phase === 'restart_blackout'
  ) {
    const isRestartFlow = phase === 'restarting' || phase === 'restart_blackout';
    const isDimmingOut = phase === 'fade_to_off' || phase === 'restart_blackout';
    const label = isRestartFlow ? 'Restarting' : 'Shutting down';

    return (
      <div
        data-power-phase={phase}
        className="fixed inset-0 z-[110] bg-black text-white flex flex-col items-center justify-center select-none font-sans overflow-hidden"
      >
        {/* Blurred desktop wallpaper ambient layer under deep dark Windows 11 acrylic scrim */}
        <div
          aria-hidden="true"
          style={{ backgroundImage: `url(${resolvedWallpaper})` }}
          className={`absolute inset-0 bg-cover bg-center scale-110 transition-opacity ease-[cubic-bezier(0.4,0,0.2,1)] ${
            isDimmingOut ? 'opacity-0 duration-500' : 'opacity-100 duration-300 win11-power-curtain-in'
          }`}
        />
        <div
          aria-hidden="true"
          className={`absolute inset-0 backdrop-blur-3xl transition-colors ease-[cubic-bezier(0.4,0,0.2,1)] ${
            isDimmingOut
              ? 'bg-black duration-500'
              : 'bg-[#080a0f]/82 duration-300'
          }`}
        />

        {/* Centered authentic Windows 11 progressive white ring + Segoe UI Variable Light status */}
        <div
          className={`relative z-10 flex flex-col items-center gap-5 transition-all ease-[cubic-bezier(0.4,0,0.2,1)] ${
            isDimmingOut
              ? 'opacity-0 scale-[0.97] duration-400'
              : 'opacity-100 scale-100 duration-300 win11-fade-zoom'
          }`}
        >
          <Win11Spinner size={42} strokeWidth={3} color="#ffffff" trackColor="transparent" />
          <h2 className="text-[21px] font-light tracking-[0.008em] text-white/95">
            {label}
          </h2>
        </div>
      </div>
    );
  }

  // 3. Booting Screen: Authentic Windows 11 22H2/24H2 pure black UEFI boot screen (4-pane logo + lower progressive ring)
  if (phase === 'booting') {
    return (
      <div
        data-power-phase="booting"
        className="fixed inset-0 z-[110] bg-black text-white flex flex-col items-center justify-center select-none font-sans"
      >
        <div className="flex flex-col items-center win11-boot-logo-in">
          <div className="-mt-8 mb-24">
            <Win11Logo size={88} />
          </div>
          <Win11Spinner size={36} strokeWidth={3} color="#ffffff" trackColor="transparent" />
        </div>
      </div>
    );
  }

  // 4. Welcome Screen: Authentic Windows 11 blurred Bloom wallpaper + circular avatar + accountName + progressive ring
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

  // 5. Powered Off: Authentic matte black monitor screen with clean power-on button
  if (phase === 'off') {
    return (
      <div
        data-power-phase="off"
        className="fixed inset-0 z-[110] bg-black text-neutral-400 flex flex-col items-center justify-center select-none font-sans p-6 text-center"
      >
        <div className="max-w-sm flex flex-col items-center gap-6 win11-fade-zoom">
          <button
            type="button"
            onClick={handlePowerOnClick}
            aria-label="Power on PC"
            className="w-20 h-20 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 hover:border-[#60cdff] flex items-center justify-center text-neutral-300 hover:text-white shadow-[0_0_30px_rgba(0,0,0,0.8)] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <Power size={30} />
          </button>
          <div>
            <h2 className="text-base font-medium text-neutral-200">PC is powered off</h2>
            <p className="text-xs text-neutral-500 mt-1">Press the power button to start Windows 11</p>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
