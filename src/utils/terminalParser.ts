/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VirtualFileSystem, FSItem } from './fileSystem';

export interface TerminalExecutionResult {
  output: string;
  newCwdId?: string;
  clearScreen?: boolean;
  action?: {
    type:
      | 'launch_app'
      | 'close_app'
      | 'change_theme'
      | 'set_color'
      | 'set_title'
      | 'set_env'
      | 'unset_env'
      | 'new_tab';
    payload: string;
    params?: Record<string, any>;
  };
}

export interface TerminalExecutionOptions {
  envVars?: Record<string, string>;
  commandHistory?: string[];
}

export const DEFAULT_ENV_VARS: Record<string, string> = {
  ALLUSERSPROFILE: 'C:\\ProgramData',
  APPDATA: 'C:\\Users\\User\\AppData\\Roaming',
  COMPUTERNAME: 'WINDOWS11-PC',
  ComSpec: 'C:\\Windows\\system32\\cmd.exe',
  HOMEDRIVE: 'C:',
  HOMEPATH: '\\Users\\User',
  LOCALAPPDATA: 'C:\\Users\\User\\AppData\\Local',
  NUMBER_OF_PROCESSORS: '8',
  OS: 'Windows_NT',
  Path: 'C:\\Windows\\system32;C:\\Windows;C:\\Windows\\System32\\Wbem;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\;C:\\Users\\User\\AppData\\Local\\Microsoft\\WindowsApps',
  PROCESSOR_ARCHITECTURE: 'AMD64',
  ProgramData: 'C:\\ProgramData',
  ProgramFiles: 'C:\\Program Files',
  SystemDrive: 'C:',
  SystemRoot: 'C:\\Windows',
  TEMP: 'C:\\Users\\User\\AppData\\Local\\Temp',
  TMP: 'C:\\Users\\User\\AppData\\Local\\Temp',
  USERDOMAIN: 'WINDOWS11-PC',
  USERNAME: 'User',
  USERPROFILE: 'C:\\Users\\User',
  windir: 'C:\\Windows',
};

const WIN_COLOR_HEX: Record<string, string> = {
  '0': '#0c0c0c',
  '1': '#0037da',
  '2': '#13a10e',
  '3': '#3a96dd',
  '4': '#c50f1f',
  '5': '#881798',
  '6': '#c19c00',
  '7': '#cccccc',
  '8': '#767676',
  '9': '#3b78ff',
  'a': '#16c60c',
  'b': '#61d6d6',
  'c': '#e74856',
  'd': '#b4009e',
  'e': '#f9f1a5',
  'f': '#f2f2f2',
};

export function parseCmdColorAttr(attr: string): { bg?: string; fg: string } | null {
  const clean = attr.trim().toLowerCase();
  if (!clean) return null;
  if (clean.length === 1 && WIN_COLOR_HEX[clean]) {
    return { fg: WIN_COLOR_HEX[clean] };
  }
  if (clean.length === 2 && WIN_COLOR_HEX[clean[0]] && WIN_COLOR_HEX[clean[1]] && clean[0] !== clean[1]) {
    return { bg: WIN_COLOR_HEX[clean[0]], fg: WIN_COLOR_HEX[clean[1]] };
  }
  return null;
}

/** Determine whether a hex color is perceptually light (for contrasting tab/UI foregrounds). */
export function isHexColorLight(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58;
}

/** Expand CMD (%VAR%) and PowerShell ($env:VAR) environment variables. */
export function expandEnvVars(
  input: string,
  envVars: Record<string, string>,
  cwdPath: string
): string {
  const lookup = (rawName: string): string | undefined => {
    const upper = rawName.toUpperCase();
    if (upper === 'CD') return cwdPath;
    if (upper === 'DATE') {
      return new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    }
    if (upper === 'TIME') return new Date().toLocaleTimeString();
    if (upper === 'RANDOM') return String(Math.floor(Math.random() * 32768));
    for (const [k, v] of Object.entries(envVars)) {
      if (k.toUpperCase() === upper) return v;
    }
    return undefined;
  };

  let expanded = input.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (full, name) => {
    const val = lookup(name);
    return val !== undefined ? val : full;
  });

  expanded = expanded.replace(/\$env:([A-Za-z_][A-Za-z0-9_]*)/gi, (_full, name) => {
    const val = lookup(name);
    return val !== undefined ? val : '';
  });

  return expanded;
}

/** Split command line respecting double quotes */
export function tokenizeCommandArgs(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (/\s/.test(ch) && !inQuotes) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

/** Split chained && commands respecting double quotes */
export function splitChainedCommands(input: string): string[] {
  const segments: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === '&' && input[i + 1] === '&') {
      if (current.trim()) segments.push(current.trim());
      current = '';
      i++;
    } else {
      current += ch;
    }
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

/** Resolve relative or absolute path in VirtualFileSystem */
export function resolveVfsPath(fs: VirtualFileSystem, cwdId: string, rawPath: string): FSItem | null {
  const cleaned = rawPath.trim().replace(/^"(.*)"$/, '$1');
  if (!cleaned || cleaned === '.') return fs.getItem(cwdId);
  if (cleaned === '\\' || cleaned === '/' || cleaned.toUpperCase() === 'C:' || cleaned.toUpperCase() === 'C:\\') {
    return fs.getItem('root');
  }
  if (/^c:[\\/]/i.test(cleaned)) {
    return fs.getItemByPath(cleaned);
  }
  const segments = cleaned.replace(/\\/g, '/').split('/').filter(Boolean);
  let cursor = fs.getItem(cwdId);
  for (const seg of segments) {
    if (!cursor) return null;
    if (seg === '.') continue;
    if (seg === '..') {
      cursor = cursor.parentId ? fs.getItem(cursor.parentId) : cursor;
      continue;
    }
    if (cursor.type !== 'folder') return null;
    const match = fs
      .getChildren(cursor.id)
      .find((c) => c.name.toLowerCase() === seg.toLowerCase());
    if (!match) return null;
    cursor = match;
  }
  return cursor;
}

/** Split a target path into its parent folder item and leaf filename */
function resolveParentAndLeaf(
  fs: VirtualFileSystem,
  cwdId: string,
  rawTarget: string
): { parent: FSItem | null; leaf: string } {
  const cleaned = rawTarget.trim().replace(/^"(.*)"$/, '$1');
  const normalized = cleaned.replace(/\\/g, '/').replace(/\/+$/, '');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash === -1) {
    return { parent: fs.getItem(cwdId), leaf: cleaned };
  }
  const dirPart = normalized.slice(0, lastSlash) || '/';
  const leaf = normalized.slice(lastSlash + 1);
  return { parent: resolveVfsPath(fs, cwdId, dirPart), leaf };
}

