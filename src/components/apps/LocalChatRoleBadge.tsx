/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Code,
  Crown,
  Flame,
  Gem,
  Heart,
  Palette,
  Rocket,
  Shield,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {
  getInitials,
  getRoleBadgeAnimationClass,
  getRoleNameAnimationClass,
  type ChatCustomRole,
  type ChatRoleIcon,
} from '../../utils/localChatLogic';

export const RoleIconGlyph: React.FC<{
  icon: ChatRoleIcon;
  size?: number;
  className?: string;
}> = ({ icon, size = 11, className = '' }) => {
  switch (icon) {
    case 'crown':
      return <Crown size={size} className={className} />;
    case 'shield':
      return <Shield size={size} className={className} />;
    case 'star':
      return <Star size={size} className={className} />;
    case 'zap':
      return <Zap size={size} className={className} />;
    case 'flame':
      return <Flame size={size} className={className} />;
    case 'sparkles':
      return <Sparkles size={size} className={className} />;
    case 'code':
      return <Code size={size} className={className} />;
    case 'palette':
      return <Palette size={size} className={className} />;
    case 'heart':
      return <Heart size={size} className={className} />;
    case 'gem':
      return <Gem size={size} className={className} />;
    case 'rocket':
      return <Rocket size={size} className={className} />;
    default:
      return null;
  }
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0, 120, 212, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface ChatRoleBadgeProps {
  role: ChatCustomRole;
  isDark: boolean;
  size?: 'xs' | 'sm' | 'md';
  onRemove?: () => void;
  className?: string;
}

export const ChatRoleBadge: React.FC<ChatRoleBadgeProps> = ({
  role,
  isDark,
  size = 'sm',
  onRemove,
  className = '',
}) => {
  const animClass = getRoleBadgeAnimationClass(role.animation);
  const bgStyle: React.CSSProperties = {
    ['--role-color' as string]: role.color,
    ['--role-color-2' as string]: role.secondaryColor || role.color,
    borderColor: hexToRgba(role.color, isDark ? 0.55 : 0.44),
    color: role.animation === 'rainbow' ? (isDark ? '#f8fafc' : '#1e1b4b') : isDark ? '#ffffff' : role.color,
    background: role.secondaryColor
      ? `linear-gradient(115deg, ${hexToRgba(role.color, isDark ? 0.3 : 0.14)}, ${hexToRgba(
          role.secondaryColor,
          isDark ? 0.3 : 0.14
        )})`
      : hexToRgba(role.color, isDark ? 0.24 : 0.12),
  };

  const sizeClass =
    size === 'xs'
      ? 'px-1.5 py-[1px] text-[10px] gap-1'
      : size === 'md'
      ? 'px-2.5 py-1 text-[12px] gap-1.5'
      : 'px-2 py-[2px] text-[10.5px] gap-1';

  const iconSize = size === 'xs' ? 10 : size === 'md' ? 13 : 11;

  return (
    <span
      data-testid={`chat-role-badge-${role.id}`}
      data-role-animation={role.animation}
      style={bgStyle}
      className={`inline-flex items-center rounded-[5px] border font-semibold leading-tight whitespace-nowrap shrink-0 select-none ${sizeClass} ${animClass} ${className}`}
    >
      {role.icon !== 'none' ? (
        <RoleIconGlyph
          icon={role.icon}
          size={iconSize}
          className="shrink-0"
        />
      ) : (
        <span
          aria-hidden="true"
          style={{ backgroundColor: role.color }}
          className="w-1.5 h-1.5 rounded-full shrink-0"
        />
      )}
      <span className="truncate max-w-[140px]">{role.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${role.name} role`}
          className="ml-0.5 p-0.5 rounded hover:bg-black/15 dark:hover:bg-white/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0078d4] dark:focus-visible:ring-[#60cdff]"
        >
          <X size={10} />
        </button>
      )}
    </span>
  );
};

interface ChatStyledUsernameProps {
  username: string;
  primaryRole: ChatCustomRole | null;
  isDark: boolean;
  className?: string;
}

export const ChatStyledUsername: React.FC<ChatStyledUsernameProps> = ({
  username,
  primaryRole,
  isDark,
  className = '',
}) => {
  if (!primaryRole) {
    return <span className={className}>{username}</span>;
  }

  const animClass = getRoleNameAnimationClass(primaryRole.animation);
  const style: React.CSSProperties = {
    ['--role-color' as string]: primaryRole.color,
    ['--role-color-2' as string]: primaryRole.secondaryColor || (isDark ? '#7dd3fc' : '#2563eb'),
  };

  if (primaryRole.animation === 'none') {
    if (primaryRole.secondaryColor) {
      style.backgroundImage = `linear-gradient(90deg, ${primaryRole.color}, ${primaryRole.secondaryColor})`;
      style.WebkitBackgroundClip = 'text';
      style.backgroundClip = 'text';
      style.color = 'transparent';
    } else {
      style.color = primaryRole.color;
    }
  }

  return (
    <span
      data-role-styled-name={primaryRole.animation}
      style={style}
      className={`${animClass} ${className}`}
    >
      {username}
    </span>
  );
};

interface ChatAvatarProps {
  username: string;
  avatarColor: string;
  primaryRole: ChatCustomRole | null;
  online?: boolean;
  showPresence?: boolean;
  isDark: boolean;
  size?: 'sm' | 'md' | 'lg';
  ringSurfaceClass?: string;
}

export const ChatAvatar: React.FC<ChatAvatarProps> = ({
  username,
  avatarColor,
  primaryRole,
  online = false,
  showPresence = false,
  isDark,
  size = 'md',
  ringSurfaceClass,
}) => {
  const dim =
    size === 'sm'
      ? 'w-7 h-7 text-[10.5px]'
      : size === 'lg'
      ? 'w-11 h-11 text-[14px]'
      : 'w-9 h-9 text-[12px]';

  const dotSize = size === 'sm' ? 'w-2.5 h-2.5' : size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5';
  const hasAnimatedRole = Boolean(primaryRole && primaryRole.animation !== 'none');
  const avatarRingStyle: React.CSSProperties | undefined = primaryRole
    ? {
        ['--role-color' as string]: primaryRole.color,
        boxShadow:
          primaryRole.animation === 'rainbow'
            ? '0 0 0 2px #8b5cf6, 0 0 10px rgba(139, 92, 246, 0.45)'
            : `0 0 0 2px ${hexToRgba(primaryRole.color, 0.85)}`,
      }
    : undefined;

  const avatarBg: React.CSSProperties = {
    background: primaryRole?.secondaryColor
      ? `linear-gradient(135deg, ${primaryRole.color}, ${primaryRole.secondaryColor})`
      : avatarColor,
    ...avatarRingStyle,
  };

  return (
    <div className="relative shrink-0">
      <span
        aria-hidden="true"
        style={avatarBg}
        className={`${dim} rounded-full text-white font-semibold flex items-center justify-center shadow-2xs ${
          hasAnimatedRole
            ? primaryRole?.animation === 'rainbow'
              ? 'chat-role-avatar-rainbow'
              : 'chat-role-avatar-animated'
            : ''
        }`}
      >
        {getInitials(username)}
      </span>
      {showPresence && (
        <>
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 ${dotSize} rounded-full border-2 ${
              ringSurfaceClass || (isDark ? 'border-[#202020]' : 'border-[#f3f3f3]')
            } ${online ? 'bg-emerald-500' : 'bg-neutral-400 dark:bg-neutral-500'}`}
          />
          <span className="sr-only">{online ? 'Online' : 'Offline'}</span>
        </>
      )}
    </div>
  );
};
