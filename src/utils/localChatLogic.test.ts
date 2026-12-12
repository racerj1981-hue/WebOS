/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDmRoomId,
  canAccessRoom,
  filterRoomMessages,
  getInitials,
  getRoomDisplayName,
  removeMessageById,
  sanitizeAvatarColor,
  upsertMessageIdempotent,
  upsertRoomIdempotent,
  validateChatMessageText,
  validateChatPassword,
  validateChatRoomName,
  validateChatUsername,
  type ChatMessage,
  type ChatRoom,
  type ChatUserPublic,
} from './localChatLogic';

test('validateChatUsername accepts valid handles and rejects emails, short names, or special characters', () => {
  assert.deepEqual(validateChatUsername('Alex_99'), {
    ok: true,
    username: 'Alex_99',
    key: 'alex_99',
  });
  assert.equal(validateChatUsername('alex@example.com').ok, false);
  assert.equal(validateChatUsername('ab').ok, false);
  assert.equal(validateChatUsername('a'.repeat(25)).ok, false);
  assert.equal(validateChatUsername('has spaces').ok, false);
  assert.equal(validateChatUsername('-starts-dash').ok, false);
});

test('validateChatPassword enforces minimum and maximum length bounds', () => {
  assert.equal(validateChatPassword('').ok, false);
  assert.equal(validateChatPassword('12345').ok, false);
  assert.equal(validateChatPassword('secret123').ok, true);
  assert.equal(validateChatPassword('x'.repeat(129)).ok, false);
});

test('validateChatRoomName normalizes hashtags and whitespace into valid slugs', () => {
  assert.deepEqual(validateChatRoomName('#Study Group'), {
    ok: true,
    name: 'study-group',
    slug: 'study-group',
  });
  assert.equal(validateChatRoomName('a').ok, false);
  assert.equal(validateChatRoomName('bad!room').ok, false);
});

test('validateChatMessageText rejects empty and oversized payloads', () => {
  assert.equal(validateChatMessageText('   ').ok, false);
  assert.deepEqual(validateChatMessageText('  Hello team!  '), {
    ok: true,
    text: 'Hello team!',
  });
  assert.equal(validateChatMessageText('a'.repeat(1001)).ok, false);
});

test('buildDmRoomId and canAccessRoom enforce deterministic private DM isolation', () => {
  const dmId1 = buildDmRoomId('Alex', 'Sam');
  const dmId2 = buildDmRoomId('sam', 'alex');
  assert.equal(dmId1, 'dm:alex:sam');
  assert.equal(dmId1, dmId2);

  const dmRoom: ChatRoom = {
    id: dmId1,
    name: 'Direct Message',
    topic: '',
    type: 'dm',
    members: ['alex', 'sam'],
    createdBy: 'alex',
    createdAt: 1000,
  };
  assert.equal(canAccessRoom(dmRoom, 'Alex'), true);
  assert.equal(canAccessRoom(dmRoom, 'sam'), true);
  assert.equal(canAccessRoom(dmRoom, 'jordan'), false);

  const users: ChatUserPublic[] = [
    {
      username: 'Alex',
      usernameKey: 'alex',
      avatarColor: '#0078D4',
      createdAt: 1,
      online: true,
      role: 'owner',
      mutedUntil: null,
      banned: false,
    },
    {
      username: 'Sam',
      usernameKey: 'sam',
      avatarColor: '#0E7A6D',
      createdAt: 2,
      online: false,
      role: 'member',
      mutedUntil: null,
      banned: false,
    },
  ];
  assert.equal(getRoomDisplayName(dmRoom, 'alex', users), 'Sam');
  assert.equal(getRoomDisplayName(dmRoom, 'sam', users), 'Alex');
});

test('upsertMessageIdempotent prevents duplicates on reconnect and preserves order', () => {
  const m1: ChatMessage = {
    id: 'msg-1',
    roomId: 'general',
    authorUsername: 'Alex',
    authorKey: 'alex',
    authorColor: '#0078D4',
    text: 'First',
    createdAt: 100,
  };
  const m2: ChatMessage = {
    id: 'msg-2',
    roomId: 'general',
    authorUsername: 'Sam',
    authorKey: 'sam',
    authorColor: '#0E7A6D',
    text: 'Second',
    createdAt: 200,
  };
  let list = upsertMessageIdempotent([], m2);
  list = upsertMessageIdempotent(list, m1);
  list = upsertMessageIdempotent(list, m1); // duplicate broadcast
  assert.equal(list.length, 2);
  assert.deepEqual(
    list.map((m) => m.id),
    ['msg-1', 'msg-2']
  );

  assert.equal(filterRoomMessages(list, 'second').length, 1);
  assert.equal(filterRoomMessages(list, 'alex').length, 1);
  assert.equal(removeMessageById(list, 'msg-1').length, 1);
});

