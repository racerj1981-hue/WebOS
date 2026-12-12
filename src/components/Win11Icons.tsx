/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { resolvePublicAssetUrl, toStealthFaviconUrl } from '../utils/githubHosting';

interface IconProps {
  className?: string;
  size?: number;
}

export const Win11Logo: React.FC<IconProps> = ({ className = '', size = 20 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Official Windows 11 24H2 seamless diagonal Fluent Blue gradient across all 4 panes */}
        <linearGradient id={`win11-fluent-${uid}`} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4CC2FF" />
          <stop offset="46%" stopColor="#1A94E6" />
          <stop offset="78%" stopColor="#0078D4" />
          <stop offset="100%" stopColor="#005FB8" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="9.35" height="9.35" rx="0.45" fill={`url(#win11-fluent-${uid})`} />
      <rect x="12.65" y="2" width="9.35" height="9.35" rx="0.45" fill={`url(#win11-fluent-${uid})`} />
      <rect x="2" y="12.65" width="9.35" height="9.35" rx="0.45" fill={`url(#win11-fluent-${uid})`} />
      <rect x="12.65" y="12.65" width="9.35" height="9.35" rx="0.45" fill={`url(#win11-fluent-${uid})`} />
    </svg>
  );
};

export const ExplorerIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__27_-removebg-preview_d0d40886.png')}
    alt="File Explorer"
    width={size}
    height={size}
    className={`object-contain select-none drop-shadow-xs ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const ChromeIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`chrome-clip-${uid}`}>
          <circle cx="24" cy="24" r="22" />
        </clipPath>
        <linearGradient id={`chrome-red-${uid}`} x1="5.5" y1="6" x2="43.6" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E94235" />
          <stop offset="100%" stopColor="#DB3224" />
        </linearGradient>
        <linearGradient id={`chrome-green-${uid}`} x1="43.6" y1="14" x2="22.8" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34A853" />
          <stop offset="100%" stopColor="#1E8E3E" />
        </linearGradient>
        <linearGradient id={`chrome-yellow-${uid}`} x1="5.5" y1="12" x2="23" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FCC934" />
          <stop offset="100%" stopColor="#FBBC04" />
        </linearGradient>
        <linearGradient id={`chrome-blue-${uid}`} x1="24" y1="16" x2="24" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2684FC" />
          <stop offset="100%" stopColor="#1A73E8" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#chrome-clip-${uid})`}>
        {/* Top Red Sector */}
        <path
          d="M5.542 12.029A22 22 0 0 1 43.596 14H24A10 10 0 0 0 15.34 29L5.542 12.029Z"
          fill={`url(#chrome-red-${uid})`}
        />
        {/* Bottom-Right Green Sector */}
        <path
          d="M43.596 14A22 22 0 0 1 22.862 45.971L32.66 29A10 10 0 0 0 24 14H43.596Z"
          fill={`url(#chrome-green-${uid})`}
        />
        {/* Bottom-Left Yellow Sector */}
        <path
          d="M22.862 45.971A22 22 0 0 1 5.542 12.029L15.34 29A10 10 0 0 0 32.66 29L22.862 45.971Z"
          fill={`url(#chrome-yellow-${uid})`}
        />
      </g>
      {/* Pure White Center Ring + Vibrant Blue Core */}
      <circle cx="24" cy="24" r="10.2" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="8" fill={`url(#chrome-blue-${uid})`} />
    </svg>
  );
};

export const TerminalIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`term-bg-${uid}`} x1="4" y1="7" x2="44" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#43474F" />
          <stop offset="48%" stopColor="#2A2D33" />
          <stop offset="100%" stopColor="#16181C" />
        </linearGradient>
        <linearGradient id={`term-bar-${uid}`} x1="4" y1="7" x2="44" y2="15" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#525761" />
          <stop offset="100%" stopColor="#353941" />
        </linearGradient>
        <linearGradient id={`term-chevron-${uid}`} x1="11" y1="21" x2="21" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={`term-line-${uid}`} x1="23" y1="30" x2="36" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
      </defs>
      {/* Subtle grounded drop shadow */}
      <rect x="4" y="8.5" width="40" height="33.5" rx="5.5" fill="#000000" fillOpacity="0.22" />
      {/* Anodized Windows Terminal chassis */}
      <rect x="4" y="7" width="40" height="34" rx="5.5" fill={`url(#term-bg-${uid})`} stroke="#6B7280" strokeOpacity="0.45" strokeWidth="1" />
      {/* Official Windows 11 Terminal multi-tab strip */}
      <path d="M4.5 12C4.5 9.5 6.5 7.5 9 7.5H39C41.5 7.5 43.5 9.5 43.5 12V15.5H4.5V12Z" fill={`url(#term-bar-${uid})`} />
      {/* Active left tab + recessed secondary tabs */}
      <path d="M7.5 11.4C7.5 10.1 8.5 9 9.8 9H17.6C18.9 9 19.9 10.1 19.9 11.4V15.5H7.5V11.4Z" fill="#2A2D33" />
      <rect x="21.5" y="9.8" width="9.2" height="4.4" rx="1.5" fill="#23262C" fillOpacity="0.72" />
      <rect x="32.3" y="9.8" width="7.2" height="4.4" rx="1.5" fill="#23262C" fillOpacity="0.48" />
      {/* Top specular glass rim */}
      <path d="M9 8H39" stroke="#FFFFFF" strokeOpacity="0.26" strokeWidth="0.9" strokeLinecap="round" />
      {/* Official crisp bold >_ prompt */}
      <path d="M12.5 22.2L20.2 27.6L12.5 33" stroke={`url(#term-chevron-${uid})`} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="23.2" y1="33" x2="35" y2="33" stroke={`url(#term-line-${uid})`} strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
};

export const SettingsIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__25_-removebg-preview_3d704033.png')}
    alt="Settings"
    width={size}
    height={size}
    className={`object-contain drop-shadow-sm select-none ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const ThreeDViewerIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`grad3d-${uid}`} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="9" fill={`url(#grad3d-${uid})`} />
      <path d="M24 10L37 17.5V30.5L24 38L11 30.5V17.5L24 10Z" fill="#60A5FA" fillOpacity="0.32" stroke="#DBEAFE" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 10V24L37 30.5" stroke="#EFF6FF" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 24L11 30.5" stroke="#BFDBFE" strokeWidth="2" strokeLinejoin="round" />
      <path d="M11 17.5L24 24L37 17.5" stroke="#93C5FD" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="24" cy="24" r="3" fill="#FFFFFF" />
    </svg>
  );
};

export const NotepadIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__38_-Photoroom_1fd8c2ee.png')}
    alt="Notepad"
    width={size}
    height={size}
    className={`object-contain select-none drop-shadow-xs ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const CalcIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`calc-bg-${uid}`} x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D7A8C" />
          <stop offset="50%" stopColor="#4A5564" />
          <stop offset="100%" stopColor="#2A323D" />
        </linearGradient>
        <linearGradient id={`calc-lcd-${uid}`} x1="12" y1="7.5" x2="36" y2="18.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#DCE7F3" />
        </linearGradient>
        <linearGradient id={`calc-key-${uid}`} x1="12" y1="21" x2="12" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCE4EE" />
        </linearGradient>
        <linearGradient id={`calc-eq-${uid}`} x1="29.5" y1="28" x2="37" y2="41.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="52%" stopColor="#1B94E8" />
          <stop offset="100%" stopColor="#0067C0" />
        </linearGradient>
      </defs>
      {/* Grounded Fluent shadow */}
      <rect x="8.5" y="5.5" width="31" height="39.5" rx="6" fill="#000000" fillOpacity="0.22" />
      {/* Sculpted dark-slate Fluent chassis */}
      <rect x="8" y="4" width="32" height="40" rx="5.8" fill={`url(#calc-bg-${uid})`} stroke="#94A3B8" strokeOpacity="0.42" strokeWidth="1" />
      <path d="M13 4.8H35" stroke="#FFFFFF" strokeOpacity="0.34" strokeWidth="0.9" strokeLinecap="round" />
      {/* Sunken luminous glass LCD */}
      <rect x="11.5" y="7.5" width="25" height="10.5" rx="2.6" fill={`url(#calc-lcd-${uid})`} stroke="#1E293B" strokeOpacity="0.18" strokeWidth="0.8" />
      <rect x="24" y="11.1" width="9.8" height="3.1" rx="1.55" fill="#1E293B" fillOpacity="0.85" />
      {/* Authentic Windows 11 3x3 sculpted 3D Fluent keys */}
      <rect x="11.5" y="21.4" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      <rect x="20.55" y="21.4" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      <rect x="29.6" y="21.4" width="6.9" height="5.2" rx="1.6" fill="#CBD5E1" />
      <rect x="11.5" y="28.5" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      <rect x="20.55" y="28.5" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      <rect x="29.6" y="28.5" width="6.9" height="12.3" rx="1.8" fill={`url(#calc-eq-${uid})`} />
      <rect x="11.5" y="35.6" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      <rect x="20.55" y="35.6" width="6.9" height="5.2" rx="1.6" fill={`url(#calc-key-${uid})`} />
      {/* Crisp white '=' symbol inside blue pill */}
      <line x1="31.5" y1="33.5" x2="34.6" y2="33.5" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
      <line x1="31.5" y1="36.2" x2="34.6" y2="36.2" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
};

export const StoreIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/win11_store_256.png')}
    alt="Microsoft Store"
    width={size}
    height={size}
    data-store-icon="win11-bag"
    className={`object-contain select-none shrink-0 drop-shadow-xs ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const TaskMgrIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__39_-Photoroom__1__76a1560d.png')}
    alt="Task Manager"
    width={size}
    height={size}
    className={`select-none object-contain ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const OneDriveIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`od-back-${uid}`} x1="12" y1="10" x2="34" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0364B8" />
          <stop offset="100%" stopColor="#00539C" />
        </linearGradient>
        <linearGradient id={`od-mid-${uid}`} x1="22" y1="14" x2="43" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0078D4" />
          <stop offset="100%" stopColor="#1490DF" />
        </linearGradient>
        <linearGradient id={`od-front-${uid}`} x1="8" y1="24" x2="42" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#28A8EA" />
          <stop offset="100%" stopColor="#58DCFF" />
        </linearGradient>
      </defs>
      {/* Top-left deep cobalt lobe */}
      <path d="M18.8 12.6C13.6 12.6 9.5 16.8 9.5 22C9.5 22.8 9.6 23.5 9.8 24.2L24 27L31.4 18.2C29.3 14.8 25.5 12.6 21.1 12.6H18.8Z" fill={`url(#od-back-${uid})`} />
      {/* Right sapphire lobe */}
      <path d="M31 17.8C27.2 17.8 24 20.1 22.6 23.5L36.5 36.2C40.4 35.4 43.2 32 43.2 27.9C43.2 23.1 39.4 19.3 34.7 19.2C33.6 18.3 32.4 17.8 31 17.8Z" fill={`url(#od-mid-${uid})`} />
      {/* Front-left cerulean lobe */}
      <path d="M13.6 21.4C8.9 21.4 5 25.2 5 29.8C5 34.1 8.5 37.5 12.9 37.5H28.8L18.4 23.2C17 22.1 15.4 21.4 13.6 21.4Z" fill="#1490DF" />
      {/* Bottom-front luminous sky-cyan sweep */}
      <path d="M12.9 37.5H35.2C39.6 37.5 43.2 34 43.2 29.6C43.2 28.4 42.9 27.3 42.4 26.3L28.5 28.8L11.8 37.4C12.2 37.5 12.5 37.5 12.9 37.5Z" fill={`url(#od-front-${uid})`} />
    </svg>
  );
};

