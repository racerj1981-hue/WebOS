/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Win11PowerAction = 'shutdown' | 'restart' | 'sleep' | 'lock';

export interface ShutDownWindowsOption {
  value: Win11PowerAction;
  label: string;
  description: string;
}

export interface OpenAppSummary {
  id: string;
  appId: string;
  title: string;
}

export const SHUT_DOWN_WINDOWS_OPTIONS: readonly ShutDownWindowsOption[] = [
  {
    value: 'shutdown',
    label: 'Shut down',
    description: 'Closes all apps and turns off the PC.',
  },
  {
    value: 'restart',
    label: 'Restart',
    description: 'Closes all apps, turns off the PC, and then turns it on again.',
  },
  {
    value: 'sleep',
    label: 'Sleep',
    description:
      "The PC stays on but uses low power. Apps stay open so when the PC wakes up, you're instantly back to where you left off.",
  },
  {
    value: 'lock',
    label: 'Sign out',
    description: 'Closes your active session and returns to the Windows 11 lock screen.',
  },
];

export function getShutDownOptionByValue(value: Win11PowerAction): ShutDownWindowsOption {
  return (
    SHUT_DOWN_WINDOWS_OPTIONS.find((opt) => opt.value === value) || SHUT_DOWN_WINDOWS_OPTIONS[0]
  );
}

export function shouldShowClosingAppsScreen(
  openApps: readonly OpenAppSummary[],
  action: 'shutdown' | 'restart' | 'sleep' | 'off' | 'active'
): boolean {
  return (action === 'shutdown' || action === 'restart') && openApps.length > 0;
}

export function formatClosingAppsHeading(
  appCount: number,
  action: 'shutdown' | 'restart'
): string {
  const safeCount = Math.max(1, Math.floor(appCount));
  const appWord = safeCount === 1 ? 'app' : 'apps';
  const verb = action === 'restart' ? 'restarting' : 'shutting down';
  return `Closing ${safeCount} ${appWord} and ${verb}`;
}

export function getForceActionLabel(action: 'shutdown' | 'restart'): string {
  return action === 'restart' ? 'Restart anyway' : 'Shut down anyway';
}

export function getPowerCurtainStatusLabel(action: 'shutdown' | 'restart'): string {
  return action === 'restart' ? 'Restarting' : 'Shutting down';
}
