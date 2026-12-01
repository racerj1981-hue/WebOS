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
  | 'invisiproxy'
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
