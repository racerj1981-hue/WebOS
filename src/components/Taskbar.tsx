/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Search,
  X, ShieldCheck, Bluetooth, Clipboard, Scissors,
  Pin, PinOff, Terminal, Activity, Folder, Settings, Play, Power,
  AppWindow as AppWindowIcon, Cpu, HardDrive, Network, FileWarning, Monitor, Timer, Gamepad2
} from 'lucide-react';
import { AppId, AppWindow, SystemSettings } from '../types';
import {
  renderAppIcon,
  Win11Logo,
  TaskViewIcon,
  WeatherSunCloudIcon,
  Win11ChevronUpIcon,
  Win11WifiIcon,
  Win11SpeakerIcon,
  Win11BatteryIcon,
  Win11NotificationBellIcon,
  SearchHighlightsIcon,
  FluentSettingsGearGlyph,
} from './Win11Icons';
import { handleFluentRevealMove } from '../utils/fluentHover';
import { APPS } from '../utils/constants';
import {
  TaskbarPinId,
  isCustomAppPinId,
  getWindowPinId,
  loadPinnedAppIds,
  savePinnedAppIds,
  toggleTaskbarPin,
  movePinnedAppOnTaskbar,
  partitionTaskbarApps,
} from '../utils/taskbarPins';
import {
  CustomInstalledApp,
  CUSTOM_APPS_CHANGED_EVENT,
  loadCustomInstalledApps,
  getCustomAppIconName,
  findCustomAppById,
} from '../utils/downloadedApps';
import {
  WIN11_PIN_SWAP_MOTION,
  applyRubberBandClamp,
  computeTaskbarSwapTargetIndex,
  resolveTaskbarPinVisualState,
} from '../utils/pinnedSwapPhysics';
import {
  formatTaskbarClockParts,
  stepWheelSetting,
  WeatherTempUnit,
  WEATHER_UNIT_CHANGED_EVENT,
  convertFahrenheit,
  loadWeatherUnit,
  resolveTaskbarAppIndicator,
} from '../utils/win11Features';
import {
  WIN11_TASKBAR_PROGRESS_EVENT,
  TaskbarProgressPayload,
  resolveTaskbarProgressVisual,
} from '../utils/win11AppDownloads';
import { useDeviceBattery } from '../utils/useDeviceBattery';
import { formatBatteryStatusTooltip } from '../utils/deviceBattery';
import {
  resolveStartButtonInteraction,
  computeWinXAnchorLeft,
  resolveTaskbarBounceSpec,
} from '../utils/win11Shell';

const TaskbarClock: React.FC<{ use24Hour?: boolean; showSeconds?: boolean }> = React.memo(
  ({ use24Hour = false, showSeconds = false }) => {
    const [clock, setClock] = useState<{ time: string; date: string; fullTooltip: string }>(() =>
      formatTaskbarClockParts(new Date(), { use24Hour, showSeconds })
    );

    useEffect(() => {
      const updateTime = () => {
        const next = formatTaskbarClockParts(new Date(), { use24Hour, showSeconds });
        setClock((prev) =>
          prev.time === next.time && prev.date === next.date ? prev : next
        );
      };
      updateTime();
      const interval = setInterval(updateTime, 1000);
      return () => clearInterval(interval);
    }, [use24Hour, showSeconds]);

  return (
    <div
      data-testid="taskbar-clock"
      className="flex flex-col items-end justify-center text-right leading-[15px] select-none"
      title={clock.fullTooltip}
    >
      <span className="text-[12px] leading-[15px] font-normal tracking-normal text-neutral-900 dark:text-white tabular-nums">
        {clock.time}
      </span>
      <span className="text-[12px] leading-[15px] font-normal tracking-normal text-neutral-900 dark:text-white tabular-nums">
        {clock.date}
      </span>
    </div>
  );
});

interface TaskbarProps {
  settings: SystemSettings;
  windows: AppWindow[];
  activeWindowId: string | null;
  onToggleStartMenu: () => void;
  onSetStartMenuOpen?: (open: boolean) => void;
  onCloseAllFlyouts?: () => void;
  isStartMenuOpen: boolean;
  onToggleSearch: () => void;
  isSearchOpen: boolean;
  onToggleQuickSettings: () => void;
  isQuickSettingsOpen: boolean;
  onToggleCalendar: () => void;
  isCalendarOpen: boolean;
  onToggleWidgets?: () => void;
  isWidgetsOpen?: boolean;
  onToggleTaskView?: () => void;
  isTaskViewOpen?: boolean;
  onToggleClipboard?: () => void;
  isClipboardOpen?: boolean;
  onOpenSnipping?: () => void;
  onOpenGameBar?: () => void;
  onOpenRun?: () => void;
  onPowerAction?: (action: 'sleep' | 'shutdown' | 'restart' | 'lock') => void;
  onVolumeChange?: (volume: number) => void;
  unreadNotificationsCount?: number;
  dndEnabled?: boolean;
  isWinXOpenExternal?: boolean;
  onCloseWinXExternal?: () => void;
  onCloseWindow?: (winId: string) => void;
  onLaunchOrFocusApp: (appId: TaskbarPinId, params?: Record<string, any>) => void;
  onToggleMinimizeWindow: (winId: string) => void;
  onShowDesktop: () => void;
  onAeroPeekChange?: (peeking: boolean) => void;
  onAeroPeekWindowChange?: (winId: string | null) => void;
  focusSessionActive?: boolean;
  focusRemainingSeconds?: number;
  pinnedAppIds?: TaskbarPinId[];
  onTogglePinApp?: (appId: TaskbarPinId) => void;
  onUpdatePinnedOrder?: (nextOrder: TaskbarPinId[]) => void;
  isDark?: boolean;
}

