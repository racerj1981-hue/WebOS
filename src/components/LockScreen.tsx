/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Power, Accessibility, ArrowRight, Eye, EyeOff,
  Moon, RotateCcw, User, Camera, KeyRound, Grid3x3, Check, ShieldCheck,
} from 'lucide-react';
import { playSound } from '../utils/soundEffects';
import { formatWin11LockScreenClock } from '../utils/win11Shell';
import { resolvePublicAssetUrl } from '../utils/githubHosting';
import { Win11Spinner } from './Win11Spinner';
import { Win11WifiIcon, WeatherSunCloudIcon } from './Win11Icons';

interface LockScreenProps {
  isLocked: boolean;
  onUnlock: () => void;
  onPowerAction?: (action: 'sleep' | 'shutdown' | 'restart') => void;
  wallpaper: string;
  soundsEnabled?: boolean;
  fpsBoost?: boolean;
  accountName?: string;
  use24Hour?: boolean;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  isLocked,
  onUnlock,
  onPowerAction,
  wallpaper,
  soundsEnabled = false,
  fpsBoost = false,
  accountName = 'User',
  use24Hour = false,
}) => {
  const [showPinInput, setShowPinInput] = useState<boolean>(false);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [unlocking, setUnlocking] = useState<boolean>(false);
  const [pin, setPin] = useState<string>('');
  const [showPinText, setShowPinText] = useState<boolean>(false);
  const [authMethod, setAuthMethod] = useState<'pin' | 'password'>('pin');
  const [showForgotHint, setShowForgotHint] = useState<boolean>(false);
  const [showSpotlightInfo, setShowSpotlightInfo] = useState<boolean>(false);
  const [activeBottomFlyout, setActiveBottomFlyout] = useState<'none' | 'power' | 'accessibility' | 'wifi'>('none');
  const [a11yToggles, setA11yToggles] = useState<Record<string, boolean>>({
    narrator: false,
    magnifier: false,
    osk: false,
    contrast: false,
    sticky: false,
  });
  const [timeStr, setTimeStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');

  useEffect(() => {
    if (!isLocked) {
      setShowPinInput(false);
      setSigningIn(false);
      setUnlocking(false);
      setPin('');
      setShowPinText(false);
      setAuthMethod('pin');
      setShowForgotHint(false);
      setShowSpotlightInfo(false);
      setActiveBottomFlyout('none');
    }
  }, [isLocked]);

  useEffect(() => {
    if (!isLocked) return;
    const updateTime = () => {
      const formatted = formatWin11LockScreenClock(new Date(), use24Hour);
      setTimeStr((prev) => (prev === formatted.time ? prev : formatted.time));
      setDateStr((prev) => (prev === formatted.date ? prev : formatted.date));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, [isLocked, use24Hour]);

  useEffect(() => {
    if (!isLocked || signingIn || unlocking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!showPinInput) {
        if (e.key === 'Enter' || e.key === ' ' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) {
          e.preventDefault();
          setShowPinInput(true);
        }
      } else if (e.key === 'Escape') {
        if (activeBottomFlyout !== 'none') {
          setActiveBottomFlyout('none');
        } else {
          setShowPinInput(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, showPinInput, signingIn, unlocking, activeBottomFlyout]);

  const handleSignIn = () => {
    if (signingIn || unlocking) return;
    setActiveBottomFlyout('none');
    setSigningIn(true);
    playSound('startup', soundsEnabled);
    window.setTimeout(() => {
      setUnlocking(true);
      window.setTimeout(() => {
        setSigningIn(false);
        setUnlocking(false);
        setShowPinInput(false);
        setPin('');
        onUnlock();
      }, 330);
    }, 450);
  };

  const handlePowerOption = (action: 'sleep' | 'shutdown' | 'restart') => {
    setActiveBottomFlyout('none');
    onPowerAction?.(action);
  };

  if (!isLocked) return null;

  return (
    <div
      data-lock-screen="true"
      data-lock-stage={showPinInput ? 'signin' : 'curtain'}
      onClick={() => {
        if (activeBottomFlyout !== 'none') {
          setActiveBottomFlyout('none');
          return;
        }
        if (showSpotlightInfo) {
          setShowSpotlightInfo(false);
          return;
        }
        if (!showPinInput && !signingIn && !unlocking) setShowPinInput(true);
      }}
      className={`fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-cover bg-center select-none font-sans transition-all duration-500 ${
        unlocking ? 'win11-lock-curtain-up pointer-events-none' : ''
      }`}
      style={{ backgroundImage: `url(${resolvePublicAssetUrl(wallpaper)})` }}
    >
      {/* Windows 11 Scrim / Acrylic overlay */}
      <div
        className={`absolute inset-0 transition-all duration-500 ${
          showPinInput
            ? fpsBoost
              ? 'bg-[#0f1422]/92'
              : 'backdrop-blur-3xl bg-black/44'
            : 'bg-gradient-to-b from-black/32 via-black/6 to-black/44'
        }`}
      />

      {/* Subtle Atmospheric Windows 11 Bloom Ambient Light Motes */}
      {!fpsBoost && !showPinInput && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden z-[5]">
          {[
            { left: '14%', top: '26%', size: 6, dur: '9.5s', delay: '0s', dx: '18px', dy: '-24px', o: '0.26' },
            { left: '28%', top: '62%', size: 9, dur: '12s', delay: '-2.2s', dx: '-16px', dy: '-28px', o: '0.22' },
            { left: '44%', top: '18%', size: 5, dur: '8.5s', delay: '-4.1s', dx: '14px', dy: '20px', o: '0.24' },
            { left: '66%', top: '34%', size: 8, dur: '11.2s', delay: '-1.4s', dx: '-20px', dy: '-18px', o: '0.25' },
            { left: '81%', top: '58%', size: 6, dur: '10.4s', delay: '-3.5s', dx: '15px', dy: '-26px', o: '0.24' },
            { left: '54%', top: '74%', size: 7, dur: '13s', delay: '-5.8s', dx: '-12px', dy: '-20px', o: '0.2' },
          ].map((m, idx) => (
            <span
              key={idx}
              className="win11-bloom-mote"
              style={{
                left: m.left,
                top: m.top,
                width: `${m.size}px`,
                height: `${m.size}px`,
                ['--mote-dur' as string]: m.dur,
                ['--mote-delay' as string]: m.delay,
                ['--mote-dx' as string]: m.dx,
                ['--mote-dy' as string]: m.dy,
                ['--mote-o' as string]: m.o,
              }}
            />
          ))}
        </div>
      )}

      {/* Windows Spotlight Badge on Curtain */}
      {!showPinInput && (
        <div
          className="absolute top-6 right-7 z-20 flex flex-col items-end gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setShowSpotlightInfo((v) => !v)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-[8px] bg-black/32 hover:bg-black/48 border border-white/18 backdrop-blur-xl text-white/95 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] transition cursor-pointer"
          >
            <Camera size={13} className="text-white/85" />
            <span>Like the image you see?</span>
          </button>
          {showSpotlightInfo && (
            <div className="w-64 p-3.5 rounded-[10px] bg-[#1f1f1f]/88 border border-white/15 backdrop-blur-2xl text-left text-white shadow-2xl win11-menu-pop">
              <div className="text-xs font-semibold">Windows Spotlight</div>
              <p className="text-[11px] text-white/75 mt-1 leading-relaxed">
                Windows 11 Bloom signature abstract glass sculptures — fluent light study.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Top / Center Time Curtain OR Sign-in Screen */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between p-6 text-white text-center">
        {!showPinInput ? (
          <>
            <div className="flex flex-col items-center mt-14 sm:mt-20 win11-fade-zoom">
              <h1
                data-testid="lock-screen-clock"
                className="text-7xl sm:text-[104px] leading-none font-semibold tracking-[-0.035em] drop-shadow-[0_4px_24px_rgba(0,0,0,0.38)] tabular-nums"
              >
                {timeStr}
              </h1>
              <p className="text-lg sm:text-[21px] font-medium mt-3 tracking-[-0.01em] drop-shadow-[0_2px_12px_rgba(0,0,0,0.42)] opacity-95">
                {dateStr}
              </p>
            </div>

            {/* Authentic Windows 11 24H2 Lock Screen Bottom Glance Cards (Weather & Markets) */}
            <div className="mb-3 flex flex-wrap items-center justify-center gap-3 win11-fade-zoom">
              <div className="w-[216px] px-3.5 py-2.5 rounded-[10px] bg-[#1a1a1a]/48 hover:bg-[#1a1a1a]/60 border border-white/14 backdrop-blur-2xl shadow-[0_10px_28px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] text-left transition">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-white/75 font-medium">San Francisco</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-xl font-semibold tabular-nums leading-none">72°</span>
                      <span className="text-[11px] text-white/80">Mostly sunny</span>
                    </div>
                  </div>
                  <WeatherSunCloudIcon size={30} className="shrink-0" />
                </div>
              </div>

              <div className="hidden sm:flex w-[216px] px-3.5 py-2.5 rounded-[10px] bg-[#1a1a1a]/48 hover:bg-[#1a1a1a]/60 border border-white/14 backdrop-blur-2xl shadow-[0_10px_28px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] flex-col justify-between text-left transition">
                <div className="flex items-center justify-between text-[11px] text-white/75 font-medium">
                  <span>Markets</span>
                  <span className="text-emerald-300 font-semibold tabular-nums">+1.84%</span>
                </div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-[13px] font-semibold">MSFT</span>
                  <span className="text-[12px] text-white/85 tabular-nums">$428.10</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (activeBottomFlyout !== 'none') setActiveBottomFlyout('none');
            }}
            className="my-auto flex flex-col items-center win11-flyout-bottom"
          >
            {/* Windows 11 User Avatar */}
            <div className="w-36 h-36 rounded-full bg-gradient-to-b from-white/24 to-white/10 border border-white/28 shadow-[0_24px_48px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center justify-center mb-4 backdrop-blur-xl">
              <User size={68} strokeWidth={1.45} className="text-white/95" />
            </div>
            <h2 className="text-[26px] font-semibold tracking-[-0.015em] mb-5 drop-shadow">
              {accountName || 'User'}
            </h2>

            {signingIn ? (
              <div className="flex items-center gap-3 py-2">
                <Win11Spinner size={24} strokeWidth={3} color="#ffffff" trackColor="rgba(255,255,255,0.2)" />
                <span className="text-base font-light text-white/95">Welcome</span>
              </div>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSignIn();
                  }}
                  className="flex items-center"
                >
                  <div className="relative flex items-center bg-[#1c1c1c]/78 backdrop-blur-xl rounded-[5px] border border-white/20 border-b-2 border-b-[#60cdff] focus-within:bg-[#1c1c1c]/92 pl-3 pr-1 h-[38px] w-[276px] shadow-[0_12px_32px_rgba(0,0,0,0.36)] transition-colors">
                    <input
                      type={showPinText ? 'text' : 'password'}
                      placeholder={authMethod === 'pin' ? 'PIN' : 'Password'}
                      aria-label={authMethod === 'pin' ? 'PIN' : 'Password'}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      autoFocus
                      className="bg-transparent text-white placeholder-white/60 outline-none w-full text-[13px] tracking-wide"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPinText((v) => !v)}
                      aria-label={showPinText ? 'Hide input' : 'Show input'}
                      title={showPinText ? 'Hide input' : 'Show input'}
                      className="w-7 h-7 rounded-[4px] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
                    >
                      {showPinText ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="submit"
                      className="w-7 h-7 rounded-[4px] flex items-center justify-center text-white/90 hover:text-white hover:bg-white/14 active:scale-95 transition cursor-pointer shrink-0"
                      title="Submit"
                      aria-label="Submit credentials"
                    >
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </form>

                {/* Sign-in options switcher (PIN / Password) */}
                <div className="mt-3.5 flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowForgotHint((v) => !v)}
                    className="text-[12px] text-white/85 hover:text-white hover:underline cursor-pointer"
                  >
                    {authMethod === 'pin' ? 'I forgot my PIN' : 'Reset password'}
                  </button>

                  {showForgotHint && (
                    <div className="px-3 py-1.5 rounded-[6px] bg-black/58 border border-white/15 text-[11px] text-white/90 flex items-center gap-1.5 backdrop-blur-md">
                      <ShieldCheck size={13} className="text-[#60cdff] shrink-0" />
                      <span>Demo session unlocked — leave blank and click Sign in.</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-0.5">
                    <button
                      type="button"
                      onClick={() => setAuthMethod('pin')}
                      className={`w-9 h-9 rounded-[5px] border flex items-center justify-center transition cursor-pointer ${
                        authMethod === 'pin'
                          ? 'bg-white/22 border-white/38 text-white shadow'
                          : 'bg-white/6 border-white/12 text-white/65 hover:bg-white/15 hover:text-white'
                      }`}
                      title="Windows Hello PIN"
                      aria-label="Sign in with PIN"
                    >
                      <Grid3x3 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMethod('password')}
                      className={`w-9 h-9 rounded-[5px] border flex items-center justify-center transition cursor-pointer ${
                        authMethod === 'password'
                          ? 'bg-white/22 border-white/38 text-white shadow'
                          : 'bg-white/6 border-white/12 text-white/65 hover:bg-white/15 hover:text-white'
                      }`}
                      title="Local Account Password"
                      aria-label="Sign in with Password"
                    >
                      <KeyRound size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="mt-1 px-7 py-1.5 rounded-[4px] bg-white/18 hover:bg-white/26 border border-white/22 text-xs font-medium text-white backdrop-blur-md transition active:scale-[0.98] cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Status & Controls */}
      <div className="relative z-20 flex items-center justify-between px-7 py-6 text-white text-xs">
        {showPinInput ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowPinInput(false);
            }}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] bg-white/15 hover:bg-white/20 border border-white/15 transition cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
              <User size={13} />
            </span>
            <span className="font-medium">User</span>
          </button>
        ) : (
          <div className="opacity-80 text-[11px] drop-shadow">Windows 11</div>
        )}

        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveBottomFlyout((prev) => (prev === 'wifi' ? 'none' : 'wifi'));
            }}
            className={`p-1.5 rounded-[4px] transition cursor-pointer ${
              activeBottomFlyout === 'wifi' ? 'bg-white/20 opacity-100' : 'hover:bg-white/15 opacity-90'
            }`}
            title="Network"
            aria-label="Network status"
          >
            <Win11WifiIcon size={18} />
          </button>

          {!showPinInput ? null : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveBottomFlyout((prev) => (prev === 'accessibility' ? 'none' : 'accessibility'));
                }}
                className={`p-1.5 rounded-[4px] transition cursor-pointer ${
                  activeBottomFlyout === 'accessibility' ? 'bg-white/20 opacity-100' : 'hover:bg-white/15 opacity-90'
                }`}
                title="Accessibility"
                aria-label="Accessibility options"
              >
                <Accessibility size={18} />
              </button>

              <button
                type="button"
                data-testid="lockscreen-power-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveBottomFlyout((prev) => (prev === 'power' ? 'none' : 'power'));
                }}
                className={`p-1.5 rounded-[4px] transition cursor-pointer ${
                  activeBottomFlyout === 'power' ? 'bg-white/20 opacity-100' : 'hover:bg-white/15 opacity-90'
                }`}
                title="Power"
                aria-label="Power"
                aria-expanded={activeBottomFlyout === 'power'}
              >
                <Power size={18} />
              </button>

              {activeBottomFlyout === 'wifi' && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-11 right-16 w-60 p-3 rounded-[8px] border border-white/15 bg-[#242424]/95 backdrop-blur-xl shadow-2xl text-white text-left win11-menu-pop"
                >
                  <div className="flex items-center gap-2.5">
                    <Win11WifiIcon size={16} connected className="text-[#60cdff]" />
                    <div>
                      <div className="text-xs font-medium">Home_5G_Fiber</div>
                      <div className="text-[10px] text-white/65">Connected, secured • Internet access</div>
                    </div>
                  </div>
                </div>
              )}

              {activeBottomFlyout === 'accessibility' && (
                <div
                  data-testid="lockscreen-accessibility-menu"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-11 right-8 w-60 p-2 rounded-[8px] border border-white/15 bg-[#242424]/95 backdrop-blur-xl shadow-2xl text-white flex flex-col gap-1 win11-menu-pop"
                >
                  <div className="px-2 py-1 text-[11px] font-semibold text-white/70 border-b border-white/10">
                    Accessibility
                  </div>
                  {[
                    { key: 'narrator', label: 'Narrator' },
                    { key: 'magnifier', label: 'Magnifier' },
                    { key: 'osk', label: 'On-Screen Keyboard' },
                    { key: 'contrast', label: 'High Contrast' },
                    { key: 'sticky', label: 'Sticky Keys' },
                  ].map((item) => {
                    const enabled = Boolean(a11yToggles[item.key]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setA11yToggles((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                        }
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-[4px] hover:bg-white/10 text-xs text-left cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <span
                          className={`w-7 h-4 rounded-full border flex items-center px-[2px] transition-colors ${
                            enabled ? 'bg-[#60cdff] border-[#60cdff]' : 'border-white/40'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full transition-transform ${
                              enabled ? 'translate-x-3 bg-[#141414]' : 'translate-x-0 bg-white/80'
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeBottomFlyout === 'power' && (
                <div
                  data-testid="lockscreen-power-menu"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-11 right-0 w-44 p-1.5 rounded-[8px] border border-white/15 bg-[#242424]/95 backdrop-blur-xl shadow-2xl flex flex-col gap-0.5 text-white win11-menu-pop"
                >
                  <button
                    type="button"
                    onClick={() => handlePowerOption('sleep')}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] hover:bg-white/10 text-xs text-left cursor-pointer"
                  >
                    <Moon size={14} className="text-indigo-300" />
                    <span>Sleep</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePowerOption('shutdown')}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] hover:bg-white/10 text-xs text-left cursor-pointer"
                  >
                    <Power size={14} className="text-red-400" />
                    <span>Shut down</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePowerOption('restart')}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] hover:bg-white/10 text-xs text-left cursor-pointer"
                  >
                    <RotateCcw size={14} className="text-amber-300" />
                    <span>Restart</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