export const ThisPCIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`pc-screen-${uid}`} x1="7" y1="8" x2="41" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6CE0FF" />
          <stop offset="48%" stopColor="#128EE2" />
          <stop offset="100%" stopColor="#003E8A" />
        </linearGradient>
        <linearGradient id={`pc-bezel-${uid}`} x1="5" y1="6" x2="43" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B4554" />
          <stop offset="100%" stopColor="#171C24" />
        </linearGradient>
        <linearGradient id={`pc-stand-${uid}`} x1="14" y1="33" x2="34" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="55%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id={`pc-bloom-${uid}`} x1="16" y1="13" x2="33" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9BE8FF" />
          <stop offset="100%" stopColor="#26A9F5" />
        </linearGradient>
      </defs>
      {/* Brushed aluminum stand */}
      <path d="M20.2 33.5H27.8L28.8 39H19.2L20.2 33.5Z" fill={`url(#pc-stand-${uid})`} />
      <rect x="13" y="38.5" width="22" height="3.2" rx="1.6" fill={`url(#pc-stand-${uid})`} />
      <line x1="15" y1="39.3" x2="33" y2="39.3" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="0.8" strokeLinecap="round" />
      {/* Thin modern Windows 11 display bezel */}
      <rect x="5" y="7" width="38" height="27.2" rx="4" fill={`url(#pc-bezel-${uid})`} stroke="#64748B" strokeOpacity="0.55" strokeWidth="1" />
      {/* Luminous Windows 11 Bloom miniature wallpaper */}
      <rect x="7.3" y="9.3" width="33.4" height="22.4" rx="2" fill={`url(#pc-screen-${uid})`} />
      <path d="M24 13.5C29 13.5 32.5 16.8 31.3 21.4C30.1 25.6 25.5 27.8 20.6 26.8C16.5 25.9 15.8 20.9 18.7 17.5C20.4 15.4 21.8 13.5 24 13.5Z" fill={`url(#pc-bloom-${uid})`} fillOpacity="0.84" />
      <path d="M22.5 16.2C25.8 15.5 28.8 18 28.2 21.3C27.6 24.4 24.3 25.7 21.3 24.9C18.8 24.2 18.6 20.8 20.5 18.4C21.1 17.6 21.7 16.4 22.5 16.2Z" fill="#E0F7FF" fillOpacity="0.48" />
      {/* Diagonal glass reflection */}
      <path d="M7.3 9.3H23L13.5 31.7H7.3V9.3Z" fill="#FFFFFF" fillOpacity="0.11" />
    </svg>
  );
};

export const RecycleBinIcon: React.FC<IconProps & { filled?: boolean }> = ({
  className = '',
  size = 32,
  filled = false,
}) => {
  return (
    <img
      data-recycle-icon={filled ? 'full' : 'empty'}
      src={resolvePublicAssetUrl(filled ? '/assets/win11_trashfilled_256.png' : '/assets/aistudio/Notrash_bd55e8d5.png')}
      alt={filled ? 'Recycle Bin (Full)' : 'Recycle Bin (Empty)'}
      width={size}
      height={size}
      className={`object-contain select-none shrink-0 ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      loading="eager"
      decoding="sync"
      draggable={false}
    />
  );
};

export const TaskViewIcon: React.FC<IconProps & { isDark?: boolean }> = ({
  className = '',
  size = 24,
  isDark = false,
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`tv-back-${uid}`} x1="3" y1="8.5" x2="14.5" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#707987' : '#585F6B'} />
          <stop offset="100%" stopColor={isDark ? '#4B5360' : '#3A404A'} />
        </linearGradient>
        <linearGradient id={`tv-front-${uid}`} x1="9" y1="4" x2="20.5" y2="15.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDark ? '#F5F8FC' : '#FFFFFF'} stopOpacity="0.96" />
          <stop offset="100%" stopColor={isDark ? '#C5CFDC' : '#DCE4EF'} stopOpacity="0.92" />
        </linearGradient>
      </defs>
      {/* Official Windows 11 24H2 Task View: sleek slate back window + frosted crisp front window */}
      <rect
        x="3.25"
        y="8.25"
        width="11.5"
        height="11.5"
        rx="2"
        fill={`url(#tv-back-${uid})`}
      />
      <rect
        x="9.25"
        y="4.25"
        width="11.5"
        height="11.5"
        rx="2"
        fill={`url(#tv-front-${uid})`}
        stroke={isDark ? 'rgba(255,255,255,0.42)' : 'rgba(66,76,92,0.34)'}
        strokeWidth="0.85"
      />
      <path
        d="M11 5.25h8"
        stroke={isDark ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.92)'}
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const WeatherSunCloudIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id={`wx-sun-${uid}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(8 6.8) rotate(45) scale(8.8)">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="55%" stopColor="#FFC20A" />
          <stop offset="100%" stopColor="#F5820D" />
        </radialGradient>
        <linearGradient id={`wx-cloud-${uid}`} x1="12" y1="8.5" x2="12" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="62%" stopColor="#E6F1FC" />
          <stop offset="100%" stopColor="#B8D2EC" />
        </linearGradient>
      </defs>
      <circle cx="9.2" cy="9" r="5.1" fill={`url(#wx-sun-${uid})`} />
      <path
        d="M8.4 19.6H17.6C20 19.6 21.8 17.8 21.8 15.5C21.8 13.4 20.2 11.7 18.1 11.4C17.4 9.1 15.3 7.5 12.8 7.5C9.9 7.5 7.5 9.7 7.2 12.6C5.3 13.1 4 14.7 4 16.5C4 18.3 6 19.6 8.4 19.6Z"
        fill={`url(#wx-cloud-${uid})`}
        stroke="#6B8BAE"
        strokeOpacity="0.48"
        strokeWidth="0.75"
      />
    </svg>
  );
};

export const BlenderIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 500 500" fill="none" className={className}>
    {/* Blender Official Logo Vectors */}
    <path
      d="M250 160C190 160 140 210 140 270C140 330 190 380 250 380C310 380 360 330 360 270C360 210 310 160 250 160Z"
      fill="#E87D0D"
    />
    {/* Top radiating finger */}
    <rect x="232" y="30" width="36" height="150" rx="18" fill="#E87D0D" />
    {/* Left radiating finger */}
    <rect
      x="80"
      y="110"
      width="36"
      height="150"
      rx="18"
      transform="rotate(-48 80 110)"
      fill="#E87D0D"
    />
    {/* Right radiating finger */}
    <rect
      x="330"
      y="85"
      width="36"
      height="150"
      rx="18"
      transform="rotate(48 330 85)"
      fill="#E87D0D"
    />
    {/* White eye circle */}
    <circle cx="250" cy="270" r="70" fill="#FFFFFF" />
    {/* Blue pupil */}
    <circle cx="250" cy="270" r="44" fill="#265787" />
  </svg>
);

export const SearchHighlightsIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 28 20" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`sh-bloom-a-${uid}`} x1="3" y1="3" x2="22" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="55%" stopColor="#0078D4" />
          <stop offset="100%" stopColor="#005A9E" />
        </linearGradient>
        <linearGradient id={`sh-bloom-b-${uid}`} x1="11" y1="2" x2="26" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93E5FF" />
          <stop offset="100%" stopColor="#2B88D8" />
        </linearGradient>
        <linearGradient id={`sh-spark-${uid}`} x1="16" y1="3" x2="24" y2="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE066" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {/* Sleek Windows 11 24H2 Search Highlights miniature Fluent ribbon glyph */}
      <path
        d="M3.2 14.8C3.2 10.9 6.6 7.8 11 7.8C13.8 7.8 16.3 9.1 17.8 11.1C19.6 11.4 21 12.8 21 14.6C21 16.2 19.7 17.4 18 17.4H6.1C4.5 17.4 3.2 16.2 3.2 14.8Z"
        fill={`url(#sh-bloom-a-${uid})`}
      />
      <path
        d="M11.6 15.6C11.6 11.4 15.1 8 19.4 8C22.9 8 25.5 10.4 25.5 13.7C25.5 15.8 23.8 17.4 21.6 17.4H13.6C12.5 17.4 11.6 16.6 11.6 15.6Z"
        fill={`url(#sh-bloom-b-${uid})`}
        fillOpacity="0.92"
      />
      <path
        d="M21.2 2.4L21.95 4.45L24 5.2L21.95 5.95L21.2 8L20.45 5.95L18.4 5.2L20.45 4.45L21.2 2.4Z"
        fill={`url(#sh-spark-${uid})`}
      />
    </svg>
  );
};

export const SnippingIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`snip-frame-${uid}`} x1="6" y1="7" x2="42" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="100%" stopColor="#0078D4" />
        </linearGradient>
        <linearGradient id={`snip-blade-${uid}`} x1="16" y1="14" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>
      {/* Frosted blue capture canvas */}
      <rect x="6" y="8" width="36" height="30" rx="5" fill={`url(#snip-frame-${uid})`} />
      <rect x="10.5" y="12.5" width="27" height="21" rx="2.5" fill="#FFFFFF" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="3.5 2.5" />
      {/* Corner capture handles */}
      <circle cx="10.5" cy="12.5" r="2.2" fill="#FFFFFF" />
      <circle cx="37.5" cy="12.5" r="2.2" fill="#FFFFFF" />
      <circle cx="10.5" cy="33.5" r="2.2" fill="#FFFFFF" />
      <circle cx="37.5" cy="33.5" r="2.2" fill="#FFFFFF" />
      {/* Windows 11 metallic Fluent scissors */}
      <path d="M19.5 28.5L32.5 14.5M28.5 28.5L15.5 14.5" stroke={`url(#snip-blade-${uid})`} strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="16.5" cy="31.5" r="4.2" fill="#005A9E" stroke="#FFFFFF" strokeWidth="2.2" />
      <circle cx="31.5" cy="31.5" r="4.2" fill="#005A9E" stroke="#FFFFFF" strokeWidth="2.2" />
    </svg>
  );
};

