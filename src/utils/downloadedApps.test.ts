import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDownloadableUrl,
  extractFilenameFromHeadersOrUrl,
  parseDownloadedPackage,
  serializeDownloadFileContent,
  parseDownloadFileContent,
  buildCustomAppSlug,
  formatFileSize,
} from './downloadedApps';
import {
  canUninstallShortcut,
  extractCustomAppId,
  isAppBuiltInProtected,
  isCustomDownloadedAppId,
} from './appManagement';
import { getDeletableShortcutIds, isPointerOverTargetRect } from './desktopLayout';
import { VirtualFileSystem } from './fileSystem';

test('isDownloadableUrl recognizes installers, archives, documents, and download query flags', () => {
  assert.equal(isDownloadableUrl('https://discord.com/api/downloads/distributions/app/installers/latest/DiscordSetup.exe'), true);
  assert.equal(isDownloadableUrl('https://code.visualstudio.com/files/VSCodeUserSetup-x64-1.95.2.exe'), true);
  assert.equal(isDownloadableUrl('https://example.org/releases/app-v2.0.msi'), true);
  assert.equal(isDownloadableUrl('https://example.org/pack/assets.zip'), true);
  assert.equal(isDownloadableUrl('https://example.org/get?id=42&download=1'), true);
  assert.equal(isDownloadableUrl('https://en.wikipedia.org/wiki/Windows_11'), false);
});

test('extractFilenameFromHeadersOrUrl prefers RFC5987 and quoted Content-Disposition filenames', () => {
  assert.equal(
    extractFilenameFromHeadersOrUrl(
      'https://cdn.example.com/download?id=99',
      'attachment; filename="CoolApp_Setup_2.1.exe"'
    ),
    'CoolApp_Setup_2.1.exe'
  );
  assert.equal(
    extractFilenameFromHeadersOrUrl(
      'https://cdn.example.com/download?id=99',
      "attachment; filename*=UTF-8''My%20App%20Installer.msi"
    ),
    'My App Installer.msi'
  );
  assert.equal(
    extractFilenameFromHeadersOrUrl('https://github.com/org/repo/releases/download/v1.4/GameStudio-x64.exe'),
    'GameStudio-x64.exe'
  );
});

test('parseDownloadedPackage resolves popular apps and arbitrary website installers cleanly', () => {
  const discord = parseDownloadedPackage('DiscordSetup.exe', undefined, 'https://discord.com/download');
  assert.equal(discord.kind, 'installer');
  assert.equal(discord.appName, 'Discord');
  assert.equal(discord.launchUrl, 'https://discord.com/app');

  const custom = parseDownloadedPackage(
    'PixelForge-Setup-v2.4.1-win64.exe',
    undefined,
    'https://pixelforge.example/download',
    'https://cdn.pixelforge.example/PixelForge-Setup-v2.4.1-win64.exe',
    'application/x-msdownload',
    45_200_000
  );
  assert.equal(custom.kind, 'installer');
  assert.equal(custom.appName, 'Pixel Forge');
  assert.equal(custom.version, '2.4.1');
  assert.equal(custom.publisher, 'pixelforge.example Publisher');
  assert.equal(custom.launchUrl, 'https://pixelforge.example/download');
  assert.equal(custom.sizeLabel, '43.1 MB');
});

test('serializeDownloadFileContent and parseDownloadFileContent round-trip metadata cleanly', () => {
  const serialized = serializeDownloadFileContent(
    {
      fileName: 'DemoApp.exe',
      appName: 'Demo App',
      launchUrl: 'https://demo.example',
      kind: 'installer',
      sizeBytes: 2048,
    },
    'Installer manifest body'
  );
  const parsed = parseDownloadFileContent(serialized);
  assert.equal(parsed.meta?.appName, 'Demo App');
  assert.equal(parsed.meta?.launchUrl, 'https://demo.example');
  assert.equal(parsed.body, 'Installer manifest body');
});

test('buildCustomAppSlug and formatFileSize format cleanly', () => {
  assert.equal(buildCustomAppSlug('Visual Studio Code!'), 'custom-app-visual-studio-code');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(15 * 1024 * 1024), '15.0 MB');
});

test('downloaded web apps are never treated as protected system apps and can be deleted', () => {
  assert.equal(isCustomDownloadedAppId('custom-app-discord'), true);
  assert.equal(isCustomDownloadedAppId('sc-custom-app-discord'), true);
  assert.equal(isCustomDownloadedAppId('sc-settings'), false);

  assert.equal(extractCustomAppId('sc-custom-app-discord'), 'custom-app-discord');
  assert.equal(extractCustomAppId('custom-app-discord'), 'custom-app-discord');
  assert.equal(extractCustomAppId('sc-blender'), null);

  assert.equal(isAppBuiltInProtected('custom-app-discord'), false);
  assert.equal(isAppBuiltInProtected('sc-custom-app-discord'), false);
  assert.equal(canUninstallShortcut('sc-custom-app-discord'), true);

  assert.equal(isAppBuiltInProtected('sc-settings'), true);
  assert.equal(canUninstallShortcut('sc-settings'), false);
  assert.equal(canUninstallShortcut('sc-recycle'), false);
});

test('Drag-to-Recycle-Bin hit testing and deletable shortcut filtering work accurately', () => {
  const binRect = { left: 12, top: 12, right: 96, bottom: 100 };
  assert.equal(isPointerOverTargetRect(50, 50, binRect, 8), true);
  assert.equal(isPointerOverTargetRect(6, 50, binRect, 8), true);
  assert.equal(isPointerOverTargetRect(200, 200, binRect, 8), false);
  assert.equal(isPointerOverTargetRect(50, 50, null, 8), false);

  const deletable = getDeletableShortcutIds(
    ['sc-recycle', 'sc-settings', 'sc-blender', 'sc-custom-app-discord', 'sc-welcome'],
    canUninstallShortcut
  );
  assert.deepEqual(deletable, ['sc-blender', 'sc-custom-app-discord', 'sc-welcome']);
});

test('VirtualFileSystem trashCustomApp moves downloaded app to Recycle Bin and restoreFromRecycleBin restores it', () => {
  const fs = new VirtualFileSystem();
  const folder = fs.createFolder('program-files', 'Discord');
  fs.createFile(folder.id, 'Discord.exe', 'binary');

  const entry = fs.trashCustomApp({
    id: 'custom-app-discord',
    name: 'Discord',
    publisher: 'Discord Inc.',
    version: '1.0.9168',
    launchUrl: 'https://discord.com/app',
    installDir: 'C:\\Program Files\\Discord',
    accentColor: '#5865F2',
    iconLetter: 'D',
    sizeLabel: '112.4 MB',
    sizeBytes: 117_860_000,
    installedAt: '11/20/2026',
    showOnDesktop: true,
  });

  assert.equal(entry.parentId, 'recyclebin');
  assert.equal(entry.customAppData?.id, 'custom-app-discord');
  assert.equal(
    fs.getChildren('program-files').some((c) => c.name === 'Discord'),
    false
  );
  assert.equal(
    fs.getChildren('recyclebin').some((c) => c.id === entry.id),
    true
  );

  const restored = fs.restoreFromRecycleBin(entry.id);
  assert.equal(restored, true);
  assert.equal(
    fs.getChildren('recyclebin').some((c) => c.id === entry.id),
    false
  );
});
