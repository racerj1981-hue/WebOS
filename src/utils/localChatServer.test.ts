/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createLocalChatService } from './localChatServer';

test('localChatServer registers users with username+password (no email), hashes passwords, and assigns first account as owner', () => {
  const svc = createLocalChatService({ persistPath: null });

  const reg = svc.register({ username: 'Alex', password: 'password123', avatarColor: '#0078D4' });
  assert.equal(reg.ok, true);
  if (!reg.ok) return;
  assert.equal(reg.session.user.username, 'Alex');
  assert.equal(reg.session.user.role, 'owner');
  assert.ok(reg.session.token.length >= 32);

  // Second account is a regular member
  const reg2 = svc.register({ username: 'Sam', password: 'password123' });
  assert.equal(reg2.ok, true);
  if (reg2.ok) assert.equal(reg2.session.user.role, 'member');

  // Duplicate username (case-insensitive) rejected
  const dup = svc.register({ username: 'alex', password: 'anotherPassword' });
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.status, 409);

  // Wrong password rejected
  const badLogin = svc.login({ username: 'Alex', password: 'wrongpassword' });
  assert.equal(badLogin.ok, false);
  if (!badLogin.ok) assert.equal(badLogin.status, 401);

  // Correct password succeeds
  const okLogin = svc.login({ username: 'alex', password: 'password123' });
  assert.equal(okLogin.ok, true);

  // Logout invalidates token
  if (okLogin.ok) {
    assert.ok(svc.verifyToken(okLogin.session.token));
    svc.logout(okLogin.session.token);
    assert.equal(svc.verifyToken(okLogin.session.token), null);
  }
});

test('localChatServer enforces DM room isolation and author-only editing & deletion', () => {
  const svc = createLocalChatService({ persistPath: null });
  const alex = svc.register({ username: 'Alex', password: 'password123' }); // owner
  const sam = svc.register({ username: 'Sam', password: 'password123' }); // member
  const jordan = svc.register({ username: 'Jordan', password: 'password123' }); // member
  assert.equal(alex.ok && sam.ok && jordan.ok, true);

  // Create DM between Alex and Sam
  const dm = svc.openOrCreateDm('alex', 'sam');
  assert.equal(dm.ok, true);
  if (!dm.ok) return;

  // Alex sends message in DM
  const sent = svc.sendMessage('alex', { roomId: dm.room.id, text: 'Hi Sam!' });
  assert.equal(sent.ok, true);
  if (!sent.ok) return;

  // Jordan cannot send messages to Alex/Sam DM or see it in state
  const jordanSend = svc.sendMessage('jordan', { roomId: dm.room.id, text: 'Sneaking in' });
  assert.equal(jordanSend.ok, false);
  if (!jordanSend.ok) assert.equal(jordanSend.status, 404);

  const jordanState = svc.getStateForUser('jordan');
  assert.ok(jordanState);
  assert.equal(jordanState.rooms.some((r) => r.id === dm.room.id), false);

  // Sam cannot edit or delete Alex's message
  const samEdit = svc.editMessage('sam', { messageId: sent.message.id, text: 'Tampered' });
  assert.equal(samEdit.ok, false);
  if (!samEdit.ok) assert.equal(samEdit.status, 403);

  const samDelete = svc.deleteMessage('sam', sent.message.id);
  assert.equal(samDelete.ok, false);
  if (!samDelete.ok) assert.equal(samDelete.status, 403);

  // Alex can edit their own message and receives editedAt
  const alexEdit = svc.editMessage('alex', { messageId: sent.message.id, text: 'Hi Sam (updated)!' });
  assert.equal(alexEdit.ok, true);
  if (alexEdit.ok) {
    assert.equal(alexEdit.message.text, 'Hi Sam (updated)!');
    assert.ok(typeof alexEdit.message.editedAt === 'number');
  }

  // Alex can delete their own message
  const alexDelete = svc.deleteMessage('alex', sent.message.id);
  assert.equal(alexDelete.ok, true);
});

