export type StoreDownloadPhase =
  | 'starting'
  | 'acquiring'
  | 'downloading'
  | 'installing'
  | 'completed'
  | 'cancelled';

export interface StoreDownloadTask {
  appId: string;
  appName: string;
  publisher: string;
  iconName: string;
  totalBytes: number;
  downloadedBytes: number;
  progressPct: number;
  speedMbps: number;
  phase: StoreDownloadPhase;
  statusText: string;
  paused?: boolean;
  startedAt: number;
  completedAt?: number;
}

export interface CreateStoreDownloadInput {
  appId: string;
  appName: string;
  publisher: string;
  iconName: string;
  sizeLabel: string;
  now?: number;
}

export const WIN11_TASKBAR_PROGRESS_EVENT = 'win11-taskbar-progress';

export type TaskbarProgressState = 'none' | 'normal' | 'indeterminate' | 'paused' | 'attention';

export interface TaskbarProgressPayload {
  appId: string;
  progress: number;
  state: TaskbarProgressState;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

/**
 * Broadcasts Windows 11 taskbar button progress (green fill, indeterminate pulse, amber pause, or UAC attention).
 */
export function emitTaskbarProgress(payload: TaskbarProgressPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<TaskbarProgressPayload>(WIN11_TASKBAR_PROGRESS_EVENT, {
      detail: {
        appId: payload.appId,
        progress: Math.min(100, Math.max(0, Number.isFinite(payload.progress) ? payload.progress : 0)),
        state: payload.state,
      },
    })
  );
}

/**
 * Pure helper mapping taskbar progress payload to authentic Windows 11 taskbar overlay visual properties.
 */
export function resolveTaskbarProgressVisual(payload?: TaskbarProgressPayload): {
  active: boolean;
  mode: TaskbarProgressState;
  fillPct: number;
} {
  if (!payload || payload.state === 'none') {
    return { active: false, mode: 'none', fillPct: 0 };
  }
  const fillPct = Math.min(100, Math.max(0, Math.round(payload.progress)));
  return {
    active: true,
    mode: payload.state,
    fillPct,
  };
}

/**
 * Parses a human-readable package size like "145 MB" or "1.4 GB" into bytes.
 */
export function parseSizeLabelToBytes(sizeLabel: string): number {
  const match = String(sizeLabel || '')
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(KB|MB|GB|B)?$/i);
  if (!match) return 84 * MB;
  const value = parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return 84 * MB;
  const unit = (match[2] || 'MB').toUpperCase();
  if (unit === 'GB') return Math.round(value * GB);
  if (unit === 'KB') return Math.round(value * 1024);
  if (unit === 'B') return Math.round(value);
  return Math.round(value * MB);
}

/**
 * Creates a fresh Windows 11 Microsoft Store download task in its initial "Starting download..." phase.
 */
export function createStoreDownloadTask(input: CreateStoreDownloadInput): StoreDownloadTask {
  const totalBytes = parseSizeLabelToBytes(input.sizeLabel);
  return {
    appId: input.appId,
    appName: input.appName,
    publisher: input.publisher,
    iconName: input.iconName,
    totalBytes,
    downloadedBytes: 0,
    progressPct: 0,
    speedMbps: 0,
    phase: 'starting',
    statusText: 'Starting download...',
    paused: false,
    startedAt: input.now ?? Date.now(),
  };
}

/**
 * Toggles pause/resume on an active Store download task (matches real Windows 11 Store behavior).
 */
export function togglePauseStoreDownloadTask(task: StoreDownloadTask): StoreDownloadTask {
  if (task.phase === 'completed' || task.phase === 'cancelled' || task.phase === 'installing') {
    return task;
  }
  const nextPaused = !task.paused;
  return {
    ...task,
    paused: nextPaused,
    speedMbps: nextPaused ? 0 : task.speedMbps,
    statusText: nextPaused
      ? 'Paused'
      : task.phase === 'starting'
      ? 'Starting download...'
      : task.phase === 'acquiring'
      ? 'Acquiring license...'
      : 'Downloading...',
  };
}

/**
 * Deterministically advances a Store download task through authentic Windows 11 Microsoft Store stages:
 * Starting download -> Acquiring license -> Downloading -> Installing -> Installed.
 */
export function advanceStoreDownloadTask(
  task: StoreDownloadTask,
  deltaPct: number,
  speedMbps: number,
  now?: number
): StoreDownloadTask {
  if (task.phase === 'completed' || task.phase === 'cancelled' || task.paused) {
    return task;
  }

  const clampedDelta = Number.isFinite(deltaPct) ? Math.max(0, deltaPct) : 0;
  const nextPct = Math.min(100, Math.max(0, Math.round((task.progressPct + clampedDelta) * 10) / 10));
  const safeSpeed = Number.isFinite(speedMbps) ? Math.max(0, Math.round(speedMbps * 10) / 10) : 0;

  if (nextPct >= 100) {
    return {
      ...task,
      progressPct: 100,
      downloadedBytes: task.totalBytes,
      speedMbps: 0,
      phase: 'completed',
      statusText: 'Installed',
      paused: false,
      completedAt: now ?? Date.now(),
    };
  }

  if (nextPct < 8) {
    return {
      ...task,
      progressPct: nextPct,
      downloadedBytes: 0,
      speedMbps: 0,
      phase: 'starting',
      statusText: 'Starting download...',
    };
  }

  if (nextPct < 18) {
    return {
      ...task,
      progressPct: nextPct,
      downloadedBytes: 0,
      speedMbps: 0,
      phase: 'acquiring',
      statusText: 'Acquiring license...',
    };
  }

  if (nextPct < 86) {
    const downloadFraction = Math.min(1, Math.max(0, (nextPct - 18) / 68));
    return {
      ...task,
      progressPct: nextPct,
      downloadedBytes: Math.round(downloadFraction * task.totalBytes),
      speedMbps: safeSpeed,
      phase: 'downloading',
      statusText: 'Downloading...',
    };
  }

  return {
    ...task,
    progressPct: nextPct,
    downloadedBytes: task.totalBytes,
    speedMbps: 0,
    phase: 'installing',
    statusText: 'Installing...',
  };
}