/** Match a filename against a DOS wildcard pattern (* and ?) */
function matchesWildcard(name: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(name);
}

const COMMAND_HELP: Record<string, string> = {
  cd: 'Displays the name of or changes the current directory.\n\nCHDIR [drive:][path]\nCHDIR[..]\nCD [drive:][path]\nCD[..]\n\n  ..   Specifies that you want to change to the parent directory.\nType CD without parameters to display the current drive and directory.',
  chdir: 'Displays the name of or changes the current directory.\n\nCHDIR [drive:][path]\nCHDIR[..]',
  cls: 'Clears the screen.\n\nCLS',
  color: 'Sets the default console foreground and background colors.\n\nCOLOR [attr]\n\n  attr        Specifies color attribute of console output (two hex digits: background + foreground).\n  0 = Black       8 = Gray\n  1 = Blue        9 = Light Blue\n  2 = Green       A = Light Green\n  3 = Aqua        B = Light Aqua\n  4 = Red         C = Light Red\n  5 = Purple      D = Light Purple\n  6 = Yellow      E = Light Yellow\n  7 = White       F = Bright White',
  copy: 'Copies one or more files to another location.\n\nCOPY source destination',
  date: 'Displays the current system date.\n\nDATE',
  del: 'Deletes one or more files.\n\nDEL names\nERASE names\n\n  names   Specifies a file or wildcard pattern (e.g. *.txt).',
  dir: 'Displays a list of files and subdirectories in a directory.\n\nDIR [drive:][path][filename] [/A[[:]attributes]] [/B] [/W]\n\n  /A:D        Directories only\n  /A:-D       Files only\n  /B          Uses bare format (no heading information or summary).\n  /W          Uses wide list format.',
  doskey: 'Recalls Windows commands.\n\nDOSKEY /HISTORY   Displays all commands stored in memory.',
  echo: 'Displays messages, or redirects text to a file.\n\nECHO [message]\nECHO.                   Displays a blank line.\nECHO text > file.txt    Writes text to a file.\nECHO text >> file.txt   Appends text to a file.',
  exit: 'Quits the CMD.EXE program (command interpreter) or closes the current tab.\n\nEXIT',
  findstr: 'Searches for strings in files.\n\nFINDSTR pattern filename',
  help: 'Provides help information for Windows commands.\n\nHELP [command]',
  hostname: 'Prints the name of the current host.\n\nHOSTNAME',
  ipconfig: 'Displays all current TCP/IP network configuration values.\n\nIPCONFIG [/all | /flushdns]',
  mkdir: 'Creates a directory (supports nested paths like MKDIR a\\b).\n\nMKDIR [drive:]path\nMD [drive:]path',
  md: 'Creates a directory.\n\nMD [drive:]path',
  move: 'Moves files and renames files and directories.\n\nMOVE source destination',
  netstat: 'Displays protocol statistics and current TCP/IP network connections.\n\nNETSTAT',
  notepad: 'Opens Windows 11 Notepad, optionally loading a file.\n\nNOTEPAD [filename]',
  nslookup: 'Displays information that you can use to diagnose Domain Name System (DNS) infrastructure.\n\nNSLOOKUP [host]',
  path: 'Displays or sets a search path for executable files.\n\nPATH [[drive:]path[;...]]',
  pause: 'Suspends processing of a batch program and displays a prompt.\n\nPAUSE',
  ping: 'Verifies IP-level connectivity to another TCP/IP computer.\n\nPING target_name',
  pwd: 'Displays the current working directory path.\n\nPWD',
  ren: 'Renames a file or files.\n\nRENAME [drive:][path]filename1 filename2\nREN [drive:][path]filename1 filename2',
  rmdir: 'Removes (deletes) a directory.\n\nRMDIR [/S] [drive:]path\nRD [/S] [drive:]path\n\n  /S   Removes all directories and files in the specified directory.',
  set: 'Displays, sets, or removes cmd.exe environment variables.\n\nSET [variable=[string]]\n\nType SET without parameters to display the current environment variables.',
  sfc: 'Microsoft Windows Resource Checker.\n\nSFC /SCANNOW   Scans integrity of all protected system files.',
  start: 'Starts a separate window to run a specified program, command, or URL.\n\nSTART [program | url | .]\nExample: START notepad, START https://youtube.com, START powershell',
  systeminfo: 'Displays operating system configuration information for the local workstation.\n\nSYSTEMINFO',
  taskkill: 'Terminates tasks by process id (PID) or image name.\n\nTASKKILL /IM imagename',
  tasklist: 'Displays a list of currently running processes on the local machine.\n\nTASKLIST',
  theme: 'Switches the Windows 11 desktop theme.\n\nTHEME [light | dark]',
  time: 'Displays the system time.\n\nTIME',
  title: 'Sets the window or tab title for a CMD.EXE session.\n\nTITLE [string]',
  tracert: 'Determines the path taken to a destination by sending ICMP Echo Request messages.\n\nTRACERT target_name',
  tree: 'Graphically displays the directory structure of a drive or path.\n\nTREE [drive:][path]',
  type: 'Displays the contents of a text file or files.\n\nTYPE [drive:][path]filename',
  ver: 'Displays the Windows version.\n\nVER',
  vol: 'Displays the disk volume label and serial number, if they exist.\n\nVOL',
  where: 'Displays the location of files that match the search pattern.\n\nWHERE pattern',
  whoami: 'Displays user, group and privileges information for the current user.\n\nWHOAMI',
};

const SYSTEM32_COMMANDS = new Set([
  'cmd',
  'powershell',
  'notepad',
  'explorer',
  'calc',
  'taskmgr',
  'tasklist',
  'taskkill',
  'ipconfig',
  'ping',
  'tracert',
  'netstat',
  'nslookup',
  'systeminfo',
  'whoami',
  'hostname',
  'findstr',
  'tree',
  'sfc',
  'chkdsk',
  'where',
  'doskey',
  'winver',
]);

