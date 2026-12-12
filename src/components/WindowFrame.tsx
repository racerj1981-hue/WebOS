/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { AppWindow, SnapMode } from '../types';
import { renderAppIcon } from './Win11Icons';
import { TASKBAR_HEIGHT, detectEdgeSnapZone } from '../utils/desktopLayout';
import { detectAeroShakeGesture, ShakeSample, computeTopSnapBarPhase, TopSnapBarPhase } from '../utils/win11Shell';
import {
  WindowMinimizePhase,
  MinimizeTrajectory,
  computeWindowMinimizeTrajectory,
  resolveNextMinimizePhase,
  computeWindowOpenCloseMotion,
} from '../utils/windowMotion';
import { formatSnapZoneLabel } from '../utils/fluentHover';
import { dispatchWin11Effect, resolveDwmWindowChrome } from '../utils/win11Effects';
import { getSnapBounds } from '../utils/desktopLayout';

export interface WindowChromeContextValue {
  startWindowDrag: (e: React.PointerEvent<HTMLDivElement>) => void;
  toggleMaximize: () => void;
  setForceDarkCaption?: (dark: boolean) => void;
}

const WindowChromeContext = createContext<WindowChromeContextValue | null>(null);
export const useWindowChrome = () => useContext(WindowChromeContext);

interface WindowFrameProps {
  window: AppWindow;
  isActive: boolean;
  framelessHeader?: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onUpdatePosition: (x: number, y: number) => void;
  onUpdateSize: (width: number, height: number) => void;
  onUpdateBounds?: (bounds: { x: number; y: number; width?: number; height?: number; isMaximized?: boolean; snapZone?: SnapMode | null; restoreBounds?: undefined }) => void;
  onSnap: (snapMode: SnapMode) => void;
  onAeroShake?: () => void;
  onDragSnapState?: (state: { active: boolean; snapZone: SnapMode | null; topBarPhase: TopSnapBarPhase; clientX: number; clientY: number } | null) => void;
  topBarSnapZone?: SnapMode | null;
  isAeroPeeking?: boolean;
  isClosing?: boolean;
  onCloseAnimationComplete?: () => void;
  animationsEnabled?: boolean;
  accentColor?: string;
  children: React.ReactNode;
  isDark?: boolean;
}