export const PowerShellIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`ps-bg-${uid}`} x1="6" y1="7" x2="42" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2B74D4" />
          <stop offset="100%" stopColor="#0B3B7D" />
        </linearGradient>
      </defs>
      <rect x="4" y="8" width="40" height="32" rx="5.5" fill={`url(#ps-bg-${uid})`} stroke="#60A5FA" strokeOpacity="0.45" strokeWidth="1.1" />
      <path d="M13 17.5L23.5 24.5L12.5 31.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="24" y1="31.5" x2="35" y2="31.5" stroke="#93C5FD" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
};

/** Authentic Windows 11 Desktop Shortcut Arrow Overlay Badge (bottom-left corner of app shortcuts) */
export const WindowsShortcutArrowBadge: React.FC<{ size?: number; className?: string }> = ({
  size = 11,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 14 14"
    fill="none"
    data-win11-shortcut-badge="true"
    className={`select-none pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <rect x="0.75" y="0.75" width="12.5" height="12.5" rx="2.4" fill="#FFFFFF" fillOpacity="0.96" stroke="#64748B" strokeOpacity="0.45" strokeWidth="0.85" />
    <path
      d="M4.2 10C4.4 7.3 6.2 5.7 9.1 5.7H9.9"
      stroke="#0067C0"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    <path
      d="M7.5 3.6L10.1 5.7L7.5 7.8"
      stroke="#0067C0"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ClipboardIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`clipb-bg-${uid}`} x1="10" y1="8" x2="38" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <rect x="9" y="8" width="30" height="34" rx="5" fill={`url(#clipb-bg-${uid})`} />
      <rect x="13" y="13" width="22" height="25" rx="2.5" fill="#FFFFFF" />
      <rect x="18" y="5.5" width="12" height="6" rx="2.5" fill="#64748B" />
      <rect x="16.5" y="19" width="15" height="2.4" rx="1.2" fill="#94A3B8" />
      <rect x="16.5" y="25" width="15" height="2.4" rx="1.2" fill="#CBD5E1" />
      <rect x="16.5" y="31" width="10" height="2.4" rx="1.2" fill="#CBD5E1" />
    </svg>
  );
};

export const SpotifyIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
    <circle cx="24" cy="24" r="20" fill="#1DB954" />
    <path d="M14 19.5C20.5 17.6 28.5 18 34 21" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M15.5 25C20.8 23.5 27.2 23.8 32 26.3" stroke="#0F172A" strokeWidth="2.7" strokeLinecap="round" />
    <path d="M17 30C21.2 28.9 26.2 29.2 29.8 31.2" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
  </svg>
);

export const VSCodeIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
    <path d="M35 6L43 9.8V38.2L35 42L18 27.5L10.5 33.2L7 30.8V17.2L10.5 14.8L18 20.5L35 6Z" fill="#007ACC" />
    <path d="M35 6V42L43 38.2V9.8L35 6Z" fill="#1F9CF0" />
    <path d="M10.5 19.8L15.2 24L10.5 28.2V19.8Z" fill="#FFFFFF" />
  </svg>
);

