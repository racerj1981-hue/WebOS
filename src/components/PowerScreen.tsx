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
  | 'shutting_down'
  | 'fade_to_off'
  | 'off'
  | 'restarting'
  | 'booting'
  | 'welcome';

interface PowerScreenProps {
  state: PowerFlowState;
  wallpaper?: string;
  onTurnOn: () => void;
  onWakeUp: () => void;
  soundsEnabled?: boolean;
}

export const PowerScreen: React.FC<PowerScreenProps> = ({
  state,
  wallpaper = '/assets/bloom_light.jpg',
  onTurnOn,
  onWakeUp,
  soundsEnabled = false,
}) => {
  const [phase, setPhase] = useState<InternalPhase>('active');
  const [sleepHovered, setSleepHovered] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  useEffect(() => {
    clearAllTimers();

    if (state === 'active') {
      setPhase('active');
      return;
    }

    if (state === 'sleep') {
      setPhase('sleeping_fade');
      schedule(() => setPhase('sleeping'), 240);
      return clearAllTimers;
    }

    if (state === 'shutdown') {
      setPhase('shutting_down');
      schedule(() => setPhase('fade_to_off'), 2100);
      schedule(() => setPhase('off'), 2550);
      return clearAllTimers;
    }

    if (state === 'restart') {
      setPhase('restarting');
      schedule(() => setPhase('booting'), 1850);
      schedule(() => setPhase('welcome'), 3750);
      schedule(() => {
        playSound('startup', soundsEnabled);
        onTurnOn();
      }, 4650);
      return clearAllTimers;
    }

    if (state === 'off') {
      setPhase('off');
    }

    return clearAllTimers;
  }, [state]);

  // Wake on any key press when sleeping
  useEffect(() => {
    if (phase !== 'sleeping' && phase !== 'sleeping_fade') return;
    const handleKeyWake = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onWakeUp();
    };
    window.addEventListener('keydown', handleKeyWake, true);
    return () => window.removeEventListener('keydown', handleKeyWake, true);
  }, [phase, onWakeUp]);

  const handlePowerOnClick = () => {
    clearAllTimers();
    setPhase('booting');
    schedule(() => setPhase('welcome'), 1900);
    schedule(() => {
      playSound('startup', soundsEnabled);
      onTurnOn();
    }, 2800);
  };

  if (phase === 'active') return null;

  // 1. Sleep Screen: authentic Windows monitor standby + subtle standby LED + click/key wake
  if (phase === 'sleeping_fade' || phase === 'sleeping') {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="Windows is sleeping. Click or press any key to wake up."
        data-power-phase={phase}
        onClick={onWakeUp}
        onMouseMove={() => setSleepHovered(true)}
        onMouseLeave={() => setSleepHovered(false)}
        className={`fixed inset-0 z-[110] text-neutral-400 flex flex-col items-center justify-end pb-10 select-none font-sans cursor-pointer transition-colors duration-300 ${
          phase === 'sleeping_fade' ? 'bg-black/92' : 'bg-[#030304]'
        }`}
      >
        <div
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.06] text-xs font-normal text-neutral-400 transition-opacity duration-300 ${
            sleepHovered ? 'opacity-100' : 'opacity-40'
          }`}
        >
          <span>Move mouse or press any key to wake up</span>
        </div>

        {/* Subtle standby power LED & status */}
        <div className="fixed bottom-5 right-6 flex items-center gap-2 text-[11px] text-neutral-600 font-normal">
          <span className="w-2 h-2 rounded-full bg-amber-400/75 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.5)]" />
          <span>Sleep mode</span>
        </div>
      </div>
    );
  }

  // 2. Shutting down / Restarting: Authentic Windows Fluent blue-depth power screen with centered spinner
  if (phase === 'shutting_down' || phase === 'fade_to_off' || phase === 'restarting') {
    const label = phase === 'restarting' ? 'Restarting' : 'Shutting down';
    return (
      <div
        data-power-phase={phase}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #0d6ec9 0%, #0058ad 55%, #004388 100%)',
        }}
        className={`fixed inset-0 z-[110] text-white flex flex-col items-center justify-center select-none font-sans transition-opacity duration-500 ${
          phase === 'fade_to_off' ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="flex flex-col items-center gap-5 win11-fade-zoom">
          <Win11Spinner size={44} strokeWidth={3.5} color="#ffffff" trackColor="rgba(255,255,255,0.12)" />
          <h2 className="text-[22px] font-light tracking-[0.01em] text-white">{label}</h2>
        </div>
      </div>
    );
  }

  // 3. Booting Screen: authentic Windows 11 pure black screen + Fluent blue Win11 logo + spinning ring below
  if (phase === 'booting') {
    return (
      <div
        data-power-phase="booting"
        className="fixed inset-0 z-[110] bg-black text-white flex flex-col items-center justify-center select-none font-sans"
      >
        <div className="flex flex-col items-center gap-16 win11-fade-zoom">
          <Win11Logo size={96} />
          <Win11Spinner size={38} strokeWidth={3.5} color="#ffffff" trackColor="transparent" />
        </div>
      </div>
    );
  }

  // 4. Welcome Screen: authentic blurred bloom wallpaper + circular User avatar + Fluent spinner
  if (phase === 'welcome') {
    return (
      <div
        data-power-phase="welcome"
        className="fixed inset-0 z-[110] flex flex-col items-center justify-center select-none font-sans bg-cover bg-center text-white"
        style={{ backgroundImage: `url(${resolvePublicAssetUrl(wallpaper)})` }}
      >
        <div className="absolute inset-0 bg-black/45 backdrop-blur-2xl" />
        <div className="relative z-10 flex flex-col items-center win11-fade-zoom">
          <div className="w-32 h-32 rounded-full bg-white/15 border border-white/25 shadow-2xl flex items-center justify-center mb-4 backdrop-blur-md">
            <User size={62} strokeWidth={1.5} className="text-white/95" />
          </div>
          <h2 className="text-2xl font-medium tracking-tight mb-6 drop-shadow">User</h2>
          <div className="flex items-center gap-3">
            <Win11Spinner size={24} strokeWidth={3} color="#ffffff" trackColor="rgba(255,255,255,0.2)" />
            <span className="text-base font-light text-white/95">Welcome</span>
          </div>
        </div>
      </div>
    );
  }

  // 5. Powered Off: authentic matte black monitor screen with illuminated power button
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
            className="w-20 h-20 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 hover:border-[#60cdff] flex items-center justify-center text-neutral-300 hover:text-white shadow-[0_0_30px_rgba(0,0,0,0.8)] transition active:scale-95 cursor-pointer"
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
