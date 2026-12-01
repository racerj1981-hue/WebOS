/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Captions, Mic, MicOff, ArrowUpDown, X } from 'lucide-react';

interface LiveCaptionsBarProps {
  isOpen: boolean;
  captionText: string;
  onClose: () => void;
}

export const LiveCaptionsBar: React.FC<LiveCaptionsBarProps> = ({
  isOpen,
  captionText,
  onClose,
}) => {
  const [position, setPosition] = useState<'top' | 'bottom'>('top');
  const [micEnabled, setMicEnabled] = useState<boolean>(false);

  if (!isOpen) return null;

  return (
    <div
      data-testid="win11-live-captions"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`fixed left-1/2 -translate-x-1/2 z-[72] w-[620px] max-w-[92vw] rounded-[10px] border border-white/[0.14] bg-[#181818]/90 text-white win11-acrylic shadow-[0_16px_42px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.08)] px-4 py-2.5 flex items-center gap-3 select-none ${
        position === 'top' ? 'top-2.5 win11-topbar-drop' : 'bottom-16 win11-flyout-up'
      }`}
    >
      <div className="flex items-center gap-2 shrink-0 pr-2 border-r border-white/12">
        <Captions size={15} className="text-[#60cdff]" />
        <span className="text-[11px] font-medium text-white/75 whitespace-nowrap">Live captions</span>
        <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
          <span className="w-[2px] h-1.5 rounded-full bg-[#60cdff] animate-pulse" />
          <span className="w-[2px] h-3 rounded-full bg-[#60cdff] animate-pulse [animation-delay:120ms]" />
          <span className="w-[2px] h-2 rounded-full bg-[#60cdff] animate-pulse [animation-delay:240ms]" />
        </span>
      </div>

      <div className="flex-1 min-w-0 text-[13px] leading-snug text-white/95 font-normal truncate">
        {micEnabled ? `${captionText} (Mic active)` : captionText}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setMicEnabled((v) => !v)}
          title={micEnabled ? 'Mute microphone captions' : 'Include microphone audio'}
          aria-label="Toggle microphone captions"
          className={`w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
            micEnabled ? 'bg-[#60cdff]/20 text-[#60cdff]' : 'hover:bg-white/10 text-white/70'
          }`}
        >
          {micEnabled ? <Mic size={13} /> : <MicOff size={13} />}
        </button>
        <button
          type="button"
          onClick={() => setPosition((p) => (p === 'top' ? 'bottom' : 'top'))}
          title={position === 'top' ? 'Move captions above taskbar' : 'Dock captions at top'}
          aria-label="Toggle live captions position"
          className="w-7 h-7 rounded-[4px] hover:bg-white/10 text-white/70 flex items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowUpDown size={13} />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Close Live captions"
          aria-label="Close Live captions"
          className="w-7 h-7 rounded-[4px] hover:bg-[#c42b1c] text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
};