export const WindowFrame: React.FC<WindowFrameProps> = React.memo(({
  window: win,
  isActive,
  framelessHeader = false,
  onFocus,
  onClose,
  onMinimize,
  onMaximize,
  onUpdatePosition,
  onUpdateSize,
  onUpdateBounds,
  onSnap,
  onAeroShake,
  onDragSnapState,
  topBarSnapZone = null,
  isAeroPeeking = false,
  isClosing = false,
  onCloseAnimationComplete,
  animationsEnabled = true,
  accentColor = '#0067c0',
  children,
  isDark = false,
}) => {
  const [showSnapMenu, setShowSnapMenu] = useState<boolean>(false);
  const [hoveredSnapZone, setHoveredSnapZone] = useState<string | null>(null);
  const [openPhase, setOpenPhase] = useState<'priming' | 'opening' | 'idle'>(() =>
    !win.isMinimized && animationsEnabled ? 'priming' : 'idle'
  );
  const [minPhase, setMinPhase] = useState<WindowMinimizePhase>(() =>
    win.isMinimized ? 'minimized' : 'idle'
  );
  const prevMinimizedRef = useRef<boolean>(win.isMinimized);
  const lastMinTrajectoryRef = useRef<MinimizeTrajectory>({ dx: 0, dy: 180, scale: 0.42 });
  const snapTimerRef = useRef<NodeJS.Timeout | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const closeCompletedRef = useRef<boolean>(false);
  const topBarSnapRef = useRef<SnapMode | null>(topBarSnapZone);
  topBarSnapRef.current = topBarSnapZone;
  const onCloseCompleteRef = useRef(onCloseAnimationComplete);
  onCloseCompleteRef.current = onCloseAnimationComplete;

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [forceNoTransition, setForceNoTransition] = useState<boolean>(false);
  const [forceDarkCaption, setForceDarkCaption] = useState<boolean>(false);
  const skipNextTransitionRef = useRef<boolean>(false);

  const animationsEnabledRef = useRef<boolean>(animationsEnabled);
  animationsEnabledRef.current = animationsEnabled;

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.draggingActive;
      if (snapTimerRef.current) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
    };
  }, []);

  const shouldAnimateWindow = () => {
    if (typeof window === 'undefined') return false;
    return animationsEnabledRef.current;
  };

  const computeTaskbarTargetTrajectory = (): MinimizeTrajectory => {
    const winRect = win.isMaximized
      ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight - TASKBAR_HEIGHT }
      : { left: win.x, top: win.y, width: win.width, height: win.height };
    const pinLookupId =
      win.appId === 'webapp' && typeof win.params?.customAppId === 'string'
        ? win.params.customAppId
        : win.appId;
    const taskbarBtn =
      document.querySelector<HTMLElement>(`[data-taskbar-app="${pinLookupId}"]`) ||
      document.querySelector<HTMLElement>(`[data-taskbar-app="${win.appId}"]`);
    const btnRect = taskbarBtn ? taskbarBtn.getBoundingClientRect() : null;
    return computeWindowMinimizeTrajectory(
      winRect,
      btnRect
        ? { left: btnRect.left, top: btnRect.top, width: btnRect.width, height: btnRect.height }
        : null,
      window.innerHeight
    );
  };

  // Clear GPU drag transform strictly after React commits updated top/left coordinates
  useLayoutEffect(() => {
    if (!isDragging && !isClosing && minPhase === 'idle' && frameRef.current) {
      frameRef.current.style.transform = '';
    }
    if (skipNextTransitionRef.current) {
      const rafId = window.requestAnimationFrame(() => {
        skipNextTransitionRef.current = false;
        setForceNoTransition(false);
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [win.x, win.y, win.width, win.height, win.isMaximized, isDragging, isClosing, minPhase]);

  // Pre-rasterize newly mounted window layer for 1 paint frame at opacity 0.001, then launch 60fps open animation
  useEffect(() => {
    if (openPhase === 'idle') return;
    if (!animationsEnabled || isClosing || win.isMinimized || isDragging) {
      setOpenPhase('idle');
      return;
    }
    if (openPhase === 'priming') {
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setOpenPhase((curr) => (curr === 'priming' ? 'opening' : curr));
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    const motionSpec = computeWindowOpenCloseMotion(win.isMaximized);
    const timer = window.setTimeout(() => {
      setOpenPhase('idle');
    }, motionSpec.openFallbackMs);
    return () => window.clearTimeout(timer);
  }, [openPhase, animationsEnabled, isClosing, win.isMinimized, win.isMaximized, isDragging]);

  // Clear inline transform/opacity when entering CSS close animation
  useLayoutEffect(() => {
    if (!isClosing) return;
    setOpenPhase('idle');
    setMinPhase('idle');
    if (frameRef.current) {
      frameRef.current.style.transform = '';
      frameRef.current.style.opacity = '';
    }
  }, [isClosing]);

  // Authentic Windows 11 smooth Minimize-to-Taskbar & Restore-from-Taskbar GPU CSS state machine
  useLayoutEffect(() => {
    const wasMinimized = prevMinimizedRef.current;
    prevMinimizedRef.current = win.isMinimized;
    const el = frameRef.current;

    const nextPhase = resolveNextMinimizePhase(wasMinimized, win.isMinimized, shouldAnimateWindow());
    if (!nextPhase) return;

    setOpenPhase('idle');
    if (el) {
      el.style.transform = '';
      el.style.opacity = '';
    }

    if (nextPhase === 'minimized' || nextPhase === 'idle') {
      setMinPhase(nextPhase);
      return;
    }

    const trajectory = computeTaskbarTargetTrajectory();
    lastMinTrajectoryRef.current = trajectory;
    if (el) {
      el.style.setProperty('--min-dx', `${trajectory.dx}px`);
      el.style.setProperty('--min-dy', `${trajectory.dy}px`);
      el.style.setProperty('--min-scale', `${trajectory.scale}`);
    }
    setMinPhase(nextPhase);

    if (nextPhase === 'minimizing') {
      const fallback = window.setTimeout(() => {
        setMinPhase((curr) => (curr === 'minimizing' ? 'minimized' : curr));
      }, 240);
      return () => window.clearTimeout(fallback);
    }
  }, [win.isMinimized, win.appId]);

  // Launch 60fps restore animation 1 paint frame after priming so GPU texture is pre-uploaded
  useEffect(() => {
    if (minPhase === 'restore-priming') {
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setMinPhase((curr) => (curr === 'restore-priming' ? 'restoring' : curr));
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (minPhase === 'restoring') {
      const fallback = window.setTimeout(() => {
        setMinPhase((curr) => (curr === 'restoring' ? 'idle' : curr));
      }, 270);
      return () => window.clearTimeout(fallback);
    }
  }, [minPhase]);

  // Dismiss Snap Layouts flyout on Escape or clicking outside
  useEffect(() => {
    if (!showSnapMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSnapMenu(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-snap-layouts-menu="true"]')) {
        setShowSnapMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [showSnapMenu]);

  // Smooth Windows 11 60fps titlebar drag with proportional un-maximize / un-snap & Aero Snap
  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    document.documentElement.dataset.draggingActive = 'true';

    const startX = e.clientX;
    const startY = e.clientY;
    const wasMaxOrSnapped = win.isMaximized || Boolean(win.snapZone);
    const restoredW = win.restoreBounds?.width ?? win.width;
    const restoredH = win.restoreBounds?.height ?? win.height;
    let baseX = win.x;
    let baseY = win.y;
    let baseW = win.width;
    let hasDetached = false;
    let anchorPointerX = startX;
    let anchorPointerY = startY;
    let currentDx = 0;
    let currentDy = 0;
    let lastEdgeZone: SnapMode | null = null;
    let lastTopBarPhase: 'none' | 'peek' | 'expanded' = 'none';
    let sentSnapActive = false;
    let hasMoved = false;
    const shakeSamples: ShakeSample[] = [];
    let lastShakeTriggeredAt = 0;

    const onPointerMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!hasMoved && dist <= 5) return;
      if (!hasMoved) {
        hasMoved = true;
        setShowSnapMenu(false);
        setIsDragging(true);
      }
      ev.preventDefault();

      if (wasMaxOrSnapped && !hasDetached) {
        hasDetached = true;
        const currentRectW = win.isMaximized ? window.innerWidth : win.width;
        const ratioX = Math.max(0.15, Math.min(0.85, (startX - (win.isMaximized ? 0 : win.x)) / Math.max(1, currentRectW)));
        baseW = restoredW;
        baseX = Math.max(0, Math.min(window.innerWidth - restoredW, ev.clientX - restoredW * ratioX));
        baseY = Math.max(0, Math.min(window.innerHeight - TASKBAR_HEIGHT - 40, ev.clientY - 16));
        anchorPointerX = ev.clientX;
        anchorPointerY = ev.clientY;
        currentDx = 0;
        currentDy = 0;

        if (frameRef.current) {
          frameRef.current.style.left = `${baseX}px`;
          frameRef.current.style.top = `${baseY}px`;
          frameRef.current.style.width = `${restoredW}px`;
          frameRef.current.style.height = `${restoredH}px`;
          frameRef.current.style.transform = 'translate3d(0px, 0px, 0)';
        }

        if (onUpdateBounds) {
          onUpdateBounds({
            x: baseX,
            y: baseY,
            width: restoredW,
            height: restoredH,
            isMaximized: false,
            snapZone: null,
            restoreBounds: undefined,
          });
        } else if (win.isMaximized) {
          onMaximize();
          onUpdatePosition(baseX, baseY);
        }
        return;
      }

      const rawDx = ev.clientX - anchorPointerX;
      const rawDy = ev.clientY - anchorPointerY;

      // Clamp titlebar safely inside screen bounds
      const minX = -baseW + 120 - baseX;
      const maxX = Math.max(0, window.innerWidth - 120) - baseX;
      const minY = -baseY;
      const maxY = Math.max(0, window.innerHeight - TASKBAR_HEIGHT - 36) - baseY;

      currentDx = Math.max(minX, Math.min(maxX, rawDx));
      currentDy = Math.max(minY, Math.min(maxY, rawDy));

      if (frameRef.current) {
        frameRef.current.style.transform = `translate3d(${Math.round(currentDx)}px, ${Math.round(currentDy)}px, 0)`;
      }

      // Windows 11 Title Bar Window Shake (Aero Shake) detection
      const nowMs = performance.now();
      shakeSamples.push({ x: ev.clientX, t: nowMs });
      if (shakeSamples.length > 48) shakeSamples.splice(0, shakeSamples.length - 48);
      if (nowMs - lastShakeTriggeredAt > 900 && detectAeroShakeGesture(shakeSamples, nowMs)) {
        lastShakeTriggeredAt = nowMs;
        shakeSamples.length = 0;
        onAeroShake?.();
      }

      const edgeZone = detectEdgeSnapZone(ev.clientX, ev.clientY, window.innerWidth, window.innerHeight);
      const topBarPhase = computeTopSnapBarPhase(
        ev.clientY,
        lastTopBarPhase === 'expanded',
        Boolean(topBarSnapRef.current)
      );
      if (!sentSnapActive || edgeZone !== lastEdgeZone || topBarPhase !== lastTopBarPhase) {
        if (edgeZone && edgeZone !== lastEdgeZone && animationsEnabledRef.current) {
          dispatchWin11Effect({
            type: 'snap-ripple',
            x: ev.clientX,
            y: ev.clientY,
            zone: edgeZone,
            accentColor,
          });
        }
        sentSnapActive = true;
        lastEdgeZone = edgeZone;
        lastTopBarPhase = topBarPhase;
        onDragSnapState?.({
          active: true,
          snapZone: edgeZone,
          topBarPhase,
          clientX: ev.clientX,
          clientY: ev.clientY,
        });
      }
    };

    const cleanupDragListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlurCancel);
      window.removeEventListener('keydown', onDragKeyDown, true);
      delete document.documentElement.dataset.draggingActive;
    };

    const onBlurCancel = () => {
      cleanupDragListeners();
      onDragSnapState?.(null);
      if (frameRef.current) {
        frameRef.current.style.transform = '';
      }
      setIsDragging(false);
    };

    const onDragKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && hasMoved) {
        ev.preventDefault();
        ev.stopPropagation();
        cleanupDragListeners();
        onDragSnapState?.(null);
        if (frameRef.current) {
          frameRef.current.style.transform = '';
          if (!hasDetached) {
            frameRef.current.style.left = `${win.x}px`;
            frameRef.current.style.top = `${win.y}px`;
          }
        }
        if (hasDetached && wasMaxOrSnapped) {
          if (win.isMaximized) {
            onMaximize();
          } else if (win.snapZone) {
            onSnap(win.snapZone);
          } else if (onUpdateBounds) {
            onUpdateBounds({ x: win.x, y: win.y, width: win.width, height: win.height });
          }
        }
        setIsDragging(false);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      cleanupDragListeners();

      const committedSnap = topBarSnapRef.current ?? detectEdgeSnapZone(ev.clientX, ev.clientY, window.innerWidth, window.innerHeight);
      onDragSnapState?.(null);

      if (hasMoved) {
        if (committedSnap) {
          if (frameRef.current) {
            frameRef.current.style.transform = '';
          }
          if (animationsEnabledRef.current) {
            const snapRect = getSnapBounds(committedSnap, window.innerWidth, window.innerHeight);
            dispatchWin11Effect({
              type: 'particles',
              kind: 'snap-lock',
              x: snapRect.x + snapRect.width / 2,
              y: snapRect.y + snapRect.height / 2,
              accentColor,
              bounds: snapRect,
            });
          }
          onSnap(committedSnap);
        } else {
          const nextX = Math.round(baseX + currentDx);
          const nextY = Math.round(baseY + currentDy);
          if (nextX === win.x && nextY === win.y) {
            if (frameRef.current) {
              frameRef.current.style.transform = '';
            }
          } else {
            skipNextTransitionRef.current = true;
            setForceNoTransition(true);
            onUpdatePosition(nextX, nextY);
          }
        }
      } else if (frameRef.current) {
        frameRef.current.style.transform = '';
      }
      setIsDragging(false);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlurCancel);
    window.addEventListener('keydown', onDragKeyDown, true);
  };

  // Buttery 60fps 8-way resize with rAF-coalesced direct DOM updates & clean React commit
  const startResize = (handle: string, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onFocus();
    document.documentElement.dataset.draggingActive = 'true';

    const startX = e.clientX;
    const startY = e.clientY;
    const startW = win.width;
    const startH = win.height;
    const startWinX = win.x;
    const startWinY = win.y;

    let latestX = startWinX;
    let latestY = startWinY;
    let latestW = startW;
    let latestH = startH;
    let rafId = 0;
    let didResize = false;

    setIsResizing(true);

    const flushResizeFrame = () => {
      rafId = 0;
      const el = frameRef.current;
      if (el) {
        el.style.left = `${Math.round(latestX)}px`;
        el.style.top = `${Math.round(latestY)}px`;
        el.style.width = `${Math.round(latestW)}px`;
        el.style.height = `${Math.round(latestH)}px`;
      }
    };

    const onResizeMove = (ev: PointerEvent) => {
      ev.preventDefault();
      didResize = true;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let newW = startW;
      let newH = startH;
      let newX = startWinX;
      let newY = startWinY;

      const maxAllowedW = window.innerWidth;
      const maxAllowedH = Math.max(220, window.innerHeight - TASKBAR_HEIGHT);

      if (handle.includes('e')) {
        newW = Math.max(320, Math.min(maxAllowedW, startW + dx));
      }
      if (handle.includes('s')) {
        newH = Math.max(220, Math.min(maxAllowedH, startH + dy));
      }
      if (handle.includes('w')) {
        const potentialW = Math.max(320, Math.min(maxAllowedW, startW - dx));
        newW = potentialW;
        newX = startWinX + (startW - potentialW);
      }
      if (handle.includes('n')) {
        const clampedTop = Math.max(0, startWinY + dy);
        const potentialH = Math.max(220, Math.min(maxAllowedH, startH + (startWinY - clampedTop)));
        newH = potentialH;
        newY = startWinY + (startH - potentialH);
      }

      latestX = newX;
      latestY = newY;
      latestW = newW;
      latestH = newH;

      if (!rafId) {
        rafId = window.requestAnimationFrame(flushResizeFrame);
      }
    };

    const onResizeUp = () => {
      window.removeEventListener('pointermove', onResizeMove);
      window.removeEventListener('pointerup', onResizeUp);
      window.removeEventListener('pointercancel', onResizeUp);
      window.removeEventListener('blur', onResizeUp);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        flushResizeFrame();
      }
      delete document.documentElement.dataset.draggingActive;

      if (didResize) {
        skipNextTransitionRef.current = true;
        setForceNoTransition(true);
        const committedX = Math.round(latestX);
        const committedY = Math.round(latestY);
        const committedW = Math.round(latestW);
        const committedH = Math.round(latestH);
        if (onUpdateBounds) {
          onUpdateBounds({
            x: committedX,
            y: committedY,
            width: committedW,
            height: committedH,
            snapZone: null,
          });
        } else {
          onUpdateSize(committedW, committedH);
          if (committedX !== win.x || committedY !== win.y) {
            onUpdatePosition(committedX, committedY);
          }
        }
      }
      setIsResizing(false);
    };

    window.addEventListener('pointermove', onResizeMove, { passive: false });
    window.addEventListener('pointerup', onResizeUp);
    window.addEventListener('pointercancel', onResizeUp);
    window.addEventListener('blur', onResizeUp);
  };

  // Hover snap menu handlers
  const handleMaximizeMouseEnter = () => {
    if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    snapTimerRef.current = setTimeout(() => setShowSnapMenu(true), 280);
  };

  const handleMaximizeMouseLeave = () => {
    if (snapTimerRef.current) {
      clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  };

  const chromeHandlersRef = useRef({
    startDrag: handleTitlePointerDown,
    toggleMax: onMaximize,
  });
  chromeHandlersRef.current = {
    startDrag: handleTitlePointerDown,
    toggleMax: onMaximize,
  };

  const chromeContextValue = useMemo<WindowChromeContextValue>(
    () => ({
      startWindowDrag: (e) => chromeHandlersRef.current.startDrag(e),
      toggleMaximize: () => chromeHandlersRef.current.toggleMax(),
      setForceDarkCaption,
    }),
    []
  );

  const captionDark = isDark || forceDarkCaption;

  const stylePosition = win.isMaximized
    ? { top: 0, left: 0, width: '100vw', height: `calc(100vh - ${TASKBAR_HEIGHT}px)` }
    : { top: `${win.y}px`, left: `${win.x}px`, width: `${win.width}px`, height: `${win.height}px` };

  // Freeze active chrome styling while closing or minimizing so no shadow/color repaint flashes mid-flight
  const effectiveActive = isActive || isClosing || minPhase === 'minimizing';
  const dwmChrome = resolveDwmWindowChrome(effectiveActive, isDark, win.isMaximized, accentColor);

  const activeBorder = win.isMaximized ? 'border-0' : 'border';

  const micaBg = isDark
    ? effectiveActive
      ? 'win11-mica-window text-neutral-100'
      : 'bg-[#202020] text-neutral-400'
    : effectiveActive
    ? 'win11-mica-window text-neutral-900'
    : 'bg-[#f3f3f3] text-neutral-600';

  const isFullyHidden = win.isMinimized && minPhase === 'minimized' && !isClosing;
  const openCloseMotion = computeWindowOpenCloseMotion(win.isMaximized);
  const effectiveTransformOrigin =
    minPhase === 'minimizing' || minPhase === 'restore-priming' || minPhase === 'restoring'
      ? 'center center'
      : openCloseMotion.transformOrigin;

  return (
    <>
      <div
        ref={frameRef}
        data-window-id={win.id}
        data-window-active={effectiveActive ? 'true' : 'false'}
        data-window-minimized={win.isMinimized ? 'true' : 'false'}
        data-window-min-phase={minPhase}
        data-window-open-phase={openPhase}
        data-window-closing={isClosing ? 'true' : 'false'}
        aria-hidden={win.isMinimized || isClosing}
        draggable={false}
        onDragStart={(e) => {
          const el = e.target as HTMLElement | null;
          if (!el || !el.closest('[draggable="true"]')) {
            e.preventDefault();
          }
        }}
        onAnimationEnd={(e) => {
          if (e.target !== frameRef.current) return;
          if (e.animationName === 'win11-window-open') {
            setOpenPhase('idle');
          } else if (e.animationName === 'win11-window-minimize') {
            setMinPhase((curr) => (curr === 'minimizing' ? 'minimized' : curr));
          } else if (e.animationName === 'win11-window-restore') {
            setMinPhase((curr) => (curr === 'restoring' ? 'idle' : curr));
          } else if (e.animationName === 'win11-window-close' && !closeCompletedRef.current) {
            closeCompletedRef.current = true;
            onCloseCompleteRef.current?.();
          }
        }}
        onContextMenu={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (isClosing || win.isMinimized || minPhase === 'minimizing') return;
          e.stopPropagation();
          onFocus();
        }}
        style={{
          ...stylePosition,
          zIndex: isDragging ? 999 : win.zIndex,
          borderColor: dwmChrome.borderColor,
          boxShadow: dwmChrome.boxShadow,
          backfaceVisibility: 'hidden',
          transformOrigin: effectiveTransformOrigin,
          ['--min-dx' as string]: `${lastMinTrajectoryRef.current.dx}px`,
          ['--min-dy' as string]: `${lastMinTrajectoryRef.current.dy}px`,
          ['--min-scale' as string]: `${lastMinTrajectoryRef.current.scale}`,
          ['--win-open-scale' as string]: `${openCloseMotion.openScale}`,
          ['--win-open-y' as string]: `${openCloseMotion.openTranslateY}px`,
          ['--win-close-scale' as string]: `${openCloseMotion.closeScale}`,
          ['--win-close-y' as string]: `${openCloseMotion.closeTranslateY}px`,
          ['--win-motion-origin' as string]: openCloseMotion.transformOrigin,
          ['--win-open-duration' as string]: `${openCloseMotion.openDurationMs}ms`,
          ['--win-close-duration' as string]: `${openCloseMotion.closeDurationMs}ms`,
        }}
        className={`window-frame absolute flex flex-col select-none will-change-[transform,opacity] ${
          isDragging || isResizing || forceNoTransition || isClosing || openPhase !== 'idle' || minPhase !== 'idle'
            ? 'transition-none'
            : 'transition-[top,left,width,height,border-radius,box-shadow,border-color,background-color] duration-180 ease-[cubic-bezier(0.1,0.9,0.2,1)]'
        } ${
          isClosing
            ? 'win11-window-close pointer-events-none'
            : isFullyHidden
            ? 'win11-window-minimized-hidden'
            : minPhase === 'minimizing'
            ? 'win11-window-minimize pointer-events-none'
            : minPhase === 'restore-priming'
            ? 'win11-window-restore-prime pointer-events-none'
            : minPhase === 'restoring'
            ? 'win11-window-restore pointer-events-auto'
            : isAeroPeeking
            ? 'win11-aero-peek'
            : openPhase === 'priming'
            ? 'win11-window-prime pointer-events-auto'
            : openPhase === 'opening'
            ? 'win11-window-open pointer-events-auto'
            : 'opacity-100 pointer-events-auto'
        } ${
          win.isMaximized ? 'rounded-none' : 'rounded-[8px]'
        } ${activeBorder} ${micaBg}`}
      >
      <div className={`flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden ${win.isMaximized ? 'rounded-none' : 'rounded-[7px]'}`}>
      {/* Titlebar (Authentic Windows 11 neutral Mica 34px height, OR integrated top-right caption overlay for Chrome/Explorer) */}
      <div
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={framelessHeader ? undefined : handleTitlePointerDown}
        onDoubleClick={framelessHeader ? undefined : onMaximize}
        className={
          framelessHeader
            ? 'absolute top-0 right-0 h-[38px] flex items-center z-[45] pointer-events-none'
            : `flex items-center justify-between h-[34px] pl-3.5 pr-0 shrink-0 cursor-default select-none border-b ${
                isDark
                  ? effectiveActive
                    ? 'border-white/[0.065] bg-white/[0.025]'
                    : 'border-white/[0.045] bg-[#202020]'
                  : effectiveActive
                  ? 'border-black/[0.055] bg-white/32'
                  : 'border-black/[0.06] bg-[#f3f3f3]'
              }`
        }
      >
        {/* App Icon + Title (Icon remains crisp in inactive windows while title dims subtly like Windows 11) */}
        {!framelessHeader && (
          <div className="flex items-center gap-2 truncate flex-1 mr-2 pointer-events-none">
            <span className="shrink-0 flex items-center justify-center">
              {renderAppIcon(win.iconName, 16)}
            </span>
            <span
              className={`text-[12px] font-normal truncate transition-colors duration-100 ${
                effectiveActive
                  ? 'text-neutral-900 dark:text-neutral-100'
                  : 'text-neutral-500 dark:text-neutral-500'
              }`}
            >
              {win.title}
            </span>
          </div>
        )}

        {/* Caption Controls: Minimize, Maximize / Snap, Close */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="flex items-center h-full relative shrink-0 z-20 pointer-events-auto"
          onMouseLeave={() => {
            setShowSnapMenu(false);
            setHoveredSnapZone(null);
          }}
        >
          {/* Minimize button */}
          <button
            type="button"
            data-testid="caption-minimize"
            aria-label="Minimize"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onMinimize();
            }}
            className={`w-[46px] min-w-[46px] h-full flex items-center justify-center cursor-default transition-colors duration-100 ${
              captionDark
                ? `hover:bg-white/[0.12] active:bg-white/[0.07] ${effectiveActive ? 'text-neutral-200' : 'text-neutral-500'}`
                : `hover:bg-black/[0.075] active:bg-black/[0.12] ${effectiveActive ? 'text-neutral-800' : 'text-neutral-400'}`
            }`}
            title="Minimize"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="pointer-events-none" aria-hidden="true">
              <path d="M0.5 5H9.5" stroke="currentColor" strokeWidth="1" strokeLinecap="square" />
            </svg>
          </button>

          {/* Maximize / Restore / Snap Layouts trigger */}
          <div className="relative h-full flex items-center">
            <button
              type="button"
              aria-label="Maximize"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (snapTimerRef.current) {
                  clearTimeout(snapTimerRef.current);
                  snapTimerRef.current = null;
                }
                setShowSnapMenu(false);
                setHoveredSnapZone(null);
                onMaximize();
              }}
              onMouseEnter={handleMaximizeMouseEnter}
              onMouseLeave={handleMaximizeMouseLeave}
              className={`w-[46px] min-w-[46px] h-full flex items-center justify-center cursor-default transition-colors duration-100 ${
                captionDark
                  ? `${effectiveActive ? 'text-neutral-200' : 'text-neutral-500'} ${showSnapMenu ? 'bg-white/[0.12]' : 'hover:bg-white/[0.12] active:bg-white/[0.07]'}`
                  : `${effectiveActive ? 'text-neutral-800' : 'text-neutral-400'} ${showSnapMenu ? 'bg-black/[0.075]' : 'hover:bg-black/[0.075] active:bg-black/[0.12]'}`
              }`}
              title="Maximize / Snap"
            >
              {win.isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="pointer-events-none" aria-hidden="true">
                  <path
                    d="M2.5 2.4V1.8C2.5 1.08 3.08 0.5 3.8 0.5H8.2C8.92 0.5 9.5 1.08 9.5 1.8V6.2C9.5 6.92 8.92 7.5 8.2 7.5H7.6"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeLinecap="round"
                  />
                  <rect x="0.5" y="2.5" width="7" height="7" rx="1.25" stroke="currentColor" strokeWidth="1" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="pointer-events-none" aria-hidden="true">
                  <rect x="0.5" y="0.5" width="9" height="9" rx="1.6" stroke="currentColor" strokeWidth="1" />
                </svg>
              )}
            </button>

            {/* Snap Layouts Flyout Menu (Authentic Windows 11 24H2 6-Layout Popover with Live Zone Highlight) */}
            {showSnapMenu && (
              <div
                data-snap-layouts-menu="true"
                className="absolute top-[36px] right-0 w-[308px] p-2.5 win11-acrylic border border-black/[0.085] dark:border-white/[0.10] rounded-[8px] shadow-[0_18px_42px_rgba(0,0,0,0.24)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)] z-50 win11-menu-pop"
                onMouseEnter={() => setShowSnapMenu(true)}
                onMouseLeave={() => setHoveredSnapZone(null)}
              >
                <div className="grid grid-cols-3 gap-2">
                  {/* Layout 1: 50 / 50 Split */}
                  <div className="flex gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('left')}
                      onClick={() => {
                        onSnap('left');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Left Half"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('right')}
                      onClick={() => {
                        onSnap('right');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Right Half"
                    />
                  </div>

                  {/* Layout 2: 67 / 33 Priority Split */}
                  <div className="flex gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('left-wide')}
                      onClick={() => {
                        onSnap('left-wide');
                        setShowSnapMenu(false);
                      }}
                      className="w-[65%] border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Wide Left (67%)"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('right-narrow')}
                      onClick={() => {
                        onSnap('right-narrow');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Narrow Right (33%)"
                    />
                  </div>

                  {/* Layout 3: 3 Equal Columns */}
                  <div className="flex gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('left-third')}
                      onClick={() => {
                        onSnap('left-third');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Left Third"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('center-third')}
                      onClick={() => {
                        onSnap('center-third');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Center Third"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('right-third')}
                      onClick={() => {
                        onSnap('right-third');
                        setShowSnapMenu(false);
                      }}
                      className="flex-1 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Right Third"
                    />
                  </div>

                  {/* Layout 4: Left 50% + Right Stacked Top/Bottom */}
                  <div className="grid grid-cols-2 gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('left')}
                      onClick={() => {
                        onSnap('left');
                        setShowSnapMenu(false);
                      }}
                      className="row-span-2 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Left Half"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('top-right')}
                      onClick={() => {
                        onSnap('top-right');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Top-Right"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('bottom-right')}
                      onClick={() => {
                        onSnap('bottom-right');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Bottom-Right"
                    />
                  </div>

                  {/* Layout 5: 4 Corners Quad */}
                  <div className="grid grid-cols-2 gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('top-left')}
                      onClick={() => {
                        onSnap('top-left');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Top-Left"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('top-right')}
                      onClick={() => {
                        onSnap('top-right');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Top-Right"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('bottom-left')}
                      onClick={() => {
                        onSnap('bottom-left');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Bottom-Left"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('bottom-right')}
                      onClick={() => {
                        onSnap('bottom-right');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Bottom-Right"
                    />
                  </div>

                  {/* Layout 6: Left Stacked Top/Bottom + Right 50% */}
                  <div className="grid grid-cols-2 gap-1 h-11 p-1 rounded-[5px] border border-black/[0.09] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('top-left')}
                      onClick={() => {
                        onSnap('top-left');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Top-Left"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('right')}
                      onClick={() => {
                        onSnap('right');
                        setShowSnapMenu(false);
                      }}
                      className="row-span-2 border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Right Half"
                    />
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSnapZone('bottom-left')}
                      onClick={() => {
                        onSnap('bottom-left');
                        setShowSnapMenu(false);
                      }}
                      className="border border-black/22 dark:border-white/25 bg-black/[0.075] dark:bg-white/[0.10] hover:bg-[var(--win-accent)] hover:border-[var(--win-accent)] hover:shadow-[0_0_0_1px_var(--win-accent)] rounded-[2.5px] transition-[background-color,border-color,box-shadow] duration-90 cursor-pointer"
                      title="Snap Bottom-Left"
                    />
                  </div>
                </div>
                <div className="mt-2 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08] text-[11px] text-neutral-600 dark:text-neutral-300 text-center">
                  {formatSnapZoneLabel(hoveredSnapZone)}
                </div>
              </div>
            )}
          </div>

          {/* Close button (Exact Windows 11 crimson #c42b1c hover clipped cleanly to window corner) */}
          <button
            type="button"
            data-testid="caption-close"
            aria-label="Close"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={`w-[46px] min-w-[46px] h-full flex items-center justify-center cursor-default hover:bg-[#c42b1c] hover:text-white active:bg-[#b12a1d] active:text-white transition-colors duration-75 ${
              win.isMaximized ? 'rounded-none' : 'rounded-tr-[7px]'
            } ${
              captionDark
                ? (effectiveActive ? 'text-neutral-200' : 'text-neutral-500')
                : (effectiveActive ? 'text-neutral-800' : 'text-neutral-400')
            }`}
            title="Close"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="pointer-events-none" aria-hidden="true">
              <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* App Body Content */}
      <WindowChromeContext.Provider value={chromeContextValue}>
        <div className={`flex-1 overflow-hidden relative ${isDragging || isResizing ? 'pointer-events-none select-none' : ''}`}>
          {children}
        </div>
      </WindowChromeContext.Provider>
      </div>

      {/* 8-Directional Invisible DWM Outer Resize Borders (only when not maximized) */}
      {!win.isMaximized && (
        <>
          <div onPointerDown={(e) => startResize('n', e)} className="absolute -top-[4px] left-3 right-3 h-[7px] cursor-ns-resize z-30" />
          <div onPointerDown={(e) => startResize('s', e)} className="absolute -bottom-[4px] left-3 right-3 h-[7px] cursor-ns-resize z-30" />
          <div onPointerDown={(e) => startResize('w', e)} className="absolute top-3 bottom-3 -left-[4px] w-[7px] cursor-ew-resize z-30" />
          <div onPointerDown={(e) => startResize('e', e)} className="absolute top-3 bottom-3 -right-[4px] w-[7px] cursor-ew-resize z-30" />
          <div onPointerDown={(e) => startResize('nw', e)} className="absolute -top-[4px] -left-[4px] w-3.5 h-3.5 cursor-nwse-resize z-30" />
          <div onPointerDown={(e) => startResize('ne', e)} className="absolute -top-[4px] -right-[4px] w-3.5 h-3.5 cursor-nesw-resize z-30" />
          <div onPointerDown={(e) => startResize('sw', e)} className="absolute -bottom-[4px] -left-[4px] w-3.5 h-3.5 cursor-nesw-resize z-30" />
          <div onPointerDown={(e) => startResize('se', e)} className="absolute -bottom-[4px] -right-[4px] w-3.5 h-3.5 cursor-nwse-resize z-30" />
        </>
      )}
      </div>
    </>
  );
});
