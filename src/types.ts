/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AppId =
  | 'explorer'
  | 'browser'
  | 'cmd'
  | 'settings'
  | 'notepad'
  | 'calc'
  | 'store'
  | 'taskmgr'
  | 'three3d'
  | 'blender'
  | 'paint'
  | 'photos'
  | 'clock'
  | 'stickynotes'
  | 'chat'
  | 'webapp';

export type SnapMode =
  | 'left'
  | 'right'
  | 'left-wide'
  | 'right-narrow'
  | 'left-third'
  | 'center-third'
  | 'right-third'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'max';

export interface AppWindow {
  id: string;
  appId: AppId;
  title: string;
  iconName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  snapZone?: SnapMode | null;
  restoreBounds?: { x: number; y: number; width: number; height: number };
  desktopId?: string;
  params?: Record<string, any>;
}

export interface AppDefinition {
  id: AppId;
  title: string;
  iconName: string;
  pinned: boolean;
  category: 'Productivity' | 'System' | 'Tools' | 'Utilities';
  defaultWidth: number;
  defaultHeight: number;
}

export type ThemeMode = 'light' | 'dark';

export type TaskbarAlignment = 'center' | 'left';

export type TaskbarStyle = 'edge' | 'floating';

export type GlassMaterial = 'mica' | 'crystal';

export interface AccentColor {
  name: string;
  hex: string;
  textColor: string;
  activeBg: string;
  ring: string;
}

export type PerformancePreset = 'balanced' | 'boost' | 'ultra' | 'custom';

export interface SystemSettings {
  theme: ThemeMode;
  accentColor: string; // hex
  wallpaper: string;
  taskbarAlignment: TaskbarAlignment;
  taskbarStyle?: TaskbarStyle;
  glassMaterial?: GlassMaterial;
  soundsEnabled: boolean;
  nightLight: boolean;
  volume: number;
  brightness: number;
  scale: number;
  showWidgetsButton: boolean;
  showTaskViewButton: boolean;
  showSearchButton: boolean;
  autoHideTaskbar: boolean;
  animationsEnabled?: boolean;
  transparencyEnabled?: boolean;
  fpsBoost?: boolean;
  performancePreset?: PerformancePreset;
  reduceBlur?: boolean;
  reduceAnimations?: boolean;
  reduceShadows?: boolean;
  suspendBackgroundTabs?: boolean;
  reduceWallpaperEffects?: boolean;
  reduceBackgroundRefresh?: boolean;
  wifiEnabled?: boolean;
  airplaneMode?: boolean;
  // Editable Windows 11 System, Account, Network, Devices, Apps, Time, Gaming, Accessibility, Privacy & Update settings
  deviceName?: string;
  accountName?: string;
  accountEmail?: string;
  lockPin?: string;
  oneDriveSync?: boolean;
  nightLightStrength?: number;
  doNotDisturb?: boolean;
  powerMode?: 'efficiency' | 'balanced' | 'performance';
  screenTimeoutMinutes?: number;
  soundOutputDevice?: string;
  storageSenseEnabled?: boolean;
  tempFilesCleanedMb?: number;
  wifiNetworkName?: string;
  networkProfile?: 'private' | 'public';
  meteredConnection?: boolean;
  proxyEnabled?: boolean;
  proxyAddress?: string;
  bluetoothEnabled?: boolean;
  bluetoothDevices?: Record<string, boolean>;
  mousePrimaryButton?: 'left' | 'right';
  mouseSpeed?: number;
  touchpadTapToClick?: boolean;
  accentOnTaskbar?: boolean;
  defaultBrowser?: string;
  defaultEditor?: string;
  defaultPhotos?: string;
  startupApps?: Record<string, boolean>;
  use24HourFormat?: boolean;
  showSecondsInClock?: boolean;
  autoTimeZone?: boolean;
  timeZone?: string;
  displayLanguage?: string;
  gameModeEnabled?: boolean;
  gameBarEnabled?: boolean;
  capturesBackground?: boolean;
  textSizeScale?: number;
  highContrast?: boolean;
  defenderRealTime?: boolean;
  firewallEnabled?: boolean;
  locationServices?: boolean;
  cameraAccess?: boolean;
  micAccess?: boolean;
  findMyDevice?: boolean;
  autoUpdatesEnabled?: boolean;
  updatesPausedUntil?: string | null;
  lastUpdateCheckTime?: string;
  activeHoursStart?: string;
  activeHoursEnd?: string;
}

export interface DesktopShortcut {
  id: string;
  appId: AppId;
  name: string;
  iconName: string;
  targetFolderId?: string;
  targetFilePath?: string;
  launchUrl?: string;
  customAppId?: string;
}
