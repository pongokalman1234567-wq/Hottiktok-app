import { useEffect, useRef } from 'react';

interface SnowfallCanvasProps {
  blizzard?: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  speedX: number;
  alpha: number;
  wobble: number;
}

export function SnowfallCanvas({ blizzard = false }: SnowfallCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const flakeCount = blizzard ? 140 : 68;
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: (blizzard ? 1.4 : 1.1) + Math.random() * (blizzard ? 3.2 : 2.4),
      speedY: (blizzard ? 1.7 : 0.65) + Math.random() * (blizzard ? 2.4 : 1.15),
      speedX: (Math.random() - 0.5) * (blizzard ? 1.4 : 0.45),
      alpha: 0.35 + Math.random() * 0.55,
      wobble: Math.random() * Math.PI * 2,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.wobble += 0.015;
        f.y += f.speedY;
        f.x += f.speedX + Math.sin(f.wobble) * (blizzard ? 0.65 : 0.3);

        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        if (f.x > width + 8) f.x = -8;
        if (f.x < -8) f.x = width + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(226, 241, 255, ${f.alpha})`;
        ctx.fill();
      }
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [blizzard]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 ${blizzard ? 'z-[75]' : 'z-[5]'}`}
    />
  );
}

export function ChristmasLights() {
  const bulbs = Array.from({ length: 24 }, (_, idx) => {
    const colors = [
      'bg-sky-300 shadow-[0_0_10px_#7dd3fc]',
      'bg-slate-100 shadow-[0_0_10px_#f8fafc]',
      'bg-blue-400 shadow-[0_0_10px_#60a5fa]',
      'bg-cyan-200 shadow-[0_0_10px_#a5f3fc]',
    ];
    return {
      id: idx,
      color: colors[idx % colors.length],
      delay: `${(idx % 5) * 0.4}s`,
    };
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex justify-between px-2 overflow-hidden h-4"
    >
      {bulbs.map((bulb) => (
        <span
          key={bulb.id}
          style={{ animationDelay: bulb.delay }}
          className={`w-2 h-2.5 rounded-b-full ${bulb.color} animate-twinkle opacity-80`}
        />
      ))}
    </div>
  );
}