export const PaintIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__42_-Photoroom_f6668c37.png')}
    alt="Paint"
    width={size}
    height={size}
    className={`object-contain select-none drop-shadow-xs ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const SolitaireIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
    <rect x="7" y="9" width="24" height="32" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" transform="rotate(-8 7 9)" />
    <rect x="16" y="7" width="24" height="32" rx="4" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
    <path d="M28 16C26 16 24 17.8 24 20C24 23.5 28 26.5 28 26.5C28 26.5 32 23.5 32 20C32 17.8 30 16 28 16Z" fill="#0078D4" />
    <rect x="27" y="25.5" width="2" height="4.5" fill="#0078D4" />
  </svg>
);

export const FluentFolderIcon: React.FC<
  IconProps & {
    variant?:
      | 'default'
      | 'desktop'
      | 'documents'
      | 'downloads'
      | 'pictures'
      | 'music'
      | 'videos'
      | 'windows';
  }
> = ({ className = '', size = 20, variant = 'default' }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (variant === 'desktop') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`desk-scr-${uid}`} x1="5" y1="7" x2="43" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="48%" stopColor="#0078D4" />
            <stop offset="100%" stopColor="#004E8C" />
          </linearGradient>
          <linearGradient id={`desk-stand-${uid}`} x1="18" y1="34" x2="30" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
        <rect x="4" y="6" width="40" height="28" rx="4" fill="#1E293B" />
        <rect x="6" y="8" width="36" height="24" rx="2.5" fill={`url(#desk-scr-${uid})`} />
        <path d="M12 30C15 21 24 17 31 21C35 23 38 26 40 30H12Z" fill="#60CDFF" fillOpacity="0.58" />
        <path d="M18 30C21 23 29 21 36 25C38 26.5 39.5 28 40.5 30H18Z" fill="#BAE6FD" fillOpacity="0.62" />
        <rect x="20" y="34" width="8" height="4.5" fill={`url(#desk-stand-${uid})`} />
        <rect x="14" y="38.2" width="20" height="3.2" rx="1.6" fill="#94A3B8" />
      </svg>
    );
  }
  if (variant === 'downloads') {
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden select-none shrink-0 ${className}`}
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        <img
          src={resolvePublicAssetUrl('/assets/aistudio/Screenshot_2026-11-19_075840-Photoroom_ad40b299.png')}
          alt="Downloads"
          width={size}
          height={size}
          className="w-full h-full object-contain scale-[1.35] translate-y-[-1px]"
          draggable={false}
        />
      </span>
    );
  }
  if (variant === 'documents') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`doc-back-${uid}`} x1="8" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
          <linearGradient id={`doc-sheet-${uid}`} x1="11" y1="9" x2="37" y2="41" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        </defs>
        <rect x="8" y="6" width="27" height="34" rx="4" fill={`url(#doc-back-${uid})`} />
        <path d="M13 10C13 8.34 14.34 7 16 7H31L39 15V39C39 40.66 37.66 42 36 42H16C14.34 42 13 40.66 13 39V10Z" fill={`url(#doc-sheet-${uid})`} stroke="#94A3B8" strokeWidth="1" />
        <path d="M31 7V13C31 14.1 31.9 15 33 15H39L31 7Z" fill="#CBD5E1" />
        <rect x="18" y="19" width="16" height="2.8" rx="1.4" fill="#0078D4" />
        <rect x="18" y="25" width="16" height="2.8" rx="1.4" fill="#38BDF8" />
        <rect x="18" y="31" width="11" height="2.8" rx="1.4" fill="#94A3B8" />
      </svg>
    );
  }
  if (variant === 'pictures') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`pic-bg-${uid}`} x1="5" y1="9" x2="43" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
        </defs>
        <rect x="4" y="8" width="40" height="32" rx="5" fill={`url(#pic-bg-${uid})`} />
        <rect x="6" y="10" width="36" height="28" rx="3.5" fill="#E0F2FE" fillOpacity="0.16" />
        <circle cx="15" cy="18" r="3.6" fill="#FDE047" />
        <path d="M7.5 36.5L18.5 23.5L26 30.8L31.5 25.5L40.5 36.5H7.5Z" fill="#FFFFFF" fillOpacity="0.92" />
        <path d="M21 36.5L31.5 25.5L40.5 36.5H21Z" fill="#BAE6FD" />
      </svg>
    );
  }
  if (variant === 'music') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`mus-bg-${uid}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F472B6" />
            <stop offset="55%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#9F1239" />
          </linearGradient>
        </defs>
        <rect x="5" y="6" width="38" height="36" rx="7" fill={`url(#mus-bg-${uid})`} />
        <path d="M20 32V15.5L33 12.5V29" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20 20.5L33 17.5" stroke="#FECDD3" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="16.5" cy="32.5" r="4.2" fill="#FFFFFF" />
        <circle cx="29.5" cy="29.5" r="4.2" fill="#FFFFFF" />
      </svg>
    );
  }
  if (variant === 'videos') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`vid-bg-${uid}`} x1="4" y1="8" x2="44" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="55%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#5B21B6" />
          </linearGradient>
        </defs>
        <rect x="4" y="8" width="40" height="32" rx="5.5" fill={`url(#vid-bg-${uid})`} />
        <rect x="8.5" y="12" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <rect x="8.5" y="21.5" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <rect x="8.5" y="31" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <rect x="36" y="12" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <rect x="36" y="21.5" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <rect x="36" y="31" width="3.5" height="4.5" rx="1" fill="#EDE9FE" fillOpacity="0.7" />
        <path d="M20 17.5L31.5 24L20 30.5V17.5Z" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`fld-back-${uid}`} x1="6" y1="8" x2="38" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E5A21B" />
          <stop offset="100%" stopColor="#C47C08" />
        </linearGradient>
        <linearGradient id={`fld-front-${uid}`} x1="6" y1="15" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFEB96" />
          <stop offset="48%" stopColor="#FBD14B" />
          <stop offset="100%" stopColor="#EEAF20" />
        </linearGradient>
        <linearGradient id={`fld-edge-${uid}`} x1="5" y1="36" x2="43" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D69211" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#B87408" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {/* Back Folder Tab & Pocket */}
      <path
        d="M5 12C5 9.79 6.79 8 9 8H18.4C19.6 8 20.73 8.53 21.49 9.45L23.5 11.9H39C41.21 11.9 43 13.69 43 15.9V35.5C43 37.71 41.21 39.5 39 39.5H9C6.79 39.5 5 37.71 5 35.5V12Z"
        fill={`url(#fld-back-${uid})`}
      />
      {/* Subtle Paper Sheet Peek */}
      <rect x="9" y="13.4" width="30" height="4.8" rx="1.2" fill="#FFFFFF" fillOpacity="0.92" />
      {/* Front Fluent Folder Flap */}
      <path
        d="M5 18.8C5 16.92 6.52 15.4 8.4 15.4H18.1C19.12 15.4 20.1 15.02 20.85 14.33L22.25 13.05C22.97 12.39 23.91 12.02 24.89 12.02H39.6C41.48 12.02 43 13.54 43 15.42V35.8C43 37.84 41.34 39.5 39.3 39.5H8.7C6.66 39.5 5 37.84 5 35.8V18.8Z"
        fill={`url(#fld-front-${uid})`}
      />
      {/* Bottom subtle depth lip */}
      <path
        d="M5.4 36.2C5.85 38.08 7.52 39.5 9.5 39.5H38.5C40.48 39.5 42.15 38.08 42.6 36.2V37C42.6 38.38 41.48 39.5 40.1 39.5H7.9C6.52 39.5 5.4 38.38 5.4 37V36.2Z"
        fill={`url(#fld-edge-${uid})`}
      />
      {/* Top specular hairline */}
      <path
        d="M6.8 16.7H18.1C19.3 16.7 20.4 16.25 21.25 15.45L22.6 14.2C23.3 13.56 24.2 13.2 25.15 13.2H41.2"
        stroke="#FFFFFF"
        strokeOpacity="0.58"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const FluentFileIcon: React.FC<IconProps & { fileName?: string }> = ({
  className = '',
  size = 20,
  fileName = '',
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const isExecutable = ['exe', 'msi', 'msix', 'appx', 'dmg', 'pkg', 'appimage', 'deb', 'rpm', 'apk', 'jar'].includes(ext);
  const isArchive = ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso'].includes(ext);
  const isPdf = ext === 'pdf';
  const isMedia = ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'mp4', 'mkv', 'webm', 'mov', 'avi'].includes(ext);
  const isCode = ['json', 'ts', 'tsx', 'js', 'jsx', 'html', 'htm', 'css', 'py', 'sh', 'ps1', 'bat', 'cmd'].includes(ext);
  const isImage = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'].includes(ext);
  const isMarkdown = ext === 'md';

  // Windows 11 Fluent Executable / App Installer Icon (with UAC shield accent)
  if (isExecutable) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`exe-hdr-${uid}`} x1="6" y1="8" x2="42" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0067C0" />
          </linearGradient>
        </defs>
        <rect x="6" y="8" width="36" height="30" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.4" />
        <path d="M6 13C6 10.24 8.24 8 11 8H37C39.76 8 42 10.24 42 13V17H6V13Z" fill={`url(#exe-hdr-${uid})`} />
        <circle cx="11.5" cy="12.5" r="1.4" fill="#FFFFFF" fillOpacity="0.85" />
        <circle cx="16" cy="12.5" r="1.4" fill="#FFFFFF" fillOpacity="0.65" />
        <rect x="11" y="21.5" width="14" height="3" rx="1.5" fill="#0078D4" fillOpacity="0.85" />
        <rect x="11" y="27.5" width="19" height="2.4" rx="1.2" fill="#CBD5E1" />
        {/* UAC Shield Accent */}
        <path d="M35 23L42 25.5V31.5C42 35.8 39 39.2 35 41C31 39.2 28 35.8 28 31.5V25.5L35 23Z" fill="#0078D4" stroke="#FFFFFF" strokeWidth="1.5" />
        <path d="M35 24.5V39.2C32 37.8 29.6 35 29.6 31.5V26.6L35 24.5Z" fill="#38BDF8" />
        <path d="M35 32H40.4C40.1 35.2 38 37.9 35 39.2V32Z" fill="#FACC15" />
      </svg>
    );
  }

  // Windows 11 Compressed ZIP Folder with silver zipper seam
  if (isArchive) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`zip-fld-${uid}`} x1="6" y1="14" x2="42" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE584" />
            <stop offset="100%" stopColor="#F0B429" />
          </linearGradient>
        </defs>
        <path d="M5 12C5 9.79 6.79 8 9 8H18.4C19.6 8 20.73 8.53 21.49 9.45L23.5 11.9H39C41.21 11.9 43 13.69 43 15.9V35.5C43 37.71 41.21 39.5 39 39.5H9C6.79 39.5 5 37.71 5 35.5V12Z" fill="#D99416" />
        <path d="M5 18C5 16.12 6.52 14.6 8.4 14.6H39.6C41.48 14.6 43 16.12 43 18V35.8C43 37.84 41.34 39.5 39.3 39.5H8.7C6.66 39.5 5 37.84 5 35.8V18Z" fill={`url(#zip-fld-${uid})`} />
        <rect x="21.5" y="14.6" width="5" height="24.9" fill="#475569" fillOpacity="0.22" />
        <rect x="22.5" y="16.5" width="3" height="2.2" rx="0.6" fill="#FFFFFF" />
        <rect x="22.5" y="20.5" width="3" height="2.2" rx="0.6" fill="#FFFFFF" />
        <rect x="22.5" y="24.5" width="3" height="2.2" rx="0.6" fill="#FFFFFF" />
        <rect x="21.2" y="28.5" width="5.6" height="7" rx="1.5" fill="#475569" />
        <circle cx="24" cy="33" r="1.2" fill="#E2E8F0" />
      </svg>
    );
  }

  const accent = isPdf ? '#DC2626' : isMedia ? '#7C3AED' : isCode ? '#10B981' : isImage ? '#8B5CF6' : isMarkdown ? '#0EA5E9' : '#0078D4';

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M11 6C11 4.34 12.34 3 14 3H29.5L39 12.5V41C39 42.66 37.66 44 36 44H14C12.34 44 11 42.66 11 41V6Z"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <path d="M29.5 3V10.5C29.5 11.6 30.4 12.5 31.5 12.5H39L29.5 3Z" fill="#E2E8F0" />
      {isImage ? (
        <>
          <rect x="15" y="18" width="18" height="15" rx="2" fill="#EDE9FE" stroke={accent} strokeWidth="1.2" />
          <circle cx="19.5" cy="22.5" r="1.8" fill="#F59E0B" />
          <path d="M16.5 31.5L21.5 26L25 29.2L27.5 26.8L31.5 31.5H16.5Z" fill={accent} />
        </>
      ) : isPdf ? (
        <>
          <rect x="14.5" y="20" width="19" height="11" rx="2.5" fill="#DC2626" />
          <text x="24" y="28.2" textAnchor="middle" fill="#FFFFFF" fontFamily="Segoe UI, sans-serif" fontWeight="700" fontSize="8">
            PDF
          </text>
        </>
      ) : isMedia ? (
        <>
          <circle cx="24" cy="26.5" r="8.5" fill="#EDE9FE" stroke="#7C3AED" strokeWidth="1.3" />
          <path d="M22 22.5L28.5 26.5L22 30.5V22.5Z" fill="#7C3AED" />
        </>
      ) : (
        <>
          <rect x="16" y="19" width="16" height="2.4" rx="1.2" fill={accent} />
          <rect x="16" y="25" width="16" height="2.4" rx="1.2" fill="#94A3B8" />
          <rect x="16" y="31" width="11" height="2.4" rx="1.2" fill="#CBD5E1" />
        </>
      )}
    </svg>
  );
};

