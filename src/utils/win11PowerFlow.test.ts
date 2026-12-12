import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHUT_DOWN_WINDOWS_OPTIONS,
  getShutDownOptionByValue,
  shouldShowClosingAppsScreen,
  formatClosingAppsHeading,
  getForceActionLabel,
  getPowerCurtainStatusLabel,
} from './win11PowerFlow';

test('SHUT_DOWN_WINDOWS_OPTIONS exposes authentic Windows 11 power actions and descriptions', () => {
  assert.equal(SHUT_DOWN_WINDOWS_OPTIONS.length, 4);
  assert.equal(getShutDownOptionByValue('shutdown').label, 'Shut down');
  assert.match(getShutDownOptionByValue('shutdown').description, /turns off the PC/i);
  assert.equal(getShutDownOptionByValue('restart').label, 'Restart');
  assert.equal(getShutDownOptionByValue('sleep').label, 'Sleep');
  assert.equal(getShutDownOptionByValue('lock').label, 'Sign out');
});

test('shouldShowClosingAppsScreen activates only for shutdown or restart when apps are open', () => {
  const oneApp = [{ id: 'w1', appId: 'notepad', title: 'Notepad' }];
  assert.equal(shouldShowClosingAppsScreen([], 'shutdown'), false);
  assert.equal(shouldShowClosingAppsScreen([], 'restart'), false);
  assert.equal(shouldShowClosingAppsScreen(oneApp, 'shutdown'), true);
  assert.equal(shouldShowClosingAppsScreen(oneApp, 'restart'), true);
  assert.equal(shouldShowClosingAppsScreen(oneApp, 'sleep'), false);
  assert.equal(shouldShowClosingAppsScreen(oneApp, 'active'), false);
});

test('formatClosingAppsHeading handles singular/plural app counts and shutdown vs restart', () => {
  assert.equal(formatClosingAppsHeading(1, 'shutdown'), 'Closing 1 app and shutting down');
  assert.equal(formatClosingAppsHeading(3, 'shutdown'), 'Closing 3 apps and shutting down');
  assert.equal(formatClosingAppsHeading(1, 'restart'), 'Closing 1 app and restarting');
  assert.equal(formatClosingAppsHeading(2, 'restart'), 'Closing 2 apps and restarting');
});

test('force action labels and curtain labels match authentic Windows 11 copy', () => {
  assert.equal(getForceActionLabel('shutdown'), 'Shut down anyway');
  assert.equal(getForceActionLabel('restart'), 'Restart anyway');
  assert.equal(getPowerCurtainStatusLabel('shutdown'), 'Shutting down');
  assert.equal(getPowerCurtainStatusLabel('restart'), 'Restarting');
});
