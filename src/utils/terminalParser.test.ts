/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { VirtualFileSystem, INITIAL_FS_ITEMS } from './fileSystem';
import { parseAndExecuteCommand } from './terminalParser';

test('Terminal executes ver, systeminfo, and help commands', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const verResult = parseAndExecuteCommand('ver', 'desktop', fs);
  assert.ok(verResult.output.includes('Microsoft Windows [Version 10.0.22631'));

  const sysResult = parseAndExecuteCommand('systeminfo', 'desktop', fs);
  assert.ok(sysResult.output.includes('Microsoft Windows 11 Pro'));

  const helpResult = parseAndExecuteCommand('help', 'desktop', fs);
  assert.ok(helpResult.output.includes('DIR'));
  assert.ok(helpResult.output.includes('START'));
});

test('Terminal navigation (cd, dir) and folder operations', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  
  // dir on desktop
  const dirResult = parseAndExecuteCommand('dir', 'desktop', fs);
  assert.ok(dirResult.output.includes('Directory of C:\\Users\\User\\Desktop'));
  assert.ok(dirResult.output.includes('Welcome to Windows 11.txt'));

  // cd ..
  const cdUp = parseAndExecuteCommand('cd ..', 'desktop', fs);
  assert.equal(cdUp.newCwdId, 'user');

  // mkdir test_folder
  const mkdirResult = parseAndExecuteCommand('mkdir test_folder', 'desktop', fs);
  assert.equal(mkdirResult.output, '');
  const children = fs.getChildren('desktop');
  assert.ok(children.some(c => c.name === 'test_folder' && c.type === 'folder'));

  // cd test_folder
  const cdChild = parseAndExecuteCommand('cd test_folder', 'desktop', fs);
  const createdFolder = children.find(c => c.name === 'test_folder');
  assert.equal(cdChild.newCwdId, createdFolder?.id);
});

test('Terminal echo redirection and file typing', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);

  // Echo to file
  const echoResult = parseAndExecuteCommand('echo hello win11 > hello.txt', 'desktop', fs);
  assert.equal(echoResult.output, '');

  // Type file
  const typeResult = parseAndExecuteCommand('type hello.txt', 'desktop', fs);
  assert.equal(typeResult.output, 'hello win11');

  // Echo append
  parseAndExecuteCommand('echo second line >> hello.txt', 'desktop', fs);
  const typeAppendResult = parseAndExecuteCommand('type hello.txt', 'desktop', fs);
  assert.ok(typeAppendResult.output.includes('hello win11'));
  assert.ok(typeAppendResult.output.includes('second line'));

  // Del file
  const delResult = parseAndExecuteCommand('del hello.txt', 'desktop', fs);
  assert.equal(delResult.output, '');
  assert.ok(!fs.getChildren('desktop').some(c => c.name === 'hello.txt'));
});

test('Terminal actions (start app, change theme, taskkill)', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const running = [{ id: 'win-notepad', name: 'notepad' }];

  // Start app
  const startResult = parseAndExecuteCommand('start calc', 'desktop', fs, running);
  assert.equal(startResult.action?.type, 'launch_app');
  assert.equal(startResult.action?.payload, 'calc');

  // Theme command
  const themeResult = parseAndExecuteCommand('theme dark', 'desktop', fs, running);
  assert.equal(themeResult.action?.type, 'change_theme');
  assert.equal(themeResult.action?.payload, 'dark');

  // Taskkill
  const killResult = parseAndExecuteCommand('taskkill /im notepad.exe', 'desktop', fs, running);
  assert.equal(killResult.action?.type, 'close_app');
  assert.equal(killResult.action?.payload, 'win-notepad');

  // Copy command
  parseAndExecuteCommand('echo original content > original.txt', 'desktop', fs);
  const copyRes = parseAndExecuteCommand('copy original.txt backup.txt', 'desktop', fs);
  assert.ok(copyRes.output.includes('1 file(s) copied'));
  assert.ok(fs.getChildren('desktop').some(c => c.name === 'backup.txt'));

  // Ren command
  parseAndExecuteCommand('ren backup.txt renamed.txt', 'desktop', fs);
  assert.ok(fs.getChildren('desktop').some(c => c.name === 'renamed.txt'));

  // Exit command
  const exitRes = parseAndExecuteCommand('exit', 'desktop', fs);
  assert.equal(exitRes.action?.type, 'close_app');
  assert.equal(exitRes.action?.payload, 'cmd');
});