test('upsertRoomIdempotent, sanitizeAvatarColor, and getInitials behave predictably', () => {
  const r1: ChatRoom = {
    id: 'general',
    name: 'general',
    topic: 'v1',
    type: 'channel',
    members: [],
    createdBy: 'system',
    createdAt: 1,
  };
  const updated = upsertRoomIdempotent([r1], { ...r1, topic: 'v2' });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].topic, 'v2');
  assert.equal(sanitizeAvatarColor('#0E7A6D'), '#0E7A6D');
  assert.equal(sanitizeAvatarColor('javascript:alert(1)'), '#0078D4');
  assert.equal(getInitials('alex_rivera'), 'AR');
  assert.equal(getInitials('sam'), 'SA');
});

test('edit/delete permissions, role hierarchy, mute status, and blocked words filter work accurately', async () => {
  const logic = await import('./localChatLogic');
  const channel: ChatRoom = {
    id: 'general',
    name: 'general',
    topic: '',
    type: 'channel',
    members: [],
    createdBy: 'system',
    createdAt: 1,
  };
  const dm: ChatRoom = {
    id: 'dm:alex:sam',
    name: 'Alex & Sam',
    topic: '',
    type: 'dm',
    members: ['alex', 'sam'],
    createdBy: 'alex',
    createdAt: 1,
  };
  const msg: ChatMessage = {
    id: 'm1',
    roomId: 'general',
    authorUsername: 'Sam',
    authorKey: 'sam',
    authorColor: '#0E7A6D',
    text: 'Original text',
    createdAt: 100,
  };

  // Only the author can edit their own message
  assert.equal(logic.canEditMessage(msg, 'sam'), true);
  assert.equal(logic.canEditMessage(msg, 'alex'), false);

  // Author can always delete; owner/mod can delete in channels but NOT inside others' DMs
  assert.equal(logic.canDeleteMessage(msg, channel, 'sam', 'member'), true);
  assert.equal(logic.canDeleteMessage(msg, channel, 'alex', 'owner'), true);
  assert.equal(logic.canDeleteMessage(msg, channel, 'jordan', 'member'), false);
  assert.equal(logic.canDeleteMessage(msg, dm, 'moduser', 'moderator'), false);

  // Role moderation hierarchy
  assert.equal(logic.canModerateTarget('owner', 'moderator', 'alex', 'mod1'), true);
  assert.equal(logic.canModerateTarget('owner', 'owner', 'alex', 'alex'), false);
  assert.equal(logic.canModerateTarget('moderator', 'member', 'mod1', 'sam'), true);
  assert.equal(logic.canModerateTarget('moderator', 'owner', 'mod1', 'alex'), false);
  assert.equal(logic.canModerateTarget('moderator', 'moderator', 'mod1', 'mod2'), false);
  assert.equal(logic.canModerateTarget('member', 'member', 'sam', 'jordan'), false);

  // Mute checks
  assert.equal(logic.isUserMuted({ mutedUntil: null }, 1000), false);
  assert.equal(logic.isUserMuted({ mutedUntil: 0 }, 1000), true);
  assert.equal(logic.isUserMuted({ mutedUntil: 2000 }, 1000), true);
  assert.equal(logic.isUserMuted({ mutedUntil: 500 }, 1000), false);

  // Blocked words auto-moderation (whole word safe, no ReDoS)
  const words = logic.normalizeBlockedWords(['  Spoiler ', 'BADWORD', 'spoiler', 'a']);
  assert.deepEqual(words, ['spoiler', 'badword']);
  assert.equal(logic.findBlockedWordMatch('This contains a spoiler alert!', words), 'spoiler');
  assert.equal(logic.findBlockedWordMatch('Safe friendly chat message', words), null);

  // updateMessageInList replaces edited message in place
  const updatedList = logic.updateMessageInList([msg], { ...msg, text: 'Edited text', editedAt: 250 });
  assert.equal(updatedList[0].text, 'Edited text');
  assert.equal(updatedList[0].editedAt, 250);

  // Built-in immutable Auto-Mod blocks unsafe language, leetspeak, unsafe links, and spam floods
  assert.equal(logic.checkBuiltInAutoMod('Hello team, ready for lunch?').ok, true);
  assert.equal(logic.checkBuiltInAutoMod('This is bullshit').ok, false);
  assert.equal(logic.checkBuiltInAutoMod('Claim free robux now').ok, false);
  assert.equal(logic.checkBuiltInAutoMod('f*ck this').ok, false);
  assert.equal(logic.checkBuiltInAutoMod('Click javascript:alert(1)').ok, false);
  assert.equal(logic.checkBuiltInAutoMod('aaaaaaaaaaaaaaaaaaaa').ok, false);

  // partitionActiveInactiveUsers cleanly splits online vs not-signed-in users sorted by username
  const sampleUsers: ChatUserPublic[] = [
    {
      username: 'Zoe',
      usernameKey: 'zoe',
      avatarColor: '#0078D4',
      createdAt: 1,
      online: true,
      role: 'member',
      mutedUntil: null,
      banned: false,
    },
    {
      username: 'Alex',
      usernameKey: 'alex',
      avatarColor: '#0E7A6D',
      createdAt: 2,
      online: true,
      role: 'owner',
      mutedUntil: null,
      banned: false,
    },
    {
      username: 'Sam',
      usernameKey: 'sam',
      avatarColor: '#6B4CE6',
      createdAt: 3,
      online: false,
      role: 'member',
      mutedUntil: null,
      banned: false,
    },
  ];
  const { activeUsers, inactiveUsers } = logic.partitionActiveInactiveUsers(sampleUsers);
  assert.deepEqual(
    activeUsers.map((u) => u.username),
    ['Alex', 'Zoe']
  );
  assert.deepEqual(
    inactiveUsers.map((u) => u.username),
    ['Sam']
  );

  // computeOnlineUserKeysFromPresenceMap marks users online iff they have an open window with a fresh heartbeat
  const now = 100_000;
  const presenceMap = {
    win_alex_1: { usernameKey: 'Alex', lastSeenAt: now - 2000 },
    win_sam_1: { usernameKey: 'sam', lastSeenAt: now - 11_500 },
    win_expired: { usernameKey: 'jordan', lastSeenAt: now - 15_000 },
  };
  const onlineKeys = logic.computeOnlineUserKeysFromPresenceMap(presenceMap, now, 12_000);
  assert.equal(onlineKeys.has('alex'), true);
  assert.equal(onlineKeys.has('sam'), true);
  assert.equal(onlineKeys.has('jordan'), false);

  // Removing Sam's window immediately flips Sam offline while Alex stays online
  const afterClose = { win_alex_1: presenceMap.win_alex_1 };
  const onlineAfterClose = logic.computeOnlineUserKeysFromPresenceMap(afterClose, now, 12_000);
  assert.equal(onlineAfterClose.has('alex'), true);
  assert.equal(onlineAfterClose.has('sam'), false);
});