test('localChatServer enforces built-in immutable Auto-Mod, hides logs/reports, and persists everything to disk across restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'win11-local-chat-test-'));
  const persistPath = path.join(tmpDir, 'chat-store.json');

  try {
    const svc1 = createLocalChatService({ persistPath });
    const owner = svc1.register({ username: 'OwnerAlex', password: 'password123' });
    const member = svc1.register({ username: 'MemberSam', password: 'password123' });
    const troll = svc1.register({ username: 'TrollUser', password: 'password123' });
    assert.equal(owner.ok && member.ok && troll.ok, true);

    // Nobody (not even Owner) can edit or disable built-in Auto-Mod
    const editBlockedWords = svc1.updateModerationSettings('owneralex', {
      blockedWords: ['custom'],
    });
    assert.equal(editBlockedWords.ok, false);
    if (!editBlockedWords.ok) assert.equal(editBlockedWords.status, 403);

    const editSlowMode = svc1.updateModerationSettings('owneralex', {
      slowModeSeconds: 10,
    });
    assert.equal(editSlowMode.ok, false);
    if (!editSlowMode.ok) assert.equal(editSlowMode.status, 403);

    // Owner CAN lock/unlock a channel
    const lockChannel = svc1.updateModerationSettings('owneralex', {
      lockedRoomIds: ['projects'],
    });
    assert.equal(lockChannel.ok, true);

    // Regular member cannot update channel lock settings
    const badModUpdate = svc1.updateModerationSettings('membersam', { lockedRoomIds: [] });
    assert.equal(badModUpdate.ok, false);
    if (!badModUpdate.ok) assert.equal(badModUpdate.status, 403);

    // Built-in Auto-Mod blocks unsafe words for BOTH regular members AND owners
    const memberBlockedSend = svc1.sendMessage('membersam', {
      roomId: 'general',
      text: 'Claim free robux right here!',
    });
    assert.equal(memberBlockedSend.ok, false);
    if (!memberBlockedSend.ok) assert.equal(memberBlockedSend.status, 400);

    const ownerBlockedSend = svc1.sendMessage('owneralex', {
      roomId: 'general',
      text: 'This is bullshit',
    });
    assert.equal(ownerBlockedSend.ok, false);
    if (!ownerBlockedSend.ok) assert.equal(ownerBlockedSend.status, 400);

    // Clean message succeeds, then member edits it safely
    const goodMsg = svc1.sendMessage('membersam', {
      roomId: 'general',
      text: 'Hello everyone!',
    });
    assert.equal(goodMsg.ok, true);
    if (!goodMsg.ok) return;

    // Built-in Auto-Mod also blocks editing a clean message into unsafe text
    const badEdit = svc1.editMessage('membersam', {
      messageId: goodMsg.message.id,
      text: 'Click javascript:alert(1)',
    });
    assert.equal(badEdit.ok, false);
    if (!badEdit.ok) assert.equal(badEdit.status, 400);

    // Even owner cannot edit another user's words
    const ownerEditMember = svc1.editMessage('owneralex', {
      messageId: goodMsg.message.id,
      text: 'Forged text',
    });
    assert.equal(ownerEditMember.ok, false);
    if (!ownerEditMember.ok) assert.equal(ownerEditMember.status, 403);

    // Member edits their own message cleanly
    const memberEdit = svc1.editMessage('membersam', {
      messageId: goodMsg.message.id,
      text: 'Hello everyone, glad to be here!',
    });
    assert.equal(memberEdit.ok, true);

    // Troll sends a message -> Owner deletes it as moderator in public channel
    const trollMsg = svc1.sendMessage('trolluser', {
      roomId: 'general',
      text: 'Annoying off-topic message',
    });
    assert.equal(trollMsg.ok, true);
    if (!trollMsg.ok) return;

    const ownerDel = svc1.deleteMessage('owneralex', trollMsg.message.id);
    assert.equal(ownerDel.ok, true);

    // Nobody (neither Member nor Owner) can see reports or moderation logs
    const memberState = svc1.getStateForUser('membersam');
    assert.ok(memberState);
    assert.equal(memberState.reports.length, 0);
    assert.equal(memberState.modLog.length, 0);

    const ownerState = svc1.getStateForUser('owneralex');
    assert.ok(ownerState);
    assert.equal(ownerState.reports.length, 0);
    assert.equal(ownerState.modLog.length, 0);
    assert.equal(ownerState.moderation.autoModLocked, true);

    // Owner mutes MemberSam -> sending blocked -> unmutes -> allowed again
    const muteRes = svc1.setUserMute('owneralex', 'membersam', 15);
    assert.equal(muteRes.ok, true);
    const mutedSend = svc1.sendMessage('membersam', { roomId: 'general', text: 'Can I talk?' });
    assert.equal(mutedSend.ok, false);
    if (!mutedSend.ok) assert.equal(mutedSend.status, 403);
    assert.equal(svc1.setUserMute('owneralex', 'membersam', null).ok, true);

    // Owner bans TrollUser -> login blocked and existing token invalidated
    if (troll.ok) {
      assert.ok(svc1.verifyToken(troll.session.token));
      assert.equal(svc1.setUserBan('owneralex', 'trolluser', true).ok, true);
      assert.equal(svc1.verifyToken(troll.session.token), null);
      const trollLogin = svc1.login({ username: 'TrollUser', password: 'password123' });
      assert.equal(trollLogin.ok, false);
      if (!trollLogin.ok) assert.equal(trollLogin.status, 403);
    }

    // Owner promotes MemberSam to Moderator
    const promote = svc1.setUserRole('owneralex', 'membersam', 'moderator');
    assert.equal(promote.ok, true);

    // Restart server from the same persisted JSON file and verify EVERYTHING saved!
    const svc2 = createLocalChatService({ persistPath });
    const reLoginOwner = svc2.login({ username: 'OwnerAlex', password: 'password123' });
    assert.equal(reLoginOwner.ok, true);
    if (!reLoginOwner.ok) return;
    assert.equal(reLoginOwner.session.user.role, 'owner');

    const persistedState = svc2.getStateForUser('owneralex');
    assert.ok(persistedState);
    const generalMsgs = persistedState.messagesByRoom['general'] || [];
    assert.equal(generalMsgs.length, 1);
    assert.equal(generalMsgs[0].text, 'Hello everyone, glad to be here!');
    assert.ok(typeof generalMsgs[0].editedAt === 'number');
    assert.deepEqual(persistedState.moderation.lockedRoomIds, ['projects']);
    assert.equal(persistedState.users.find((u) => u.usernameKey === 'membersam')?.role, 'moderator');
    assert.equal(persistedState.users.find((u) => u.usernameKey === 'trolluser')?.banned, true);
    assert.equal(persistedState.reports.length, 0);
    assert.equal(persistedState.modLog.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('localChatServer creates, assigns, persists, and cleans up custom animated roles with strict RBAC', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'win11-local-chat-roles-'));
  const persistPath = path.join(tmpDir, 'chat-store.json');

  try {
    const svc1 = createLocalChatService({ persistPath });
    assert.equal(svc1.register({ username: 'OwnerAlex', password: 'password123' }).ok, true);
    assert.equal(svc1.register({ username: 'MemberSam', password: 'password123' }).ok, true);

    // Regular member cannot create custom roles
    const memberCreate = svc1.saveCustomRole('membersam', {
      name: 'Hacker',
      color: '#EF4444',
      animation: 'rainbow',
      icon: 'flame',
    });
    assert.equal(memberCreate.ok, false);
    if (!memberCreate.ok) assert.equal(memberCreate.status, 403);

    // Owner creates two custom roles with gradient + animations
    const vipRes = svc1.saveCustomRole('owneralex', {
      name: 'VIP',
      color: '#F59E0B',
      secondaryColor: '#EF4444',
      animation: 'shimmer',
      icon: 'crown',
    });
    assert.equal(vipRes.ok, true);
    if (!vipRes.ok) return;

    const devRes = svc1.saveCustomRole('owneralex', {
      name: 'Developer',
      color: '#06B6D4',
      secondaryColor: '#3B82F6',
      animation: 'glow',
      icon: 'code',
    });
    assert.equal(devRes.ok, true);
    if (!devRes.ok) return;

    // Duplicate role name rejected with 409
    const dupRes = svc1.saveCustomRole('owneralex', {
      name: 'vip',
      color: '#22C55E',
      animation: 'pulse',
      icon: 'star',
    });
    assert.equal(dupRes.ok, false);
    if (!dupRes.ok) assert.equal(dupRes.status, 409);

    // Regular member cannot assign roles
    const badAssign = svc1.assignUserCustomRoles('membersam', 'membersam', [vipRes.role.id]);
    assert.equal(badAssign.ok, false);
    if (!badAssign.ok) assert.equal(badAssign.status, 403);

    // Owner assigns both roles to MemberSam and VIP to self
    const assignSam = svc1.assignUserCustomRoles('owneralex', 'membersam', [
      vipRes.role.id,
      devRes.role.id,
      'nonexistent-role',
    ]);
    assert.equal(assignSam.ok, true);
    if (assignSam.ok) {
      assert.deepEqual(assignSam.user.customRoleIds, [vipRes.role.id, devRes.role.id]);
    }
    assert.equal(
      svc1.assignUserCustomRoles('owneralex', 'owneralex', [vipRes.role.id]).ok,
      true
    );

    // Any signed-in user can update their own avatar color
    const colorRes = svc1.updateAvatarColor('membersam', '#EC4899');
    assert.equal(colorRes.ok, true);
    if (colorRes.ok) assert.equal(colorRes.user.avatarColor, '#EC4899');

    // Restart from disk and verify custom roles + assignments + avatar color persisted
    const svc2 = createLocalChatService({ persistPath });
    const state2 = svc2.getStateForUser('owneralex');
    assert.ok(state2);
    assert.equal(state2.customRoles?.length, 2);
    const sam2 = state2.users.find((u) => u.usernameKey === 'membersam');
    assert.deepEqual(sam2?.customRoleIds, [vipRes.role.id, devRes.role.id]);
    assert.equal(sam2?.avatarColor, '#EC4899');

    // Deleting a role removes it from customRoles and cleans up every user's customRoleIds
    const delRes = svc2.deleteCustomRole('owneralex', vipRes.role.id);
    assert.equal(delRes.ok, true);
    const stateAfterDel = svc2.getStateForUser('owneralex');
    assert.ok(stateAfterDel);
    assert.equal(stateAfterDel.customRoles?.length, 1);
    assert.deepEqual(
      stateAfterDel.users.find((u) => u.usernameKey === 'membersam')?.customRoleIds,
      [devRes.role.id]
    );
    assert.deepEqual(
      stateAfterDel.users.find((u) => u.usernameKey === 'owneralex')?.customRoleIds,
      []
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Roles & Effects password gate verifies scrypt digest, rate-limits brute force, revokes tokens, and unlocks regular members', () => {
  const svc = createLocalChatService({ persistPath: null });
  const owner = svc.register({ username: 'OwnerOne', password: 'password123' });
  const member = svc.register({ username: 'MemberTwo', password: 'password123' });
  assert.equal(owner.ok, true);
  assert.equal(member.ok, true);

  // Empty password -> 400
  const emptyRes = svc.unlockRolesStudio('', 'membertwo', 'membertwo');
  assert.equal(emptyRes.ok, false);
  if (!emptyRes.ok) assert.equal(emptyRes.status, 400);

  // Wrong case & wrong password -> 403
  const wrongCase = svc.unlockRolesStudio('racerjay', 'membertwo', 'membertwo');
  assert.equal(wrongCase.ok, false);
  if (!wrongCase.ok) assert.equal(wrongCase.status, 403);

  // Exact password succeeds and yields a valid token scoped to actor
  const okRes = svc.unlockRolesStudio('RacerJay', 'membertwo', 'membertwo');
  assert.equal(okRes.ok, true);
  if (!okRes.ok) return;
  assert.equal(svc.isRolesUnlockTokenValid(okRes.unlockToken, 'membertwo'), true);
  assert.equal(svc.isRolesUnlockTokenValid(okRes.unlockToken, 'ownerone'), false);

  // With passcodeUnlocked: true, a regular member can create and assign custom roles
  const created = svc.saveCustomRole(
    'membertwo',
    {
      name: 'Racer',
      color: '#EF4444',
      secondaryColor: '#F59E0B',
      animation: 'shimmer',
      icon: 'zap',
    },
    { passcodeUnlocked: true }
  );
  assert.equal(created.ok, true);
  if (created.ok) {
    const assigned = svc.assignUserCustomRoles('membertwo', 'membertwo', [created.role.id], {
      passcodeUnlocked: true,
    });
    assert.equal(assigned.ok, true);
    if (assigned.ok) {
      assert.deepEqual(assigned.user.customRoleIds, [created.role.id]);
    }
  }

  // Revoking the unlock token immediately invalidates it
  svc.revokeRolesUnlockToken(okRes.unlockToken);
  assert.equal(svc.isRolesUnlockTokenValid(okRes.unlockToken, 'membertwo'), false);

  // Brute-force attempts hit rate limit (8 failures -> 9th returns 429)
  for (let i = 0; i < 8; i++) {
    const fail = svc.unlockRolesStudio(`bad-${i}`, 'brute-client');
    assert.equal(fail.ok, false);
    if (!fail.ok) assert.equal(fail.status, 403);
  }
  const throttled = svc.unlockRolesStudio('RacerJay', 'brute-client');
  assert.equal(throttled.ok, false);
  if (!throttled.ok) assert.equal(throttled.status, 429);

  // Optional env override works when set
  const prevEnv = process.env.LOCAL_CHAT_ROLES_PASSWORD;
  try {
    process.env.LOCAL_CHAT_ROLES_PASSWORD = 'CustomOverride99';
    assert.equal(svc.unlockRolesStudio('RacerJay', 'env-client').ok, false);
    assert.equal(svc.unlockRolesStudio('CustomOverride99', 'env-client').ok, true);
  } finally {
    if (prevEnv === undefined) {
      delete process.env.LOCAL_CHAT_ROLES_PASSWORD;
    } else {
      process.env.LOCAL_CHAT_ROLES_PASSWORD = prevEnv;
    }
  }
});

