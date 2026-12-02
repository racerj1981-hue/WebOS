import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceStoreDownloadTask,
  buildInstallerExtractionSteps,
  cancelStoreDownloadTask,
  computeCircularProgressStroke,
  createStoreDownloadTask,
  formatBytesCompact,
  formatDownloadTransferText,
  formatTimeRemaining,
  parseSizeLabelToBytes,
  resolveInstallerStageForProgress,
  resolveTaskbarProgressVisual,
  togglePauseStoreDownloadTask,
} from './win11AppDownloads.ts';

describe('win11AppDownloads', () => {
  it('parses human-readable package sizes into bytes', () => {
    assert.equal(parseSizeLabelToBytes('145 MB'), 145 * 1024 * 1024);
    assert.equal(parseSizeLabelToBytes('1.5 GB'), Math.round(1.5 * 1024 * 1024 * 1024));
    assert.equal(parseSizeLabelToBytes('512 KB'), 512 * 1024);
    assert.equal(parseSizeLabelToBytes('invalid'), 84 * 1024 * 1024);
  });

  it('transitions Store downloads deterministically through starting, acquiring, downloading, installing, and completed', () => {
    let task = createStoreDownloadTask({
      appId: 'spotify',
      appName: 'Spotify Music',
      publisher: 'Spotify AB',
      iconName: 'spotify',
      sizeLabel: '145 MB',
      now: 1000,
    });

    assert.equal(task.phase, 'starting');
    assert.equal(task.statusText, 'Starting download...');
    assert.equal(task.downloadedBytes, 0);

    task = advanceStoreDownloadTask(task, 5, 0, 1200);
    assert.equal(task.phase, 'starting');
    assert.equal(task.progressPct, 5);

    task = advanceStoreDownloadTask(task, 8, 0, 1400);
    assert.equal(task.phase, 'acquiring');
    assert.equal(task.statusText, 'Acquiring license...');
    assert.equal(task.downloadedBytes, 0);

    task = advanceStoreDownloadTask(task, 39, 42.6, 2000);
    assert.equal(task.phase, 'downloading');
    assert.equal(task.statusText, 'Downloading...');
    assert.equal(task.progressPct, 52);
    assert.equal(task.speedMbps, 42.6);
    assert.ok(task.downloadedBytes > 0 && task.downloadedBytes < task.totalBytes);

    task = advanceStoreDownloadTask(task, 40, 0, 2600);
    assert.equal(task.phase, 'installing');
    assert.equal(task.statusText, 'Installing...');
    assert.equal(task.downloadedBytes, task.totalBytes);
    assert.equal(task.speedMbps, 0);

    task = advanceStoreDownloadTask(task, 15, 0, 3100);
    assert.equal(task.phase, 'completed');
    assert.equal(task.statusText, 'Installed');
    assert.equal(task.progressPct, 100);
    assert.equal(task.downloadedBytes, task.totalBytes);
    assert.equal(task.completedAt, 3100);

    const afterDone = advanceStoreDownloadTask(task, 10, 50, 4000);
    assert.deepEqual(afterDone, task);
  });

  it('pauses and resumes downloads cleanly without advancing while paused', () => {
    const downloading = advanceStoreDownloadTask(
      createStoreDownloadTask({
        appId: 'spotify',
        appName: 'Spotify Music',
        publisher: 'Spotify AB',
        iconName: 'spotify',
        sizeLabel: '145 MB',
      }),
      42,
      36.0
    );
    const paused = togglePauseStoreDownloadTask(downloading);
    assert.equal(paused.paused, true);
    assert.equal(paused.statusText, 'Paused');
    assert.equal(paused.speedMbps, 0);

    const stillPaused = advanceStoreDownloadTask(paused, 20, 40);
    assert.equal(stillPaused.progressPct, paused.progressPct);

    const resumed = togglePauseStoreDownloadTask(paused);
    assert.equal(resumed.paused, false);
    assert.equal(resumed.statusText, 'Downloading...');
  });

  it('supports cancelling an active download without mutating completed downloads', () => {
    const active = advanceStoreDownloadTask(
      createStoreDownloadTask({
        appId: 'vscode',
        appName: 'Visual Studio Code',
        publisher: 'Microsoft Corporation',
        iconName: 'vscode',
        sizeLabel: '268 MB',
      }),
      40,
      38.2
    );
    const cancelled = cancelStoreDownloadTask(active);
    assert.equal(cancelled.phase, 'cancelled');
    assert.equal(cancelled.speedMbps, 0);
    assert.equal(advanceStoreDownloadTask(cancelled, 20, 40).phase, 'cancelled');
  });

  it('resolves taskbar progress visual states accurately', () => {
    assert.deepEqual(resolveTaskbarProgressVisual(undefined), {
      active: false,
      mode: 'none',
      fillPct: 0,
    });
    assert.deepEqual(
      resolveTaskbarProgressVisual({ appId: 'store', progress: 64.4, state: 'normal' }),
      { active: true, mode: 'normal', fillPct: 64 }
    );
    assert.deepEqual(
      resolveTaskbarProgressVisual({ appId: 'explorer', progress: 120, state: 'attention' }),
      { active: true, mode: 'attention', fillPct: 100 }
    );
  });

  it('formats transfer telemetry, time remaining, and byte sizes cleanly', () => {
    assert.equal(formatBytesCompact(145 * 1024 * 1024), '145.0 MB');
    assert.equal(
      formatDownloadTransferText(50 * 1024 * 1024, 145 * 1024 * 1024, 36.4),
      '50.0 MB of 145.0 MB • 36.4 MB/s'
    );
    assert.equal(
      formatDownloadTransferText(145 * 1024 * 1024, 145 * 1024 * 1024, 0),
      '145.0 MB of 145.0 MB'
    );
    assert.equal(formatTimeRemaining(50 * 1024 * 1024, 50), 'About 5 seconds');
    assert.equal(formatTimeRemaining(300 * 1024 * 1024, 25), 'About 12 seconds');
    assert.equal(formatTimeRemaining(100 * 1024 * 1024, 0), 'Calculating...');
  });

  it('computes circular Windows 11 progress ring geometry accurately', () => {
    const empty = computeCircularProgressStroke(0, 12);
    const half = computeCircularProgressStroke(50, 12);
    const full = computeCircularProgressStroke(100, 12);
    assert.equal(empty.dashOffset, empty.circumference);
    assert.ok(Math.abs(half.dashOffset - half.circumference / 2) < 0.05);
    assert.equal(full.dashOffset, 0);
  });

  it('generates realistic Windows 11 installer extraction steps and maps progress cleanly', () => {
    const steps = buildInstallerExtractionSteps(
      'Visual Studio Code',
      'VSCodeUserSetup-x64-1.95.2.exe'
    );
    assert.ok(steps.length >= 6);
    assert.ok(steps[0].includes('VSCodeUserSetup-x64-1.95.2.exe'));
    assert.ok(steps[1].includes('C:\\Program Files\\Visual Studio Code'));

    const early = resolveInstallerStageForProgress(10, steps);
    assert.equal(early.activeStepIndex, 0);
    assert.equal(early.completedLog.length, 1);

    const late = resolveInstallerStageForProgress(99, steps);
    assert.equal(late.activeStepIndex, steps.length - 1);
    assert.equal(late.completedLog.length, steps.length);
  });
});
