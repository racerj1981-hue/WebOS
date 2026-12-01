/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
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

interface AppInstallerModalProps {
  pkg: DownloadedPackageMeta;
  rawBody?: string;
  fs: VirtualFileSystem;
  isDark: boolean;
  onClose: () => void;
  onInstalledAndLaunch: (app: CustomInstalledApp) => void;
  onNotify?: (title: string, content: string) => void;
}

const INSTALL_STAGES = [
  'Verifying package signature & Windows 11 runtime...',
  'Extracting application files to C:\\Program Files...',
  'Registering Windows 11 AppX package & shortcuts...',
  'Finalizing installation...',
];

export const AppInstallerModal: React.FC<AppInstallerModalProps> = ({
  pkg,
  rawBody,
  fs,
  isDark,
  onClose,
  onInstalledAndLaunch,
  onNotify,
}) => {
  const [step, setStep] = useState<'ready' | 'installing' | 'done'>('ready');
  const [progress, setProgress] = useState<number>(0);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [createDesktopShortcut, setCreateDesktopShortcut] = useState<boolean>(true);
  const [launchWhenReady, setLaunchWhenReady] = useState<boolean>(true);
  const [installedApp, setInstalledApp] = useState<CustomInstalledApp | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'installing') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, onClose]);

  const startInstall = () => {
    setStep('installing');
    setProgress(8);
    setStageIndex(0);

    const checkpoints = [
      { delay: 160, pct: 32, stage: 1 },
      { delay: 380, pct: 66, stage: 2 },
      { delay: 620, pct: 92, stage: 3 },
      { delay: 820, pct: 100, stage: 3 },
    ];

    checkpoints.forEach((cp, idx) => {
      window.setTimeout(() => {
        setProgress(cp.pct);
        setStageIndex(cp.stage);
        if (idx === checkpoints.length - 1) {
          // Persist app in custom installed apps registry + C:\Program Files\<AppName>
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
          onNotify?.('App Installed', `${savedApp.name} is ready to run on Windows 11.`);
          if (launchWhenReady) {
            window.setTimeout(() => {
              onInstalledAndLaunch(savedApp);
            }, 340);
          }
        }
      }, cp.delay);
    });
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
    'Verified Web Download';

  return (
    <div
      data-testid="win11-app-installer"
      onClick={(e) => {
        if (e.target === e.currentTarget && step !== 'installing') onClose();
      }}
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
    >
      <div
        className={`w-full max-w-[496px] rounded-[10px] border shadow-[0_28px_72px_rgba(0,0,0,0.42)] overflow-hidden win11-menu-pop ${
          isDark
            ? 'bg-[#202020]/96 border-white/[0.12] text-neutral-100'
            : 'bg-[#f8f9fb]/98 border-black/[0.12] text-neutral-900'
        }`}
      >
        {/* Title bar */}
        <div
          className={`flex items-center justify-between h-[36px] pl-3.5 pr-1 border-b ${
            isDark ? 'border-white/[0.08] bg-[#1a1a1a]' : 'border-black/[0.06] bg-[#f1f3f6]'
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
              App Installer — {pkg.fileName}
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
              className="w-14 h-14 rounded-[12px] flex items-center justify-center text-white text-[24px] font-semibold shadow-md shrink-0 relative overflow-hidden"
              style={{
                background: `linear-gradient(145deg, ${pkg.accentColor}, ${pkg.accentColor}cc)`,
              }}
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
                {pkg.sizeLabel && (
                  <>
                    <span>•</span>
                    <span>{pkg.sizeLabel}</span>
                  </>
                )}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-[4px]">
                <ShieldCheck size={13} />
                <span>Windows 11 App Package • {sourceHost}</span>
              </div>
            </div>
          </div>

          {step === 'ready' && (
            <>
              <div
                className={`rounded-[8px] border p-3.5 space-y-2.5 text-[12px] ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.08]'
                    : 'bg-white border-black/[0.07]'
                }`}
              >
                <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300">
                  <HardDrive size={14} className="text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">
                    Install location: <span className="font-mono text-[11px]">C:\Program Files\{pkg.appName}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
                  <FolderOpen size={14} className="shrink-0" />
                  <span className="truncate">Source package: {pkg.fileName}</span>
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
            <div className="space-y-3 py-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-neutral-600 dark:text-neutral-300 truncate pr-2">
                  {INSTALL_STAGES[stageIndex]}
                </span>
                <span className="font-semibold tabular-nums">{progress}%</span>
              </div>
              <div className="h-[6px] w-full rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0067c0] dark:bg-[#4cc2ff] transition-[width] duration-200 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {step === 'done' && (
            <div
              className={`rounded-[8px] border p-3.5 flex items-center gap-3 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/25'
                  : 'bg-emerald-50 border-emerald-200/80'
              }`}
            >
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="text-[12.5px] leading-snug">
                <div className="font-medium">{pkg.appName} was installed successfully.</div>
                <div className="text-neutral-500 dark:text-neutral-400 text-[11.5px] mt-0.5">
                  You can open it anytime from Desktop, Start Menu, or C:\Program Files\{pkg.appName}.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-6 py-3.5 border-t flex items-center justify-end gap-2.5 ${
            isDark ? 'border-white/[0.08] bg-[#1a1a1a]/90' : 'border-black/[0.06] bg-[#f1f3f6]/90'
          }`}
        >
          {step === 'ready' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-[5px] text-[12.5px] font-medium win11-control cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="installer-confirm-btn"
                onClick={startInstall}
                className="px-5 py-1.5 rounded-[5px] text-[12.5px] font-medium bg-[#0067c0] hover:bg-[#005fb2] active:bg-[#00539c] text-white shadow-sm transition-colors cursor-pointer"
              >
                Install
              </button>
            </>
          )}

          {step === 'installing' && (
            <button
              type="button"
              disabled
              className="px-4 py-1.5 rounded-[5px] text-[12.5px] font-medium opacity-50 win11-control cursor-default"
            >
              Installing...
            </button>
          )}

          {step === 'done' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-[5px] text-[12.5px] font-medium win11-control cursor-pointer"
              >
                Close
              </button>
              {installedApp && (
                <button
                  type="button"
                  data-testid="installer-launch-btn"
                  onClick={() => onInstalledAndLaunch(installedApp)}
                  className="px-5 py-1.5 rounded-[5px] text-[12.5px] font-medium bg-[#0067c0] hover:bg-[#005fb2] text-white shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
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
