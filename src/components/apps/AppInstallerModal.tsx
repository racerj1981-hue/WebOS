/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  HardDrive,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CustomInstalledApp,
  DownloadedPackageMeta,
  installCustomApp,
} from '../../utils/downloadedApps';
import { VirtualFileSystem } from '../../utils/fileSystem';
import {
  buildInstallerExtractionSteps,
  emitTaskbarProgress,
  formatBytesCompact,
  formatTimeRemaining,
  parseSizeLabelToBytes,
  resolveInstallerStageForProgress,
} from '../../utils/win11AppDownloads';
import { dispatchWin11Effect } from '../../utils/win11Effects';

interface AppInstallerModalProps {
  pkg: DownloadedPackageMeta;
  rawBody?: string;
  fs: VirtualFileSystem;
  isDark: boolean;
  onClose: () => void;
  onInstalledAndLaunch: (app: CustomInstalledApp) => void;
  onNotify?: (title: string, content: string) => void;
}

/** Authentic 4-quadrant Windows 11 User Account Control (UAC) security shield */
const Win11UacShield: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
    <path
      d="M12 2L4 5.2V11.4C4 16.55 7.42 21.14 12 22.5C16.58 21.14 20 16.55 20 11.4V5.2L12 2Z"
      fill="#1e40af"
      stroke="#1e3a8a"
      strokeWidth="1.2"
    />
    <clipPath id="uac-shield-clip">
      <path d="M12 3.1L5.1 5.85V11.35C5.1 15.9 8.05 19.95 12 21.25C15.95 19.95 18.9 15.9 18.9 11.35V5.85L12 3.1Z" />
    </clipPath>
    <g clipPath="url(#uac-shield-clip)">
      <rect x="4" y="2.5" width="8" height="9.2" fill="#2563eb" />
      <rect x="12" y="2.5" width="8" height="9.2" fill="#facc15" />
      <rect x="4" y="11.7" width="8" height="10.3" fill="#facc15" />
      <rect x="12" y="11.7" width="8" height="10.3" fill="#2563eb" />
    </g>
    <path
      d="M12 2.4L4.4 5.45V11.4C4.4 16.35 7.65 20.75 12 22.05C16.35 20.75 19.6 16.35 19.6 11.4V5.45L12 2.4Z"
      stroke="rgba(255,255,255,0.45)"
      strokeWidth="0.9"
    />
  </svg>
);