test('Terminal supports Windows 11 extended commands, chaining, and color attributes', async () => {
  const { parseCmdColorAttr } = await import('./terminalParser');
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);

  assert.equal(parseAndExecuteCommand('whoami', 'desktop', fs).output, 'windows11-pc\\user');
  assert.equal(parseAndExecuteCommand('hostname', 'desktop', fs).output, 'WINDOWS11-PC');

  // Relative multi-segment navigation cd ..\Documents
  const cdDocs = parseAndExecuteCommand('cd ..\\Documents', 'desktop', fs);
  assert.equal(cdDocs.newCwdId, 'documents');

  // Chained commands mkdir && echo > && findstr
  const chain = parseAndExecuteCommand(
    'echo Windows Terminal 11 > note.txt && findstr Terminal note.txt',
    'desktop',
    fs
  );
  assert.equal(chain.output, 'Windows Terminal 11');

  // Move and rmdir
  parseAndExecuteCommand('mkdir temp_dir', 'desktop', fs);
  parseAndExecuteCommand('move note.txt temp_dir', 'desktop', fs);
  const tempDir = fs.getChildren('desktop').find((c) => c.name === 'temp_dir');
  assert.ok(tempDir);
  assert.ok(fs.getChildren(tempDir.id).some((c) => c.name === 'note.txt'));
  assert.ok(parseAndExecuteCommand('rmdir temp_dir', 'desktop', fs).output.includes('not empty'));
  assert.equal(parseAndExecuteCommand('rmdir /s temp_dir', 'desktop', fs).output, '');

  // Opening file in notepad passes fileItem param
  const npRes = parseAndExecuteCommand('notepad "Welcome to Windows 11.txt"', 'desktop', fs);
  assert.equal(npRes.action?.type, 'launch_app');
  assert.equal(npRes.action?.payload, 'notepad');
  assert.equal(npRes.action?.params?.fileItem?.name, 'Welcome to Windows 11.txt');

  // Title command
  const titleRes = parseAndExecuteCommand('title Build Session', 'desktop', fs);
  assert.equal(titleRes.action?.type, 'set_title');
  assert.equal(titleRes.action?.payload, 'Build Session');

  // 2-digit hex color parsing
  const col = parseCmdColorAttr('1f');
  assert.deepEqual(col, { bg: '#0037da', fg: '#f2f2f2' });
});

test('Terminal handles everyday CMD quirks: cd.., cd\\, drive letters, echo., quoted redirection, wildcards, nested mkdir', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);

  // Compact cd.. and cd\
  assert.equal(parseAndExecuteCommand('cd..', 'desktop', fs).newCwdId, 'user');
  assert.equal(parseAndExecuteCommand('cd\\', 'desktop', fs).newCwdId, 'root');
  assert.equal(parseAndExecuteCommand('cd..\\Documents', 'desktop', fs).newCwdId, 'documents');

  // Drive switching
  assert.equal(parseAndExecuteCommand('c:', 'desktop', fs).output, '');
  assert.ok(parseAndExecuteCommand('z:', 'desktop', fs).output.includes('cannot find the drive'));

  // Bare echo and echo.
  assert.equal(parseAndExecuteCommand('echo', 'desktop', fs).output, 'ECHO is on.');
  assert.equal(parseAndExecuteCommand('echo.', 'desktop', fs).output, ' ');

  // Quoted filename with spaces in redirection
  assert.equal(parseAndExecuteCommand('echo Hello Spaces > "my notes.txt"', 'desktop', fs).output, '');
  assert.equal(parseAndExecuteCommand('type "my notes.txt"', 'desktop', fs).output, 'Hello Spaces');

  // Nested mkdir and subdirectory redirection
  assert.equal(parseAndExecuteCommand('mkdir alpha\\beta', 'desktop', fs).output, '');
  assert.equal(parseAndExecuteCommand('echo nested text > alpha\\beta\\deep.txt', 'desktop', fs).output, '');
  assert.equal(parseAndExecuteCommand('type alpha\\beta\\deep.txt', 'desktop', fs).output, 'nested text');

  // Wildcard del
  parseAndExecuteCommand('echo a > one.log', 'desktop', fs);
  parseAndExecuteCommand('echo b > two.log', 'desktop', fs);
  assert.equal(parseAndExecuteCommand('del *.log', 'desktop', fs).output, '');
  assert.ok(!fs.getChildren('desktop').some((c) => c.name.endsWith('.log')));

  // Comments ignored silently
  assert.equal(parseAndExecuteCommand('rem this is a comment', 'desktop', fs).output, '');
  assert.equal(parseAndExecuteCommand(':: another comment', 'desktop', fs).output, '');
});