export const Taskbar: React.FC<TaskbarProps> = ({
  settings,
  windows,
  activeWindowId,
  onToggleStartMenu,
  onSetStartMenuOpen,
  onCloseAllFlyouts,
  isStartMenuOpen,
  onToggleSearch,
  isSearchOpen,
  onToggleQuickSettings,
  isQuickSettingsOpen,
  onToggleCalendar,
  isCalendarOpen,
  onToggleWidgets,
  isWidgetsOpen = false,
  onToggleTaskView,
  isTaskViewOpen = false,
  onToggleClipboard,
  isClipboardOpen = false,
  onOpenSnipping,
  onOpenGameBar,
  onOpenRun,
  onPowerAction,
  onVolumeChange,
  unreadNotificationsCount = 0,
  dndEnabled = false,
  isWinXOpenExternal = false,
  onCloseWinXExternal,
  onCloseWindow,
  onLaunchOrFocusApp,
  onToggleMinimizeWindow,
  onShowDesktop,
  onAeroPeekChange,
  onAeroPeekWindowChange,
  focusSessionActive = false,
  focusRemainingSeconds = 0,
  pinnedAppIds: controlledPinnedAppIds,
  onTogglePinApp,
  onUpdatePinnedOrder,
  isDark = false,
}) => {
  const iconMotionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const startButtonRef = useRef<HTMLButtonElement | null>(null);
  const startIconRef = useRef<HTMLSpanElement | null>(null);

  const shouldAnimateTaskbar = () => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    const root = document.documentElement;
    if (
      root.dataset.animations === 'false' ||
      root.dataset.reduceAnimations === 'true' ||
      root.dataset.fpsBoost === 'true'
    ) {
      return false;
    }
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    } catch {}
    return true;
  };

  const triggerBounce = (appId: TaskbarPinId, kind: 'launch' | 'minimize' = 'launch') => {
    if (!shouldAnimateTaskbar()) return;
    const el = iconMotionRefs.current[appId];
    if (!el || typeof el.animate !== 'function') return;
    try {
      el.getAnimations().forEach((anim) => anim.cancel());
      const spec = resolveTaskbarBounceSpec(kind);
      el.animate(spec.keyframes, {
        duration: spec.durationMs,
        fill: 'none',
      });
    } catch {}
  };

  const triggerStartPulse = () => {
    if (!shouldAnimateTaskbar()) return;
    const el = startIconRef.current;
    if (!el || typeof el.animate !== 'function') return;
    try {
      el.getAnimations().forEach((anim) => anim.cancel());
      el.animate(
        [
          { transform: 'scale(0.86)', offset: 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          { transform: 'scale(1.03)', offset: 0.52, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
          { transform: 'scale(1)', offset: 1 },
        ],
        { duration: 200, fill: 'none' }
      );
    } catch {}
  };
  const [showHiddenIcons, setShowHiddenIcons] = useState<boolean>(false);
  const [weatherUnit, setWeatherUnit] = useState<WeatherTempUnit>(() => loadWeatherUnit());
  const [taskbarContextMenu, setTaskbarContextMenu] = useState<{
    kind: 'taskbar' | 'start' | 'app';
    x: number;
    appId?: TaskbarPinId;
  } | null>(null);
  const [taskbarProgressMap, setTaskbarProgressMap] = useState<
    Record<string, TaskbarProgressPayload>
  >({});
  const battery = useDeviceBattery();
  const batteryTooltip = formatBatteryStatusTooltip(battery);

  useEffect(() => {
    const syncWeatherUnit = () => setWeatherUnit(loadWeatherUnit());
    const handleProgressEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<TaskbarProgressPayload>).detail;
      if (!detail || !detail.appId) return;
      setTaskbarProgressMap((prev) => {
        if (detail.state === 'none') {
          if (!(detail.appId in prev)) return prev;
          const next = { ...prev };
          delete next[detail.appId];
          return next;
        }
        return {
          ...prev,
          [detail.appId]: detail,
        };
      });
    };
    window.addEventListener(WEATHER_UNIT_CHANGED_EVENT, syncWeatherUnit);
    window.addEventListener('storage', syncWeatherUnit);
    window.addEventListener(WIN11_TASKBAR_PROGRESS_EVENT, handleProgressEvent);
    return () => {
      window.removeEventListener(WEATHER_UNIT_CHANGED_EVENT, syncWeatherUnit);
      window.removeEventListener('storage', syncWeatherUnit);
      window.removeEventListener(WIN11_TASKBAR_PROGRESS_EVENT, handleProgressEvent);
    };
  }, []);

  const closeTrayPopovers = () => {
    setShowHiddenIcons(false);
    setTaskbarContextMenu(null);
  };

  useEffect(() => {
    if (
      isStartMenuOpen ||
      isSearchOpen ||
      isQuickSettingsOpen ||
      isCalendarOpen ||
      isWidgetsOpen ||
      isTaskViewOpen ||
      isClipboardOpen ||
      isWinXOpenExternal
    ) {
      setShowHiddenIcons(false);
      setTaskbarContextMenu(null);
    }
  }, [
    isStartMenuOpen,
    isSearchOpen,
    isQuickSettingsOpen,
    isCalendarOpen,
    isWidgetsOpen,
    isTaskViewOpen,
    isClipboardOpen,
    isWinXOpenExternal,
  ]);

  useEffect(() => {
    const closeMenus = () => {
      setShowHiddenIcons(false);
      setTaskbarContextMenu(null);
      setHoveredAppId(null);
      onAeroPeekWindowChange?.(null);
      onCloseWinXExternal?.();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenus();
      }
    };
    window.addEventListener('click', closeMenus);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeMenus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onCloseWinXExternal, onAeroPeekWindowChange]);

  const [customInstalledApps, setCustomInstalledApps] = useState<CustomInstalledApp[]>(() =>
    loadCustomInstalledApps()
  );

  useEffect(() => {
    const syncCustomApps = () => setCustomInstalledApps(loadCustomInstalledApps());
    window.addEventListener(CUSTOM_APPS_CHANGED_EVENT, syncCustomApps);
    window.addEventListener('storage', syncCustomApps);
    return () => {
      window.removeEventListener(CUSTOM_APPS_CHANGED_EVENT, syncCustomApps);
      window.removeEventListener('storage', syncCustomApps);
    };
  }, []);

  const [localPinnedAppIds, setLocalPinnedAppIds] = useState<TaskbarPinId[]>(() => loadPinnedAppIds());
  const pinnedAppIds = controlledPinnedAppIds ?? localPinnedAppIds;

  const commitPinnedOrder = (next: TaskbarPinId[]) => {
    if (onUpdatePinnedOrder) {
      onUpdatePinnedOrder(next);
    } else {
      setLocalPinnedAppIds(savePinnedAppIds(next));
    }
  };

  const [draggingAppId, setDraggingAppId] = useState<TaskbarPinId | null>(null);
  const [pressingAppId, setPressingAppId] = useState<TaskbarPinId | null>(null);
  const [settlingAppId, setSettlingAppId] = useState<TaskbarPinId | null>(null);
  const [hoveredAppId, setHoveredAppId] = useState<TaskbarPinId | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevSlotLeftsRef = useRef<Record<string, number>>({});
  const dragViewportCenterXRef = useRef<number | null>(null);
  const draggedLayoutCenterXRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressTaskbarClickRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      delete document.documentElement.dataset.draggingPinned;
      delete document.documentElement.dataset.draggingActive;
    };
  }, []);

  useEffect(() => {
    if (hoveredAppId === null || draggingAppId !== null || windows.length === 0) {
      onAeroPeekWindowChange?.(null);
    }
  }, [hoveredAppId, draggingAppId, windows.length, onAeroPeekWindowChange]);

  const scheduleHoverOpen = (appId: TaskbarPinId, isOpen: boolean) => {
    if (draggingAppId || pressingAppId || settlingAppId) return;
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
    const delay = hoveredAppId ? 60 : isOpen ? 200 : 360;
    hoverOpenTimerRef.current = window.setTimeout(() => {
      setHoveredAppId(appId);
    }, delay);
  };

  const scheduleHoverClose = () => {
    if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredAppId(null);
      onAeroPeekWindowChange?.(null);
    }, 150);
  };

  const snapshotSlotPositions = (skipId?: TaskbarPinId) => {
    const map: Record<string, number> = {};
    for (const id of pinnedAppIds) {
      if (skipId && id === skipId) continue;
      const btn = buttonRefs.current[id];
      if (!btn) continue;
      // Read visual rect BEFORE cancelling any active FLIP animation so mid-drag rapid swaps never snap backward
      map[id] = btn.getBoundingClientRect().left;
    }
    prevSlotLeftsRef.current = map;
  };

  useLayoutEffect(() => {
    const prevLefts = prevSlotLeftsRef.current;
    const hasPrev = Object.keys(prevLefts).length > 0;

    if (hasPrev) {
      for (const id of pinnedAppIds) {
        if (id === draggingAppId) continue;
        const btn = buttonRefs.current[id];
        const prevLeft = prevLefts[id];
        if (!btn || prevLeft === undefined) continue;
        try {
          btn.getAnimations().forEach((a) => a.cancel());
        } catch {}
        const nextLeft = btn.getBoundingClientRect().left;
        const dx = prevLeft - nextLeft;
        if (Math.abs(dx) > 0.5) {
          btn.animate(
            [
              { transform: `translate3d(${dx}px, 0, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            {
              duration: WIN11_PIN_SWAP_MOTION.repositionDurationMs,
              easing: WIN11_PIN_SWAP_MOTION.repositionEasing,
              fill: 'none',
            }
          );
        }
      }
      prevSlotLeftsRef.current = {};
    }

    if (draggingAppId && dragViewportCenterXRef.current !== null) {
      const el = buttonRefs.current[draggingAppId];
      if (el) {
        try {
          el.getAnimations().forEach((a) => a.cancel());
        } catch {}
        el.style.transform = '';
        const layoutRect = el.getBoundingClientRect();
        const layoutCenterX = layoutRect.left + layoutRect.width / 2;
        draggedLayoutCenterXRef.current = layoutCenterX;
        const tx = dragViewportCenterXRef.current - layoutCenterX;
        el.style.transform = `translate3d(${tx}px, 0, 0)`;
      }
    } else if (!draggingAppId && !settlingAppId) {
      for (const btn of Object.values(buttonRefs.current)) {
        if (btn && btn.style.transform) {
          btn.style.transform = '';
        }
      }
    }
  }, [pinnedAppIds, draggingAppId, settlingAppId]);

  useEffect(() => {
    const resetIdleTransforms = () => {
      if (dragCleanupRef.current && document.hidden) {
        dragCleanupRef.current();
      }
      if (!draggingAppId && !settlingAppId) {
        for (const btn of Object.values(buttonRefs.current)) {
          if (!btn) continue;
          try {
            btn.getAnimations().forEach((a) => a.cancel());
          } catch {}
          if (btn.style.transform) btn.style.transform = '';
        }
      }
    };
    window.addEventListener('resize', resetIdleTransforms);
    document.addEventListener('visibilitychange', resetIdleTransforms);
    return () => {
      window.removeEventListener('resize', resetIdleTransforms);
      document.removeEventListener('visibilitychange', resetIdleTransforms);
    };
  }, [draggingAppId, settlingAppId]);

  const openAppIds = Array.from(new Set(windows.map((w) => getWindowPinId(w))));
  const { pinned: orderedPinnedApps, all: allTaskbarApps } = partitionTaskbarApps(
    pinnedAppIds,
    openAppIds
  );
  // Authentic Windows 11 Taskbar: permanently pinned apps first, followed by currently open unpinned apps
  const taskbarAppIds = allTaskbarApps;

  const resolvePinMeta = (pinId: TaskbarPinId, matchingWins: AppWindow[]) => {
    if (isCustomAppPinId(pinId)) {
      const customApp = findCustomAppById(pinId, customInstalledApps);
      return {
        title: customApp?.name || matchingWins[0]?.title || 'App',
        iconName: customApp ? getCustomAppIconName(customApp) : matchingWins[0]?.iconName || 'webapp',
      };
    }
    return {
      title:
        pinId === 'webapp' && matchingWins[0]?.title
          ? matchingWins[0].title
          : APPS[pinId]?.title || pinId,
      iconName:
        pinId === 'webapp' && matchingWins[0]?.iconName ? matchingWins[0].iconName : pinId,
    };
  };

  const togglePinApp = (appId: TaskbarPinId) => {
    if (onTogglePinApp) {
      onTogglePinApp(appId);
    } else {
      setLocalPinnedAppIds((prev) => savePinnedAppIds(toggleTaskbarPin(prev, appId)));
    }
  };

  const handleTaskbarIconPointerDown = (appId: TaskbarPinId, e: React.PointerEvent) => {
    if (e.button !== 0 || !pinnedAppIds.includes(appId)) return;
    dragCleanupRef.current?.();
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const pointerId = e.pointerId;
    const targetEl = e.currentTarget as HTMLElement;

    setSettlingAppId(null);
    setPressingAppId(appId);
    if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
    setHoveredAppId(null);

    const startX = e.clientX;
    const initialOrder = [...orderedPinnedApps];
    const slotCenters = initialOrder.map((id) => {
      const btn = buttonRefs.current[id];
      if (!btn) return startX;
      try {
        btn.getAnimations().forEach((a) => a.cancel());
      } catch {}
      btn.style.transform = '';
      const r = btn.getBoundingClientRect();
      return r.left + r.width / 2;
    });

    let currentIdx = initialOrder.indexOf(appId);
    const initialCenterX = slotCenters[currentIdx] ?? startX;
    draggedLayoutCenterXRef.current = initialCenterX;
    const grabOffsetX = startX - initialCenterX;
    let liveOrder = [...initialOrder];
    let hasMoved = false;
    const prevUserSelect = document.body.style.userSelect;

    const onMove = (ev: PointerEvent) => {
      const deltaX = ev.clientX - startX;
      if (!hasMoved && Math.abs(deltaX) >= WIN11_PIN_SWAP_MOTION.dragThresholdPx) {
        hasMoved = true;
        setPressingAppId(null);
        try {
          targetEl.setPointerCapture?.(pointerId);
        } catch {}
        document.body.style.userSelect = 'none';
        document.documentElement.dataset.draggingPinned = 'true';
        document.documentElement.dataset.draggingActive = 'true';
        if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
        setHoveredAppId(null);
        try {
          buttonRefs.current[appId]?.blur();
        } catch {}
        setDraggingAppId(appId);
      }
      if (!hasMoved) return;
      ev.preventDefault();

      const minCenter = slotCenters[0] ?? startX;
      const maxCenter = slotCenters[slotCenters.length - 1] ?? startX;
      const desiredCenter = applyRubberBandClamp(
        ev.clientX - grabOffsetX,
        minCenter,
        maxCenter,
        WIN11_PIN_SWAP_MOTION.taskbarEdgeOvershootPx
      );
      dragViewportCenterXRef.current = desiredCenter;

      const bestIdx = computeTaskbarSwapTargetIndex(
        desiredCenter,
        slotCenters,
        currentIdx,
        7
      );

      // Keep the dragged icon gliding 1:1 on every single pointer frame without waiting for React commit
      const baseCenterX = draggedLayoutCenterXRef.current ?? slotCenters[currentIdx] ?? desiredCenter;
      const el = buttonRefs.current[appId];
      if (el) {
        el.style.transform = `translate3d(${desiredCenter - baseCenterX}px, 0, 0)`;
      }

      if (bestIdx !== currentIdx) {
        snapshotSlotPositions(appId);
        liveOrder = movePinnedAppOnTaskbar(liveOrder, currentIdx, bestIdx);
        currentIdx = bestIdx;
        commitPinnedOrder(liveOrder);
      }
    };

    const cleanup = (withSettleAnimation = true) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('contextmenu', onContextCancel, true);
      try {
        if (targetEl.hasPointerCapture?.(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {}
      document.body.style.userSelect = prevUserSelect;
      delete document.documentElement.dataset.draggingPinned;
      delete document.documentElement.dataset.draggingActive;
      dragCleanupRef.current = null;

      const el = buttonRefs.current[appId];
      let fromTx = 0;
      if (dragViewportCenterXRef.current !== null && draggedLayoutCenterXRef.current !== null) {
        fromTx = dragViewportCenterXRef.current - draggedLayoutCenterXRef.current;
      }

      if (hasMoved) {
        suppressTaskbarClickRef.current = true;
        window.setTimeout(() => {
          suppressTaskbarClickRef.current = false;
        }, 140);
      }

      dragViewportCenterXRef.current = null;
      draggedLayoutCenterXRef.current = null;
      setPressingAppId(null);

      if (el) {
        el.style.transform = '';
        if (withSettleAnimation && hasMoved && Math.abs(fromTx) > 0.5) {
          setSettlingAppId(appId);
          settleTimerRef.current = window.setTimeout(() => {
            setSettlingAppId(null);
            settleTimerRef.current = null;
          }, WIN11_PIN_SWAP_MOTION.settleDurationMs + 10);
          try {
            el.animate(
              [
                { transform: `translate3d(${fromTx}px, 0, 0)` },
                { transform: 'translate3d(0, 0, 0)' },
              ],
              {
                duration: WIN11_PIN_SWAP_MOTION.settleDurationMs,
                easing: WIN11_PIN_SWAP_MOTION.settleEasing,
                fill: 'none',
              }
            );
          } catch {}
        }
      }
      setDraggingAppId(null);
    };

    const cancelAndRestore = () => {
      snapshotSlotPositions();
      commitPinnedOrder(initialOrder);
      cleanup(false);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && hasMoved) {
        ev.preventDefault();
        ev.stopPropagation();
        cancelAndRestore();
      }
    };

    const onContextCancel = (ev: MouseEvent) => {
      if (hasMoved) {
        ev.preventDefault();
        ev.stopPropagation();
        cancelAndRestore();
      }
    };

    const onUp = () => cleanup(true);
    dragCleanupRef.current = () => cleanup(false);

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('contextmenu', onContextCancel, true);
  };

  const isFloatingTaskbar = settings.taskbarStyle === 'floating';

  const micaTaskbarBg = isFloatingTaskbar
    ? isDark
      ? 'win11-acrylic win11-taskbar-surface border border-white/[0.11] text-neutral-100 shadow-[0_14px_36px_rgba(0,0,0,0.52)]'
      : 'win11-acrylic win11-taskbar-surface border border-black/[0.09] text-neutral-900 shadow-[0_12px_32px_rgba(0,0,0,0.14)]'
    : isDark
    ? 'win11-acrylic win11-taskbar-surface border-t border-white/[0.09] text-neutral-100'
    : 'win11-acrylic win11-taskbar-surface border-t border-black/[0.09] text-neutral-900';

  const flyoutPopoverBg = isDark
    ? 'win11-context-surface border-white/[0.11] text-neutral-100 shadow-[0_18px_44px_rgba(0,0,0,0.64)]'
    : 'win11-context-surface border-black/[0.10] text-neutral-900 shadow-[0_16px_40px_rgba(0,0,0,0.18)]';

  const activePillClass =
    'win11-solid-active-plate bg-white/70 hover:bg-white/86 dark:bg-white/[0.085] dark:hover:bg-white/[0.125] border border-black/[0.07] border-b-black/[0.12] dark:border-white/[0.08] dark:border-t-white/[0.14] shadow-[0_1px_2px_rgba(0,0,0,0.045),inset_0_1px_0_rgba(255,255,255,0.82)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]';

  const [isHovered, setIsHovered] = useState<boolean>(false);
  const isAnyFlyoutOpen =
    isStartMenuOpen ||
    isSearchOpen ||
    isQuickSettingsOpen ||
    isCalendarOpen ||
    isWidgetsOpen ||
    isClipboardOpen ||
    showHiddenIcons ||
    isWinXOpenExternal ||
    Boolean(taskbarContextMenu);
  const isHidden = settings.autoHideTaskbar && !isHovered && !isAnyFlyoutOpen;
  const isCenter = settings.taskbarAlignment === 'center';

  const showWinXMenu = isWinXOpenExternal || taskbarContextMenu?.kind === 'start';

  return (
    <>
      {/* Auto-hide mouse trigger zone at bottom */}
      {settings.autoHideTaskbar && (
        <div
          onMouseEnter={() => setIsHovered(true)}
          className="fixed bottom-0 left-0 right-0 h-2 z-40"
        />
      )}

      {/* Win+X / Right-click Start Authentic Windows 11 24H2 Power User Quick Link Menu */}
      {showWinXMenu && (
        <div
          data-winx-menu="true"
          data-testid="win11-winx-menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${computeWinXAnchorLeft(
              startButtonRef.current?.getBoundingClientRect().left ?? null,
              typeof window !== 'undefined' ? window.innerWidth : 1440,
              isCenter,
              256
            )}px`,
            bottom: 'var(--win-flyout-bottom, 56px)',
          }}
          className={`fixed w-64 p-1 rounded-[8px] border z-[70] flex flex-col gap-[1px] text-[12px] win11-flyout-bottom ${flyoutPopoverBg}`}
        >
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('settings', { initialSection: 'apps' });
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <AppWindowIcon size={13} className="text-sky-500" />
              <span>Installed apps</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('settings', { initialSection: 'system' });
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Monitor size={13} className="text-neutral-500" />
              <span>System</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('taskmgr');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Cpu size={13} className="text-neutral-500" />
              <span>Device Manager</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('settings', { initialSection: 'network' });
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Network size={13} className="text-sky-500" />
              <span>Network Connections</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('explorer', { initialFolderId: 'thispc' });
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <HardDrive size={13} className="text-neutral-500" />
              <span>Disk Management</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('taskmgr');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <FileWarning size={13} className="text-amber-500" />
              <span>Event Viewer</span>
            </span>
          </button>

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />

          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('cmd');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Terminal size={13} className="text-neutral-500" />
              <span>Terminal</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('taskmgr');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Activity size={13} className="text-sky-500" />
              <span>Task Manager</span>
            </span>
            <span className="text-[10px] text-neutral-400">Ctrl+Shift+Esc</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('settings');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Settings size={13} className="text-neutral-500" />
              <span>Settings</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+I</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onLaunchOrFocusApp('explorer');
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Folder size={13} className="text-amber-500" />
              <span>File Explorer</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+E</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onToggleSearch();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Search size={13} className="text-neutral-500" />
              <span>Search</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+S</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onToggleClipboard?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Clipboard size={13} className="text-amber-500" />
              <span>Clipboard history</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+V</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onOpenSnipping?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Scissors size={13} className="text-sky-500" />
              <span>Snipping Tool</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+Shift+S</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onOpenRun?.();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Play size={13} className="text-emerald-500" />
              <span>Run</span>
            </span>
            <span className="text-[10px] text-neutral-400">Win+R</span>
          </button>

          <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />

          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onPowerAction?.('shutdown');
            }}
            className="flex items-center gap-2.5 px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <Power size={13} className="text-red-500" />
            <span>Shut down or sign out</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTaskbarContextMenu(null);
              onCloseWinXExternal?.();
              onShowDesktop();
            }}
            className="flex items-center justify-between px-3 py-1.5 win11-menu-item text-left cursor-pointer"
          >
            <span className="pl-[21px]">Desktop</span>
            <span className="text-[10px] text-neutral-400">Win+D</span>
          </button>
        </div>
      )}

      {/* Right-click Empty Taskbar / Taskbar Icon Jump List Context Menu */}
      {taskbarContextMenu && taskbarContextMenu.kind !== 'start' && (
        <div
          data-taskbar-context-menu="true"
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.max(8, Math.min(typeof window !== 'undefined' ? window.innerWidth - 220 : 1000, taskbarContextMenu.x - 95))}px`,
            bottom: 'var(--win-flyout-bottom, 56px)',
          }}
          className={`fixed w-52 p-1 rounded-[8px] border z-[70] flex flex-col gap-0.5 text-xs win11-menu-pop ${flyoutPopoverBg}`}
        >
          {taskbarContextMenu.kind === 'app' && taskbarContextMenu.appId ? (
            (() => {
              const targetAppId = taskbarContextMenu.appId!;
              const matchingWins = windows.filter((w) => getWindowPinId(w) === targetAppId);
              const isPinned = pinnedAppIds.includes(targetAppId);
              const pinMeta = resolvePinMeta(targetAppId, matchingWins);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onLaunchOrFocusApp(targetAppId);
                      setTaskbarContextMenu(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    {renderAppIcon(pinMeta.iconName, 15)}
                    <span className="truncate">{pinMeta.title}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="taskbar-context-pin-action"
                    onClick={() => {
                      togglePinApp(targetAppId);
                      setTaskbarContextMenu(null);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
                  >
                    {isPinned ? <PinOff size={14} className="text-neutral-400" /> : <Pin size={14} className="text-neutral-400" />}
                    <span>{isPinned ? 'Unpin from taskbar' : 'Pin to taskbar'}</span>
                  </button>
                  {matchingWins.length > 0 && onCloseWindow && (
                    <>
                      <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          matchingWins.forEach((w) => onCloseWindow(w.id));
                          setTaskbarContextMenu(null);
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left text-red-500 cursor-pointer"
                      >
                        <X size={14} />
                        <span>{matchingWins.length > 1 ? 'Close all windows' : 'Close window'}</span>
                      </button>
                    </>
                  )}
                </>
              );
            })()
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onLaunchOrFocusApp('taskmgr');
                  setTaskbarContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                {renderAppIcon('taskmgr', 15)}
                <span>Task Manager</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLaunchOrFocusApp('settings', { initialSection: 'personalization' });
                  setTaskbarContextMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                <FluentSettingsGearGlyph size={15} className="text-neutral-600 dark:text-neutral-300" />
                <span>Taskbar settings</span>
              </button>
              <div className="h-px bg-black/[0.08] dark:bg-white/[0.08] my-1" />
              <button
                type="button"
                onClick={() => {
                  setTaskbarContextMenu(null);
                  onToggleClipboard?.();
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                <Clipboard size={14} className="text-amber-500" />
                <span>Clipboard history</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTaskbarContextMenu(null);
                  onOpenSnipping?.();
                }}
                className="flex items-center gap-2.5 px-3 py-2 win11-menu-item text-left cursor-pointer"
              >
                <Scissors size={14} className="text-sky-500" />
                <span>Snipping Tool</span>
              </button>
            </>
          )}
        </div>
      )}

      <footer
        data-testid="win11-taskbar"
        data-taskbar-style={isFloatingTaskbar ? 'floating' : 'edge'}
        onClick={(e) => {
          e.stopPropagation();
          closeTrayPopovers();
          onCloseWinXExternal?.();
          if (!(e.target as HTMLElement).closest('button')) {
            onCloseAllFlyouts?.();
          }
        }}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.preventDefault();
          e.stopPropagation();
          setTaskbarContextMenu({ kind: 'taskbar', x: e.clientX });
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`fixed h-12 z-50 px-3 select-none font-sans transition-[transform,border-radius,left,right,bottom,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isCenter
            ? 'grid grid-cols-[1fr_auto_1fr] items-center gap-2'
            : 'flex items-center justify-between gap-2'
        } ${
          isFloatingTaskbar
            ? 'bottom-2.5 left-3 right-3 rounded-[14px]'
            : 'bottom-0 left-0 right-0 rounded-none'
        } ${
          isHidden ? 'translate-y-[calc(100%+12px)]' : 'translate-y-0'
        } ${micaTaskbarBg}`}
      >
        {/* Left Zone: Authentic Windows 11 24H2 Widgets / Weather Entry */}
        {isCenter && (
          <div className="flex items-center justify-self-start min-w-0">
            {settings.showWidgetsButton && (
              <button
                type="button"
                data-testid="taskbar-widgets-btn"
                onClick={onToggleWidgets}
                className={`hidden sm:flex items-center gap-2.5 h-10 px-2.5 rounded-[4px] shrink-0 win11-taskbar-hover active:scale-[0.98] cursor-pointer ${
                  isWidgetsOpen ? activePillClass : ''
                }`}
                title="Widgets (Win+W)"
                aria-label="Widgets"
              >
                <WeatherSunCloudIcon size={24} className="shrink-0" />
                <div className="text-left leading-none">
                  <div data-testid="taskbar-weather-temp" className="text-[12px] leading-[15px] font-semibold tabular-nums text-neutral-900 dark:text-white">
                    {convertFahrenheit(72, weatherUnit)}°{weatherUnit}
                  </div>
                  <div className="text-[11px] leading-[14px] text-neutral-700/80 dark:text-neutral-300/85">
                    Mostly sunny
                  </div>
                </div>
              </button>
            )}
          </div>
        )}

        {/* Main Taskbar Icons (Mathematically Viewport-Centered in Center Mode, Flush Left in Left Mode) */}
        <div
          data-testid="taskbar-center-group"
          className={`flex items-center gap-[5px] ${
            isCenter ? 'justify-self-center justify-center' : 'justify-start'
          }`}
        >
          {/* Start Button (Left-click toggles Start, Right-click opens Win+X Quick Link menu) */}
          <button
            ref={startButtonRef}
            type="button"
            data-testid="taskbar-start-btn"
            aria-expanded={isStartMenuOpen}
            aria-haspopup="menu"
            onClick={(e) => {
              e.stopPropagation();
              if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
              setHoveredAppId(null);
              const next = resolveStartButtonInteraction('left-click', {
                isStartMenuOpen,
                isWinXOpen: showWinXMenu,
              });
              closeTrayPopovers();
              onCloseWinXExternal?.();
              triggerStartPulse();
              if (onSetStartMenuOpen) {
                onSetStartMenuOpen(next.nextStartOpen);
              } else {
                onToggleStartMenu();
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
              setHoveredAppId(null);
              const next = resolveStartButtonInteraction('right-click', {
                isStartMenuOpen,
                isWinXOpen: showWinXMenu,
              });
              onCloseAllFlyouts?.();
              if (next.nextWinXOpen) {
                setShowHiddenIcons(false);
                setTaskbarContextMenu({ kind: 'start', x: e.clientX });
              } else {
                setTaskbarContextMenu(null);
                onCloseWinXExternal?.();
              }
            }}
            className={`group w-10 h-10 rounded-[4px] flex items-center justify-center win11-taskbar-hover win11-reveal cursor-pointer ${
              isStartMenuOpen ? activePillClass : ''
            }`}
            onMouseMove={handleFluentRevealMove}
            title="Start (Right-click for Quick Link menu)"
            aria-label="Start"
          >
            <span
              ref={startIconRef}
              className="win11-icon-press-shell flex items-center justify-center pointer-events-none"
            >
              <Win11Logo size={24} />
            </span>
          </button>

          {/* Authentic Windows 11 24H2 Taskbar Search Pill (crisp solid capsule, magnifying glass, label & Search Highlights glyph) */}
          {settings.showSearchButton && (
            <button
              type="button"
              data-testid="taskbar-search-pill"
              onClick={onToggleSearch}
              onMouseMove={handleFluentRevealMove}
              className={`group win11-reveal win11-solid-search-pill h-[32px] w-9 md:w-[222px] md:pl-3 md:pr-2.5 mx-0.5 rounded-full flex items-center justify-center md:justify-between gap-2 border transition-[background-color,border-color,box-shadow] duration-120 cursor-pointer ${
                isSearchOpen
                  ? 'bg-white dark:bg-[#323232] border-black/[0.14] dark:border-white/[0.18] shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                  : 'bg-white/92 hover:bg-white dark:bg-white/[0.085] dark:hover:bg-white/[0.125] border-black/[0.085] border-b-black/[0.16] hover:border-black/[0.13] hover:shadow-[0_1px_4px_rgba(0,0,0,0.08)] dark:border-white/[0.09] dark:border-t-white/[0.16] dark:hover:border-white/[0.16] shadow-[0_1px_2px_rgba(0,0,0,0.045)] dark:shadow-none'
              }`}
              title="Search (Win+S)"
              aria-label="Search"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Search
                  size={15}
                  strokeWidth={1.75}
                  className="-scale-x-100 text-neutral-800 dark:text-neutral-100 shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-[-1.05] group-hover:scale-y-[1.05] group-active:scale-x-[-0.9] group-active:scale-y-[0.9]"
                />
                <span className="hidden md:inline text-[13px] font-normal text-neutral-600 dark:text-neutral-200 tracking-[-0.005em] truncate">
                  Search
                </span>
              </span>
              <span className="hidden md:flex items-center justify-center shrink-0 opacity-90 group-hover:opacity-100 transition-opacity">
                <SearchHighlightsIcon size={18} />
              </span>
            </button>
          )}

          {/* Task View / Virtual Desktops */}
          {settings.showTaskViewButton && (
            <button
              type="button"
              onClick={onToggleTaskView || onShowDesktop}
              onMouseMove={handleFluentRevealMove}
              className={`group w-10 h-10 rounded-[4px] flex items-center justify-center win11-taskbar-hover win11-reveal cursor-pointer ${
                isTaskViewOpen ? activePillClass : ''
              }`}
              title="Task View (Win+Tab)"
              aria-label="Task View"
            >
              <span className="win11-icon-press-shell flex items-center justify-center pointer-events-none">
                <TaskViewIcon size={24} isDark={isDark} />
              </span>
            </button>
          )}

          {/* Widgets inline when taskbar is left-aligned (just like official Windows 11 left alignment) */}
          {!isCenter && settings.showWidgetsButton && (
            <button
              type="button"
              data-testid="taskbar-widgets-btn"
              onClick={onToggleWidgets}
              className={`hidden sm:flex items-center gap-2 h-10 px-2 rounded-[4px] shrink-0 win11-taskbar-hover active:scale-[0.98] cursor-pointer ${
                isWidgetsOpen ? activePillClass : ''
              }`}
              title="Widgets (Win+W)"
              aria-label="Widgets"
            >
              <WeatherSunCloudIcon size={22} className="shrink-0" />
              <div className="text-left leading-none">
                <div data-testid="taskbar-weather-temp" className="text-[11.5px] leading-[14px] font-semibold tabular-nums">
                  {convertFahrenheit(72, weatherUnit)}°{weatherUnit}
                </div>
                <div className="text-[10.5px] leading-[13px] text-neutral-700/80 dark:text-neutral-300/85">Mostly sunny</div>
              </div>
            </button>
          )}

          {/* App Icons (Draggable to reorder like Windows 11, Right-click for Jump List) */}
          {taskbarAppIds.map((appId) => {
            const matchingWins = windows.filter((w) => getWindowPinId(w) === appId);
            const isOpen = matchingWins.length > 0;
            const isActive = matchingWins.some((w) => w.id === activeWindowId && !w.isMinimized);
            const indicator = resolveTaskbarAppIndicator(matchingWins.length, isActive);
            const isDragging = draggingAppId === appId;
            const isSettling = settlingAppId === appId;
            const isPressing = pressingAppId === appId;
            const pinVisual = resolveTaskbarPinVisualState({
              isOpen,
              isActive,
              isDragging,
              isSettling,
              isPressing,
            });
            const isSuppressingHighlight = pinVisual.suppressHighlight;
            const isAnyDragging = draggingAppId !== null;
            const isAnyPinInteraction = isAnyDragging || settlingAppId !== null;
            const showPreview = hoveredAppId === appId && !isAnyPinInteraction && pressingAppId === null;
            const { iconName: displayIconName, title: displayAppTitle } = resolvePinMeta(
              appId,
              matchingWins
            );

            return (
              <React.Fragment key={appId}>
                <div
                  data-taskbar-slot={appId}
                  className={`relative flex items-center justify-center ${
                    isSuppressingHighlight ? 'z-30' : 'z-10'
                  }`}
                  onMouseEnter={() => scheduleHoverOpen(appId, isOpen)}
                  onMouseLeave={scheduleHoverClose}
                >
                {/* Windows 11 24H2 Taskbar Hover Preview Thumbnail(s) (open apps) or Compact Tooltip */}
                {showPreview && (
                  <div
                    data-taskbar-preview={appId}
                    onMouseEnter={() => scheduleHoverOpen(appId, isOpen)}
                    onMouseLeave={scheduleHoverClose}
                    className={`absolute bottom-[44px] pb-2.5 left-1/2 -translate-x-1/2 z-[65] ${
                      isOpen ? 'w-max max-w-[92vw]' : ''
                    }`}
                  >
                    <div className="win11-menu-pop">
                      {isOpen ? (
                        <div className="flex items-stretch gap-2">
                          {matchingWins.slice(0, 4).map((winItem) => (
                            <div
                              key={winItem.id}
                              onMouseEnter={() => onAeroPeekWindowChange?.(winItem.id)}
                              onMouseLeave={() => onAeroPeekWindowChange?.(null)}
                              onClick={() => {
                                setHoveredAppId(null);
                                onAeroPeekWindowChange?.(null);
                                onToggleMinimizeWindow(winItem.id);
                              }}
                              className={`group/card w-[220px] rounded-[8px] border win11-acrylic shadow-[0_16px_38px_rgba(0,0,0,0.28)] p-2.5 cursor-pointer transition-[background-color,border-color,box-shadow,transform] duration-120 hover:-translate-y-[1px] ${
                                isDark
                                  ? 'border-white/[0.11] text-neutral-100 hover:border-white/[0.20]'
                                  : 'border-black/[0.09] text-neutral-900 hover:border-black/[0.16] hover:shadow-[0_18px_42px_rgba(0,0,0,0.22)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5 mb-2">
                                <div className="flex items-center gap-2 truncate">
                                  {renderAppIcon(winItem.iconName || displayIconName, 15)}
                                  <span className="text-[12px] font-normal truncate">
                                    {winItem.title || displayAppTitle}
                                  </span>
                                </div>
                                {onCloseWindow && (
                                  <button
                                    type="button"
                                    aria-label={`Close ${winItem.title || displayAppTitle}`}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredAppId(null);
                                      onAeroPeekWindowChange?.(null);
                                      onCloseWindow(winItem.id);
                                    }}
                                    className="w-6 h-6 flex items-center justify-center rounded-[4px] hover:bg-[#c42b1c] hover:text-white opacity-75 group-hover/card:opacity-100 transition-colors duration-75 cursor-pointer shrink-0"
                                    title="Close window"
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </div>
                              <div className={`h-[100px] rounded-[5px] border border-black/[0.08] dark:border-white/[0.09] overflow-hidden flex flex-col shadow-inner ${
                                appId === 'cmd' ? 'bg-[#0c0c0c] text-neutral-300' : 'bg-white dark:bg-[#1a1a1a]'
                              }`}>
                                <div className="h-3.5 px-1.5 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] bg-black/[0.03] dark:bg-white/[0.04]">
                                  <div className="flex items-center gap-1">
                                    {renderAppIcon(displayIconName, 9)}
                                    <span className="w-10 h-1 rounded-full bg-current opacity-25" />
                                  </div>
                                  <div className="flex items-center gap-1 opacity-45">
                                    <span className="w-1.5 h-[1px] bg-current" />
                                    <span className="w-1.5 h-1.5 border border-current rounded-[0.5px]" />
                                    <span className="w-1.5 h-[1px] bg-current rotate-45" />
                                  </div>
                                </div>
                                {appId === 'browser' ? (
                                  <div className="flex-1 flex flex-col p-1.5 gap-1.5">
                                    <div className="h-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.09] px-1.5 flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80" />
                                      <span className="w-16 h-1 rounded-full bg-current opacity-20" />
                                    </div>
                                    <div className="flex-1 grid grid-cols-3 gap-1">
                                      <div className="col-span-2 rounded-[3px] bg-sky-500/15 border border-sky-500/20 flex items-center justify-center">
                                        {renderAppIcon(appId, 18)}
                                      </div>
                                      <div className="flex flex-col gap-1">
                                        <div className="flex-1 rounded-[2px] bg-black/[0.05] dark:bg-white/[0.06]" />
                                        <div className="flex-1 rounded-[2px] bg-black/[0.05] dark:bg-white/[0.06]" />
                                      </div>
                                    </div>
                                  </div>
                                ) : appId === 'explorer' ? (
                                  <div className="flex-1 flex">
                                    <div className="w-10 border-r border-black/[0.06] dark:border-white/[0.06] p-1 space-y-1 bg-black/[0.02] dark:bg-white/[0.02]">
                                      <div className="h-1 w-6 rounded-full bg-sky-500/50" />
                                      <div className="h-1 w-7 rounded-full bg-current opacity-20" />
                                      <div className="h-1 w-5 rounded-full bg-current opacity-20" />
                                      <div className="h-1 w-6 rounded-full bg-current opacity-20" />
                                    </div>
                                    <div className="flex-1 p-1.5 grid grid-cols-3 gap-1 content-start">
                                      {[0, 1, 2, 3, 4, 5].map((cell) => (
                                        <div key={cell} className="h-5 rounded-[2px] bg-amber-400/20 border border-amber-500/25" />
                                      ))}
                                    </div>
                                  </div>
                                ) : appId === 'cmd' ? (
                                  <div className="flex-1 p-2 font-mono text-[6.5px] leading-[9px] text-emerald-400/90 space-y-0.5">
                                    <div>Microsoft Windows [10.0.26100]</div>
                                    <div className="text-neutral-300">C:\Users\User&gt; dir</div>
                                    <div className="text-neutral-500">Desktop   Documents   Downloads</div>
                                    <div className="text-neutral-300">C:\Users\User&gt; _</div>
                                  </div>
                                ) : appId === 'calc' ? (
                                  <div className="flex-1 p-1.5 flex flex-col gap-1">
                                    <div className="h-4 rounded-[2px] bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-end px-1.5 text-[9px] font-semibold tabular-nums">0</div>
                                    <div className="flex-1 grid grid-cols-4 gap-0.5">
                                      {Array.from({ length: 12 }).map((_, i) => (
                                        <div key={i} className={`rounded-[2px] ${i === 11 ? 'bg-[var(--win-accent)]/75' : 'bg-black/[0.06] dark:bg-white/[0.08]'}`} />
                                      ))}
                                    </div>
                                  </div>
                                ) : appId === 'notepad' ? (
                                  <div className="flex-1 p-2 space-y-1.5">
                                    <div className="h-1 w-24 rounded-full bg-current opacity-25" />
                                    <div className="h-1 w-32 rounded-full bg-current opacity-18" />
                                    <div className="h-1 w-28 rounded-full bg-current opacity-18" />
                                    <div className="h-1 w-20 rounded-full bg-current opacity-14" />
                                  </div>
                                ) : appId === 'settings' ? (
                                  <div className="flex-1 flex">
                                    <div className="w-11 border-r border-black/[0.06] dark:border-white/[0.06] p-1.5 space-y-1.5 bg-black/[0.02] dark:bg-white/[0.02]">
                                      <div className="flex items-center gap-1">
                                        <span className="w-2.5 h-2.5 rounded-full bg-[#0078d4]/75" />
                                        <span className="h-1 w-5 rounded-full bg-current opacity-25" />
                                      </div>
                                      <div className="h-1 w-7 rounded-full bg-[var(--win-accent)]/60" />
                                      <div className="h-1 w-6 rounded-full bg-current opacity-20" />
                                      <div className="h-1 w-7 rounded-full bg-current opacity-20" />
                                    </div>
                                    <div className="flex-1 p-1.5 flex flex-col gap-1">
                                      <div className="h-4 rounded-[3px] bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.06]" />
                                      <div className="flex-1 grid grid-cols-2 gap-1">
                                        <div className="rounded-[3px] bg-black/[0.04] dark:bg-white/[0.06]" />
                                        <div className="rounded-[3px] bg-sky-500/15 border border-sky-500/20" />
                                      </div>
                                    </div>
                                  </div>
                                ) : appId === 'store' ? (
                                  <div className="flex-1 p-1.5 flex flex-col gap-1">
                                    <div className="h-6 rounded-[3px] bg-gradient-to-r from-[#0078d4]/30 to-[#38bdf8]/25 border border-sky-500/20" />
                                    <div className="flex-1 grid grid-cols-3 gap-1">
                                      <div className="rounded-[2px] bg-black/[0.05] dark:bg-white/[0.07]" />
                                      <div className="rounded-[2px] bg-black/[0.05] dark:bg-white/[0.07]" />
                                      <div className="rounded-[2px] bg-black/[0.05] dark:bg-white/[0.07]" />
                                    </div>
                                  </div>
                                ) : appId === 'taskmgr' ? (
                                  <div className="flex-1 p-1.5 flex flex-col gap-1">
                                    <div className="flex-1 rounded-[3px] border border-sky-500/30 bg-sky-500/10 flex items-end px-1 pb-1 gap-0.5">
                                      {[35, 52, 48, 70, 62, 78, 55, 64].map((h, i) => (
                                        <div key={i} className="flex-1 rounded-t-[1px] bg-sky-500/65" style={{ height: `${h}%` }} />
                                      ))}
                                    </div>
                                    <div className="h-2.5 flex gap-1">
                                      <div className="flex-1 rounded-[2px] bg-black/[0.05] dark:bg-white/[0.07]" />
                                      <div className="flex-1 rounded-[2px] bg-emerald-500/20" />
                                    </div>
                                  </div>
                                ) : appId === 'photos' ? (
                                  <div className="flex-1 p-1.5 grid grid-cols-3 gap-1">
                                    <div className="col-span-2 rounded-[3px] bg-gradient-to-br from-sky-400/35 to-indigo-500/35" />
                                    <div className="flex flex-col gap-1">
                                      <div className="flex-1 rounded-[2px] bg-amber-400/30" />
                                      <div className="flex-1 rounded-[2px] bg-emerald-400/30" />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex-1 flex flex-col items-center justify-center gap-1.5 p-2 relative">
                                    <div className="w-full flex items-center justify-center">
                                      {renderAppIcon(displayIconName, 26)}
                                    </div>
                                    <div className="w-20 h-1 rounded-full bg-black/[0.08] dark:bg-white/[0.1]" />
                                    <div className="w-12 h-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06]" />
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          className={`px-2.5 py-1.5 rounded-[6px] border win11-acrylic shadow-[0_6px_18px_rgba(0,0,0,0.18)] text-[11.5px] font-normal whitespace-nowrap pointer-events-none ${
                            isDark
                              ? 'border-white/[0.11] text-neutral-100'
                              : 'border-black/[0.09] text-neutral-800'
                          }`}
                        >
                          {displayAppTitle}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  ref={(el) => {
                    buttonRefs.current[appId] = el;
                  }}
                  type="button"
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  data-taskbar-app={appId}
                  data-taskbar-dragging={isDragging ? 'true' : undefined}
                  data-taskbar-multi-window={indicator.isMultiWindowStack ? 'true' : undefined}
                  onPointerDown={(e) => handleTaskbarIconPointerDown(appId, e)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setHoveredAppId(null);
                    setTaskbarContextMenu({ kind: 'app', x: e.clientX, appId });
                  }}
                  onClick={() => {
                    if (suppressTaskbarClickRef.current) {
                      suppressTaskbarClickRef.current = false;
                      return;
                    }
                    if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
                    setHoveredAppId(null);
                    if (isOpen) {
                      const activeWin = matchingWins.find(
                        (w) => w.id === activeWindowId && !w.isMinimized
                      );
                      if (activeWin) {
                        triggerBounce(appId, 'minimize');
                        onToggleMinimizeWindow(activeWin.id);
                      } else {
                        const primary = matchingWins[matchingWins.length - 1];
                        triggerBounce(appId, 'launch');
                        onToggleMinimizeWindow(primary.id);
                      }
                    } else {
                      triggerBounce(appId, 'launch');
                      onLaunchOrFocusApp(appId);
                    }
                  }}
                  onMouseMove={isAnyDragging ? undefined : handleFluentRevealMove}
                  className={`group relative w-10 h-10 rounded-[4px] border border-transparent flex items-center justify-center touch-none select-none outline-none focus:outline-none focus-visible:outline-none cursor-default ${
                    isSuppressingHighlight
                      ? 'win11-drag-no-highlight z-30 opacity-100 will-change-transform'
                      : isAnyDragging
                      ? 'pointer-events-none'
                      : 'win11-taskbar-hover win11-reveal'
                  } ${
                    pinVisual.showActivePlate ? activePillClass : ''
                  } ${
                    indicator.isMultiWindowStack && !isSuppressingHighlight ? 'win11-taskbar-multi-stack' : ''
                  }`}
                  title={displayAppTitle}
                  aria-label={displayAppTitle}
                >
                  <div
                    className={`relative z-10 pointer-events-none flex items-center justify-center transition-transform duration-120 ease-[cubic-bezier(0.1,0.9,0.2,1)] ${
                      pinVisual.pressScaleActive
                        ? 'scale-[0.86]'
                        : isDragging
                        ? 'scale-100 drop-shadow-[0_4px_10px_rgba(0,0,0,0.28)]'
                        : 'scale-100'
                    }`}
                  >
                    <div
                      ref={(el) => {
                        iconMotionRefs.current[appId] = el;
                      }}
                      className="pointer-events-none flex items-center justify-center will-change-transform"
                    >
                      {renderAppIcon(displayIconName, 24)}
                    </div>
                  </div>

                  {/* Authentic Windows 11 Taskbar Download Progress Overlay (Green Fill / Indeterminate / Paused / UAC Amber Pulse) */}
                  {(() => {
                    const progressVisual = resolveTaskbarProgressVisual(taskbarProgressMap[appId]);
                    if (!progressVisual.active || isSuppressingHighlight) return null;
                    if (progressVisual.mode === 'attention') {
                      return (
                        <span
                          data-testid={`taskbar-progress-${appId}`}
                          data-progress-state="attention"
                          className="absolute inset-0 rounded-[4px] pointer-events-none z-0 win11-taskbar-attention-flash"
                        />
                      );
                    }
                    if (progressVisual.mode === 'indeterminate') {
                      return (
                        <span
                          data-testid={`taskbar-progress-${appId}`}
                          data-progress-state="indeterminate"
                          className="absolute inset-0 rounded-[4px] overflow-hidden pointer-events-none z-0 bg-[#10893e]/12 dark:bg-[#16c60c]/16"
                        >
                          <span className="absolute bottom-0 left-0 h-[3px] w-1/2 rounded-full bg-[#06b025] dark:bg-[#16c60c] win11-taskbar-indeterminate-bar" />
                        </span>
                      );
                    }
                    const isPaused = progressVisual.mode === 'paused';
                    return (
                      <span
                        data-testid={`taskbar-progress-${appId}`}
                        data-progress-state={progressVisual.mode}
                        className="absolute inset-0 rounded-[4px] overflow-hidden pointer-events-none z-0"
                      >
                        <span
                          className={`absolute inset-y-0 left-0 transition-[width] duration-150 ease-out ${
                            isPaused
                              ? 'bg-amber-500/20 dark:bg-amber-400/22'
                              : 'bg-[#10893e]/20 dark:bg-[#16c60c]/24'
                          }`}
                          style={{ width: `${progressVisual.fillPct}%` }}
                        />
                        <span
                          className={`absolute bottom-0 left-0 h-[3px] transition-[width] duration-150 ease-out ${
                            isPaused
                              ? 'bg-amber-500 dark:bg-amber-400'
                              : 'bg-[#06b025] dark:bg-[#16c60c]'
                          }`}
                          style={{ width: `${progressVisual.fillPct}%` }}
                        />
                      </span>
                    );
                  })()}

                  {/* Official Windows 11 24H2 Running Pill Indicator (16px accent active / 6px neutral open) */}
                  {indicator.hasRunningPill && (
                    <span
                      data-taskbar-running-pill={appId}
                      data-pill-visible={pinVisual.showRunningPill ? 'true' : 'false'}
                      style={
                        indicator.isAccentPill
                          ? {
                              backgroundColor: isDark ? '#60CDFF' : 'var(--win-accent)',
                            }
                          : undefined
                      }
                      className={`absolute bottom-[1px] h-[3px] rounded-full win11-running-pill pointer-events-none ${
                        indicator.pillWidthClass
                      } ${
                        indicator.isAccentPill
                          ? ''
                          : 'win11-running-pill-inactive bg-neutral-600/85 dark:bg-neutral-400/90'
                      } ${
                        pinVisual.showRunningPill
                          ? 'win11-running-pill-visible'
                          : 'win11-running-pill-hidden'
                      }`}
                    />
                  )}
                </button>
              </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* Right Zone: Authentic Windows 11 24H2 System Tray */}
        <div
          data-testid="taskbar-system-tray"
          className={`flex items-center gap-[2px] shrink-0 text-neutral-900 dark:text-white h-full ${
            isCenter ? 'justify-self-end' : 'ml-auto'
          }`}
        >
          {/* Show Hidden Icons Chevron ^ + Anchored Windows 11 24H2 Compact Icon-Only Overflow */}
          <div className="relative flex items-center">
            {showHiddenIcons && (
              <div
                data-hidden-icons-flyout="true"
                data-testid="tray-hidden-icons-flyout"
                onClick={(e) => e.stopPropagation()}
                className={`absolute bottom-[52px] left-1/2 -translate-x-1/2 w-[138px] p-1.5 rounded-[8px] border z-[70] grid grid-cols-3 gap-0.5 win11-menu-pop ${flyoutPopoverBg}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onLaunchOrFocusApp('explorer', { initialFolderId: 'onedrive' });
                    setShowHiddenIcons(false);
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="OneDrive — Up to date"
                  aria-label="OneDrive"
                >
                  {renderAppIcon('onedrive', 18)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLaunchOrFocusApp('settings');
                    setShowHiddenIcons(false);
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Windows Security — No actions needed"
                  aria-label="Windows Security"
                >
                  <ShieldCheck size={17} className="text-emerald-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHiddenIcons(false);
                    onToggleQuickSettings();
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Bluetooth Devices"
                  aria-label="Bluetooth Devices"
                >
                  <Bluetooth size={17} className="text-[#0078d4] dark:text-[#60cdff]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHiddenIcons(false);
                    onToggleClipboard?.();
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Clipboard History (Win+V)"
                  aria-label="Clipboard History"
                >
                  {renderAppIcon('clipboard', 18)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHiddenIcons(false);
                    onOpenSnipping?.();
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Snipping Tool (Win+Shift+S)"
                  aria-label="Snipping Tool"
                >
                  {renderAppIcon('snipping', 18)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHiddenIcons(false);
                    onOpenGameBar?.();
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Game Bar (Win+G)"
                  aria-label="Game Bar"
                >
                  <Gamepad2 size={17} className="text-[#107c10] dark:text-[#52d152]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLaunchOrFocusApp('browser');
                    setShowHiddenIcons(false);
                  }}
                  className="w-10 h-10 flex items-center justify-center rounded-[4px] win11-tile-hover cursor-pointer"
                  title="Linwize Proxy Tunnel Active"
                  aria-label="Linwize Network"
                >
                  <Win11WifiIcon size={16} connected className="text-emerald-500" />
                </button>
              </div>
            )}
            <button
              type="button"
              data-testid="tray-hidden-icons"
              onClick={(e) => {
                e.stopPropagation();
                setShowHiddenIcons((v) => !v);
              }}
              className={`h-10 w-7 rounded-[4px] win11-taskbar-hover flex items-center justify-center cursor-pointer ${
                showHiddenIcons ? activePillClass : ''
              }`}
              title="Show hidden icons"
              aria-label="Show hidden icons"
            >
              <Win11ChevronUpIcon
                size={14}
                className={`transition-transform duration-150 ${showHiddenIcons ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {/* Quick Settings Action Pill (Clean Authentic Windows 11 Desktop Wi-Fi & Speaker) */}
          <button
            type="button"
            data-testid="tray-quick-settings"
            onClick={() => {
              closeTrayPopovers();
              onToggleQuickSettings();
            }}
            onWheel={(e) => {
              if (!onVolumeChange) return;
              const nextVol = stepWheelSetting(settings.volume, e.deltaY, 2, 6);
              if (nextVol !== settings.volume) {
                onVolumeChange(nextVol);
              }
            }}
            className={`h-10 flex items-center gap-[10px] px-2.5 rounded-[4px] win11-taskbar-hover cursor-default ${
              isQuickSettingsOpen ? activePillClass : ''
            }`}
            title={`${
              settings.airplaneMode
                ? 'Airplane mode: On'
                : settings.wifiEnabled === false
                ? 'Wi-Fi: Disconnected'
                : 'Wi-Fi: Connected'
            }\nSpeakers: ${Math.round(settings.volume)}% (Scroll to adjust)${
              batteryTooltip ? `\n${batteryTooltip}` : ''
            }`}
            aria-label={
              battery.hasBattery && battery.levelPercent !== null
                ? `Quick Settings (Wi-Fi, Volume, Battery ${battery.levelPercent}%)`
                : 'Quick Settings (Wi-Fi, Volume)'
            }
          >
            <Win11WifiIcon
              size={16}
              connected={settings.wifiEnabled !== false}
              airplaneMode={Boolean(settings.airplaneMode)}
            />
            <Win11SpeakerIcon size={16} volume={settings.volume} />
            {battery.hasBattery && battery.levelPercent !== null && (
              <span
                data-testid="tray-battery-indicator"
                className="flex items-center gap-1"
              >
                <Win11BatteryIcon
                  size={17}
                  level={battery.levelPercent}
                  charging={battery.charging}
                />
                <span className="text-[11px] leading-none font-medium tabular-nums">
                  {battery.levelPercent}%
                </span>
              </span>
            )}
          </button>

          {/* Date, Time & Conditional Windows 11 Notification Indicator */}
          <button
            type="button"
            data-testid="tray-clock-notifications"
            onClick={() => {
              closeTrayPopovers();
              onToggleCalendar();
            }}
            className={`h-10 flex items-center gap-2 pl-2.5 pr-2.5 rounded-[4px] win11-taskbar-hover cursor-default ${
              isCalendarOpen ? activePillClass : ''
            }`}
            title={focusSessionActive ? `Focus session active (${Math.floor(focusRemainingSeconds / 60)}:${String(focusRemainingSeconds % 60).padStart(2, '0')} remaining)` : 'Date, time, and notifications'}
            aria-label="Date, time, and notifications"
          >
            {focusSessionActive && (
              <span
                data-testid="tray-focus-badge"
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#0067c0]/15 dark:bg-[#60cdff]/20 text-[#0067c0] dark:text-[#60cdff] text-[10.5px] font-semibold tabular-nums"
              >
                <Timer size={11} />
                {Math.floor(focusRemainingSeconds / 60)}:{String(focusRemainingSeconds % 60).padStart(2, '0')}
              </span>
            )}
            <TaskbarClock
              use24Hour={Boolean(settings.use24HourFormat)}
              showSeconds={Boolean(settings.showSecondsInClock)}
            />
            <div className="relative flex items-center justify-center w-5 h-5">
              {!dndEnabled && unreadNotificationsCount > 0 ? (
                <span
                  style={{
                    backgroundColor: isDark ? '#60CDFF' : 'var(--win-accent)',
                    color: isDark ? '#111111' : '#ffffff',
                  }}
                  className="min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-semibold flex items-center justify-center tabular-nums leading-none"
                >
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              ) : (
                <Win11NotificationBellIcon
                  size={15}
                  unreadCount={unreadNotificationsCount}
                  dndEnabled={dndEnabled}
                />
              )}
            </div>
          </button>

          {/* Far-right Windows 11 Show Desktop Sliver (flush to screen edge, reveals thin hairline only on hover) */}
          <button
            type="button"
            data-testid="show-desktop-sliver"
            onClick={() => {
              onAeroPeekChange?.(false);
              onShowDesktop();
            }}
            onMouseEnter={() => onAeroPeekChange?.(true)}
            onMouseLeave={() => onAeroPeekChange?.(false)}
            className={`group/peek relative w-[8px] h-12 flex items-center justify-center hover:bg-black/[0.045] dark:hover:bg-white/[0.07] transition-colors duration-75 cursor-pointer -mr-3 ${
              isFloatingTaskbar ? 'rounded-r-[14px]' : ''
            }`}
            title="Show desktop (Win+D)"
            aria-label="Show Desktop"
          >
            <span className="w-[1px] h-[18px] bg-transparent group-hover/peek:bg-neutral-500/65 dark:group-hover/peek:bg-white/55 transition-colors" />
          </button>
        </div>
      </footer>
    </>
  );
};
