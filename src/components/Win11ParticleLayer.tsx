/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  WIN11_EFFECT_EVENT,
  Win11EffectEventDetail,
  Win11Particle,
  Win11SnapRipple,
  createSnapRipple,
  createWin11ParticleBurst,
  stepWin11Particle,
} from '../utils/win11Effects';

interface Win11ParticleLayerProps {
  enabled?: boolean;
  accentColor?: string;
}

/**
 * Lightweight, zero-idle-CPU Windows 11 Fluent 2 particle & Aero Snap ripple overlay.
 * Only schedules requestAnimationFrame while particles are actively animating.
 */
export const Win11ParticleLayer: React.FC<Win11ParticleLayerProps> = ({
  enabled = true,
  accentColor = '#0067c0',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Win11Particle[]>([]);
  const rafRef = useRef<number>(0);
  const enabledRef = useRef<boolean>(enabled);
  const accentRef = useRef<string>(accentColor);
  const rippleIdRef = useRef<number>(1);
  const [snapRipples, setSnapRipples] = useState<Win11SnapRipple[]>([]);

  enabledRef.current = enabled;
  accentRef.current = accentColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawSparkle = (ctx: CanvasRenderingContext2D, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const nextAngle = angle + Math.PI / 4;
        const ox = Math.cos(angle) * r * 1.45;
        const oy = Math.sin(angle) * r * 1.45;
        const ix = Math.cos(nextAngle) * r * 0.36;
        const iy = Math.sin(nextAngle) * r * 0.36;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.fill();
    };

    const renderLoop = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = 0;
        return;
      }

      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      if (particlesRef.current.length === 0) {
        rafRef.current = 0;
        return;
      }

      const nextList: Win11Particle[] = [];
      for (const p of particlesRef.current) {
        const updated = stepWin11Particle(p);
        if (!updated) continue;
        nextList.push(updated);

        ctx.save();
        ctx.globalAlpha = updated.alpha;
        ctx.translate(updated.x, updated.y);
        ctx.rotate(updated.rotation);

        if (updated.shape === 'ring') {
          ctx.strokeStyle = updated.color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, updated.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (updated.shape === 'sparkle') {
          ctx.fillStyle = updated.color;
          drawSparkle(ctx, updated.size);
        } else if (updated.shape === 'shard') {
          ctx.fillStyle = updated.color;
          ctx.beginPath();
          ctx.roundRect(-updated.size * 0.7, -updated.size * 0.45, updated.size * 1.4, updated.size * 0.9, 1);
          ctx.fill();
        } else {
          ctx.fillStyle = updated.color;
          ctx.beginPath();
          ctx.arc(0, 0, updated.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      particlesRef.current = nextList;
      if (nextList.length > 0) {
        rafRef.current = window.requestAnimationFrame(renderLoop);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        rafRef.current = 0;
      }
    };

    const startLoop = () => {
      if (!rafRef.current) {
        rafRef.current = window.requestAnimationFrame(renderLoop);
      }
    };

    const onEffectEvent = (ev: Event) => {
      if (!enabledRef.current) return;
      const detail = (ev as CustomEvent<Win11EffectEventDetail>).detail;
      if (!detail) return;

      if (detail.type === 'snap-ripple') {
        const id = rippleIdRef.current++;
        const ripple = createSnapRipple(
          detail.zone,
          detail.x,
          detail.y,
          window.innerWidth,
          window.innerHeight,
          detail.accentColor || accentRef.current,
          id
        );
        setSnapRipples((prev) => [...prev.slice(-3), ripple]);
        window.setTimeout(() => {
          setSnapRipples((prev) => prev.filter((item) => item.id !== id));
        }, ripple.durationMs + 40);
        return;
      }

      if (detail.type === 'particles') {
        const burst = createWin11ParticleBurst(
          detail.kind,
          detail.x,
          detail.y,
          detail.accentColor || accentRef.current,
          { count: detail.count, bounds: detail.bounds }
        );
        // Cap simultaneous particles for rock-solid 60fps
        particlesRef.current = [...particlesRef.current.slice(-110), ...burst];
        startLoop();
      }
    };

    window.addEventListener(WIN11_EFFECT_EVENT, onEffectEvent as EventListener);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener(WIN11_EFFECT_EVENT, onEffectEvent as EventListener);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  if (!enabled) return null;

  return (
    <div
      data-testid="win11-particle-layer"
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[90] overflow-hidden"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      {snapRipples.map((ripple) => (
        <span
          key={ripple.id}
          data-snap-ripple-zone={ripple.zone}
          style={{
            left: `${ripple.x}px`,
            top: `${ripple.y}px`,
            ['--ripple-accent' as string]: ripple.accentColor,
          }}
          className="win11-snap-ripple"
        />
      ))}
    </div>
  );
};