export function parseAndExecuteCommand(
  cmdLine: string,
  cwdId: string,
  fs: VirtualFileSystem,
  runningApps: { id: string; name: string }[] = [],
  shell: 'cmd' | 'powershell' = 'cmd',
  options?: TerminalExecutionOptions
): TerminalExecutionResult {
  const trimmed = cmdLine.trim();
  if (!trimmed) {
    return { output: '' };
  }

  const workingEnv: Record<string, string> = {
    ...DEFAULT_ENV_VARS,
    ...(options?.envVars || {}),
  };
  const history = options?.commandHistory || [];

  // Handle chained commands (cmd1 && cmd2)
  const chained = splitChainedCommands(trimmed);
  if (chained.length > 1) {
    let activeCwd = cwdId;
    const outputs: string[] = [];
    let shouldClear = false;
    let lastAction: TerminalExecutionResult['action'] | undefined;
    for (const part of chained) {
      const res = parseAndExecuteSingleCommand(
        part,
        activeCwd,
        fs,
        runningApps,
        shell,
        workingEnv,
        history
      );
      if (res.clearScreen) {
        shouldClear = true;
        outputs.length = 0;
      } else if (res.output) {
        outputs.push(res.output);
      }
      if (res.newCwdId) activeCwd = res.newCwdId;
      if (res.action) {
        if (res.action.type === 'set_env') {
          workingEnv[res.action.payload] = String(res.action.params?.value ?? '');
        } else if (res.action.type === 'unset_env') {
          for (const k of Object.keys(workingEnv)) {
            if (k.toUpperCase() === res.action.payload.toUpperCase()) {
              delete workingEnv[k];
            }
          }
        }
        lastAction = res.action;
      }
    }
    return {
      output: outputs.join('\n'),
      newCwdId: activeCwd !== cwdId ? activeCwd : undefined,
      clearScreen: shouldClear || undefined,
      action: lastAction,
    };
  }

  return parseAndExecuteSingleCommand(
    trimmed,
    cwdId,
    fs,
    runningApps,
    shell,
    workingEnv,
    history
  );
}