export const Win11ChevronUpIcon: React.FC<IconProps> = ({ className = '', size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
    <path d="M3.75 10.25L8 6L12.25 10.25" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Authentic Windows 11 File Explorer Home icon (blue-roofed Fluent house) */
export const FluentHomeIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`home-roof-${uid}`} x1="3" y1="4" x2="21" y2="13" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0067C0" />
        </linearGradient>
      </defs>
      <path d="M5 10.8V19.5C5 20.33 5.67 21 6.5 21H17.5C18.33 21 19 20.33 19 19.5V10.8L12 5.2L5 10.8Z" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.15" />
      <path d="M9.8 21V14.8C9.8 14.25 10.25 13.8 10.8 13.8H13.2C13.75 13.8 14.2 14.25 14.2 14.8V21" fill="#0078D4" />
      <path d="M2.6 11.4L11.2 4.1C11.66 3.71 12.34 3.71 12.8 4.1L21.4 11.4" stroke={`url(#home-roof-${uid})`} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/** Authentic Windows 11 24H2 File Explorer Gallery icon (layered colorful Fluent photos) */
export const FluentGalleryIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
    <rect x="5" y="3" width="15.5" height="13.5" rx="2.4" fill="#93C5FD" stroke="#3B82F6" strokeWidth="1.1" />
    <rect x="2.8" y="6.2" width="16" height="14" rx="2.5" fill="#EFF6FF" stroke="#0078D4" strokeWidth="1.2" />
    <circle cx="7.4" cy="10.4" r="1.6" fill="#F59E0B" />
    <path d="M4.6 18.2L9.2 13.3L12.6 16.4L14.8 14.2L17.2 18.2H4.6Z" fill="#0284C7" />
  </svg>
);

/** Authentic Windows 11 File Explorer This PC icon */
export const FluentThisPcIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`tpc-scr-${uid}`} x1="3" y1="4" x2="21" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="100%" stopColor="#0067C0" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="3.5" width="19" height="13" rx="2" fill={`url(#tpc-scr-${uid})`} stroke="#005A9E" strokeWidth="1" />
      <rect x="9.8" y="16.5" width="4.4" height="2.6" fill="#64748B" />
      <rect x="6.5" y="19" width="11" height="1.6" rx="0.8" fill="#94A3B8" />
    </svg>
  );
};

/** Authentic Windows 11 File Explorer Network globe/display icon */
export const FluentNetworkIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
    <circle cx="12" cy="11.5" r="7.5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.25" />
    <ellipse cx="12" cy="11.5" rx="3.4" ry="7.5" stroke="#0284C7" strokeWidth="1.15" />
    <line x1="4.8" y1="9" x2="19.2" y2="9" stroke="#0284C7" strokeWidth="1.1" />
    <line x1="4.8" y1="14" x2="19.2" y2="14" stroke="#0284C7" strokeWidth="1.1" />
    <rect x="7" y="19.8" width="10" height="1.6" rx="0.8" fill="#64748B" />
  </svg>
);

/** Authentic Windows 11 File Explorer Command Bar Rename glyph (rounded box with vertical I-beam cursor) */
export const FluentRenameGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
    <path d="M9.5 2.25H11.5M10.5 2.25V13.75M9.5 13.75H11.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
    <path d="M8.4 4.25H2.8C2.08 4.25 1.5 4.83 1.5 5.55V10.45C1.5 11.17 2.08 11.75 2.8 11.75H8.4" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
    <path d="M12.6 4.25H13.2C13.92 4.25 14.5 4.83 14.5 5.55V10.45C14.5 11.17 13.92 11.75 13.2 11.75H12.6" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
  </svg>
);

/** Subtle angled Windows 11 Quick Access pushpin glyph */
export const FluentPinGlyph: React.FC<IconProps> = ({ className = '', size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M9.8 2.2L13.8 6.2L12.6 7.4L11.5 7.1L8.9 9.7L9.3 11.3L8.2 12.4L5.8 10L2.5 13.3L2.2 13L5.5 9.7L3.1 7.3L4.2 6.2L5.8 6.6L8.4 4L8.1 2.9L9.8 2.2Z"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
  </svg>
);

export const Win11WifiIcon: React.FC<
  IconProps & { connected?: boolean; airplaneMode?: boolean; signal?: number }
> = ({ className = '', size = 16, connected = true, airplaneMode = false, signal = 4 }) => {
  if (airplaneMode) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        data-win11-icon="airplane"
        className={`select-none shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          d="M14.2 8.85L9.4 6.1V2.65C9.4 1.9 8.78 1.3 8 1.3C7.22 1.3 6.6 1.9 6.6 2.65V6.1L1.8 8.85C1.5 9.02 1.35 9.35 1.45 9.68L1.65 10.35C1.75 10.67 2.12 10.82 2.45 10.7L6.6 9.35V12.2L4.95 13.4C4.78 13.52 4.7 13.73 4.75 13.94L4.9 14.5C4.98 14.78 5.28 14.92 5.55 14.82L8 13.95L10.45 14.82C10.72 14.92 11.02 14.78 11.1 14.5L11.25 13.94C11.3 13.73 11.22 13.52 11.05 13.4L9.4 12.2V9.35L13.55 10.7C13.88 10.82 14.25 10.67 14.35 10.35L14.55 9.68C14.65 9.35 14.5 9.02 14.2 8.85Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  if (!connected) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        data-win11-icon="wifi-off"
        className={`select-none shrink-0 ${className}`}
        aria-hidden="true"
      >
        {/* Authentic Windows 11 Segoe Fluent No Internet Globe (\uE774) */}
        <circle cx="8" cy="8" r="5.85" stroke="currentColor" strokeWidth="1.2" />
        <ellipse cx="8" cy="8" rx="2.75" ry="5.85" stroke="currentColor" strokeWidth="1.12" />
        <line x1="2.35" y1="6.1" x2="13.65" y2="6.1" stroke="currentColor" strokeWidth="1.12" />
        <line x1="2.35" y1="9.9" x2="13.65" y2="9.9" stroke="currentColor" strokeWidth="1.12" />
        <circle cx="12.6" cy="12.6" r="2.75" fill="#c42b1c" stroke="#f3f3f3" strokeWidth="0.9" />
        <path d="M11.65 11.65L13.55 13.55M13.55 11.65L11.65 13.55" stroke="#ffffff" strokeWidth="1.12" strokeLinecap="round" />
      </svg>
    );
  }
  const outerOpacity = signal >= 4 ? 1 : 0.28;
  const midOpacity = signal >= 3 ? 1 : 0.28;
  const innerOpacity = signal >= 2 ? 1 : 0.28;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      data-win11-icon="wifi"
      className={`select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Authentic Windows 11 Segoe Fluent Wi-Fi (\uE701): 3 crisp wide concentric arcs + solid dot */}
      <path
        d="M1.35 6.65A9.1 9.1 0 0 1 14.65 6.65"
        stroke="currentColor"
        strokeOpacity={outerOpacity}
        strokeWidth="1.14"
        strokeLinecap="round"
      />
      <path
        d="M3.48 8.5A6.28 6.28 0 0 1 12.52 8.5"
        stroke="currentColor"
        strokeOpacity={midOpacity}
        strokeWidth="1.14"
        strokeLinecap="round"
      />
      <path
        d="M5.54 10.42A3.48 3.48 0 0 1 10.46 10.42"
        stroke="currentColor"
        strokeOpacity={innerOpacity}
        strokeWidth="1.14"
        strokeLinecap="round"
      />
      <circle cx="8" cy="12.95" r="1.15" fill="currentColor" />
    </svg>
  );
};

