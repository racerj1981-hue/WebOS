/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface FSItem {
  id: string;
  name: string;
  type: 'file' | 'folder';
  itemKind?: 'file' | 'folder' | 'app';
  managedAppId?: string;
  appIconName?: string;
  parentId: string | null;
  content?: string;
  size?: number; // in bytes
  updatedAt: string;
  isCloud?: boolean;
  cloudSyncState?: 'synced' | 'local' | 'cloud-only';
  iconType?: string;
  originalParentId?: string | null;
  deletedFromPath?: string;
  deletedAt?: string;
  systemProtected?: boolean;
  customAppData?: CustomInstalledApp;
}

import { setManagedAppInstalled } from './appManagement';
import { clearShortcutCustomName } from './win11Features';
import {
  CustomInstalledApp,
  getCustomAppIconName,
  restoreCustomApp,
  uninstallCustomApp,
} from './downloadedApps';

export interface FileSystemState {
  items: Record<string, FSItem>;
  rootId: string;
}

const STORAGE_KEY = 'win11_virtual_fs_v1';

export const INITIAL_FS_ITEMS: Record<string, FSItem> = {
  'root': {
    id: 'root',
    name: 'C:',
    type: 'folder',
    parentId: null,
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'users': {
    id: 'users',
    name: 'Users',
    type: 'folder',
    parentId: 'root',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'windows-dir': {
    id: 'windows-dir',
    name: 'Windows',
    type: 'folder',
    parentId: 'root',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'system32-dir': {
    id: 'system32-dir',
    name: 'System32',
    type: 'folder',
    parentId: 'windows-dir',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'win-hosts': {
    id: 'win-hosts',
    name: 'drivers_etc_hosts.txt',
    type: 'file',
    parentId: 'system32-dir',
    content: '# Windows 11 Network Hosts\n127.0.0.1 localhost\n::1 localhost\n',
    size: 64,
    updatedAt: '2026-11-10 09:00',
    iconType: 'txt',
  },
  'win-ver-log': {
    id: 'win-ver-log',
    name: 'winver_build.txt',
    type: 'file',
    parentId: 'windows-dir',
    content: 'Microsoft Windows 11 Pro\nVersion 23H2 (OS Build 22631.3296)\nEdition: Workstation Fluent Shell',
    size: 98,
    updatedAt: '2026-11-10 09:00',
    iconType: 'txt',
  },
  'program-files': {
    id: 'program-files',
    name: 'Program Files',
    type: 'folder',
    parentId: 'root',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'pf-chrome': {
    id: 'pf-chrome',
    name: 'Google Chrome',
    type: 'folder',
    parentId: 'program-files',
    updatedAt: '2026-11-10 09:00',
  },
  'pf-chrome-readme': {
    id: 'pf-chrome-readme',
    name: 'chrome_linwize_config.json',
    type: 'file',
    parentId: 'pf-chrome',
    content: '{\n  "browser": "Google Chrome 124",\n  "proxy": "Linwize Tunnel v4",\n  "cloaking": true\n}',
    size: 86,
    updatedAt: '2026-11-10 09:00',
    iconType: 'json',
  },
  'pf-blender': {
    id: 'pf-blender',
    name: 'Blender Foundation',
    type: 'folder',
    parentId: 'program-files',
    updatedAt: '2026-11-10 09:00',
  },
  'recyclebin': {
    id: 'recyclebin',
    name: 'Recycle Bin',
    type: 'folder',
    parentId: null,
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'user': {
    id: 'user',
    name: 'User',
    type: 'folder',
    parentId: 'users',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'desktop': {
    id: 'desktop',
    name: 'Desktop',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'documents': {
    id: 'documents',
    name: 'Documents',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'downloads': {
    id: 'downloads',
    name: 'Downloads',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'pictures': {
    id: 'pictures',
    name: 'Pictures',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'music': {
    id: 'music',
    name: 'Music',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'videos': {
    id: 'videos',
    name: 'Videos',
    type: 'folder',
    parentId: 'user',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  'onedrive': {
    id: 'onedrive',
    name: 'OneDrive - Cloud',
    type: 'folder',
    parentId: 'user',
    isCloud: true,
    cloudSyncState: 'synced',
    updatedAt: '2026-11-10 09:00',
    systemProtected: true,
  },
  // Files on Desktop
  'file-welcome': {
    id: 'file-welcome',
    name: 'Welcome to Windows 11.txt',
    type: 'file',
    parentId: 'desktop',
    content: 'Welcome to the Windows 11 Online Emulator!\n\nFeatures available:\n- Fluent Design with Mica material and acrylic blur\n- Multi-window multitasking with snap layouts\n- Full File Explorer with Cloud Storage sync & local uploads\n- Unblocked Chrome Web Browser\n- Functional Command Prompt & PowerShell\n- Customizable Settings with Dark/Light mode and wallpapers\n- Desktop marquee selection and right-click context menu\n- Audio chime and sound effects\n- Taskbar customization and system tray flyouts\n\nEnjoy testing your Windows 11 desktop!',
    size: 512,
    updatedAt: '2026-11-10 09:15',
    iconType: 'txt',
  },
  'file-notes': {
    id: 'file-notes',
    name: 'Project Notes.txt',
    type: 'file',
    parentId: 'desktop',
    content: '1. Complete taskbar customization\n2. Verify cloud file sync\n3. Test unblocked proxy browser\n4. Confirm CMD commands (dir, ping, tree, tasklist)',
    size: 160,
    updatedAt: '2026-11-10 09:30',
    iconType: 'txt',
  },
  // Documents
  'file-doc1': {
    id: 'file-doc1',
    name: 'Quarterly Report 2026.txt',
    type: 'file',
    parentId: 'documents',
    content: 'Q4 2026 Financial Overview:\n- Revenue growth: +24%\n- Active cloud storage users: 1.2M\n- System uptime: 99.98%\n- Platform reliability: Grade A',
    size: 210,
    updatedAt: '2026-11-09 14:20',
    iconType: 'txt',
  },
  'file-todo': {
    id: 'file-todo',
    name: 'Weekly Goals.txt',
    type: 'file',
    parentId: 'documents',
    content: '- Review Fluent design tokens\n- Check linwize browser compatibility\n- Test terminal pipe commands\n- Customize desktop theme and accent',
    size: 145,
    updatedAt: '2026-11-08 11:00',
    iconType: 'txt',
  },
  // Downloads
  'file-guide': {
    id: 'file-guide',
    name: 'Browser_Tips.txt',
    type: 'file',
    parentId: 'downloads',
    content: 'Unblocked Web Browser:\nUse the built-in Chrome app to browse any URL or switch to reader mode to view unblocked content directly without web filters.',
    size: 180,
    updatedAt: '2026-11-07 16:45',
    iconType: 'txt',
  },
  'dl-vscode-setup': {
    id: 'dl-vscode-setup',
    name: 'VSCodeUserSetup-x64-1.95.2.exe',
    type: 'file',
    parentId: 'downloads',
    content:
      '<!--LINWIZE_DOWNLOAD_META:{"fileName":"VSCodeUserSetup-x64-1.95.2.exe","appName":"Visual Studio Code","publisher":"Microsoft Corporation","version":"1.95.2","kind":"installer","downloadUrl":"https://code.visualstudio.com/sha/download?build=stable&os=win32-x64-user","sourceUrl":"https://code.visualstudio.com","launchUrl":"https://vscode.dev","sizeBytes":98461280,"sizeLabel":"93.9 MB","accentColor":"#007ACC","iconLetter":"V","iconKey":"vscode"}:LINWIZE_META_END-->\nWindows 11 Application Installer Package\nApplication: Visual Studio Code\nPublisher: Microsoft Corporation\nVersion: 1.95.2',
    size: 98461280,
    updatedAt: '2026-11-10 09:40',
    iconType: 'exe',
  },
  // Pictures
  'file-pic-sample': {
    id: 'file-pic-sample',
    name: 'Bloom_Wallpaper_Notes.txt',
    type: 'file',
    parentId: 'pictures',
    content: 'Windows 11 Bloom signature light & dark 4K backdrop metadata.',
    size: 62,
    updatedAt: '2026-11-10 09:00',
    iconType: 'txt',
  },
  // Cloud files
  'file-cloud-shared': {
    id: 'file-cloud-shared',
    name: 'Cloud Shared Presentation.txt',
    type: 'file',
    parentId: 'onedrive',
    content: 'OneDrive Cloud Storage File\nStatus: Synced\nLocation: https://onedrive.live.com/my-files\nCollaborators: 3 team members\n\nAll changes in this file are backed up automatically.',
    size: 320,
    updatedAt: '2026-11-10 08:30',
    isCloud: true,
    cloudSyncState: 'synced',
    iconType: 'txt',
  },
  'file-cloud-backup': {
    id: 'file-cloud-backup',
    name: 'Backup_Manifest_2026.txt',
    type: 'file',
    parentId: 'onedrive',
    content: 'Cloud Backup Summary\nTotal files: 48 items\nUsed quota: 1.4 GB of 5.0 GB free cloud storage\nLast sync: Just now',
    size: 240,
    updatedAt: '2026-11-10 09:05',
    isCloud: true,
    cloudSyncState: 'synced',
    iconType: 'txt',
  },
  // Seeded Recycle Bin items (can be restored or emptied)
  'rb-old-notes': {
    id: 'rb-old-notes',
    name: 'Old_Sprint_Notes.txt',
    type: 'file',
    parentId: 'recyclebin',
    originalParentId: 'documents',
    deletedFromPath: 'C:\\Users\\User\\Documents',
    deletedAt: '2026-11-09 16:40',
    content: 'Legacy sprint checklist archived cleanly into the Recycle Bin.\nFeel free to restore or empty me anytime!',
    size: 108,
    updatedAt: '2026-11-09 16:40',
    iconType: 'txt',
  },
  'rb-temp-config': {
    id: 'rb-temp-config',
    name: 'Temp_Setup_Draft.txt',
    type: 'file',
    parentId: 'recyclebin',
    originalParentId: 'desktop',
    deletedFromPath: 'C:\\Users\\User\\Desktop',
    deletedAt: '2026-11-10 08:12',
    content: 'Draft setup manifest — moved to Recycle Bin.',
    size: 46,
    updatedAt: '2026-11-10 08:12',
    iconType: 'txt',
  },
};

export class VirtualFileSystem {
  private items: Record<string, FSItem>;

  constructor(initialData?: Record<string, FSItem>) {
    if (initialData) {
      this.items = Object.fromEntries(
        Object.entries(initialData).map(([k, v]) => [k, { ...v }])
      );
    } else {
      this.items = this.loadFromStorage();
    }
  }

  private loadFromStorage(): Record<string, FSItem> {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object' && parsed['root']) {
            // Non-destructively backfill any new system directories (Windows, Program Files, Recycle Bin)
            const merged = { ...parsed };
            for (const [key, item] of Object.entries(INITIAL_FS_ITEMS)) {
              if (!merged[key] && (item.systemProtected || item.id.startsWith('win-') || item.id.startsWith('pf-'))) {
                merged[key] = { ...item };
              }
            }
            return merged;
          }
        }
      } catch {
        // Fallback to initial
      }
    }
    return Object.fromEntries(
      Object.entries(INITIAL_FS_ITEMS).map(([k, v]) => [k, { ...v }])
    );
  }

  public saveToStorage(): void {
    if (typeof window !== 'undefined') {
      if (window.localStorage) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
        } catch {
          // storage quota exceeded or disabled
        }
      }
      try {
        window.dispatchEvent(new CustomEvent('win11-fs-changed'));
      } catch {}
    }
  }

  public getItems(): Record<string, FSItem> {
    return { ...this.items };
  }

  public getItem(id: string): FSItem | null {
    return this.items[id] || null;
  }

  public getChildren(parentId: string): FSItem[] {
    return Object.values(this.items).filter((item) => item.parentId === parentId);
  }

  public getItemByPath(pathStr: string): FSItem | null {
    const normalized = pathStr.trim().replace(/\\/g, '/').replace(/\/+/g, '/');
    if (normalized === '' || normalized === '/' || normalized.toUpperCase() === 'C:' || normalized.toUpperCase() === 'C:/') {
      return this.items['root'] || null;
    }
    if (normalized.toLowerCase() === 'recycle bin') {
      return this.items['recyclebin'] || null;
    }

    const clean = normalized.replace(/^C:\/?/i, '');
    const parts = clean.split('/').filter(Boolean);

    let current: FSItem | null = this.items['root'];
    for (const part of parts) {
      if (!current || current.type !== 'folder') return null;
      const children = this.getChildren(current.id);
      const match = children.find(
        (c) => c.name.toLowerCase() === part.toLowerCase()
      );
      if (!match) return null;
      current = match;
    }
    return current;
  }

  public getPath(itemId: string): string {
    if (itemId === 'recyclebin') return 'Recycle Bin';
    const parts: string[] = [];
    let curr: FSItem | null = this.items[itemId];
    while (curr && curr.parentId !== null) {
      parts.unshift(curr.name);
      curr = this.items[curr.parentId] || null;
    }
    if (parts.length === 0) return 'C:\\';
    return 'C:\\' + parts.join('\\');
  }

  public getBreadcrumbs(itemId: string): { id: string; name: string }[] {
    if (itemId === 'recyclebin') {
      return [{ id: 'recyclebin', name: 'Recycle Bin' }];
    }
    const crumbs: { id: string; name: string }[] = [];
    let curr: FSItem | null = this.items[itemId];
    while (curr) {
      crumbs.unshift({ id: curr.id, name: curr.name });
      curr = curr.parentId ? this.items[curr.parentId] || null : null;
    }
    return crumbs;
  }

  public createFile(
    parentId: string,
    name: string,
    content: string = '',
    isCloud: boolean = false
  ): FSItem {
    const id = 'file-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
    const item: FSItem = {
      id,
      name,
      type: 'file',
      parentId,
      content,
      size: typeof Blob !== 'undefined' ? new Blob([content]).size : content.length,
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      isCloud,
      cloudSyncState: isCloud ? 'synced' : undefined,
      iconType: name.split('.').pop()?.toLowerCase() || 'txt',
    };
    this.items[id] = item;
    this.saveToStorage();
    return item;
  }

  public createFolder(parentId: string, name: string, isCloud: boolean = false): FSItem {
    const id = 'folder-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
    const item: FSItem = {
      id,
      name,
      type: 'folder',
      parentId,
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      isCloud,
      cloudSyncState: isCloud ? 'synced' : undefined,
    };
    this.items[id] = item;
    this.saveToStorage();
    return item;
  }

  public updateFile(id: string, content: string): boolean {
    const item = this.items[id];
    if (!item || item.type !== 'file') return false;
    item.content = content;
    item.size = content.length;
    item.updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 16);
    this.saveToStorage();
    return true;
  }

  public renameItem(id: string, newName: string): boolean {
    const item = this.items[id];
    if (!item || item.systemProtected) return false;
    item.name = newName;
    item.updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 16);
    if (item.type === 'file') {
      item.iconType = newName.split('.').pop()?.toLowerCase() || 'txt';
    }
    this.saveToStorage();
    return true;
  }

  /**
   * Moves an item to Recycle Bin (or permanently deletes if already in Recycle Bin).
   */
  public moveToRecycleBin(id: string): boolean {
    const item = this.items[id];
    if (!item || item.systemProtected) return false;
    if (item.parentId === 'recyclebin') {
      return this.deleteItem(id);
    }
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
    item.originalParentId = item.parentId;
    item.deletedFromPath = item.parentId ? this.getPath(item.parentId) : 'C:\\';
    item.deletedAt = now;
    item.parentId = 'recyclebin';
    item.updatedAt = now;
    this.saveToStorage();
    return true;
  }

  public trashManagedApp(meta: {
    id: string;
    name: string;
    sizeBytes?: number;
    iconName: string;
    originalPath?: string;
  }): FSItem {
    const rbId = `rb-app-${meta.id}`;
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const entry: FSItem = {
      id: rbId,
      name: meta.name,
      type: 'file',
      itemKind: 'app',
      managedAppId: meta.id,
      appIconName: meta.iconName,
      parentId: 'recyclebin',
      originalParentId: 'program-files',
      deletedFromPath: meta.originalPath || 'C:\\Program Files\\WindowsApps',
      deletedAt: now,
      size: meta.sizeBytes ?? 1024 * 1024,
      updatedAt: now,
      iconType: 'app',
    };
    this.items[rbId] = entry;
    setManagedAppInstalled(meta.id, false);
    clearShortcutCustomName([meta.id, `sc-${meta.id}`]);
    this.saveToStorage();
    return entry;
  }

  public trashCustomApp(app: CustomInstalledApp): FSItem {
    const rbId = `rb-app-${app.id}`;
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const entry: FSItem = {
      id: rbId,
      name: app.name,
      type: 'file',
      itemKind: 'app',
      managedAppId: app.id,
      appIconName: getCustomAppIconName(app),
      parentId: 'recyclebin',
      originalParentId: 'program-files',
      deletedFromPath: app.installDir || 'C:\\Program Files',
      deletedAt: now,
      size: app.sizeBytes || 24 * 1024 * 1024,
      updatedAt: now,
      iconType: 'app',
      customAppData: { ...app },
    };
    this.items[rbId] = entry;
    // Remove matching Program Files subfolder if present
    const pfMatch = this.getChildren('program-files').find(
      (c) => c.type === 'folder' && c.name.toLowerCase() === app.name.toLowerCase()
    );
    if (pfMatch) {
      for (const child of this.getChildren(pfMatch.id)) {
        delete this.items[child.id];
      }
      delete this.items[pfMatch.id];
    }
    uninstallCustomApp(app.id);
    clearShortcutCustomName([app.id, `sc-${app.id}`]);
    this.saveToStorage();
    return entry;
  }

  public restoreFromRecycleBin(id: string): boolean {
    const item = this.items[id];
    if (!item || item.parentId !== 'recyclebin') return false;
    if (item.itemKind === 'app' && item.customAppData) {
      restoreCustomApp(item.customAppData);
      clearShortcutCustomName([item.customAppData.id, `sc-${item.customAppData.id}`]);
      delete this.items[id];
      this.saveToStorage();
      return true;
    }
    if (item.itemKind === 'app' && item.managedAppId) {
      setManagedAppInstalled(item.managedAppId, true);
      clearShortcutCustomName([item.managedAppId, `sc-${item.managedAppId}`]);
      delete this.items[id];
      this.saveToStorage();
      return true;
    }
    const targetParent =
      item.originalParentId && this.items[item.originalParentId]
        ? item.originalParentId
        : 'desktop';
    item.parentId = targetParent;
    item.originalParentId = undefined;
    item.deletedFromPath = undefined;
    item.deletedAt = undefined;
    item.updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 16);
    this.saveToStorage();
    return true;
  }

  public restoreAllFromRecycleBin(): number {
    const trashed = this.getChildren('recyclebin');
    let count = 0;
    for (const item of trashed) {
      if (this.restoreFromRecycleBin(item.id)) count++;
    }
    return count;
  }

  public emptyRecycleBin(): number {
    const trashed = this.getChildren('recyclebin');
    let count = 0;
    for (const item of trashed) {
      if (this.deleteItem(item.id)) count++;
    }
    return count;
  }

  public deleteItem(id: string): boolean {
    const item = this.items[id];
    if (!item || item.systemProtected || id === 'root' || id === 'user' || id === 'users') return false;

    const toDelete = new Set<string>([id]);
    const findChildren = (pid: string) => {
      for (const candidate of Object.values(this.items)) {
        if (candidate.parentId === pid) {
          toDelete.add(candidate.id);
          if (candidate.type === 'folder') {
            findChildren(candidate.id);
          }
        }
      }
    };
    if (item.type === 'folder') {
      findChildren(id);
    }

    for (const deleteId of toDelete) {
      delete this.items[deleteId];
    }
    this.saveToStorage();
    return true;
  }

  public search(query: string): FSItem[] {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    return Object.values(this.items).filter(
      (item) => item.name.toLowerCase().includes(q) && item.id !== 'root' && item.id !== 'recyclebin' && item.parentId !== 'recyclebin'
    );
  }

  public moveItem(id: string, newParentId: string): boolean {
    const item = this.items[id];
    const newParent = this.items[newParentId];
    if (!item || !newParent || newParent.type !== 'folder' || item.systemProtected || id === newParentId) return false;
    item.parentId = newParentId;
    item.updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 16);
    this.saveToStorage();
    return true;
  }

  public copyItem(id: string, newParentId: string): FSItem | null {
    const item = this.items[id];
    const newParent = this.items[newParentId];
    if (!item || !newParent || newParent.type !== 'folder') return null;

    if (item.type === 'file') {
      const copyName = item.name.includes('.')
        ? item.name.replace(/(\.[^.]+)$/, ' - Copy$1')
        : `${item.name} - Copy`;
      return this.createFile(newParentId, copyName, item.content || '', newParent.isCloud);
    } else {
      const copyFolder = this.createFolder(newParentId, `${item.name} - Copy`, newParent.isCloud);
      const children = this.getChildren(item.id);
      for (const child of children) {
        this.copyItem(child.id, copyFolder.id);
      }
      return copyFolder;
    }
  }

  public reset(): void {
    this.items = Object.fromEntries(
      Object.entries(INITIAL_FS_ITEMS).map(([k, v]) => [k, { ...v }])
    );
    this.saveToStorage();
  }
}