test('custom roles validation, color/animation/icon sanitization, permissions, and resolution work reliably', async () => {
  const logic = await import('./localChatLogic');

  // Role management permissions
  assert.equal(logic.canManageCustomRoles('owner'), true);
  assert.equal(logic.canManageCustomRoles('moderator'), true);
  assert.equal(logic.canManageCustomRoles('member'), false);

  // Color, animation, and icon sanitization
  assert.equal(logic.sanitizeRoleColor('#ff00aa'), '#FF00AA');
  assert.equal(logic.sanitizeRoleColor('not-a-color'), logic.CHAT_ROLE_COLOR_PRESETS[0]);
  assert.equal(logic.sanitizeOptionalRoleColor('#00ff88'), '#00FF88');
  assert.equal(logic.sanitizeOptionalRoleColor(''), undefined);
  assert.equal(logic.sanitizeOptionalRoleColor('rgb(1,2,3)'), undefined);
  assert.equal(logic.sanitizeRoleAnimation('shimmer'), 'shimmer');
  assert.equal(logic.sanitizeRoleAnimation('invalid-anim'), 'none');
  assert.equal(logic.sanitizeRoleIcon('crown'), 'crown');
  assert.equal(logic.sanitizeRoleIcon('unknown-icon'), 'none');

  // Input validation (including built-in Auto-Mod rejection)
  const validRole = logic.validateCustomRoleInput({
    name: '  VIP Legend  ',
    color: '#7c3aed',
    secondaryColor: '#ec4899',
    animation: 'rainbow',
    icon: 'crown',
  });
  assert.equal(validRole.ok, true);
  if (validRole.ok) {
    assert.equal(validRole.name, 'VIP Legend');
    assert.equal(validRole.color, '#7C3AED');
    assert.equal(validRole.secondaryColor, '#EC4899');
    assert.equal(validRole.animation, 'rainbow');
    assert.equal(validRole.icon, 'crown');
  }

  assert.equal(logic.validateCustomRoleInput({ name: '   ' }).ok, false);
  assert.equal(logic.validateCustomRoleInput({ name: 'a'.repeat(25) }).ok, false);
  assert.equal(logic.validateCustomRoleInput({ name: 'bullshit' }).ok, false);

  // Deduplication and max cap on assigned role IDs
  const customRoles = [
    {
      id: 'role_vip',
      name: 'VIP',
      color: '#F59E0B',
      secondaryColor: '#EF4444',
      animation: 'shimmer' as const,
      icon: 'crown' as const,
      createdBy: 'alex',
      createdAt: 100,
    },
    {
      id: 'role_dev',
      name: 'Developer',
      color: '#06B6D4',
      animation: 'glow' as const,
      icon: 'code' as const,
      createdBy: 'alex',
      createdAt: 200,
    },
  ];
  assert.deepEqual(
    logic.sanitizeCustomRoleIds(['role_vip', 'role_vip', 'missing', 'role_dev'], customRoles),
    ['role_vip', 'role_dev']
  );

  const resolved = logic.resolveUserCustomRoles(
    { customRoleIds: ['role_dev', 'role_vip'] },
    customRoles
  );
  assert.deepEqual(
    resolved.map((r) => r.id),
    ['role_dev', 'role_vip']
  );
  assert.equal(logic.resolvePrimaryCustomRole({ customRoleIds: ['role_dev', 'role_vip'] }, customRoles)?.id, 'role_dev');
  assert.equal(logic.resolvePrimaryCustomRole({ customRoleIds: [] }, customRoles), null);

  // Animation class mapping
  assert.equal(logic.getRoleBadgeAnimationClass('shimmer'), 'chat-role-badge-shimmer');
  assert.equal(logic.getRoleNameAnimationClass('rainbow'), 'chat-role-name-rainbow');
  assert.equal(logic.getRoleBadgeAnimationClass('none'), '');
  assert.equal(logic.getRoleNameAnimationClass('none'), '');

  // Date divider formatting
  const now = new Date('2026-06-15T15:00:00Z').getTime();
  assert.equal(logic.formatChatDateDivider(now - 30_000, now), 'Today');
  assert.equal(logic.formatChatDateDivider(now - 24 * 60 * 60 * 1000, now), 'Yesterday');
});

test('Roles & Effects offline password verification accepts exact password and rejects wrong or case-mismatched values', async () => {
  const logic = await import('./localChatLogic');

  assert.equal(logic.timingSafeHexEqual('abcd1234', 'abcd1234'), true);
  assert.equal(logic.timingSafeHexEqual('abcd1234', 'abcd1235'), false);
  assert.equal(logic.timingSafeHexEqual('abcd', 'abcd1234'), false);
  assert.equal(logic.timingSafeHexEqual('', ''), false);

  assert.equal(await logic.verifyRolesStudioPasscodeOffline('RacerJay'), true);
  assert.equal(await logic.verifyRolesStudioPasscodeOffline('racerjay'), false);
  assert.equal(await logic.verifyRolesStudioPasscodeOffline('RACERJAY'), false);
  assert.equal(await logic.verifyRolesStudioPasscodeOffline('RacerJay '), false);
  assert.equal(await logic.verifyRolesStudioPasscodeOffline('wrongpass'), false);
  assert.equal(await logic.verifyRolesStudioPasscodeOffline(''), false);
});

