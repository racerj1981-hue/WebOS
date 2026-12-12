/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Pencil,
  Paintbrush,
  Highlighter,
  Eraser,
  PaintBucket,
  Pipette,
  Type,
  Minus,
  Square,
  Circle,
  Triangle,
  Undo2,
  Redo2,
  Trash2,
  Save,
  Download,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Check,
  FilePlus2,
} from 'lucide-react';
import { VirtualFileSystem } from '../../utils/fileSystem';
import {
  PAINT_COLOR_PALETTE,
  PaintHistoryState,
  pushPaintHistory,
  floodFillImageData,
} from '../../utils/win11AppsLogic';
import { PaintIcon } from '../Win11Icons';
import { useWindowChrome } from '../WindowFrame';

interface PaintAppProps {
  fs: VirtualFileSystem;
  initialImageSrc?: string;
  initialFileName?: string;
  onNotify?: (title: string, content: string) => void;
  onSetWallpaper?: (dataUrl: string) => void;
  isDark?: boolean;
}

type PaintTool =
  | 'pencil'
  | 'brush'
  | 'marker'
  | 'eraser'
  | 'fill'
  | 'eyedropper'
  | 'text'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'triangle';

const CANVAS_WIDTH = 920;
const CANVAS_HEIGHT = 540;