test('Terminal supports env vars (set / %VAR%), help <cmd>, dir /b, start URLs, classic commands, and clean systeminfo', async () => {
  const { isHexColorLight } = await import('./terminalParser');
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);

  // Clean systeminfo (no platform/emulator leaks)
  const sysInfo = parseAndExecuteCommand('systeminfo', 'desktop', fs).output;
  assert.ok(!/ai studio/i.test(sysInfo));
  assert.ok(!/emulator/i.test(sysInfo));
  assert.ok(sysInfo.includes('Microsoft Corporation'));

  // Environment variables & chained expansion
  const setChain = parseAndExecuteCommand('set PROJECT=Win11 && echo %PROJECT% on %COMPUTERNAME%', 'desktop', fs);
  assert.equal(setChain.output, 'Win11 on WINDOWS11-PC');
  assert.equal(parseAndExecuteCommand('echo %CD%', 'desktop', fs).output, 'C:\\Users\\User\\Desktop');
  assert.ok(parseAndExecuteCommand('set USER', 'desktop', fs).output.includes('USERNAME=User'));

  // Per-command help and /?
  assert.ok(parseAndExecuteCommand('help dir', 'desktop', fs).output.includes('/B'));
  assert.ok(parseAndExecuteCommand('cd /?', 'desktop', fs).output.includes('CHDIR'));

  // dir /b bare format
  const dirBare = parseAndExecuteCommand('dir /b', 'desktop', fs).output;
  assert.ok(dirBare.includes('Welcome to Windows 11.txt'));
  assert.ok(!dirBare.includes('Volume in drive C'));

  // start URL and powershell tab
  const startUrl = parseAndExecuteCommand('start youtube.com', 'desktop', fs);
  assert.equal(startUrl.action?.type, 'launch_app');
  assert.equal(startUrl.action?.payload, 'browser');
  assert.equal(startUrl.action?.params?.url, 'https://youtube.com');

  const startPs = parseAndExecuteCommand('start powershell', 'desktop', fs);
  assert.equal(startPs.action?.type, 'new_tab');
  assert.equal(startPs.action?.payload, 'powershell');

  // Classic commands
  assert.ok(parseAndExecuteCommand('vol', 'desktop', fs).output.includes('4C18-97F2'));
  assert.equal(parseAndExecuteCommand('where notepad', 'desktop', fs).output, 'C:\\Windows\\System32\\notepad.exe');
  assert.ok(parseAndExecuteCommand('netstat', 'desktop', fs).output.includes('LISTENING'));
  assert.ok(parseAndExecuteCommand('tracert google.com', 'desktop', fs).output.includes('Trace complete.'));
  assert.ok(parseAndExecuteCommand('nslookup google.com', 'desktop', fs).output.includes('Non-authoritative answer'));
  assert.ok(parseAndExecuteCommand('sfc /scannow', 'desktop', fs).output.includes('100% complete'));
  assert.ok(parseAndExecuteCommand('chkdsk', 'desktop', fs).output.includes('NTFS'));
  assert.equal(
    parseAndExecuteCommand('doskey /history', 'desktop', fs, [], 'cmd', {
      commandHistory: ['ver', 'dir /b'],
    }).output,
    'ver\ndir /b'
  );

  // Light vs dark color contrast helper for active tab styling
  assert.equal(isHexColorLight('#f2f2f2'), true);
  assert.equal(isHexColorLight('#f9f1a5'), true);
  assert.equal(isHexColorLight('#0c0c0c'), false);
  assert.equal(isHexColorLight('#012456'), false);
});