/**
 * Cancels an in-flight Store download task.
 */
export function cancelStoreDownloadTask(task: StoreDownloadTask): StoreDownloadTask {
  if (task.phase === 'completed') return task;
  return {
    ...task,
    speedMbps: 0,
    paused: false,
    phase: 'cancelled',
    statusText: 'Cancelled',
  };
}

/**
 * Formats byte counts cleanly for Windows 11 Microsoft Store and Setup Wizard readouts.
 */
export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe >= GB) {
    return `${(safe / GB).toFixed(2)} GB`;
  }
  if (safe >= MB) {
    return `${(safe / MB).toFixed(1)} MB`;
  }
  if (safe >= 1024) {
    return `${Math.round(safe / 1024)} KB`;
  }
  return `${Math.round(safe)} B`;
}

/**
 * Formats live transfer telemetry like "48.2 MB of 145.0 MB • 34.8 MB/s".
 */
export function formatDownloadTransferText(
  downloadedBytes: number,
  totalBytes: number,
  speedMbps: number
): string {
  const clampedDownloaded = Math.min(Math.max(0, downloadedBytes), Math.max(0, totalBytes));
  const ratio = `${formatBytesCompact(clampedDownloaded)} of ${formatBytesCompact(totalBytes)}`;
  if (Number.isFinite(speedMbps) && speedMbps > 0.1) {
    return `${ratio} • ${speedMbps.toFixed(1)} MB/s`;
  }
  return ratio;
}

/**
 * Formats Windows 11-style estimated time remaining strings.
 */
export function formatTimeRemaining(remainingBytes: number, speedMbps: number): string {
  if (!Number.isFinite(remainingBytes) || remainingBytes <= 0) {
    return 'Finishing up...';
  }
  if (!Number.isFinite(speedMbps) || speedMbps <= 0.1) {
    return 'Calculating...';
  }
  const seconds = Math.ceil(remainingBytes / (speedMbps * MB));
  if (seconds <= 5) return 'About 5 seconds';
  if (seconds < 60) return `About ${seconds} seconds`;
  const mins = Math.ceil(seconds / 60);
  return mins === 1 ? 'About 1 minute' : `About ${mins} minutes`;
}

/**
 * Computes SVG stroke-dasharray circumference and stroke-dashoffset for the Windows 11 circular progress ring.
 */
export function computeCircularProgressStroke(
  progressPct: number,
  radius: number
): { circumference: number; dashOffset: number } {
  const safeRadius = Math.max(1, radius);
  const clamped = Math.min(100, Math.max(0, Number.isFinite(progressPct) ? progressPct : 0));
  const circumference = 2 * Math.PI * safeRadius;
  const dashOffset = circumference * (1 - clamped / 100);
  return {
    circumference: Math.round(circumference * 100) / 100,
    dashOffset: Math.round(dashOffset * 100) / 100,
  };
}

/**
 * Generates ordered, realistic Windows 11 Setup Wizard extraction & registration log lines.
 */
export function buildInstallerExtractionSteps(
  appName: string,
  fileName: string,
  installDir?: string
): string[] {
  const cleanName = (appName || 'Windows Application').trim();
  const safeDir =
    installDir && installDir.trim()
      ? installDir.trim()
      : `C:\\Program Files\\${cleanName.replace(/[\\/:*?"<>|]+/g, '') || 'App'}`;
  const cleanFile = (fileName || 'Setup.exe').trim();

  return [
    `Verifying Authenticode signature for ${cleanFile}...`,
    `Allocating installation directory ${safeDir}...`,
    `Extracting core runtime binaries and WinUI resources...`,
    `Writing Windows Registry entries (HKLM\\Software\\${cleanName})...`,
    `Registering AppX package manifest and file associations...`,
    `Creating Start Menu and Desktop shortcuts...`,
    `Finalizing Windows 11 installation for ${cleanName}...`,
  ];
}

/**
 * Maps a 0-100 installer wizard percentage to the active extraction step and accumulated log lines.
 */
export function resolveInstallerStageForProgress(
  progressPct: number,
  steps: string[]
): { activeStepIndex: number; currentLabel: string; completedLog: string[] } {
  if (!steps.length) {
    return { activeStepIndex: 0, currentLabel: 'Installing...', completedLog: [] };
  }
  const clamped = Math.min(100, Math.max(0, Number.isFinite(progressPct) ? progressPct : 0));
  const activeStepIndex = Math.min(
    steps.length - 1,
    Math.floor((clamped / 100) * steps.length)
  );
  return {
    activeStepIndex,
    currentLabel: steps[activeStepIndex],
    completedLog: steps.slice(0, activeStepIndex + 1),
  };
}