export const PaintApp: React.FC<PaintAppProps> = ({
  fs,
  initialImageSrc,
  initialFileName,
  onNotify,
  onSetWallpaper,
  isDark = false,
}) => {
  const windowChrome = useWindowChrome();
  const startWindowDrag = windowChrome?.startWindowDrag;
  const toggleMaximize = windowChrome?.toggleMaximize;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [tool, setTool] = useState<PaintTool>('brush');
  const [primaryColor, setPrimaryColor] = useState<string>('#0078D4');
  const [secondaryColor, setSecondaryColor] = useState<string>('#FFFFFF');
  const [activeColorSlot, setActiveColorSlot] = useState<1 | 2>(1);
  const [brushSize, setBrushSize] = useState<number>(6);
  const [fillShapes, setFillShapes] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(100);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [fileName, setFileName] = useState<string>(initialFileName || 'Untitled.png');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);
  const [openMenu, setOpenMenu] = useState<'file' | 'edit' | 'view' | null>(null);

  const [history, setHistory] = useState<PaintHistoryState<string>>({
    stack: [],
    index: -1,
  });
  const historyRef = useRef(history);
  historyRef.current = history;

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenu]);

  const commitSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const snap = canvas.toDataURL('image/png');
      setHistory((prev) => pushPaintHistory(prev, snap, 25));
    } catch {}
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (initialImageSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const scale = Math.min(CANVAS_WIDTH / img.width, CANVAS_HEIGHT / img.height);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const dx = Math.round((CANVAS_WIDTH - w) / 2);
        const dy = Math.round((CANVAS_HEIGHT - h) / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.drawImage(img, dx, dy, w, h);
        commitSnapshot();
      };
      img.onerror = () => {
        commitSnapshot();
      };
      img.src = initialImageSrc;
    } else {
      commitSnapshot();
    }
  }, [initialImageSrc, commitSnapshot]);

  const restoreSnapshot = useCallback((dataUrl: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.drawImage(img, 0, 0);
    };
    img.src = dataUrl;
  }, []);

  const handleUndo = useCallback(() => {
    const cur = historyRef.current;
    if (cur.index <= 0) return;
    const nextIdx = cur.index - 1;
    setHistory({ ...cur, index: nextIdx });
    restoreSnapshot(cur.stack[nextIdx]);
  }, [restoreSnapshot]);

  const handleRedo = useCallback(() => {
    const cur = historyRef.current;
    if (cur.index >= cur.stack.length - 1) return;
    const nextIdx = cur.index + 1;
    setHistory({ ...cur, index: nextIdx });
    restoreSnapshot(cur.stack[nextIdx]);
  }, [restoreSnapshot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: Math.max(0, Math.min(CANVAS_WIDTH - 1, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(CANVAS_HEIGHT - 1, (e.clientY - rect.top) * scaleY)),
    };
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    shapeTool: PaintTool,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    strokeColor: string,
    fillColor: string
  ) => {
    ctx.save();
    const effectiveFill = fillColor.toLowerCase() === '#ffffff' ? strokeColor : fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = effectiveFill;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();

    if (shapeTool === 'line') {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    } else if (shapeTool === 'rect') {
      const rx = Math.min(x0, x1);
      const ry = Math.min(y0, y1);
      const rw = Math.abs(x1 - x0);
      const rh = Math.abs(y1 - y0);
      if (fillShapes) ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (shapeTool === 'ellipse') {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const rx = Math.abs(x1 - x0) / 2;
      const ry = Math.abs(y1 - y0) / 2;
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      if (fillShapes) ctx.fill();
      ctx.stroke();
    } else if (shapeTool === 'triangle') {
      const midX = (x0 + x1) / 2;
      ctx.moveTo(midX, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x0, y1);
      ctx.closePath();
      if (fillShapes) ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  const commitTextOverlay = () => {
    if (!textDraft) return;
    const val = textDraft.value.trim();
    if (val && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.fillStyle = primaryColor;
        ctx.font = `600 ${Math.max(16, brushSize * 3)}px "Segoe UI Variable", "Segoe UI", sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(val, textDraft.x, textDraft.y);
        ctx.restore();
        commitSnapshot();
      }
    }
    setTextDraft(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPoint(e);

    if (tool === 'text') {
      if (textDraft) commitTextOverlay();
      setTextDraft({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    if (tool === 'eyedropper') {
      const pixel = ctx.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
      const hex = `#${[pixel[0], pixel[1], pixel[2]]
        .map((c) => c.toString(16).padStart(2, '0'))
        .join('')}`.toUpperCase();
      if (activeColorSlot === 1) setPrimaryColor(hex);
      else setSecondaryColor(hex);
      setTool('brush');
      return;
    }

    if (tool === 'fill') {
      const imgData = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      const changed = floodFillImageData(
        imgData.data,
        CANVAS_WIDTH,
        CANVAS_HEIGHT,
        pt.x,
        pt.y,
        primaryColor
      );
      if (changed > 0) {
        ctx.putImageData(imgData, 0, 0);
        commitSnapshot();
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    startPtRef.current = pt;
    lastPtRef.current = pt;

    if (tool === 'pencil' || tool === 'brush' || tool === 'marker' || tool === 'eraser') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tool === 'eraser' ? secondaryColor : primaryColor;
      ctx.globalAlpha = tool === 'marker' ? 0.35 : 1;
      ctx.lineWidth =
        tool === 'pencil'
          ? Math.max(1, Math.round(brushSize * 0.5))
          : tool === 'eraser'
          ? brushSize * 2.2
          : tool === 'marker'
          ? brushSize * 2.6
          : brushSize;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
      ctx.stroke();
      ctx.restore();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    setCursorCoords({ x: Math.round(pt.x), y: Math.round(pt.y) });
    if (!isDrawingRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (tool === 'pencil' || tool === 'brush' || tool === 'marker' || tool === 'eraser') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tool === 'eraser' ? secondaryColor : primaryColor;
      ctx.globalAlpha = tool === 'marker' ? 0.35 : 1;
      ctx.lineWidth =
        tool === 'pencil'
          ? Math.max(1, Math.round(brushSize * 0.5))
          : tool === 'eraser'
          ? brushSize * 2.2
          : tool === 'marker'
          ? brushSize * 2.6
          : brushSize;
      ctx.beginPath();
      ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      lastPtRef.current = pt;
    } else if (tool === 'line' || tool === 'rect' || tool === 'ellipse' || tool === 'triangle') {
      const preview = previewCanvasRef.current;
      if (!preview) return;
      const pctx = preview.getContext('2d');
      if (!pctx) return;
      pctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      drawShape(
        pctx,
        tool,
        startPtRef.current.x,
        startPtRef.current.y,
        pt.x,
        pt.y,
        primaryColor,
        secondaryColor
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pt = getCanvasPoint(e);

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse' || tool === 'triangle') {
      const canvas = canvasRef.current;
      const preview = previewCanvasRef.current;
      if (canvas && preview) {
        const ctx = canvas.getContext('2d');
        const pctx = preview.getContext('2d');
        if (ctx) {
          drawShape(
            ctx,
            tool,
            startPtRef.current.x,
            startPtRef.current.y,
            pt.x,
            pt.y,
            primaryColor,
            secondaryColor
          );
        }
        pctx?.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }
    }

    commitSnapshot();
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    commitSnapshot();
  };

  const handleSaveToPictures = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const cleanName = fileName.trim().endsWith('.png')
      ? fileName.trim()
      : `${fileName.trim() || 'Painting'}.png`;
    const finalName =
      cleanName === 'Untitled.png'
        ? `Painting_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.png`
        : cleanName;
    setFileName(finalName);
    fs.createFile('pictures', finalName, dataUrl);
    setSavedFeedback(`Saved to Pictures\\${finalName}`);
    onNotify?.('Saved in Paint', `${finalName} was saved to C:\\Users\\User\\Pictures.`);
    window.setTimeout(() => setSavedFeedback(null), 2600);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleApplyWallpaper = () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSetWallpaper) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSetWallpaper(dataUrl);
    onNotify?.('Desktop background updated', 'Your Paint artwork is now set as the Windows 11 wallpaper.');
  };

  const gridTools: Array<{ id: PaintTool; label: string; icon: React.ReactNode }> = [
    { id: 'pencil', label: 'Pencil', icon: <Pencil size={14} /> },
    { id: 'fill', label: 'Fill with color', icon: <PaintBucket size={14} /> },
    { id: 'text', label: 'Text', icon: <Type size={14} /> },
    { id: 'eraser', label: 'Eraser', icon: <Eraser size={14} /> },
    { id: 'eyedropper', label: 'Color picker', icon: <Pipette size={14} /> },
    { id: 'marker', label: 'Highlighter', icon: <Highlighter size={14} /> },
  ];

  const shapeButtons: Array<{ id: PaintTool; label: string; icon: React.ReactNode }> = [
    { id: 'line', label: 'Line', icon: <Minus size={14} /> },
    { id: 'rect', label: 'Rectangle', icon: <Square size={14} /> },
    { id: 'ellipse', label: 'Ellipse', icon: <Circle size={14} /> },
    { id: 'triangle', label: 'Triangle', icon: <Triangle size={14} /> },
  ];

  const menuDropdownBg = isDark
    ? 'bg-[#2c2c2c] border-white/[0.1] text-neutral-100'
    : 'bg-white border-black/[0.1] text-neutral-900';

  return (
    <div
      data-testid="win11-paint-app"
      className={`w-full h-full flex flex-col select-none font-sans overflow-hidden ${
        isDark ? 'bg-[#202020] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900'
      }`}
    >
      {/* 1. Authentic Windows 11 Paint Seamless Mica Titlebar + Quick Access Bar */}
      <div
        onPointerDown={startWindowDrag}
        onDoubleClick={toggleMaximize}
        className="h-[36px] pl-3 pr-[140px] flex items-center gap-2 shrink-0 cursor-default"
      >
        <PaintIcon size={16} className="shrink-0" />
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="flex items-center gap-0.5 ml-1"
        >
          <button
            type="button"
            onClick={handleSaveToPictures}
            data-testid="paint-save-btn"
            className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
            title="Save to Pictures"
            aria-label="Save"
          >
            <Save size={14} />
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.index <= 0}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer disabled:cursor-default"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.index >= history.stack.length - 1}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer disabled:cursor-default"
          >
            <Redo2 size={14} />
          </button>
        </div>
        <div className="w-px h-3.5 bg-black/10 dark:bg-white/15 mx-0.5" />
        <span className="text-[12px] text-neutral-700 dark:text-neutral-200 truncate">
          {fileName.replace(/\.png$/i, '')} - Paint
        </span>
      </div>

      {/* 2. Authentic Windows 11 Paint Menu Bar (File | Edit | View) */}
      <div
        className={`relative h-[28px] px-2 flex items-center gap-1 text-[12px] border-b shrink-0 ${
          isDark ? 'bg-[#202020] border-white/[0.06]' : 'bg-[#f3f3f3] border-black/[0.06]'
        }`}
      >
        {(['file', 'edit', 'view'] as const).map((m) => (
          <div key={m} className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenMenu((prev) => (prev === m ? null : m));
              }}
              className={`px-2.5 py-0.5 rounded-[4px] capitalize cursor-pointer transition-colors ${
                openMenu === m
                  ? 'bg-black/[0.07] dark:bg-white/[0.1]'
                  : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
              }`}
            >
              {m}
            </button>

            {openMenu === m && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-0 top-7 w-52 p-1 rounded-[7px] border shadow-xl z-40 win11-menu-pop ${menuDropdownBg}`}
              >
                {m === 'file' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleClearCanvas();
                        setFileName('Untitled.png');
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <FilePlus2 size={13} />
                      <span>New</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveToPictures();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Save size={13} />
                      <span>Save to Pictures</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleDownloadPng();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Export PNG</span>
                    </button>
                    {onSetWallpaper && (
                      <button
                        type="button"
                        onClick={() => {
                          handleApplyWallpaper();
                          setOpenMenu(null);
                        }}
                        className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ImageIcon size={13} />
                        <span>Set as desktop background</span>
                      </button>
                    )}
                  </>
                )}
                {m === 'edit' && (
                  <>
                    <button
                      type="button"
                      disabled={history.index <= 0}
                      onClick={() => {
                        handleUndo();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                    >
                      <span>Undo</span>
                      <span className="text-[11px] text-neutral-400">Ctrl+Z</span>
                    </button>
                    <button
                      type="button"
                      disabled={history.index >= history.stack.length - 1}
                      onClick={() => {
                        handleRedo();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center justify-between hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer"
                    >
                      <span>Redo</span>
                      <span className="text-[11px] text-neutral-400">Ctrl+Y</span>
                    </button>
                    <div className="my-1 border-t border-black/[0.07] dark:border-white/[0.08]" />
                    <button
                      type="button"
                      onClick={() => {
                        handleClearCanvas();
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Clear canvas</span>
                    </button>
                  </>
                )}
                {m === 'view' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setZoom((z) => Math.min(200, z + 25));
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      Zoom in
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoom((z) => Math.max(50, z - 25));
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      Zoom out
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(100);
                        setOpenMenu(null);
                      }}
                      className="w-full px-3 py-1.5 rounded-[4px] text-left text-[12px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      100%
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 3. Authentic Windows 11 24H2 Grouped Fluent Ribbon */}
      <div
        className={`flex items-stretch gap-2.5 px-3 py-2 border-b overflow-x-auto no-scrollbar shrink-0 ${
          isDark ? 'bg-[#272727] border-white/[0.07]' : 'bg-[#f9f9fb] border-black/[0.08]'
        }`}
      >
        {/* Tools Group (2x3 Compact WinUI 3 Grid) */}
        <div className="flex flex-col items-center justify-between pr-2.5 border-r border-black/[0.08] dark:border-white/[0.09] shrink-0">
          <div className="grid grid-cols-3 gap-0.5">
            {gridTools.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                aria-label={item.label}
                title={item.label}
                aria-pressed={tool === item.id}
                className={`w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  tool === item.id
                    ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)] ring-1 ring-[var(--win-accent)]/40'
                    : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                }`}
              >
                {item.icon}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Tools</span>
        </div>

        {/* Brushes Group */}
        <div className="flex flex-col items-center justify-between pr-2.5 border-r border-black/[0.08] dark:border-white/[0.09] shrink-0">
          <button
            type="button"
            onClick={() => setTool('brush')}
            aria-label="Brush"
            title="Brushes"
            aria-pressed={tool === 'brush'}
            className={`h-[58px] px-3 rounded-[5px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              tool === 'brush'
                ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)] ring-1 ring-[var(--win-accent)]/40'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
            }`}
          >
            <Paintbrush size={20} strokeWidth={1.65} />
            <span className="text-[10px]">Brushes</span>
          </button>
        </div>

        {/* Shapes Group (Recessed Gallery Box + Fill Toggle) */}
        <div className="flex flex-col items-center justify-between pr-2.5 border-r border-black/[0.08] dark:border-white/[0.09] shrink-0">
          <div className="flex items-center gap-2">
            <div
              className={`grid grid-cols-2 gap-0.5 p-1 rounded-[5px] border ${
                isDark ? 'bg-[#1e1e1e] border-white/[0.08]' : 'bg-white border-black/[0.08]'
              }`}
            >
              {shapeButtons.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  aria-pressed={tool === item.id}
                  className={`w-6 h-6 rounded-[3px] flex items-center justify-center transition-colors cursor-pointer ${
                    tool === item.id
                      ? 'bg-[var(--win-accent)]/15 text-[var(--win-accent)]'
                      : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {item.icon}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setFillShapes((v) => !v)}
                aria-pressed={fillShapes}
                title="Fill shapes with Color 2"
                className={`px-2 py-1 rounded-[4px] text-[11px] cursor-pointer border transition-colors ${
                  fillShapes
                    ? 'border-[var(--win-accent)] bg-[var(--win-accent)]/12 text-[var(--win-accent)] font-medium'
                    : 'border-black/[0.08] dark:border-white/[0.1] hover:bg-black/[0.04] dark:hover:bg-white/[0.07]'
                }`}
              >
                Fill: {fillShapes ? 'Solid' : 'None'}
              </button>
              <button
                type="button"
                onClick={handleClearCanvas}
                aria-label="Clear canvas"
                className="px-2 py-0.5 rounded-[4px] text-[11px] text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer text-left"
              >
                Clear
              </button>
            </div>
          </div>
          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Shapes</span>
        </div>

        {/* Size Group */}
        <div className="flex flex-col items-center justify-between pr-2.5 border-r border-black/[0.08] dark:border-white/[0.09] shrink-0">
          <div className="flex flex-col items-center justify-center gap-1.5 h-[54px] px-1">
            <div className="flex items-center gap-2">
              <span
                className="rounded-full shrink-0 border border-black/15 dark:border-white/25"
                style={{
                  width: `${Math.max(4, Math.min(18, brushSize))}px`,
                  height: `${Math.max(4, Math.min(18, brushSize))}px`,
                  backgroundColor: primaryColor,
                }}
              />
              <span className="text-[11px] tabular-nums w-8 text-right text-neutral-600 dark:text-neutral-300">
                {brushSize}px
              </span>
            </div>
            <input
              id="paint-brush-size"
              aria-label="Brush size"
              type="range"
              min={1}
              max={40}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-[var(--win-accent)] cursor-pointer"
            />
          </div>
          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Size</span>
        </div>

        {/* Colors Group (Iconic Windows 11 Color 1 / Color 2 Tiles + Circular Swatches) */}
        <div className="flex flex-col items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            {/* Color 1 & Color 2 Selector Tiles */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveColorSlot(1)}
                className={`px-1.5 py-1 rounded-[5px] flex flex-col items-center gap-0.5 cursor-pointer border transition-colors ${
                  activeColorSlot === 1
                    ? 'border-[var(--win-accent)] bg-[var(--win-accent)]/10'
                    : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.07]'
                }`}
                title="Color 1 (Foreground)"
              >
                <span
                  className="w-6 h-6 rounded-[4px] border border-black/25 dark:border-white/30 shadow-xs"
                  style={{ backgroundColor: primaryColor }}
                />
                <span className="text-[9px] text-neutral-500 dark:text-neutral-400 leading-none">Color 1</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveColorSlot(2)}
                className={`px-1.5 py-1 rounded-[5px] flex flex-col items-center gap-0.5 cursor-pointer border transition-colors ${
                  activeColorSlot === 2
                    ? 'border-[var(--win-accent)] bg-[var(--win-accent)]/10'
                    : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.07]'
                }`}
                title="Color 2 (Background / Eraser)"
              >
                <span
                  className="w-6 h-6 rounded-[4px] border border-black/25 dark:border-white/30"
                  style={{ backgroundColor: secondaryColor }}
                />
                <span className="text-[9px] text-neutral-500 dark:text-neutral-400 leading-none">Color 2</span>
              </button>
            </div>

            {/* Iconic 2x10 Circular Windows 11 Paint Color Dots */}
            <div className="grid grid-cols-10 gap-1.5">
              {PAINT_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => {
                    if (activeColorSlot === 1) setPrimaryColor(swatch);
                    else setSecondaryColor(swatch);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setSecondaryColor(swatch);
                  }}
                  style={{ backgroundColor: swatch }}
                  className={`w-[18px] h-[18px] rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                    (activeColorSlot === 1 ? primaryColor : secondaryColor).toLowerCase() ===
                    swatch.toLowerCase()
                      ? 'ring-2 ring-[var(--win-accent)] ring-offset-1 ring-offset-white dark:ring-offset-[#272727] border-white'
                      : 'border-black/20 dark:border-white/25'
                  }`}
                />
              ))}
            </div>

            {/* Edit Colors Custom Picker */}
            <label
              className="flex flex-col items-center justify-center px-1.5 py-1 rounded-[5px] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              title="Edit colors"
            >
              <span className="w-6 h-6 rounded-full bg-[conic-gradient(from_0deg,#ef4444,#eab308,#22c55e,#06b6d4,#3b82f6,#a855f7,#ef4444)] border border-black/20 shadow-xs" />
              <span className="text-[9px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-none">Edit</span>
              <input
                type="color"
                aria-label="Primary color"
                value={activeColorSlot === 1 ? primaryColor : secondaryColor}
                onChange={(e) => {
                  if (activeColorSlot === 1) setPrimaryColor(e.target.value);
                  else setSecondaryColor(e.target.value);
                }}
                className="sr-only"
              />
            </label>
          </div>
          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-1">Colors</span>
        </div>
      </div>

      {/* 4. Main Canvas Workspace */}
      <div
        className={`flex-1 overflow-auto flex items-center justify-center p-7 ${
          isDark ? 'bg-[#171719]' : 'bg-[#e8ecf0]'
        }`}
      >
        <div
          className="relative bg-white shadow-[0_8px_28px_rgba(0,0,0,0.16)] border border-black/10"
          style={{
            width: `${Math.round((CANVAS_WIDTH * zoom) / 100)}px`,
            height: `${Math.round((CANVAS_HEIGHT * zoom) / 100)}px`,
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            data-testid="paint-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => setCursorCoords(null)}
            className="w-full h-full block touch-none cursor-crosshair"
          />
          <canvas
            ref={previewCanvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />
          {textDraft && (
            <input
              type="text"
              autoFocus
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              onBlur={commitTextOverlay}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTextOverlay();
                if (e.key === 'Escape') setTextDraft(null);
              }}
              placeholder="Type text..."
              style={{
                left: `${(textDraft.x / CANVAS_WIDTH) * 100}%`,
                top: `${(textDraft.y / CANVAS_HEIGHT) * 100}%`,
                color: primaryColor,
                fontSize: `${Math.max(14, Math.round((brushSize * 3 * zoom) / 100))}px`,
              }}
              className="absolute min-w-[120px] px-1.5 py-0.5 bg-white/90 border border-dashed border-[var(--win-accent)] outline-none font-semibold shadow-sm"
            />
          )}
        </div>
      </div>

      {/* 5. Authentic Windows 11 Paint Status Bar */}
      <div
        className={`h-7 px-3.5 flex items-center justify-between text-[11px] border-t shrink-0 ${
          isDark
            ? 'bg-[#202020] border-white/[0.07] text-neutral-300'
            : 'bg-[#f3f3f3] border-black/[0.08] text-neutral-600'
        }`}
      >
        <div className="flex items-center gap-4 tabular-nums">
          <span className="min-w-[82px]">
            {cursorCoords ? `${cursorCoords.x}, ${cursorCoords.y}px` : ''}
          </span>
          <span className="text-neutral-500 dark:text-neutral-400">
            {CANVAS_WIDTH} × {CANVAS_HEIGHT}px
          </span>
          {savedFeedback && (
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
              <Check size={12} />
              {savedFeedback}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 tabular-nums">
          <span className="w-9 text-right mr-1">{zoom}%</span>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            className="p-0.5 rounded hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <ZoomOut size={13} />
          </button>
          <input
            type="range"
            aria-label="Canvas zoom"
            min={50}
            max={200}
            step={25}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20 accent-[var(--win-accent)] cursor-pointer"
          />
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(200, z + 25))}
            className="p-0.5 rounded hover:bg-black/[0.07] dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