export const Win11SpeakerIcon: React.FC<IconProps & { volume?: number }> = ({
  className = '',
  size = 16,
  volume = 75,
}) => {
  const waves = volume <= 0 ? 0 : volume <= 33 ? 1 : volume <= 66 ? 2 : 3;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      data-win11-icon={`speaker-${waves}`}
      className={`select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Authentic Windows 11 Segoe Fluent Speaker (\uE992-\uE995 & \uE74F): crisp compact hollow cone + 3 airy concentric sound waves */}
      <path
        d="M1.25 6.22C1.25 5.9 1.52 5.65 1.85 5.65H3.48L6.42 3.06C6.55 2.95 6.72 3.04 6.72 3.2V12.8C6.72 12.96 6.55 13.05 6.42 12.94L3.48 10.35H1.85C1.52 10.35 1.25 10.1 1.25 9.78V6.22Z"
        stroke="currentColor"
        strokeWidth="1.14"
        strokeLinejoin="round"
      />
      {waves === 0 ? (
        <path
          d="M9.75 5.85L14.05 10.15M14.05 5.85L9.75 10.15"
          stroke="currentColor"
          strokeWidth="1.14"
          strokeLinecap="round"
        />
      ) : (
        <>
          {waves >= 1 && (
            <path
              d="M8.68 5.95A3.08 3.08 0 0 1 8.68 10.05"
              stroke="currentColor"
              strokeWidth="1.14"
              strokeLinecap="round"
            />
          )}
          {waves >= 2 && (
            <path
              d="M10.42 4.02A5.68 5.68 0 0 1 10.42 11.98"
              stroke="currentColor"
              strokeWidth="1.14"
              strokeLinecap="round"
            />
          )}
          {waves >= 3 && (
            <path
              d="M12.08 2.02A8.28 8.28 0 0 1 12.08 13.98"
              stroke="currentColor"
              strokeWidth="1.14"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
};

export const Win11BatteryIcon: React.FC<IconProps & { level?: number; charging?: boolean }> = ({
  className = '',
  size = 16,
  level = 96,
  charging = false,
}) => {
  const clamped = Math.max(5, Math.min(100, Math.round(level)));
  const fillWidth = Number(((clamped / 100) * 7.8).toFixed(2));
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      data-win11-icon="battery"
      className={`select-none shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Authentic Windows 11 Segoe Fluent horizontal battery glyph with clean inner margin */}
      <rect x="1.25" y="4.35" width="11.5" height="7.3" rx="1.65" stroke="currentColor" strokeWidth="1.05" />
      <rect x="3.1" y="6.15" width={fillWidth} height="3.7" rx="0.6" fill="currentColor" />
      <path d="M14.2 6.75V9.25" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      {charging && (
        <path
          d="M7.7 4.4L5.5 8.1H7.3L6.6 11.6L9.1 7.6H7.2L7.7 4.4Z"
          fill="#ffffff"
          stroke="currentColor"
          strokeWidth="0.4"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

export const Win11NotificationBellIcon: React.FC<
  IconProps & { unreadCount?: number; dndEnabled?: boolean }
> = ({ className = '', size = 15, unreadCount = 0, dndEnabled = false }) => {
  if (dndEnabled) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
        <path
          d="M8 2.15C5.88 2.15 4.15 3.88 4.15 6V9L3.05 10.85C2.88 11.15 3.1 11.55 3.45 11.55H12.55C12.9 11.55 13.12 11.15 12.95 10.85L11.85 9V6C11.85 3.88 10.12 2.15 8 2.15Z"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
          opacity="0.72"
        />
        <path d="M6.5 12.85C6.8 13.52 7.35 13.9 8 13.9C8.65 13.9 9.2 13.52 9.5 12.85" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.72" />
        <circle cx="12.2" cy="4.2" r="2.6" fill="var(--win-accent)" />
        <path d="M11 4.2H13.4" stroke="#FFFFFF" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    );
  }
  const hasUnread = unreadCount > 0;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M8 2.15C5.88 2.15 4.15 3.88 4.15 6V9L3.05 10.85C2.88 11.15 3.1 11.55 3.45 11.55H12.55C12.9 11.55 13.12 11.15 12.95 10.85L11.85 9V6C11.85 3.88 10.12 2.15 8 2.15Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
        fill={hasUnread ? 'currentColor' : 'none'}
        fillOpacity={hasUnread ? 0.12 : 0}
      />
      <path d="M6.5 12.85C6.8 13.52 7.35 13.9 8 13.9C8.65 13.9 9.2 13.52 9.5 12.85" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
};

export const LocalDiskIcon: React.FC<IconProps & { isWindowsDrive?: boolean }> = ({
  className = '',
  size = 24,
  isWindowsDrive = true,
}) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`ssd-top-${uid}`} x1="6" y1="14" x2="42" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={`ssd-front-${uid}`} x1="6" y1="28" x2="42" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>
      {/* Top Metallic Chassis */}
      <path d="M9 14C9 12.9 9.9 12 11 12H37C38.1 12 39 12.9 39 14L43 28H5L9 14Z" fill={`url(#ssd-top-${uid})`} stroke="#94A3B8" strokeWidth="1" />
      {/* Front Bezel */}
      <rect x="5" y="28" width="38" height="9" rx="2" fill={`url(#ssd-front-${uid})`} />
      {/* Status LED + Connector Port */}
      <rect x="9" y="31.2" width="12" height="2.6" rx="1.3" fill="#1E293B" />
      <circle cx="37" cy="32.5" r="1.7" fill="#38BDF8" />
      {/* Windows OS Drive Badge */}
      {isWindowsDrive && (
        <g transform="translate(27, 4)">
          <rect x="0" y="0" width="15" height="15" rx="3" fill="#0078D4" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="3.2" y="3.2" width="3.8" height="3.8" fill="#FFFFFF" />
          <rect x="8" y="3.2" width="3.8" height="3.8" fill="#FFFFFF" />
          <rect x="3.2" y="8" width="3.8" height="3.8" fill="#FFFFFF" />
          <rect x="8" y="8" width="3.8" height="3.8" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
};

export const CodeEditorIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`ce-bg-${uid}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      <rect x="5" y="6" width="38" height="36" rx="7" fill={`url(#ce-bg-${uid})`} stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.2" />
      <path d="M18 17L11 24L18 31" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 17L37 24L30 31" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26.5 14.5L21.5 33.5" stroke="#60CDFF" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
};

export const Game2048Icon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`g2048-bg-${uid}`} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="5" y="5" width="38" height="38" rx="8" fill={`url(#g2048-bg-${uid})`} />
      <text x="24" y="29" textAnchor="middle" fill="#FFFFFF" fontFamily="Segoe UI, sans-serif" fontWeight="700" fontSize="13.5">
        2048
      </text>
    </svg>
  );
};

export const WikipediaIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
    <rect x="5" y="5" width="38" height="38" rx="9" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
    <text x="24" y="31" textAnchor="middle" fill="#1E293B" fontFamily="Georgia, serif" fontWeight="700" fontSize="22">
      W
    </text>
  </svg>
);

export const PhotosIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`ph-sky-${uid}`} x1="5" y1="7" x2="43" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7CE3FF" />
          <stop offset="48%" stopColor="#26A9F5" />
          <stop offset="100%" stopColor="#0067C0" />
        </linearGradient>
        <radialGradient id={`ph-sun-${uid}`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(33.2 16) scale(6.4)">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="55%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
        <linearGradient id={`ph-m1-${uid}`} x1="8" y1="20" x2="32" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E5AE0" />
          <stop offset="60%" stopColor="#123A9C" />
          <stop offset="100%" stopColor="#0A2363" />
        </linearGradient>
        <linearGradient id={`ph-m2-${uid}`} x1="22" y1="25" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5CEEFF" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
        <clipPath id={`ph-clip-${uid}`}>
          <rect x="5" y="7" width="38" height="34" rx="6.5" />
        </clipPath>
      </defs>
      {/* Subtle Fluent contact shadow */}
      <rect x="5" y="8.5" width="38" height="33.5" rx="6.5" fill="#002D5C" fillOpacity="0.2" />
      <g clipPath={`url(#ph-clip-${uid})`}>
        <rect x="5" y="7" width="38" height="34" rx="6.5" fill={`url(#ph-sky-${uid})`} />
        {/* Warm atmospheric sun halo + disc */}
        <circle cx="33.5" cy="16.5" r="7.5" fill="#FEF08A" fillOpacity="0.22" />
        <circle cx="33.5" cy="16.5" r="4.4" fill={`url(#ph-sun-${uid})`} />
        {/* Layered Fluent glass mountain silhouettes */}
        <path d="M5 34L17.2 21.4C18.5 20.1 20.6 20.1 21.9 21.4L35.5 35V41H5V34Z" fill={`url(#ph-m1-${uid})`} />
        <path d="M20.5 35.2L30.4 25.3C31.6 24.1 33.6 24.1 34.8 25.3L43 33.6V41H20.5V35.2Z" fill={`url(#ph-m2-${uid})`} />
        {/* Top glass specular highlight */}
        <path d="M5 7H43V13.5C33 11 17 11 5 14.5V7Z" fill="#FFFFFF" fillOpacity="0.14" />
      </g>
      <rect x="5.5" y="7.5" width="37" height="33" rx="6" stroke="#FFFFFF" strokeOpacity="0.44" strokeWidth="1" />
    </svg>
  );
};

export const ClockIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => (
  <img
    src={resolvePublicAssetUrl('/assets/aistudio/images__41_-Photoroom_67836f40.png')}
    alt="Clock"
    width={size}
    height={size}
    className={`object-contain select-none drop-shadow-xs ${className}`}
    style={{ width: `${size}px`, height: `${size}px` }}
    loading="eager"
    decoding="sync"
    draggable={false}
  />
);

export const ChatIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`chat-back-${uid}`} x1="16" y1="8" x2="43" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60CDFF" />
          <stop offset="100%" stopColor="#0078D4" />
        </linearGradient>
        <linearGradient id={`chat-front-${uid}`} x1="5" y1="14" x2="36" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2899F5" />
          <stop offset="55%" stopColor="#0078D4" />
          <stop offset="100%" stopColor="#004E8C" />
        </linearGradient>
      </defs>
      {/* Back secondary bubble */}
      <path
        d="M21 8H37C40.3137 8 43 10.6863 43 14V25C43 28.3137 40.3137 31 37 31H35L39.5 36.2C40 36.8 39.55 37.7 38.75 37.6L29.5 31H21C17.6863 31 15 28.3137 15 25V14C15 10.6863 17.6863 8 21 8Z"
        fill={`url(#chat-back-${uid})`}
      />
      {/* Front primary Fluent chat bubble */}
      <path
        d="M11 14H29C32.3137 14 35 16.6863 35 20V31C35 34.3137 32.3137 37 29 37H19.2L10.4 42.3C9.65 42.75 8.75 42.05 9 41.2L10.8 36.8C7.5 36.4 5 33.9 5 31V20C5 16.6863 7.6863 14 11 14Z"
        fill={`url(#chat-front-${uid})`}
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      {/* Crisp three-dot message indicator inside front bubble */}
      <circle cx="14.5" cy="25.5" r="2.2" fill="#FFFFFF" fillOpacity="0.95" />
      <circle cx="20" cy="25.5" r="2.2" fill="#FFFFFF" fillOpacity="0.95" />
      <circle cx="25.5" cy="25.5" r="2.2" fill="#FFFFFF" fillOpacity="0.95" />
    </svg>
  );
};

