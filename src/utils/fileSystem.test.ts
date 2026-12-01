/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { VirtualFileSystem, INITIAL_FS_ITEMS } from './fileSystem';

test('VirtualFileSystem initializes with initial folders and files', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const desktop = fs.getItem('desktop');
  assert.ok(desktop);
  assert.equal(desktop.name, 'Desktop');

  const children = fs.getChildren('desktop');
  assert.ok(children.length >= 2);
  const welcomeFile = children.find(c => c.name.includes('Welcome'));
  assert.ok(welcomeFile);
});

test('VirtualFileSystem resolve path and path string', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const desktopPath = fs.getPath('desktop');
  assert.equal(desktopPath, 'C:\\Users\\User\\Desktop');

  const resolved = fs.getItemByPath('C:\\Users\\User\\Desktop');
  assert.ok(resolved);
  assert.equal(resolved.id, 'desktop');

  const resolvedWelcome = fs.getItemByPath('C:/Users/User/Desktop/Welcome to Windows 11.txt');
  assert.ok(resolvedWelcome);
  assert.equal(resolvedWelcome.type, 'file');
});

test('VirtualFileSystem create, read, update, rename, delete', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  
  // Create file
  const file = fs.createFile('documents', 'test_doc.txt', 'Hello Windows 11');
  assert.equal(file.name, 'test_doc.txt');
  assert.equal(file.parentId, 'documents');
  assert.equal(file.content, 'Hello Windows 11');

  // Update file
  const updated = fs.updateFile(file.id, 'Updated content');
  assert.equal(updated, true);
  assert.equal(fs.getItem(file.id)?.content, 'Updated content');

  // Rename file
  const renamed = fs.renameItem(file.id, 'renamed_doc.txt');
  assert.equal(renamed, true);
  assert.equal(fs.getItem(file.id)?.name, 'renamed_doc.txt');

  // Search
  const searchResults = fs.search('renamed_doc');
  assert.equal(searchResults.length, 1);
  assert.equal(searchResults[0].id, file.id);

  // Delete
  const deleted = fs.deleteItem(file.id);
  assert.equal(deleted, true);
  assert.equal(fs.getItem(file.id), null);
});

test('VirtualFileSystem cloud storage items support', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);
  const onedrive = fs.getItem('onedrive');
  assert.ok(onedrive);
  assert.equal(onedrive.isCloud, true);

  const cloudFile = fs.createFile('onedrive', 'presentation.txt', 'Cloud data', true);
  assert.equal(cloudFile.isCloud, true);
  assert.equal(cloudFile.cloudSyncState, 'synced');

  // Copy item
  const copied = fs.copyItem(cloudFile.id, 'desktop');
  assert.ok(copied);
  assert.equal(copied.parentId, 'desktop');
  assert.ok(copied.name.includes('- Copy'));

  // Move item
  const moved = fs.moveItem(copied.id, 'documents');
  assert.equal(moved, true);
  assert.equal(fs.getItem(copied.id)?.parentId, 'documents');
});

test('VirtualFileSystem supports C:\\Windows, Recycle Bin move/restore/empty, and breadcrumbs', () => {
  const fs = new VirtualFileSystem(INITIAL_FS_ITEMS);

  // System folders reachable by path
  const winFolder = fs.getItemByPath('C:\\Windows\\System32');
  assert.ok(winFolder);
  assert.equal(winFolder.id, 'system32-dir');

  const crumbs = fs.getBreadcrumbs('desktop');
  assert.deepEqual(
    crumbs.map((c) => c.name),
    ['C:', 'Users', 'User', 'Desktop']
  );

  // Recycle Bin move & restore metadata
  const temp = fs.createFile('desktop', 'discarded.txt', 'trash me');
  assert.equal(fs.moveToRecycleBin(temp.id), true);
  const trashed = fs.getItem(temp.id);
  assert.equal(trashed?.parentId, 'recyclebin');
  assert.equal(trashed?.deletedFromPath, 'C:\\Users\\User\\Desktop');
  assert.ok(trashed?.deletedAt);

  assert.equal(fs.restoreFromRecycleBin(temp.id), true);
  assert.equal(fs.getItem(temp.id)?.parentId, 'desktop');
  assert.equal(fs.getItem(temp.id)?.deletedFromPath, undefined);

  // Restore all items
  assert.equal(fs.moveToRecycleBin(temp.id), true);
  const restoredCount = fs.restoreAllFromRecycleBin();
  assert.ok(restoredCount >= 1);
  assert.equal(fs.getItem(temp.id)?.parentId, 'desktop');

  // Recycle Bin empty
  assert.equal(fs.moveToRecycleBin(temp.id), true);
  const emptied = fs.emptyRecycleBin();
  assert.ok(emptied >= 1);
  assert.equal(fs.getItem(temp.id), null);
});