function parseAndExecuteSingleCommand(
  rawTrimmed: string,
  cwdId: string,
  fs: VirtualFileSystem,
  runningApps: { id: string; name: string }[],
  shell: 'cmd' | 'powershell',
  envVars: Record<string, string>,
  commandHistory: string[]
): TerminalExecutionResult {
  // Handle batch comments (:: comment or rem comment)
  if (rawTrimmed.startsWith('::') || /^rem(\s|$)/i.test(rawTrimmed)) {
    return { output: '' };
  }

  const cwdPath = fs.getPath(cwdId);
  const trimmed = expandEnvVars(rawTrimmed, envVars, cwdPath);

  // Handle drive switching (e.g. C: or D:)
  if (/^[a-zA-Z]:$/.test(trimmed)) {
    if (trimmed.toUpperCase() === 'C:') {
      return { output: '' };
    }
    return { output: 'The system cannot find the drive specified.' };
  }

  // Handle compact CMD directory syntax: cd.., cd\, cd/, cd..\Documents
  const compactCd = trimmed.match(/^(?:cd|chdir)(\.\.(?:[\\/].*)?|[\\/].*)$/i);
  if (compactCd) {
    const resolved = resolveVfsPath(fs, cwdId, compactCd[1]);
    if (resolved && resolved.type === 'folder') {
      return { output: '', newCwdId: resolved.id };
    }
    return { output: 'The system cannot find the path specified.' };
  }

  // Handle echo. / echo: / echo/ blank line (with optional redirection like echo. > empty.txt)
  const echoBlankRedirect = trimmed.match(/^echo[.:/]\s*(>>|>)\s*("[^"]+"|[^\s]+)$/i);
  if (echoBlankRedirect) {
    const isAppend = echoBlankRedirect[1] === '>>';
    const rawFile = echoBlankRedirect[2].replace(/^"(.*)"$/, '$1');
    const { parent, leaf } = resolveParentAndLeaf(fs, cwdId, rawFile);
    if (!parent || parent.type !== 'folder' || !leaf) {
      return { output: 'The system cannot find the path specified.' };
    }
    const existing = fs.getChildren(parent.id).find((c) => c.name.toLowerCase() === leaf.toLowerCase());
    if (existing) {
      if (existing.type === 'folder') {
        return { output: 'Access is denied. Cannot overwrite directory.' };
      }
      fs.updateFile(existing.id, isAppend ? `${existing.content || ''}\n` : '');
    } else {
      fs.createFile(parent.id, leaf, '');
    }
    return { output: '' };
  }
  if (/^echo[.:/]$/i.test(trimmed)) {
    return { output: ' ' };
  }

  // Handle echo redirection (supports quoted paths with spaces & subdirectories)
  const redirectMatch = trimmed.match(/^(?:echo|write-output)\s+(.*?)\s*(>>|>)\s*("[^"]+"|[^\s]+)$/i);
  if (redirectMatch) {
    const text = redirectMatch[1].replace(/^"(.*)"$/, '$1');
    const isAppend = redirectMatch[2] === '>>';
    const rawTarget = redirectMatch[3].replace(/^"(.*)"$/, '$1');
    const { parent, leaf } = resolveParentAndLeaf(fs, cwdId, rawTarget);
    if (!parent || parent.type !== 'folder' || !leaf) {
      return { output: 'The system cannot find the path specified.' };
    }

    const children = fs.getChildren(parent.id);
    const existing = children.find((c) => c.name.toLowerCase() === leaf.toLowerCase());
    if (existing) {
      if (existing.type === 'folder') {
        return { output: 'Access is denied. Cannot overwrite directory.' };
      }
      const newContent = isAppend ? (existing.content || '') + '\n' + text : text;
      fs.updateFile(existing.id, newContent);
    } else {
      fs.createFile(parent.id, leaf, text);
    }
    return { output: '' };
  }

  // Handle SET KEY=VALUE before tokenization so spaces in values stay intact
  const setAssignMatch = trimmed.match(/^set\s+([A-Za-z_][A-Za-z0-9_]*)=(.*)$/i);
  if (setAssignMatch) {
    const key = setAssignMatch[1];
    const value = setAssignMatch[2];
    if (value === '') {
      return {
        output: '',
        action: { type: 'unset_env', payload: key },
      };
    }
    return {
      output: '',
      action: { type: 'set_env', payload: key, params: { value } },
    };
  }

  const tokens = tokenizeCommandArgs(trimmed);
  if (tokens.length === 0) return { output: '' };

  const rawCommand = tokens[0].toLowerCase();
  const args = tokens.slice(1);

  // Normalize PowerShell cmdlet aliases into core operations
  const PS_ALIASES: Record<string, string> = {
    'get-childitem': 'dir',
    'gci': 'dir',
    'set-location': 'cd',
    'sl': 'cd',
    'get-location': 'pwd',
    'gl': 'pwd',
    'get-content': 'type',
    'gc': 'type',
    'write-output': 'echo',
    'clear-host': 'cls',
    'remove-item': 'del',
    'ri': 'del',
    'get-process': 'tasklist',
    'gps': 'tasklist',
    'stop-process': 'taskkill',
    'spps': 'taskkill',
    'copy-item': 'copy',
    'move-item': 'move',
    'rename-item': 'ren',
    'new-item': 'mkdir',
    'get-history': 'doskey',
  };
  const command = PS_ALIASES[rawCommand] || rawCommand;

  // Support classic `<command> /?` help switch
  if (args.length === 1 && args[0] === '/?' && COMMAND_HELP[command]) {
    return { output: COMMAND_HELP[command] };
  }

  switch (command) {
    case 'cls':
    case 'clear':
      return { output: '', clearScreen: true };

    case 'help': {
      if (args.length > 0) {
        const topic = (PS_ALIASES[args[0].toLowerCase()] || args[0].toLowerCase());
        if (COMMAND_HELP[topic]) {
          return { output: COMMAND_HELP[topic] };
        }
        return {
          output: `This command is not supported by the help utility. Try "${args[0]} /?".`,
        };
      }
      if (shell === 'powershell') {
        return {
          output: [
            'Windows PowerShell — Supported Commands & Cmdlets:',
            '  Get-ChildItem (dir / ls)     List items in the current directory',
            '  Set-Location (cd) [path]     Change the working directory',
            '  Get-Location (pwd)           Display the current working directory path',
            '  Get-Content (cat / type)     Read the contents of a text file',
            '  Copy-Item / Move-Item        Copy or move files between folders',
            '  Remove-Item (del / rmdir)    Delete files or folders',
            '  Get-Process (tasklist)       Show active processes and apps',
            '  Clear-Host (cls / clear)     Clear console buffer',
            '  notepad [file] / explorer    Launch Windows applications directly',
            '  start [app | url]            Launch apps, shells, or websites',
          ].join('\n'),
        };
      }
      return {
        output: [
          'For more information on a specific command, type HELP command-name',
          'CD / CHDIR [path]  Displays the name of or changes the current directory.',
          'CHKDSK             Checks a disk and displays a status report.',
          'CLS                Clears the screen.',
          'COLOR [attr]       Sets the default console foreground and background colors.',
          'COPY [src] [dest]  Copies one or more files to another location.',
          'DATE               Displays the current date.',
          'DEL / ERASE [file] Deletes one or more files (supports wildcards).',
          'DIR / LS [/B|/W]   Displays a list of files and subdirectories in a directory.',
          'DOSKEY /HISTORY    Displays command history for this session.',
          'ECHO [message]     Displays messages, or writes to a file (> or >>).',
          'EXIT               Quits the current terminal tab or window.',
          'FINDSTR [pat] [fn] Searches for strings in files.',
          'HELP [command]     Provides Help information for Windows commands.',
          'HOSTNAME           Prints the name of the current host.',
          'IPCONFIG [/ALL]    Displays all current TCP/IP network configuration values.',
          'MKDIR / MD [name]  Creates a directory (supports nested paths).',
          'MOVE [src] [dest]  Moves a file or folder to another location.',
          'NETSTAT            Displays active TCP connections and listening ports.',
          'NOTEPAD [file]     Opens a file in Windows 11 Notepad.',
          'NSLOOKUP [host]    Queries DNS records for a domain or IP.',
          'PATH               Displays or sets a search path for executable files.',
          'PING [host]        Verifies IP-level connectivity to another computer.',
          'PWD                Displays the current working directory.',
          'REN / RENAME       Renames a file or folder.',
          'RMDIR / RD [/S]    Removes a directory.',
          'SET [var=[val]]    Displays, sets, or removes environment variables.',
          'SFC /SCANNOW       Scans integrity of protected Windows system files.',
          'START [app | url]  Starts an application, shell tab, or URL in Chrome.',
          'SYSTEMINFO         Displays operating system properties and configuration.',
          'TASKLIST           Displays all currently running processes/apps.',
          'TASKKILL [/im app] Terminates processes or applications.',
          'THEME [light|dark] Switches Windows 11 theme mode.',
          'TIME               Displays the system time.',
          'TITLE [string]     Sets the tab title for a CMD.EXE session.',
          'TRACERT [host]     Traces the network route to a host.',
          'TREE               Graphically displays the folder structure of a path.',
          'TYPE / CAT [file]  Displays the contents of a text file.',
          'VER / WINVER       Displays the Windows version.',
          'VOL                Displays the disk volume label and serial number.',
          'WHERE [cmd]        Displays the location of executable commands.',
          'WHOAMI             Displays user name and domain.',
        ].join('\n'),
      };
    }

    case 'ver':
      return {
        output: '\nMicrosoft Windows [Version 10.0.22631.3296]',
      };

    case 'winver':
      return {
        output: [
          'Microsoft Windows 11 Pro',
          'Version 23H2 (OS Build 22631.3296)',
          '© Microsoft Corporation. All rights reserved.',
        ].join('\n'),
      };

    case 'vol':
      return {
        output: [
          ' Volume in drive C has no label.',
          ' Volume Serial Number is 4C18-97F2',
        ].join('\n'),
      };

    case 'whoami':
      return { output: 'windows11-pc\\user' };

    case 'hostname':
      return { output: 'WINDOWS11-PC' };

    case 'pwd':
      return { output: fs.getPath(cwdId) };

    case 'set': {
      const sortedEntries = Object.entries(envVars).sort(([a], [b]) =>
        a.toLowerCase().localeCompare(b.toLowerCase())
      );
      if (args.length === 0) {
        return {
          output: sortedEntries.map(([k, v]) => `${k}=${v}`).join('\n'),
        };
      }
      const prefix = args[0].toLowerCase();
      const matched = sortedEntries.filter(([k]) => k.toLowerCase().startsWith(prefix));
      if (matched.length === 0) {
        return { output: `Environment variable ${args[0]} not defined` };
      }
      return { output: matched.map(([k, v]) => `${k}=${v}`).join('\n') };
    }

    case 'path': {
      if (args.length === 0) {
        const currentPath =
          Object.entries(envVars).find(([k]) => k.toUpperCase() === 'PATH')?.[1] ||
          DEFAULT_ENV_VARS.Path;
        return { output: `PATH=${currentPath}` };
      }
      return {
        output: '',
        action: { type: 'set_env', payload: 'Path', params: { value: args.join(' ') } },
      };
    }

    case 'where': {
      if (args.length === 0) {
        return { output: 'ERROR: Invalid syntax. Usage: WHERE pattern' };
      }
      const target = args[0].toLowerCase().replace(/\.exe$/i, '');
      if (SYSTEM32_COMMANDS.has(target)) {
        const subPath =
          target === 'powershell'
            ? 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
            : target === 'explorer'
            ? 'C:\\Windows\\explorer.exe'
            : `C:\\Windows\\System32\\${target}.exe`;
        return { output: subPath };
      }
      const localMatch = fs
        .getChildren(cwdId)
        .find((c) => c.type === 'file' && c.name.toLowerCase() === args[0].toLowerCase());
      if (localMatch) {
        return { output: `${fs.getPath(cwdId)}\\${localMatch.name}` };
      }
      return { output: 'INFO: Could not find files for the given pattern(s).' };
    }

    case 'doskey': {
      if (args.some((a) => a.toLowerCase() === '/history') || rawCommand === 'get-history') {
        if (commandHistory.length === 0) {
          return { output: '' };
        }
        return { output: commandHistory.join('\n') };
      }
      return { output: 'Usage: DOSKEY /HISTORY' };
    }

    case 'pause':
      return { output: 'Press any key to continue . . .' };

    case 'title': {
      const newTitle = args.join(' ').trim();
      if (!newTitle) return { output: '' };
      return {
        output: '',
        action: { type: 'set_title', payload: newTitle },
      };
    }

    case 'systeminfo':
      return {
        output: [
          'Host Name:                 WINDOWS11-PC',
          'OS Name:                   Microsoft Windows 11 Pro 64-bit',
          'OS Version:                10.0.22631 N/A Build 22631',
          'OS Manufacturer:           Microsoft Corporation',
          'OS Configuration:          Standalone Workstation',
          'OS Build Type:             Multiprocessor Free',
          'Registered Owner:          User',
          'System Manufacturer:       Microsoft Corporation',
          'System Model:              Surface Workstation',
          'System Type:               x64-based PC',
          'Processor(s):              1 Processor(s) Installed.',
          '                           [01]: Intel64 Family 6 Model 158 ~3.60GHz',
          'Total Physical Memory:     16,384 MB',
          'Available Physical Memory: 11,240 MB',
          'Virtual Memory: Max Size:  24,576 MB',
          'Hotfix(s):                 4 Hotfix(s) Installed (KB5034441, KB5034765, KB5034848).',
          'Network Card(s):           1 NIC(s) Installed.',
          '                           [01]: Realtek PCIe GbE Family Controller',
          '                                 Connection Name: Ethernet0',
          '                                 DHCP Enabled:    Yes',
          '                                 IP address(es):  192.168.1.105',
        ].join('\n'),
      };

    case 'dir':
    case 'ls': {
      const flags = args.filter((a) => a.startsWith('/')).map((f) => f.toLowerCase());
      const bareFormat = flags.includes('/b');
      const wideFormat = flags.includes('/w');
      const dirsOnly = flags.includes('/ad') || flags.includes('/a:d');
      const filesOnly = flags.includes('/a-d') || flags.includes('/a:-d');

      const targetArg = args.find((a) => !a.startsWith('/'));
      const targetFolder = targetArg ? resolveVfsPath(fs, cwdId, targetArg) : fs.getItem(cwdId);
      if (!targetFolder || targetFolder.type !== 'folder') {
        return { output: 'File Not Found' };
      }

      let children = fs.getChildren(targetFolder.id);
      if (dirsOnly) children = children.filter((c) => c.type === 'folder');
      if (filesOnly) children = children.filter((c) => c.type === 'file');

      if (bareFormat) {
        return { output: children.map((c) => c.name).join('\n') };
      }

      const pathStr = fs.getPath(targetFolder.id);
      let totalFiles = 0;
      let totalBytes = 0;
      let totalDirs = 0;

      const lines: string[] = [
        ' Volume in drive C has no label.',
        ' Volume Serial Number is 4C18-97F2',
        '',
        ` Directory of ${pathStr}`,
        '',
      ];

      if (wideFormat) {
        const entries: string[] = [];
        if (!filesOnly) {
          entries.push('[.]', '[..]');
        }
        for (const item of children) {
          if (item.type === 'folder') {
            totalDirs++;
            entries.push(`[${item.name}]`);
          } else {
            totalFiles++;
            totalBytes += item.size || (item.content ? item.content.length : 0);
            entries.push(item.name);
          }
        }
        for (let i = 0; i < entries.length; i += 3) {
          const row = entries
            .slice(i, i + 3)
            .map((e) => e.padEnd(26, ' '))
            .join('');
          lines.push(row.trimEnd());
        }
        lines.push(`               ${totalFiles} File(s)    ${totalBytes.toLocaleString()} bytes`);
        lines.push(`               ${totalDirs + (filesOnly ? 0 : 2)} Dir(s)   412,873,924,608 bytes free`);
        return { output: lines.join('\n') };
      }

      if (!filesOnly) {
        lines.push('11/10/2026  09:00 AM    <DIR>          .');
        lines.push('11/10/2026  09:00 AM    <DIR>          ..');
      }

      for (const item of children) {
        const isDir = item.type === 'folder';
        if (isDir) {
          totalDirs++;
          lines.push(`11/10/2026  09:00 AM    <DIR>          ${item.name}`);
        } else {
          totalFiles++;
          const sz = item.size || (item.content ? item.content.length : 0);
          totalBytes += sz;
          const szStr = sz.toLocaleString().padStart(14, ' ');
          lines.push(`11/10/2026  09:00 AM    ${szStr} ${item.name}`);
        }
      }

      lines.push(`               ${totalFiles} File(s)    ${totalBytes.toLocaleString()} bytes`);
      lines.push(`               ${totalDirs + (filesOnly ? 0 : 2)} Dir(s)   412,873,924,608 bytes free`);

      return { output: lines.join('\n') };
    }

    case 'cd':
    case 'chdir': {
      const pathArgs = args.filter((a) => a.toLowerCase() !== '/d');
      if (pathArgs.length === 0) {
        return { output: fs.getPath(cwdId) };
      }
      const targetPath = pathArgs.join(' ');
      const resolved = resolveVfsPath(fs, cwdId, targetPath);
      if (resolved && resolved.type === 'folder') {
        return { output: '', newCwdId: resolved.id };
      }
      return { output: 'The system cannot find the path specified.' };
    }

    case 'mkdir':
    case 'md': {
      if (args.length === 0) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      const rawTarget = args.join(' ');
      const segments = rawTarget.replace(/\\/g, '/').split('/').filter(Boolean);
      if (segments.length === 0) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      let cursorId = cwdId;
      let createdAny = false;
      for (const seg of segments) {
        const existing = fs
          .getChildren(cursorId)
          .find((c) => c.name.toLowerCase() === seg.toLowerCase());
        if (existing) {
          if (existing.type !== 'folder') {
            return { output: `A subdirectory or file ${rawTarget} already exists.` };
          }
          cursorId = existing.id;
        } else {
          const created = fs.createFolder(cursorId, seg);
          cursorId = created.id;
          createdAny = true;
        }
      }
      if (!createdAny) {
        return { output: `A subdirectory or file ${rawTarget} already exists.` };
      }
      return { output: '' };
    }

    case 'rmdir':
    case 'rd': {
      const recursive = args.some((a) => a.toLowerCase() === '/s');
      const dirArg = args.filter((a) => !a.startsWith('/')).join(' ');
      if (!dirArg) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      const target = resolveVfsPath(fs, cwdId, dirArg);
      if (!target) {
        return { output: 'The system cannot find the file specified.' };
      }
      if (target.type !== 'folder') {
        return { output: 'The directory name is invalid.' };
      }
      if (target.systemProtected) {
        return { output: 'Access is denied.' };
      }
      if (!recursive && fs.getChildren(target.id).length > 0) {
        return { output: 'The directory is not empty. Use RMDIR /S to remove contents.' };
      }
      fs.deleteItem(target.id);
      return { output: '' };
    }

    case 'del':
    case 'rm':
    case 'erase': {
      if (args.length === 0) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      const filename = args.filter((a) => !a.startsWith('/')).join(' ');
      if (!filename) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      if (filename.includes('*') || filename.includes('?')) {
        const { parent, leaf } = resolveParentAndLeaf(fs, cwdId, filename);
        if (!parent || parent.type !== 'folder') {
          return { output: `Could Not Find ${fs.getPath(cwdId)}\\${filename}` };
        }
        const matchedFiles = fs
          .getChildren(parent.id)
          .filter((c) => c.type === 'file' && !c.systemProtected && matchesWildcard(c.name, leaf));
        if (matchedFiles.length === 0) {
          return { output: `Could Not Find ${fs.getPath(parent.id)}\\${leaf}` };
        }
        for (const f of matchedFiles) {
          fs.deleteItem(f.id);
        }
        return { output: '' };
      }
      const target = resolveVfsPath(fs, cwdId, filename);
      if (!target || target.type !== 'file') {
        return { output: `Could Not Find ${fs.getPath(cwdId)}\\${filename}` };
      }
      fs.deleteItem(target.id);
      return { output: '' };
    }

    case 'type':
    case 'cat': {
      if (args.length === 0) {
        return { output: 'The syntax of the command is incorrect.' };
      }
      const filename = args.join(' ');
      const target = resolveVfsPath(fs, cwdId, filename);
      if (!target) {
        return { output: 'The system cannot find the file specified.' };
      }
      if (target.type === 'folder') {
        return { output: 'Access is denied. Target is a directory.' };
      }
      return { output: target.content || '' };
    }

    case 'findstr': {
      if (args.length < 2) {
        return { output: 'FINDSTR: Bad command line. Usage: FINDSTR <pattern> <filename>' };
      }
      const [pattern, ...fileParts] = args;
      const fileArg = fileParts.join(' ');
      const target = resolveVfsPath(fs, cwdId, fileArg);
      if (!target || target.type !== 'file') {
        return { output: `FINDSTR: Cannot open ${fileArg}` };
      }
      const lines = (target.content || '').split('\n');
      const matched = lines.filter((line) => line.toLowerCase().includes(pattern.toLowerCase()));
      return { output: matched.join('\n') };
    }

    case 'echo': {
      if (args.length === 0) {
        return { output: 'ECHO is on.' };
      }
      const firstLower = args[0].toLowerCase();
      if (args.length === 1 && (firstLower === 'on' || firstLower === 'off')) {
        return { output: '' };
      }
      return { output: args.join(' ') };
    }

    case 'ipconfig': {
      const flag = args[0]?.toLowerCase();
      if (flag === '/flushdns') {
        return {
          output: [
            'Windows IP Configuration',
            '',
            'Successfully flushed the DNS Resolver Cache.',
          ].join('\n'),
        };
      }
      if (flag === '/all') {
        return {
          output: [
            'Windows IP Configuration',
            '',
            '   Host Name . . . . . . . . . . . . : WINDOWS11-PC',
            '   Primary Dns Suffix  . . . . . . . :',
            '   Node Type . . . . . . . . . . . . : Hybrid',
            '   IP Routing Enabled. . . . . . . . : No',
            '   WINS Proxy Enabled. . . . . . . . : No',
            '',
            'Ethernet adapter Ethernet0:',
            '',
            '   Connection-specific DNS Suffix  . : localdomain',
            '   Description . . . . . . . . . . . : Realtek PCIe GbE Family Controller',
            '   Physical Address. . . . . . . . . : 04-D4-C4-8B-91-2A',
            '   DHCP Enabled. . . . . . . . . . . : Yes',
            '   Autoconfiguration Enabled . . . . : Yes',
            '   Link-local IPv6 Address . . . . . : fe80::4d8b:9e51:a2f4:6721%12(Preferred)',
            '   IPv4 Address. . . . . . . . . . . : 192.168.1.105(Preferred)',
            '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
            '   Default Gateway . . . . . . . . . : 192.168.1.1',
            '   DHCP Server . . . . . . . . . . . : 192.168.1.1',
            '   DNS Servers . . . . . . . . . . . : 8.8.8.8',
            '                                       1.1.1.1',
          ].join('\n'),
        };
      }
      return {
        output: [
          'Windows IP Configuration',
          '',
          'Ethernet adapter Ethernet0:',
          '',
          '   Connection-specific DNS Suffix  . : localdomain',
          '   IPv6 Address. . . . . . . . . . . : fe80::4d8b:9e51:a2f4:6721%12',
          '   IPv4 Address. . . . . . . . . . . : 192.168.1.105',
          '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
          '   Default Gateway . . . . . . . . . : 192.168.1.1',
        ].join('\n'),
      };
    }

    case 'ping': {
      const host = args.find((a) => !a.startsWith('-')) || '127.0.0.1';
      return {
        output: [
          `Pinging ${host} with 32 bytes of data:`,
          `Reply from ${host}: bytes=32 time=12ms TTL=117`,
          `Reply from ${host}: bytes=32 time=14ms TTL=117`,
          `Reply from ${host}: bytes=32 time=11ms TTL=117`,
          `Reply from ${host}: bytes=32 time=13ms TTL=117`,
          '',
          `Ping statistics for ${host}:`,
          '    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),',
          'Approximate round trip times in milli-seconds:',
          '    Minimum = 11ms, Maximum = 14ms, Average = 12ms',
        ].join('\n'),
      };
    }

    case 'tracert': {
      const host = args[0];
      if (!host) {
        return { output: 'Usage: TRACERT target_name' };
      }
      return {
        output: [
          `Tracing route to ${host} over a maximum of 30 hops:`,
          '',
          '  1    <1 ms    <1 ms    <1 ms  192.168.1.1',
          '  2     4 ms     4 ms     5 ms  10.42.0.1',
          '  3     9 ms    10 ms     9 ms  172.16.24.1',
          `  4    12 ms    13 ms    12 ms  ${host}`,
          '',
          'Trace complete.',
        ].join('\n'),
      };
    }

    case 'nslookup': {
      const host = args[0] || 'localhost';
      return {
        output: [
          'Server:  dns.google',
          'Address:  8.8.8.8',
          '',
          'Non-authoritative answer:',
          `Name:    ${host}`,
          `Address:  ${host === 'localhost' ? '127.0.0.1' : '142.250.190.78'}`,
        ].join('\n'),
      };
    }

    case 'netstat':
      return {
        output: [
          'Active Connections',
          '',
          '  Proto  Local Address          Foreign Address        State',
          '  TCP    127.0.0.1:3000         WINDOWS11-PC:0         LISTENING',
          '  TCP    192.168.1.105:51422    142.250.190.78:443     ESTABLISHED',
          '  TCP    192.168.1.105:51428    13.107.42.14:443       ESTABLISHED',
          '  TCP    192.168.1.105:51439    1.1.1.1:443            TIME_WAIT',
        ].join('\n'),
      };

    case 'sfc': {
      if (args.some((a) => a.toLowerCase() === '/scannow')) {
        return {
          output: [
            'Beginning system scan.  This process will take some time.',
            '',
            'Beginning verification phase of system scan.',
            'Verification 100% complete.',
            '',
            'Windows Resource Protection did not find any integrity violations.',
          ].join('\n'),
        };
      }
      return { output: COMMAND_HELP.sfc };
    }

    case 'chkdsk':
      return {
        output: [
          'The type of the file system is NTFS.',
          'Volume label is Windows.',
          '',
          'Stage 1: Examining basic file system structure ...',
          '  148224 file records processed.',
          'File verification completed.',
          'Stage 2: Examining file name linkage ...',
          '  192418 index entries processed.',
          'Index verification completed.',
          '',
          'Windows has scanned the file system and found no problems.',
          'No further action is required.',
        ].join('\n'),
      };

    case 'date':
      return {
        output: `The current date is: ${new Date().toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })}`,
      };

    case 'time':
      return { output: `The current time is: ${new Date().toLocaleTimeString()}` };

    case 'color': {
      const attr = args[0] || '';
      if (!attr) {
        return {
          output:
            'Console colors reset to default.\nCOLOR [attr] hex digits: 0=Black 1=Blue 2=Green 3=Aqua 4=Red 5=Purple 6=Yellow 7=White 9=Light Blue A=Light Green E=Light Yellow F=Bright White',
          action: { type: 'set_color', payload: '07' },
        };
      }
      const parsed = parseCmdColorAttr(attr);
      if (!parsed) {
        return {
          output:
            'Sets the default console foreground and background colors.\nExample: COLOR 0A (light green on black), COLOR 1F (bright white on blue).',
        };
      }
      return {
        output: '',
        action: { type: 'set_color', payload: attr },
      };
    }

    case 'tree': {
      const targetArg = args.find((a) => !a.startsWith('/'));
      const rootFolder = targetArg ? resolveVfsPath(fs, cwdId, targetArg) : fs.getItem(cwdId);
      if (!rootFolder || rootFolder.type !== 'folder') {
        return { output: 'Invalid path - ' + (targetArg || '') };
      }
      const buildTree = (folderId: string, indent: string = ''): string[] => {
        const out: string[] = [];
        const children = fs.getChildren(folderId);
        for (let i = 0; i < children.length; i++) {
          const item = children[i];
          const isLast = i === children.length - 1;
          const marker = isLast ? '└── ' : '├── ';
          out.push(indent + marker + item.name + (item.type === 'folder' ? '/' : ''));
          if (item.type === 'folder') {
            const nextIndent = indent + (isLast ? '    ' : '│   ');
            out.push(...buildTree(item.id, nextIndent));
          }
        }
        return out;
      };

      const lines = [
        'Folder PATH listing for volume C:',
        'Volume Serial Number is 4C18-97F2',
        fs.getPath(rootFolder.id),
        ...buildTree(rootFolder.id),
      ];
      return { output: lines.join('\n') };
    }

    case 'tasklist': {
      const lines = [
        'Image Name                     PID Session Name        Session#    Mem Usage',
        '========================= ======== ================ =========== ============',
        'System Idle Process              0 Services                   0          8 K',
        'System                           4 Services                   0        124 K',
        'smss.exe                       412 Services                   0      1,028 K',
        'csrss.exe                      580 Services                   0      4,820 K',
        'wininit.exe                    668 Services                   0      4,116 K',
        'services.exe                   744 Services                   0      8,400 K',
        'lsass.exe                      768 Services                   0     14,920 K',
        'svchost.exe                    932 Services                   0     24,800 K',
        'explorer.exe                  4280 Console                    1    112,400 K',
        'dwm.exe                       1148 Console                    1     45,120 K',
      ];
      runningApps.forEach((app, idx) => {
        const pid = 5000 + idx * 124;
        const nameCol = (app.name + '.exe').padEnd(25, ' ');
        const pidCol = pid.toString().padStart(8, ' ');
        lines.push(`${nameCol} ${pidCol} Console                    1     68,240 K`);
      });
      return { output: lines.join('\n') };
    }

    case 'taskkill': {
      const imIndex = args.findIndex((a) => a.toLowerCase() === '/im');
      const targetName = imIndex !== -1 && args[imIndex + 1] ? args[imIndex + 1] : args[0];
      if (!targetName) {
        return { output: 'ERROR: Argument missing. Usage: TASKKILL /IM processname.exe' };
      }
      const cleanTarget = targetName.replace(/\.exe$/i, '').toLowerCase();
      const match = runningApps.find(
        (a) => a.name.toLowerCase() === cleanTarget || a.id.toLowerCase() === cleanTarget
      );
      if (match) {
        return {
          output: `SUCCESS: Sent termination signal to process "${match.name}.exe".`,
          action: { type: 'close_app', payload: match.id },
        };
      }
      return { output: `ERROR: The process "${targetName}" not found.` };
    }

    case 'start': {
      if (args.length === 0) {
        return {
          output: 'Opening new Command Prompt tab...',
          action: { type: 'new_tab', payload: 'cmd' },
        };
      }
      const rawTarget = args.join(' ').trim();
      const lower = rawTarget.toLowerCase().replace(/\.exe$/i, '');

      // Open URLs directly in Google Chrome
      if (/^https?:\/\//i.test(rawTarget) || /^www\./i.test(rawTarget) || /^[a-z0-9-]+\.(com|org|net|io|dev|gov|edu|ai|gg|tv)(\/.*)?$/i.test(rawTarget)) {
        const url = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;
        return {
          output: `Opening ${url} in Google Chrome...`,
          action: { type: 'launch_app', payload: 'browser', params: { url } },
        };
      }

      // Open current or relative folder in File Explorer
      if (rawTarget === '.' || rawTarget === '..') {
        const folder = resolveVfsPath(fs, cwdId, rawTarget);
        if (folder && folder.type === 'folder') {
          return {
            output: `Opening "${fs.getPath(folder.id)}" in File Explorer...`,
            action: { type: 'launch_app', payload: 'explorer', params: { initialFolderId: folder.id } },
          };
        }
      }

      if (lower === 'cmd' || lower === 'terminal' || lower === 'wt') {
        return {
          output: 'Opening new Command Prompt tab...',
          action: { type: 'new_tab', payload: 'cmd' },
        };
      }
      if (lower === 'powershell' || lower === 'pwsh') {
        return {
          output: 'Opening new Windows PowerShell tab...',
          action: { type: 'new_tab', payload: 'powershell' },
        };
      }

      const APP_ALIASES: Record<string, string> = {
        chrome: 'browser',
        edge: 'browser',
        msedge: 'browser',
        browser: 'browser',
        explorer: 'explorer',
        files: 'explorer',
        notepad: 'notepad',
        calc: 'calc',
        calculator: 'calc',
        settings: 'settings',
        'ms-settings': 'settings',
        'ms-settings:': 'settings',
        taskmgr: 'taskmgr',
        store: 'store',
        'ms-windows-store:': 'store',
        blender: 'blender',
        '3d': 'three3d',
        three3d: 'three3d',
        '3dstudio': 'three3d',
      };

      const mappedApp = APP_ALIASES[lower];
      if (mappedApp) {
        return {
          output: `Starting ${mappedApp}...`,
          action: { type: 'launch_app', payload: mappedApp },
        };
      }

      // Check if it's a file or folder in VFS
      const vfsTarget = resolveVfsPath(fs, cwdId, rawTarget);
      if (vfsTarget) {
        if (vfsTarget.type === 'folder') {
          return {
            output: `Opening "${fs.getPath(vfsTarget.id)}" in File Explorer...`,
            action: { type: 'launch_app', payload: 'explorer', params: { initialFolderId: vfsTarget.id } },
          };
        }
        return {
          output: `Opening "${vfsTarget.name}" in Notepad...`,
          action: { type: 'launch_app', payload: 'notepad', params: { fileItem: vfsTarget } },
        };
      }

      return {
        output: `Windows cannot find '${rawTarget}'. Make sure you typed the name correctly, and then try again.`,
      };
    }

    case 'theme': {
      const mode = args[0]?.toLowerCase();
      if (mode === 'dark' || mode === 'light') {
        return {
          output: `Theme switched to ${mode} mode.`,
          action: { type: 'change_theme', payload: mode },
        };
      }
      return { output: 'Usage: THEME [light|dark]' };
    }

    case 'exit':
      return {
        output: 'Exiting session...',
        action: { type: 'close_app', payload: 'cmd' },
      };

    case 'copy': {
      if (args.length < 2) {
        return { output: 'The syntax of the command is incorrect. Usage: COPY <source> <destination>' };
      }
      const [src, dest] = args;
      const sourceItem = resolveVfsPath(fs, cwdId, src);
      if (!sourceItem) {
        return { output: `The system cannot find the file specified: ${src}` };
      }
      if (sourceItem.type === 'folder') {
        return { output: 'Cannot copy directory with file COPY command.' };
      }
      const destFolder = resolveVfsPath(fs, cwdId, dest);
      if (destFolder && destFolder.type === 'folder') {
        fs.createFile(destFolder.id, sourceItem.name, sourceItem.content || '', destFolder.isCloud);
      } else {
        const { parent, leaf } = resolveParentAndLeaf(fs, cwdId, dest);
        if (!parent || parent.type !== 'folder' || !leaf) {
          return { output: 'The system cannot find the path specified.' };
        }
        fs.createFile(parent.id, leaf, sourceItem.content || '', sourceItem.isCloud);
      }
      return { output: '        1 file(s) copied.' };
    }

    case 'move': {
      if (args.length < 2) {
        return { output: 'The syntax of the command is incorrect. Usage: MOVE <source> <destination>' };
      }
      const [src, dest] = args;
      const sourceItem = resolveVfsPath(fs, cwdId, src);
      if (!sourceItem) {
        return { output: `The system cannot find the file specified: ${src}` };
      }
      const destItem = resolveVfsPath(fs, cwdId, dest);
      if (destItem && destItem.type === 'folder') {
        fs.moveItem(sourceItem.id, destItem.id);
        return { output: '        1 item(s) moved.' };
      }
      fs.renameItem(sourceItem.id, dest);
      return { output: '        1 item(s) moved.' };
    }

    case 'ren':
    case 'rename': {
      if (args.length < 2) {
        return { output: 'The syntax of the command is incorrect. Usage: REN <oldname> <newname>' };
      }
      const [oldName, newName] = args;
      const target = resolveVfsPath(fs, cwdId, oldName);
      if (!target) {
        return { output: `The system cannot find the file specified: ${oldName}` };
      }
      fs.renameItem(target.id, newName);
      return { output: '' };
    }

    case 'notepad': {
      const fileArg = args.join(' ').trim();
      if (fileArg) {
        const target = resolveVfsPath(fs, cwdId, fileArg);
        if (target && target.type === 'file') {
          return {
            output: `Opening "${target.name}" in Notepad...`,
            action: { type: 'launch_app', payload: 'notepad', params: { fileItem: target } },
          };
        }
      }
      return {
        output: 'Launching Notepad...',
        action: { type: 'launch_app', payload: 'notepad' },
      };
    }

    case 'explorer': {
      const pathArg = args.join(' ').trim();
      if (pathArg) {
        const target = resolveVfsPath(fs, cwdId, pathArg);
        if (target && target.type === 'folder') {
          return {
            output: `Opening "${fs.getPath(target.id)}" in File Explorer...`,
            action: { type: 'launch_app', payload: 'explorer', params: { initialFolderId: target.id } },
          };
        }
      }
      return {
        output: 'Launching File Explorer...',
        action: { type: 'launch_app', payload: 'explorer', params: { initialFolderId: cwdId } },
      };
    }

    case 'powershell':
    case 'pwsh':
      return {
        output: 'Opening Windows PowerShell tab...',
        action: { type: 'new_tab', payload: 'powershell' },
      };

    // Direct app launchers
    case 'calc':
    case 'settings':
    case 'chrome':
    case 'browser':
    case 'taskmgr':
    case 'store':
    case 'blender':
    case 'three3d':
    case 'invisiproxy':
      return {
        output: `Launching ${command}...`,
        action: { type: 'launch_app', payload: command === 'chrome' ? 'browser' : command },
      };

    default:
      return {
        output: `'${rawCommand}' is not recognized as an internal or external command,\noperable program or batch file. Type 'help' for available commands.`,
      };
  }
}