export const StickyNotesIcon: React.FC<IconProps> = ({ className = '', size = 32 }) => {
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={`select-none ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`sn-bg-${uid}`} x1="8" y1="6" x2="40" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF59D" />
          <stop offset="55%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F5B81D" />
        </linearGradient>
        <linearGradient id={`sn-top-${uid}`} x1="8" y1="6" x2="40" y2="13.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D99409" />
        </linearGradient>
        <linearGradient id={`sn-fold-${uid}`} x1="31" y1="31" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E5A21B" />
          <stop offset="100%" stopColor="#B46D07" />
        </linearGradient>
      </defs>
      {/* Grounded layered note shadow */}
      <rect x="8.5" y="9" width="31" height="32.5" rx="4.5" fill="#78350F" fillOpacity="0.18" />
      {/* Main canary-gold Sticky Note body */}
      <path
        d="M8 10C8 7.79 9.79 6 12 6H36C38.21 6 40 7.79 40 10V31.5L31.5 40H12C9.79 40 8 38.21 8 36V10Z"
        fill={`url(#sn-bg-${uid})`}
        stroke="#CA8A04"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
      {/* Top adhesive header band */}
      <path d="M8 10C8 7.79 9.79 6 12 6H36C38.21 6 40 7.79 40 10V13.2H8V10Z" fill={`url(#sn-top-${uid})`} />
      <path d="M10.5 6.8H37.5" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="0.9" strokeLinecap="round" />
      {/* Crisp ruled lines */}
      <line x1="13.5" y1="20" x2="34.5" y2="20" stroke="#92400E" strokeOpacity="0.45" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="13.5" y1="25.8" x2="30" y2="25.8" stroke="#92400E" strokeOpacity="0.42" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="13.5" y1="31.6" x2="23.5" y2="31.6" stroke="#92400E" strokeOpacity="0.38" strokeWidth="2.2" strokeLinecap="round" />
      {/* Realistic 3D folded corner */}
      <path d="M31.5 40V33.6C31.5 32.44 32.44 31.5 33.6 31.5H40L31.5 40Z" fill={`url(#sn-fold-${uid})`} />
    </svg>
  );
};

export const renderAppIcon = (iconName: string, size = 28, className = '') => {
  if (typeof iconName === 'string' && iconName.startsWith('custom:')) {
    const [, rawColor = '%230067c0', rawLetter = 'A', rawFavicon = ''] = iconName.split(':');
    const bg = decodeURIComponent(rawColor) || '#0067c0';
    const letter = decodeURIComponent(rawLetter) || 'A';
    const rawDecodedFavicon = rawFavicon ? decodeURIComponent(rawFavicon) : '';
    const favicon = toStealthFaviconUrl(rawDecodedFavicon);
    const iconPad = Math.max(2, Math.round(size * 0.16));
    return (
      <span
        className={`relative inline-flex items-center justify-center rounded-[22%] text-white font-semibold shadow-sm select-none shrink-0 overflow-hidden ${className}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          fontSize: `${Math.max(10, Math.round(size * 0.48))}px`,
          background: `linear-gradient(145deg, ${bg}, ${bg}cc)`,
        }}
        aria-hidden="true"
      >
        <span className="leading-none">{letter}</span>
        {favicon && (
          <img
            src={favicon}
            alt=""
            draggable={false}
            style={{ padding: `${iconPad}px` }}
            className="absolute inset-0 w-full h-full object-contain"
            onLoad={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              const letterEl = img.previousElementSibling as HTMLElement | null;
              if (letterEl && img.naturalWidth > 0) {
                letterEl.style.opacity = '0';
              }
            }}
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              img.style.display = 'none';
              const letterEl = img.previousElementSibling as HTMLElement | null;
              if (letterEl) {
                letterEl.style.opacity = '1';
              }
            }}
          />
        )}
      </span>
    );
  }
  switch (iconName) {
    case 'win11':
      return <Win11Logo size={size} className={className} />;
    case 'folder':
    case 'explorer':
      return <ExplorerIcon size={size} className={className} />;
    case 'chrome':
    case 'browser':
      return <ChromeIcon size={size} className={className} />;
    case 'terminal':
    case 'cmd':
      return <TerminalIcon size={size} className={className} />;
    case 'powershell':
      return <PowerShellIcon size={size} className={className} />;
    case 'settings':
      return <SettingsIcon size={size} className={className} />;
    case 'threed':
    case 'three3d':
    case '3d':
      return <ThreeDViewerIcon size={size} className={className} />;
    case 'blender':
      return <BlenderIcon size={size} className={className} />;
    case 'notepad':
      return <NotepadIcon size={size} className={className} />;
    case 'file-text':
      return <FluentFileIcon size={size} fileName="Document.txt" className={className} />;
    case 'calc':
      return <CalcIcon size={size} className={className} />;
    case 'store':
      return <StoreIcon size={size} className={className} />;
    case 'taskmgr':
      return <TaskMgrIcon size={size} className={className} />;
    case 'cloud':
    case 'onedrive':
      return <OneDriveIcon size={size} className={className} />;
    case 'thispc':
      return <ThisPCIcon size={size} className={className} />;
    case 'localdisk':
      return <LocalDiskIcon size={size} className={className} />;
    case 'recycle':
      return <RecycleBinIcon size={size} className={className} />;
    case 'recycle-full':
      return <RecycleBinIcon size={size} className={className} filled />;
    case 'snipping':
      return <SnippingIcon size={size} className={className} />;
    case 'clipboard':
      return <ClipboardIcon size={size} className={className} />;
    case 'spotify':
      return <SpotifyIcon size={size} className={className} />;
    case 'vscode':
      return <VSCodeIcon size={size} className={className} />;
    case 'code-editor':
      return <CodeEditorIcon size={size} className={className} />;
    case 'game-2048':
      return <Game2048Icon size={size} className={className} />;
    case 'wikipedia':
      return <WikipediaIcon size={size} className={className} />;
    case 'paint':
      return <PaintIcon size={size} className={className} />;
    case 'photos':
      return <PhotosIcon size={size} className={className} />;
    case 'clock':
      return <ClockIcon size={size} className={className} />;
    case 'stickynotes':
      return <StickyNotesIcon size={size} className={className} />;
    case 'chat':
      return <ChatIcon size={size} className={className} />;
    case 'solitaire':
      return <SolitaireIcon size={size} className={className} />;
    case 'webapp':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-[22%] text-white font-semibold shadow-sm select-none shrink-0 ${className}`}
          style={{
            width: `${size}px`,
            height: `${size}px`,
            fontSize: `${Math.max(10, Math.round(size * 0.48))}px`,
            background: 'linear-gradient(145deg, #0078D4, #005A9E)',
          }}
          aria-hidden="true"
        >
          A
        </span>
      );
    default:
      return <ExplorerIcon size={size} className={className} />;
  }
};

/* ============================================================================
 * Authentic Windows 11 24H2 Razor-Sharp Segoe Fluent 1.25px System Glyphs
 * (Quick Settings tiles, Desktop Context Menu, Taskbar Context Menu)
 * ============================================================================ */

export const FluentBluetoothGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M4.25 4.75L11.5 11.25L8 14.25V1.75L11.5 4.75L4.25 11.25"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const FluentDarkModeGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8 2.2A5.8 5.8 0 0 1 8 13.8V2.2Z" fill="currentColor" />
  </svg>
);

export const FluentEnergySaverGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M9.7 11.3H3.2C2.35 11.3 1.7 10.65 1.7 9.8V6.2C1.7 5.35 2.35 4.7 3.2 4.7H11.6C12.45 4.7 13.1 5.35 13.1 6.2V7.1"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <path d="M14.4 6.9V9.1" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    <rect x="3.4" y="6.4" width="4.4" height="3.2" rx="0.5" fill="currentColor" />
    {/* Windows 11 24H2 Energy Saver leaf badge */}
    <path
      d="M14.2 9.1C12.1 9.1 10.7 10.4 10.6 12.6C10.6 13.3 11.1 13.8 11.8 13.8C13.6 13.8 14.5 12.2 14.4 9.5C14.4 9.25 14.3 9.1 14.2 9.1Z"
      fill="currentColor"
    />
    <path d="M10.1 14.2L12.6 11.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

export const FluentNightLightGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M12.9 10.2A5.3 5.3 0 0 1 6.3 3.1A5.3 5.3 0 1 0 12.9 10.2Z"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M11.2 2.4V4.2M10.3 3.3H12.1M13.3 5.3V6.5M12.7 5.9H13.9"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
    />
  </svg>
);

export const FluentAccessibilityGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="8" cy="8" r="6.3" stroke="currentColor" strokeWidth="1.15" />
    <circle cx="8" cy="4.7" r="1.05" fill="currentColor" />
    <path
      d="M4.6 6.8H11.4M8 6.8V9.4M8 9.4L6.25 12.3M8 9.4L9.75 12.3"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const FluentAirplaneGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M14.2 8.2L9.4 6.6L9.4 2.7C9.4 2.1 8.8 1.6 8 1.6C7.2 1.6 6.6 2.1 6.6 2.7V6.6L1.8 8.2V9.5L6.6 8.6V12.1L4.9 13.2V14.2L8 13.4L11.1 14.2V13.2L9.4 12.1V8.6L14.2 9.5V8.2Z"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinejoin="round"
    />
  </svg>
);

export const FluentNearbyShareGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M2.2 6.8L11.8 2.4L8.6 13.4L6.8 8.7L2.2 6.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);

export const FluentLiveCaptionsGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="1.6" y="3.1" width="12.8" height="9.8" rx="1.7" stroke="currentColor" strokeWidth="1.2" />
    <path d="M4.2 7.1H7.5M9.1 7.1H11.8M4.2 9.6H6.2M7.8 9.6H11.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FluentCastGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M2 5.2V4.1C2 3.25 2.65 2.6 3.5 2.6H12.5C13.35 2.6 14 3.25 14 4.1V11.1C14 11.95 13.35 12.6 12.5 12.6H9.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M2 12.6H2.05M2 10.2A2.4 2.4 0 0 1 4.4 12.6M2 7.7A4.9 4.9 0 0 1 6.9 12.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FluentProjectGlyph: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="1.6" y="3.1" width="8.8" height="6.8" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
    <path d="M6 12.6H12.8C13.65 12.6 14.3 11.95 14.3 11.1V6.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M4.2 12.6H7.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FluentEditGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      d="M11.15 2.35L13.65 4.85L5.2 13.3L2.2 13.8L2.7 10.8L11.15 2.35Z"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M9.6 3.9L12.1 6.4" stroke="currentColor" strokeWidth="1.15" />
  </svg>
);

