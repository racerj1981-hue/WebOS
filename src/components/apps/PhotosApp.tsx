/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FlipHorizontal2,
  SlidersHorizontal,
  Play,
  Pause,
  Monitor,
  Paintbrush,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { VirtualFileSystem, FSItem } from '../../utils/fileSystem';
import { WALLPAPERS } from '../../utils/constants';
import { resolvePublicAssetUrl } from '../../utils/githubHosting';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  PhotoAdjustments,
  isImageFileName,
  normalizePhotoRotation,
  buildPhotoFilterCss,
  extractImageSrcFromContent,
} from '../../utils/win11AppsLogic';
import { PhotosIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';

interface PhotosAppProps {
  fs: VirtualFileSystem;
  initialFileItem?: FSItem;
  onSetWallpaper?: (url: string) => void;
  onEditInPaint?: (imageSrc: string, fileName: string) => void;
  onNotify?: (title: string, content: string) => void;
  isDark?: boolean;
}

interface GalleryPhoto {
  id: string;
  name: string;
  src: string;
  sourceLabel: string;
  fsItemId?: string;
}

export const PhotosApp: React.FC<PhotosAppProps> = ({
  fs,
  initialFileItem,
  onSetWallpaper,
  onEditInPaint,
  onNotify,
  isDark = false,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const [fsVersion, setFsVersion] = useState(0);
  const [selectedId, setSelectedId] = useState<string>('');
  const [zoom, setZoom] = useState<number>(100);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flippedX, setFlippedX] = useState<boolean>(false);
  const [showAdjustments, setShowAdjustments] = useState<boolean>(false);
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>(DEFAULT_PHOTO_ADJUSTMENTS);
  const [isSlideshow, setIsSlideshow] = useState<boolean>(false);

  useEffect(() => {
    const sync = () => setFsVersion((v) => v + 1);
    window.addEventListener('win11-fs-changed', sync);
    return () => window.removeEventListener('win11-fs-changed', sync);
  }, []);

  const photos = useMemo<GalleryPhoto[]>(() => {
    void fsVersion;
    const fromPictures: GalleryPhoto[] = [];
    const pictureChildren = fs.getChildren('pictures');
    for (const item of pictureChildren) {
      if (item.type !== 'file' || !isImageFileName(item.name)) continue;
      const src = extractImageSrcFromContent(item.content);
      if (src) {
        fromPictures.push({
          id: `fs-${item.id}`,
          name: item.name,
          src,
          sourceLabel: 'Pictures',
          fsItemId: item.id,
        });
      }
    }

    const fromDownloads = fs.getChildren('downloads');
    for (const item of fromDownloads) {
      if (item.type !== 'file' || !isImageFileName(item.name)) continue;
      const src = extractImageSrcFromContent(item.content);
      if (src) {
        fromPictures.push({
          id: `fs-${item.id}`,
          name: item.name,
          src,
          sourceLabel: 'Downloads',
          fsItemId: item.id,
        });
      }
    }

    const systemWallpapers: GalleryPhoto[] = WALLPAPERS.map((wp) => ({
      id: `wp-${wp.id}`,
      name: wp.name,
      src: resolvePublicAssetUrl(wp.url),
      sourceLabel: 'Windows Wallpapers',
    }));

    return [...fromPictures, ...systemWallpapers];
  }, [fs, fsVersion]);

  useEffect(() => {
    if (initialFileItem) {
      const targetId = `fs-${initialFileItem.id}`;
      if (photos.some((p) => p.id === targetId)) {
        setSelectedId(targetId);
        return;
      }
    }
    if (!selectedId || !photos.some((p) => p.id === selectedId)) {
      setSelectedId(photos[0]?.id || '');
    }
  }, [initialFileItem, photos, selectedId]);

  const activeIdx = Math.max(
    0,
    photos.findIndex((p) => p.id === selectedId)
  );
  const activePhoto = photos[activeIdx] || null;

  const stepPhoto = (delta: number) => {
    if (photos.length <= 1) return;
    const nextIdx = (activeIdx + delta + photos.length) % photos.length;
    setSelectedId(photos[nextIdx].id);
    setZoom(100);
    setRotation(0);
    setFlippedX(false);
    setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
  };

  useEffect(() => {
    if (!isSlideshow || photos.length <= 1) return;
    const timer = window.setInterval(() => {
      setSelectedId((cur) => {
        const idx = photos.findIndex((p) => p.id === cur);
        const next = (idx + 1) % photos.length;
        return photos[next]?.id || cur;
      });
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isSlideshow, photos]);

  const filterCss = buildPhotoFilterCss(adjustments);

  return (
    <div
      data-testid="win11-photos-app"
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden ${
        isDark ? 'bg-[#1c1c1c] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900'
      }`}
    >
      {/* 1. Authentic Windows 11 24H2 Photos Integrated Mica Header with Centered Action Bar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className={`h-[44px] pl-3.5 pr-[140px] flex items-center justify-between gap-3 border-b shrink-0 cursor-default ${
          isDark ? 'bg-[#202020] border-white/[0.06]' : 'bg-[#f3f3f3] border-black/[0.06]'
        }`}
      >
        {/* Left App Icon & Active Filename */}
        <div className="flex items-center gap-2 min-w-0 max-w-[230px]">
          <PhotosIcon size={16} className="shrink-0" />
          <span className="text-[12px] font-normal text-neutral-800 dark:text-neutral-200 truncate">
            {activePhoto?.name || 'Photos'}
          </span>
        </div>

        {/* Iconic Centered Windows 11 Photos Action Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="flex items-center gap-0.5 mx-auto"
        >
          {activePhoto && onEditInPaint && (
            <button
              type="button"
              onClick={() => onEditInPaint(activePhoto.src, activePhoto.name)}
              className="flex items-center gap-1.5 px-2.5 h-8 rounded-[5px] text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              title="Edit image in Paint"
            >
              <Paintbrush size={14} strokeWidth={1.7} />
              <span className="hidden md:inline">Edit</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Adjust image"
            aria-pressed={showAdjustments}
            onClick={() => setShowAdjustments((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 h-8 rounded-[5px] text-[12px] transition-colors cursor-pointer ${
              showAdjustments
                ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)] font-medium'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            }`}
            title="Adjust light & color"
          >
            <SlidersHorizontal size={14} strokeWidth={1.7} />
            <span className="hidden md:inline">Adjust</span>
          </button>

          <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-1" />

          <button
            type="button"
            aria-label="Rotate right"
            onClick={() => setRotation((r) => normalizePhotoRotation(r + 90))}
            className="w-8 h-8 rounded-[5px] flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            title="Rotate 90°"
          >
            <RotateCw size={15} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            aria-label="Flip horizontal"
            onClick={() => setFlippedX((f) => !f)}
            className={`w-8 h-8 rounded-[5px] flex items-center justify-center transition-colors cursor-pointer ${
              flippedX
                ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)]'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            }`}
            title="Flip horizontal"
          >
            <FlipHorizontal2 size={15} strokeWidth={1.7} />
          </button>
          <button
            type="button"
            aria-label={isSlideshow ? 'Pause slideshow' : 'Start slideshow'}
            onClick={() => setIsSlideshow((s) => !s)}
            className={`w-8 h-8 rounded-[5px] flex items-center justify-center transition-colors cursor-pointer ${
              isSlideshow
                ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)]'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            }`}
            title={isSlideshow ? 'Pause slideshow' : 'Start slideshow'}
          >
            {isSlideshow ? <Pause size={15} strokeWidth={1.7} /> : <Play size={15} strokeWidth={1.7} />}
          </button>

          {activePhoto && onSetWallpaper && (
            <button
              type="button"
              onClick={() => {
                onSetWallpaper(activePhoto.src);
                onNotify?.('Desktop background updated', `${activePhoto.name} is now your desktop wallpaper.`);
              }}
              className="flex items-center gap-1.5 px-2.5 h-8 rounded-[5px] text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap"
              title="Set as desktop background"
            >
              <Monitor size={14} strokeWidth={1.7} />
              <span className="hidden lg:inline">Set as background</span>
            </button>
          )}

          {activePhoto?.fsItemId && (
            <button
              type="button"
              aria-label="Delete photo"
              title="Move to Recycle Bin"
              onClick={() => {
                fs.moveToRecycleBin(activePhoto.fsItemId!);
                onNotify?.('Moved to Recycle Bin', `${activePhoto.name} was moved to the Recycle Bin.`);
              }}
              className="w-8 h-8 rounded-[5px] flex items-center justify-center hover:bg-red-500/15 text-neutral-700 dark:text-neutral-300 hover:text-[#c42b1c] dark:hover:text-red-400 transition-colors cursor-pointer"
            >
              <Trash2 size={15} strokeWidth={1.7} />
            </button>
          )}
        </div>

        <div className="w-4 shrink-0 hidden xl:block" />
      </div>

      {/* 2. Main Viewer Stage + Optional WinUI 3 Adjustment Sidebar */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div
          className={`group relative flex-1 flex items-center justify-center overflow-hidden p-5 ${
            isDark ? 'bg-[#171717]' : 'bg-[#f8f8f8]'
          }`}
        >
          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => stepPhoto(-1)}
              className="absolute left-4 z-10 w-9 h-9 rounded-full bg-white/85 dark:bg-[#2c2c2c]/85 hover:bg-white dark:hover:bg-[#383838] text-neutral-800 dark:text-neutral-100 border border-black/[0.08] dark:border-white/[0.12] shadow-md flex items-center justify-center transition-all opacity-75 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>
          )}

          {activePhoto ? (
            <img
              src={activePhoto.src}
              alt={activePhoto.name}
              data-testid="photos-active-image"
              draggable={false}
              style={{
                transform: `scale(${zoom / 100}) rotate(${rotation}deg) scaleX(${flippedX ? -1 : 1})`,
                filter: filterCss,
              }}
              className="max-w-full max-h-full object-contain rounded-[6px] shadow-[0_12px_36px_rgba(0,0,0,0.22)] transition-transform duration-150"
            />
          ) : (
            <div className="text-center text-xs text-neutral-500">
              No photos available yet. Save a drawing from Paint or capture a screenshot with Snipping Tool.
            </div>
          )}

          {photos.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => stepPhoto(1)}
              className="absolute right-4 z-10 w-9 h-9 rounded-full bg-white/85 dark:bg-[#2c2c2c]/85 hover:bg-white dark:hover:bg-[#383838] text-neutral-800 dark:text-neutral-100 border border-black/[0.08] dark:border-white/[0.12] shadow-md flex items-center justify-center transition-all opacity-75 group-hover:opacity-100 cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          )}
        </div>

        {showAdjustments && (
          <aside
            className={`w-64 shrink-0 border-l p-4 flex flex-col gap-4 overflow-y-auto ${
              isDark ? 'bg-[#232323] border-white/[0.07]' : 'bg-[#fbfbfb] border-black/[0.07]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">Light & Color</span>
              <button
                type="button"
                onClick={() => {
                  setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
                  setRotation(0);
                  setFlippedX(false);
                }}
                className="flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
                style={{ color: 'var(--win-accent)' }}
              >
                <RotateCcw size={12} />
                Reset
              </button>
            </div>

            {[
              { key: 'brightness' as const, label: 'Brightness', min: 50, max: 150 },
              { key: 'contrast' as const, label: 'Contrast', min: 50, max: 150 },
              { key: 'saturate' as const, label: 'Color', min: 0, max: 200 },
              { key: 'sepia' as const, label: 'Warmth', min: 0, max: 100 },
              { key: 'grayscale' as const, label: 'Monochrome', min: 0, max: 100 },
            ].map((slider) => (
              <div key={slider.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span>{slider.label}</span>
                  <span className="tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400">
                    {adjustments[slider.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={slider.label}
                  min={slider.min}
                  max={slider.max}
                  value={adjustments[slider.key]}
                  onChange={(e) =>
                    setAdjustments((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--win-accent)] cursor-pointer"
                />
              </div>
            ))}
          </aside>
        )}
      </div>

      {/* 3. Authentic Windows 11 Photos Filmstrip + Bottom Info & Zoom Bar */}
      <div
        className={`border-t shrink-0 flex flex-col ${
          isDark ? 'bg-[#202020] border-white/[0.07]' : 'bg-[#f3f3f3] border-black/[0.07]'
        }`}
      >
        {/* Centered Filmstrip Strip */}
        <div className="h-[62px] px-4 flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar">
          {photos.map((photo) => {
            const active = photo.id === activePhoto?.id;
            return (
              <button
                key={photo.id}
                type="button"
                data-photo-thumb={photo.name}
                onClick={() => {
                  setSelectedId(photo.id);
                  setZoom(100);
                  setRotation(0);
                  setFlippedX(false);
                  setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
                }}
                className={`relative shrink-0 rounded-[4px] overflow-hidden transition-all cursor-pointer ${
                  active
                    ? 'h-12 w-[74px] ring-2 ring-[var(--win-accent)] shadow-sm opacity-100'
                    : 'h-10 w-[60px] opacity-65 hover:opacity-100'
                }`}
                title={photo.name}
              >
                <img
                  src={photo.src}
                  alt={photo.name}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              </button>
            );
          })}
        </div>

        {/* Bottom Metadata & Zoom Footer */}
        <div className="h-8 px-4 border-t border-black/[0.05] dark:border-white/[0.05] flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
          <div className="flex items-center gap-3 tabular-nums truncate">
            <span>
              {photos.length > 0 ? `${activeIdx + 1} of ${photos.length}` : '0 items'}
            </span>
            {activePhoto && <span>{activePhoto.sourceLabel}</span>}
          </div>

          <div className="flex items-center gap-1.5 tabular-nums">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(50, z - 25))}
              className="p-1 rounded-[4px] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut size={13} />
            </button>
            <span className="w-9 text-center">{zoom}%</span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(250, z + 25))}
              className="p-1 rounded-[4px] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