export const AppInstallerModal: React.FC<AppInstallerModalProps> = ({
  pkg,
  rawBody,
  fs,
  isDark,
  onClose,
  onInstalledAndLaunch,
  onNotify,
}) => {
  const [step, setStep] = useState<'uac' | 'ready' | 'installing' | 'done'>('uac');
  const [showUacDetails, setShowUacDetails] = useState<boolean>(false);
  const [showInstallDetails, setShowInstallDetails] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [createDesktopShortcut, setCreateDesktopShortcut] = useState<boolean>(true);
  const [launchWhenReady, setLaunchWhenReady] = useState<boolean>(true);
  const [installedApp, setInstalledApp] = useState<CustomInstalledApp | null>(null);
  const installTimerRef = useRef<number | null>(null);

  const installDir = `C:\\Program Files\\${pkg.appName}`;
  const totalBytes = useMemo(
    () => pkg.sizeBytes || parseSizeLabelToBytes(pkg.sizeLabel || '84 MB'),
    [pkg.sizeBytes, pkg.sizeLabel]
  );
  const extractionSteps = useMemo(
    () => buildInstallerExtractionSteps(pkg.appName, pkg.fileName, installDir),
    [pkg.appName, pkg.fileName, installDir]
  );
  const activeStage = useMemo(
    () => resolveInstallerStageForProgress(progress, extractionSteps),
    [progress, extractionSteps]
  );

  // Authentic Windows 11 taskbar UAC amber pulse + green installer progress overlay
  useEffect(() => {
    if (step === 'uac') {
      emitTaskbarProgress({ appId: 'explorer', progress: 100, state: 'attention' });
    } else if (step === 'installing') {
      emitTaskbarProgress({ appId: 'explorer', progress, state: 'normal' });
    } else {
      emitTaskbarProgress({ appId: 'explorer', progress: 0, state: 'none' });
    }
  }, [step, progress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'installing') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [step, onClose]);

  useEffect(() => {
    return () => {
      if (installTimerRef.current !== null) {
        window.clearInterval(installTimerRef.current);
        installTimerRef.current = null;
      }
      emitTaskbarProgress({ appId: 'explorer', progress: 0, state: 'none' });
    };
  }, []);

  const finishInstallation = () => {
    const savedApp = installCustomApp(pkg, {
      showOnDesktop: createDesktopShortcut,
      htmlContent: pkg.kind === 'html-app' ? rawBody : undefined,
    });
    try {
      const folder = fs.createFolder('program-files', savedApp.name);
      const exeName = `${savedApp.name.replace(/[^a-zA-Z0-9._-]+/g, '') || 'App'}.exe`;
      fs.createFile(
        folder.id,
        exeName,
        `<!--LINWIZE_DOWNLOAD_META:${JSON.stringify({
          ...pkg,
          installedAppId: savedApp.id,
        })}:LINWIZE_META_END-->\nInstalled Windows 11 App: ${savedApp.name}\nPublisher: ${savedApp.publisher}\nLaunch URL: ${savedApp.launchUrl || ''}`
      );
    } catch {}

    setInstalledApp(savedApp);
    setStep('done');
    dispatchWin11Effect({
      type: 'particles',
      kind: 'install-complete',
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.48,
    });
    onNotify?.('App Installed', `${savedApp.name} is ready to run on Windows 11.`);
    if (launchWhenReady) {
      window.setTimeout(() => {
        onInstalledAndLaunch(savedApp);
      }, 420);
    }
  };

  const startInstall = () => {
    setStep('installing');
    setProgress(5);

    if (installTimerRef.current !== null) {
      window.clearInterval(installTimerRef.current);
    }

    let current = 5;
    installTimerRef.current = window.setInterval(() => {
      current = Math.min(100, current + 6);
      setProgress(current);
      if (current >= 100) {
        if (installTimerRef.current !== null) {
          window.clearInterval(installTimerRef.current);
          installTimerRef.current = null;
        }
        finishInstallation();
      }
    }, 110);
  };

  const resolveExternalHost = (raw?: string): string => {
    if (!raw) return '';
    try {
      const u = new URL(raw);
      const proxyMatch = u.pathname.match(/^\/proxy\/(https?)\/([^/]+)/i);
      if (proxyMatch?.[2]) return proxyMatch[2].replace(/^www\./i, '');
      const host = u.hostname.replace(/^www\./i, '');
      if (host && host !== 'localhost' && host !== '127.0.0.1') return host;
    } catch {}
    return '';
  };

  const sourceHost =
    resolveExternalHost(pkg.launchUrl) ||
    resolveExternalHost(pkg.sourceUrl) ||
    resolveExternalHost(pkg.downloadUrl) ||
    'Verified Windows Package';

  const extractedBytes = Math.round((progress / 100) * totalBytes);
  const remainingBytes = Math.max(0, totalBytes - extractedBytes);
  const simulatedSpeedMbps = 44.2 + (progress % 7) * 1.4;

  // Step 1: Authentic Solid Windows 11 User Account Control (UAC) Prompt
  if (step === 'uac') {
    return (
      <div
        data-testid="win11-uac-dialog"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/55 p-4"
      >
        <div
          className={`w-full max-w-[468px] rounded-[8px] border shadow-[0_28px_72px_rgba(0,0,0,0.55)] overflow-hidden win11-menu-pop ${
            isDark
              ? 'bg-[#202020] border-[#424242] text-neutral-100'
              : 'bg-[#f3f3f3] border-[#c4c4c4] text-neutral-900'
          }`}
        >
          {/* Authentic Solid Blue UAC Security Banner */}
          <div className="bg-[#0067c0] dark:bg-[#005a9e] text-white px-5 pt-3.5 pb-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-[12px] font-medium">
                <Win11UacShield size={17} />
                <span>User Account Control</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close User Account Control"
                className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-[#c42b1c] transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <h2 className="text-[17px] font-semibold leading-snug">
              Do you want to allow this app to make changes to your device?
            </h2>
          </div>

          {/* Solid UAC Publisher & File Origin Body */}
          <div className="px-5 py-4 space-y-3.5 bg-white dark:bg-[#272727]">
            <div className="flex items-center gap-3.5">
              <div
                className="w-11 h-11 rounded-[8px] flex items-center justify-center text-white text-[18px] font-semibold shadow-sm shrink-0 overflow-hidden"
                style={{ backgroundColor: pkg.accentColor }}
              >
                {pkg.faviconUrl ? (
                  <img
                    src={pkg.faviconUrl}
                    alt={pkg.appName}
                    className="w-7 h-7 object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{pkg.iconLetter}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold truncate">{pkg.appName}</div>
                <div className="text-[11.5px] text-neutral-500 dark:text-neutral-400 truncate">
                  {pkg.fileName}
                </div>
              </div>
            </div>

            <div className="space-y-1 text-[12.5px]">
              <div>
                <span className="text-neutral-500 dark:text-neutral-400">Verified publisher: </span>
                <span className="font-medium">{pkg.publisher}</span>
              </div>
              <div>
                <span className="text-neutral-500 dark:text-neutral-400">File origin: </span>
                <span>Hard drive on this computer</span>
              </div>
            </div>

            <button
              type="button"
              data-testid="uac-details-toggle"
              onClick={() => setShowUacDetails((v) => !v)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0067c0] dark:text-[#60cdff] hover:underline cursor-pointer"
            >
              <span>{showUacDetails ? 'Hide details' : 'Show more details'}</span>
              {showUacDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {showUacDetails && (
              <div
                className={`rounded-[6px] border p-3 text-[11.5px] space-y-1.5 ${
                  isDark
                    ? 'bg-[#1e1e1e] border-[#3a3a3a] text-neutral-300'
                    : 'bg-[#f7f7f7] border-[#e2e2e2] text-neutral-700'
                }`}
              >
                <div className="font-mono break-all text-[11px]">
                  Program location: &quot;C:\Users\User\Downloads\{pkg.fileName}&quot;
                </div>
                <div>
                  Certificate: CN={pkg.publisher}, O=Windows Trusted Root Authority
                </div>
                <div>
                  Package size: {pkg.sizeLabel || formatBytesCompact(totalBytes)} • Version {pkg.version}
                </div>
              </div>
            )}
          </div>

          {/* Authentic Solid Windows 11 UAC Yes / No Action Footer */}
          <div
            className={`px-5 py-4 border-t grid grid-cols-2 gap-2.5 ${
              isDark ? 'bg-[#202020] border-[#353535]' : 'bg-[#f3f3f3] border-[#e0e0e0]'
            }`}
          >
            <button
              type="button"
              data-testid="uac-yes-btn"
              onClick={() => setStep('ready')}
              className="py-2 rounded-[4px] text-[13px] font-medium win11-accent-btn cursor-pointer flex items-center justify-center gap-2"
            >
              <Win11UacShield size={14} />
              <span>Yes</span>
            </button>
            <button
              type="button"
              data-testid="uac-no-btn"
              onClick={onClose}
              className="py-2 rounded-[4px] text-[13px] font-medium win11-control cursor-pointer"
            >
              No
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Steps 2-4: Authentic Solid Windows 11 App Installer / Setup Wizard
  return (
    <div
      data-testid="win11-app-installer"
      onClick={(e) => {
        if (e.target === e.currentTarget && step !== 'installing') onClose();
      }}
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/45 p-4"
    >
      <div
        className={`w-full max-w-[508px] rounded-[8px] border shadow-[0_28px_72px_rgba(0,0,0,0.48)] overflow-hidden win11-menu-pop ${
          isDark
            ? 'bg-[#202020] border-[#3d3d3d] text-neutral-100'
            : 'bg-[#f8f9fb] border-[#cccccc] text-neutral-900'
        }`}
      >
        {/* Solid Title Bar */}
        <div
          className={`flex items-center justify-between h-[36px] pl-3.5 pr-1 border-b ${
            isDark ? 'border-[#333333] bg-[#1a1a1a]' : 'border-[#e3e5e8] bg-[#eef0f3]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-4 h-4 rounded-[4px] flex items-center justify-center text-[10px] font-bold text-white shrink-0"
              style={{ backgroundColor: pkg.accentColor }}
            >
              {pkg.iconLetter}
            </span>
            <span className="text-[12px] font-medium truncate">
              Windows App Installer — {pkg.fileName}
            </span>
          </div>
          <button
            type="button"
            disabled={step === 'installing'}
            onClick={onClose}
            aria-label="Close installer"
            className="w-9 h-[30px] rounded-[4px] flex items-center justify-center hover:bg-[#c42b1c] hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* App Header */}
          <div className="flex items-start gap-4">
            <div
              className="w-14 h-14 rounded-[12px] flex items-center justify-center text-white text-[24px] font-semibold shadow-sm shrink-0 relative overflow-hidden"
              style={{ backgroundColor: pkg.accentColor }}
            >
              {pkg.faviconUrl ? (
                <img
                  src={pkg.faviconUrl}
                  alt={pkg.appName}
                  className="w-8 h-8 object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <span>{pkg.iconLetter}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[18px] font-semibold leading-tight truncate">
                {step === 'done'
                  ? `${pkg.appName} installed`
                  : step === 'installing'
                  ? `Installing ${pkg.appName}...`
                  : `Install ${pkg.appName}?`}
              </div>
              <div className="text-[12px] text-neutral-500 dark:text-neutral-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>Publisher: {pkg.publisher}</span>
                <span>•</span>
                <span>Version {pkg.version}</span>
                <span>•</span>
                <span>{pkg.sizeLabel || formatBytesCompact(totalBytes)}</span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-[4px]">
                <ShieldCheck size={13} />
                <span>Verified Windows 11 Package • {sourceHost}</span>
              </div>
            </div>
          </div>

          {step === 'ready' && (
            <>
              <div
                className={`rounded-[8px] border p-3.5 space-y-2.5 text-[12px] ${
                  isDark
                    ? 'bg-[#2a2a2a] border-[#3d3d3d]'
                    : 'bg-white border-[#e2e2e2]'
                }`}
              >
                <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200">
                  <HardDrive size={14} className="text-[#0067c0] dark:text-[#60cdff] shrink-0" />
                  <span className="truncate">
                    Install location:{' '}
                    <span className="font-mono text-[11px]">{installDir}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
                  <FolderOpen size={14} className="shrink-0" />
                  <span className="truncate">
                    Source package: C:\Users\User\Downloads\{pkg.fileName}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-[12.5px]">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createDesktopShortcut}
                    onChange={(e) => setCreateDesktopShortcut(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0067c0]"
                  />
                  <span>Create a Desktop shortcut &amp; Start Menu entry</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={launchWhenReady}
                    onChange={(e) => setLaunchWhenReady(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0067c0]"
                  />
                  <span>Launch {pkg.appName} when ready</span>
                </label>
              </div>
            </>
          )}

          {step === 'installing' && (
            <div className="space-y-3 py-1">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-neutral-700 dark:text-neutral-200 font-medium truncate">
                  {activeStage.currentLabel}
                </span>
                <span className="font-semibold tabular-nums shrink-0 text-[#069420] dark:text-[#2bd64a]">
                  {progress}%
                </span>
              </div>

              {/* Authentic Windows 11 Green Shimmering Installer Progress Bar */}
              <div
                data-testid="installer-green-progress"
                className={`h-[14px] w-full rounded-[3px] border overflow-hidden ${
                  isDark
                    ? 'bg-[#2a2a2a] border-[#3d3d3d]'
                    : 'bg-[#e6e6e6] border-[#bcbcbc]'
                }`}
              >
                <div
                  className="h-full win11-installer-green-bar transition-[width] duration-150 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px] text-neutral-600 dark:text-neutral-300 tabular-nums">
                <span>
                  {formatBytesCompact(extractedBytes)} of {formatBytesCompact(totalBytes)} ({simulatedSpeedMbps.toFixed(1)} MB/s)
                </span>
                <span>{formatTimeRemaining(remainingBytes, simulatedSpeedMbps)}</span>
              </div>

              <button
                type="button"
                data-testid="installer-details-toggle"
                onClick={() => setShowInstallDetails((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11.5px] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                {showInstallDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                <span>{showInstallDetails ? 'Fewer details' : 'More details'}</span>
              </button>

              {showInstallDetails && (
                <div
                  data-testid="installer-extraction-log"
                  className={`h-[94px] overflow-y-auto rounded-[6px] border p-2.5 font-mono text-[10.5px] leading-relaxed space-y-0.5 ${
                    isDark
                      ? 'bg-[#181818] border-[#353535] text-neutral-300'
                      : 'bg-white border-[#e0e0e0] text-neutral-600'
                  }`}
                >
                  {activeStage.completedLog.map((line, i) => (
                    <div key={i} className="truncate">
                      [{i + 1}/{extractionSteps.length}] {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 'done' && (
            <div
              className={`rounded-[8px] border p-3.5 flex items-center gap-3 ${
                isDark
                  ? 'bg-[#1d3026] border-[#2c523c]'
                  : 'bg-[#eefaf3] border-[#bfe8cf]'
              }`}
            >
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="text-[12.5px] leading-snug">
                <div className="font-medium">{pkg.appName} was installed successfully.</div>
                <div className="text-neutral-600 dark:text-neutral-300 text-[11.5px] mt-0.5">
                  You can open it anytime from Desktop, Start Menu, or {installDir}.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Solid Footer */}
        <div
          className={`px-6 py-3.5 border-t flex items-center justify-end gap-2.5 ${
            isDark ? 'border-[#333333] bg-[#1a1a1a]' : 'border-[#e3e5e8] bg-[#eef0f3]'
          }`}
        >
          {step === 'ready' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-[4px] text-[12.5px] font-medium win11-control cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="installer-confirm-btn"
                onClick={startInstall}
                className="px-5 py-1.5 rounded-[4px] text-[12.5px] font-medium win11-accent-btn cursor-pointer"
              >
                Install
              </button>
            </>
          )}

          {step === 'installing' && (
            <button
              type="button"
              disabled
              className="px-4 py-1.5 rounded-[4px] text-[12.5px] font-medium opacity-55 win11-control cursor-default"
            >
              Installing...
            </button>
          )}

          {step === 'done' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-[4px] text-[12.5px] font-medium win11-control cursor-pointer"
              >
                Close
              </button>
              {installedApp && (
                <button
                  type="button"
                  data-testid="installer-launch-btn"
                  onClick={() => onInstalledAndLaunch(installedApp)}
                  className="px-5 py-1.5 rounded-[4px] text-[12.5px] font-medium win11-accent-btn flex items-center gap-1.5 cursor-pointer"
                >
                  <Play size={13} className="fill-current" />
                  Launch
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