export const FluentSettingsGearGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="8" cy="8" r="2.25" stroke="currentColor" strokeWidth="1.2" />
    <path
      d="M6.7 1.85H9.3L9.7 3.45C10.1 3.6 10.48 3.82 10.82 4.1L12.4 3.55L13.7 5.8L12.45 6.92C12.52 7.27 12.55 7.63 12.55 8C12.55 8.37 12.52 8.73 12.45 9.08L13.7 10.2L12.4 12.45L10.82 11.9C10.48 12.18 10.1 12.4 9.7 12.55L9.3 14.15H6.7L6.3 12.55C5.9 12.4 5.52 12.18 5.18 11.9L3.6 12.45L2.3 10.2L3.55 9.08C3.48 8.73 3.45 8.37 3.45 8C3.45 7.63 3.48 7.27 3.55 6.92L2.3 5.8L3.6 3.55L5.18 4.1C5.52 3.82 5.9 3.6 6.3 3.45L6.7 1.85Z"
      stroke="currentColor"
      strokeWidth="1.15"
      strokeLinejoin="round"
    />
  </svg>
);

export const FluentViewGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2" y="2" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.2" />
    <rect x="8.8" y="2" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.2" />
    <rect x="2" y="8.8" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.2" />
    <rect x="8.8" y="8.8" width="5.2" height="5.2" rx="1" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const FluentSortGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M5.2 2.4V13.4M5.2 2.4L2.9 4.7M5.2 2.4L7.5 4.7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M10.8 13.6V2.6M10.8 13.6L8.5 11.3M10.8 13.6L13.1 11.3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FluentRefreshGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M13.2 7.9A5.2 5.2 0 1 1 11.6 4.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M11.9 2.1V4.5H9.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const FluentNewGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8 5V11M5 8H11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FluentDisplayGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="1.8" y="2.6" width="12.4" height="8.4" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
    <path d="M5.4 13.4H10.6M8 11V13.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const FluentPersonalizeColorGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="1.6" y="2.4" width="12.8" height="8.6" rx="1.6" fill="#0078D4" />
    <path d="M1.6 8.4L5.4 5.5L8.9 8.2L11.4 6.2L14.4 8.7V9.4C14.4 10.3 13.7 11 12.8 11H3.2C2.3 11 1.6 10.3 1.6 9.4V8.4Z" fill="#50E6FF" />
    <path d="M5.5 13.4H10.5M8 11V13.4" stroke="#6E7887" strokeWidth="1.25" strokeLinecap="round" />
    <path d="M11.6 2.1L14.2 4.7L10.3 8.6L8.2 9.1L8.7 7L11.6 2.1Z" fill="#FFB900" stroke="#CA5010" strokeWidth="0.6" strokeLinejoin="round" />
  </svg>
);

export const FluentSpotlightPhotoGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="1.8" y="2.6" width="12.4" height="10.8" rx="1.7" fill="#0078D4" />
    <circle cx="5.4" cy="6.1" r="1.3" fill="#FFF199" />
    <path d="M2.2 11.9L6.4 8.2L9.3 10.6L11.5 8.8L13.8 11.9V12.2C13.8 12.8 13.3 13.2 12.7 13.2H3.3C2.7 13.2 2.2 12.8 2.2 12.2V11.9Z" fill="#6CE0FF" />
  </svg>
);

export const FluentShowMoreGlyph: React.FC<IconProps> = ({ className = '', size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2.2" y="2.6" width="11.6" height="10.8" rx="1.6" stroke="currentColor" strokeWidth="1.15" />
    <path d="M4.6 6H11.4M4.6 8.6H9.6M4.6 11.2H8.2" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
  </svg>
);

/* ============================================================================
 * Official Windows 11 24H2 Full-Color Fluent 2 Settings Sidebar Category Icons
 * ============================================================================ */

export type Win11SettingsCategoryId =
  | 'home'
  | 'system'
  | 'bluetooth'
  | 'network'
  | 'personalization'
  | 'apps'
  | 'accounts'
  | 'time'
  | 'gaming'
  | 'accessibility'
  | 'privacy'
  | 'performance'
  | 'update';

export const Win11SettingsCategoryIcon: React.FC<{
  category: Win11SettingsCategoryId;
  size?: number;
  className?: string;
}> = ({ category, size = 17, className = '' }) => {
  switch (category) {
    case 'home':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M3.2 8.2L9 3.1L14.8 8.2V14.5C14.8 15.1 14.3 15.6 13.7 15.6H4.3C3.7 15.6 3.2 15.1 3.2 14.5V8.2Z" fill="#32A8FF" />
          <path d="M2 8.7L9 2.6L16 8.7" stroke="#0078D4" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="7.2" y="10.2" width="3.6" height="5.4" rx="0.8" fill="#005A9E" />
        </svg>
      );
    case 'system':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect x="2.2" y="3.2" width="13.6" height="9.2" rx="1.6" fill="#0078D4" />
          <rect x="3.5" y="4.5" width="11" height="6.6" rx="0.8" fill="#50D2FF" />
          <path d="M3.5 9.2L7.4 6.8L10.8 9.4L14.5 7.4V10.3C14.5 10.75 14.15 11.1 13.7 11.1H4.3C3.85 11.1 3.5 10.75 3.5 10.3V9.2Z" fill="#1D9BF0" />
          <rect x="6.5" y="13.6" width="5" height="1.5" rx="0.75" fill="#6B7280" />
          <rect x="8.2" y="12.2" width="1.6" height="1.8" fill="#6B7280" />
        </svg>
      );
    case 'bluetooth':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect x="2.4" y="1.8" width="13.2" height="14.4" rx="4.5" fill="#0078D4" />
          <path d="M6.2 6.2L11.8 11.4L9 13.9V4.1L11.8 6.6L6.2 11.8" stroke="#FFFFFF" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'network':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="6.8" fill="#0078D4" />
          <ellipse cx="9" cy="9" rx="3.2" ry="6.6" stroke="#7CE5FF" strokeWidth="1.15" />
          <path d="M2.5 9H15.5M3.5 5.8H14.5M3.5 12.2H14.5" stroke="#7CE5FF" strokeWidth="1.1" />
        </svg>
      );
    case 'personalization':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M9 2.2C5.1 2.2 2 5.1 2 8.7C2 12.3 5 15.2 8.8 15.2C10.1 15.2 10.9 14.3 10.9 13.3C10.9 12.8 10.7 12.4 10.4 12C10.1 11.7 10.3 11.1 10.8 11.1H12.3C14.3 11.1 16 9.5 16 7.5C16 4.5 12.9 2.2 9 2.2Z" fill="#0078D4" />
          <circle cx="5.8" cy="7.6" r="1.2" fill="#FF6B6B" />
          <circle cx="8.2" cy="5.2" r="1.2" fill="#FFD43B" />
          <circle cx="11.4" cy="5.6" r="1.2" fill="#51CF66" />
          <circle cx="13.2" cy="8.2" r="1.15" fill="#74C0FC" />
        </svg>
      );
    case 'apps':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect x="2.2" y="2.2" width="6" height="6" rx="1.4" fill="#0078D4" />
          <rect x="9.8" y="2.2" width="6" height="6" rx="1.4" fill="#38BDF8" />
          <rect x="2.2" y="9.8" width="6" height="6" rx="1.4" fill="#38BDF8" />
          <rect x="9.8" y="9.8" width="6" height="6" rx="1.4" fill="#0284C7" />
        </svg>
      );
    case 'accounts':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="#0078D4" />
          <circle cx="9" cy="6.6" r="2.5" fill="#E0F4FF" />
          <path d="M4.6 14.1C5.2 11.9 6.9 10.6 9 10.6C11.1 10.6 12.8 11.9 13.4 14.1" fill="#7CE5FF" />
        </svg>
      );
    case 'time':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="6.8" fill="#0078D4" />
          <circle cx="9" cy="9" r="5.3" fill="#E8F6FF" />
          <path d="M9 5.5V9.2L11.7 10.8" stroke="#005FB8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'gaming':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="#107C10" />
          <path d="M5.4 5.4C7.5 6.8 10.5 9.6 12.4 12.6M12.6 5.4C10.5 6.8 7.5 9.6 5.6 12.6" stroke="#FFFFFF" strokeWidth="1.55" strokeLinecap="round" />
        </svg>
      );
    case 'accessibility':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="#0078D4" />
          <circle cx="9" cy="5.4" r="1.25" fill="#FFFFFF" />
          <path d="M5.2 7.8H12.8M9 7.8V10.6M9 10.6L7.1 13.7M9 10.6L10.9 13.7" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'privacy':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M9 2L15 4.4V8.8C15 12.4 12.4 15.1 9 16.2C5.6 15.1 3 12.4 3 8.8V4.4L9 2Z" fill="#0078D4" />
          <path d="M9 2L15 4.4V8.8C15 12.4 12.4 15.1 9 16.2V2Z" fill="#28A8EA" />
          <path d="M6.4 9.1L8.1 10.8L11.8 7.1" stroke="#FFFFFF" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'performance':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="#0EA5E9" />
          <path d="M9.9 3.6L5.7 9.6H8.9L8.1 14.4L12.3 8.4H9.1L9.9 3.6Z" fill="#FEF08A" />
        </svg>
      );
    case 'update':
      return (
        <svg width={size} height={size} viewBox="0 0 18 18" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="9" cy="9" r="7" fill="#0078D4" />
          <path d="M12.8 8.9A3.8 3.8 0 1 1 11.4 5.9" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M11.9 4.2V6.4H9.7" stroke="#FFFFFF" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

