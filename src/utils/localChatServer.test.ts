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

test('localChatServer enforces full moderation controls and persists everything to disk across restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'win11-local-chat-test-'));
  const persistPath = path.join(tmpDir, 'chat-store.json');

  try {
    const svc1 = createLocalChatService({ persistPath });
    const owner = svc1.register({ username: 'OwnerAlex', password: 'password123' });
    const member = svc1.register({ username: 'MemberSam', password: 'password123' });
    const troll = svc1.register({ username: 'TrollUser', password: 'password123' });
    assert.equal(owner.ok && member.ok && troll.ok, true);

    // Owner configures blocked word filter & slow mode
    const modUpdate = svc1.updateModerationSettings('owneralex', {
      blockedWords: ['spoiler', 'spamlink'],
      slowModeSeconds: 0,
      lockedRoomIds: [],
    });
    assert.equal(modUpdate.ok, true);

    // Regular member cannot update moderation settings
    const badModUpdate = svc1.updateModerationSettings('membersam', { blockedWords: [] });
    assert.equal(badModUpdate.ok, false);
    if (!badModUpdate.ok) assert.equal(badModUpdate.status, 403);

    // Blocked word stops member from sending or editing blocked content
    const blockedSend = svc1.sendMessage('membersam', {
      roomId: 'general',
      text: 'Here is a big spoiler for everyone',
    });
    assert.equal(blockedSend.ok, false);
    if (!blockedSend.ok) assert.equal(blockedSend.status, 400);

    // Clean message succeeds, then member edits it safely
    const goodMsg = svc1.sendMessage('membersam', {
      roomId: 'general',
      text: 'Hello everyone!',
    });
    assert.equal(goodMsg.ok, true);
    if (!goodMsg.ok) return;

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

    // Troll sends a bad message -> Member reports it -> Owner resolves & removes it
    const trollMsg = svc1.sendMessage('trolluser', {
      roomId: 'general',
      text: 'Annoying spam message',
    });
    assert.equal(trollMsg.ok, true);
    if (!trollMsg.ok) return;

    const rep = svc1.reportMessage('membersam', {
      messageId: trollMsg.message.id,
      reason: 'Spamming general chat',
    });
    assert.equal(rep.ok, true);
    if (!rep.ok) return;

    // Regular member state does not leak reports or mod log
    const memberState = svc1.getStateForUser('membersam');
    assert.ok(memberState);
    assert.equal(memberState.reports.length, 0);
    assert.equal(memberState.modLog.length, 0);
    assert.equal(memberState.moderation.blockedWords.length, 0);

    // Owner sees report and resolves while deleting the reported message
    const ownerState = svc1.getStateForUser('owneralex');
    assert.ok(ownerState);
    assert.equal(ownerState.reports.length, 1);
    const resolved = svc1.resolveReport('owneralex', rep.report.id, 'resolved', true);
    assert.equal(resolved.ok, true);

    // Owner mutes MemberSam -> sending & editing blocked -> unmutes -> allowed again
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
    assert.deepEqual(persistedState.moderation.blockedWords, ['spoiler', 'spamlink']);
    assert.equal(persistedState.users.find((u) => u.usernameKey === 'membersam')?.role, 'moderator');
    assert.equal(persistedState.users.find((u) => u.usernameKey === 'trolluser')?.banned, true);
    assert.ok(persistedState.modLog.length >= 4);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
