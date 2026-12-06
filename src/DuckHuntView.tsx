import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';

// ── Types ──────────────────────────────────────────────────────────────────

interface Duck {
  id: number;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  dir: 1 | -1;
  sinOffset: number;
  sinSpeed: number;
  sinAmp: number;
  size: number;
  hit: boolean;
  hitTimer: number;
  fallVY: number;
  gone: boolean;
}

interface Ripple {
  x: number;
  y: number;
  timer: number;
  hit: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const CANVAS_H = 272;
const LIVES_MAX = 3;
const WAVES = [
  { count: 3, speed: 1.8, spawnEvery: 90 },
  { count: 5, speed: 2.4, spawnEvery: 70 },
  { count: 7, speed: 3.1, spawnEvery: 55 },
  { count: 9, speed: 3.9, spawnEvery: 42 },
];

// ── Duck factory ───────────────────────────────────────────────────────────

let _uid = 0;
function makeDuck(wave: number, W: number, H: number): Duck {
  const dir = (Math.random() > 0.5 ? 1 : -1) as 1 | -1;
  const speed = WAVES[Math.min(wave, WAVES.length - 1)].speed + Math.random() * 0.5;
  const baseY = 48 + Math.random() * (H - 110);
  return {
    id: _uid++,
    x: dir === 1 ? -38 : W + 38,
    y: baseY,
    baseY,
    vx: speed * dir,
    dir,
    sinOffset: Math.random() * Math.PI * 2,
    sinSpeed: 0.022 + Math.random() * 0.014,
    sinAmp: 16 + Math.random() * 22,
    size: 20,
    hit: false,
    hitTimer: 0,
    fallVY: 0,
    gone: false,
  };
}

// ── Drawing ────────────────────────────────────────────────────────────────

function drawDuck(ctx: CanvasRenderingContext2D, duck: Duck, accent: string, frame: number) {
  const { x, y, size, dir, hit, hitTimer } = duck;
  ctx.save();
  ctx.translate(x, y);
  if (dir === -1) ctx.scale(-1, 1);

  const alpha = hit ? Math.max(0, 1 - hitTimer / 32) : 1;
  ctx.globalAlpha = alpha;

  const body = hit ? accent : 'rgba(210,210,210,0.78)';
  const dim = hit ? accent + '99' : 'rgba(170,170,170,0.48)';

  // Wing flap
  const flap = hit ? 0 : Math.sin(frame * 0.18 + duck.sinOffset) * 0.38;
  ctx.save();
  ctx.rotate(flap - 0.15);
  ctx.fillStyle = dim;
  ctx.beginPath();
  ctx.ellipse(-size * 0.08, -size * 0.1, size * 0.52, size * 0.2, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.92, size * 0.56, 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Neck + head as one rounded pill
  ctx.beginPath();
  ctx.ellipse(size * 0.54, -size * 0.38, size * 0.22, size * 0.36, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.68, -size * 0.62, size * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Eye
  ctx.fillStyle = 'rgba(15,15,15,0.85)';
  ctx.beginPath();
  ctx.arc(size * 0.78, -size * 0.66, size * 0.07, 0, Math.PI * 2);
  ctx.fill();

  // Beak
  ctx.fillStyle = hit ? '#FFD966' : 'rgba(255,205,60,0.88)';
  ctx.beginPath();
  ctx.moveTo(size * 0.94, -size * 0.57);
  ctx.lineTo(size * 1.3, -size * 0.5);
  ctx.lineTo(size * 0.94, -size * 0.43);
  ctx.closePath();
  ctx.fill();

  // Tail feathers
  ctx.fillStyle = dim;
  ctx.beginPath();
  ctx.ellipse(-size * 0.84, -size * 0.22, size * 0.2, size * 0.13, -0.75, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGround(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const gy = H - 30;
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, gy);
  ctx.lineTo(W, gy);
  ctx.stroke();
  for (let gx = 4; gx < W; gx += 14) {
    const h = 2 + Math.abs(Math.sin(gx * 0.37)) * 5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - h);
    ctx.stroke();
  }
}

// ── Component ──────────────────────────────────────────────────────────────

type Phase = 'intro' | 'playing' | 'wave-clear' | 'game-over' | 'victory';

interface Props {
  onClose: () => void;
}

export function DuckHuntView({ onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accentRef = useRef('#617253');
  const restartKey = useRef(0);

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES_MAX);
  const [wave, setWave] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');

  // Grab accent color from CSS custom property
  useEffect(() => {
    accentRef.current =
      getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#617253';
  }, []);

  // ESC to close
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  // ── Game loop ──────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gameCanvas = canvas;

    let raf = 0;
    let frame = 0;
    let currentWave = 0;
    let currentLives = LIVES_MAX;
    let currentScore = 0;
    let currentPhase: Phase = 'intro';
    let phaseFrame = 0;
    let ducks: Duck[] = [];
    let ripples: Ripple[] = [];
    let spawned = 0;
    let lastSpawn = -999;

    const W = gameCanvas.width;
    const H = gameCanvas.height;

    function beginWave(w: number) {
      currentWave = w;
      spawned = 0;
      lastSpawn = frame;
      ducks = [];
      currentPhase = 'playing';
      phaseFrame = frame;
      setWave(w);
      setPhase('playing');
    }

    function tick() {
      const ctx = gameCanvas.getContext('2d');
      if (!ctx) {
        raf = requestAnimationFrame(tick);
        return;
      }
      ctx.clearRect(0, 0, W, H);
      frame++;

      drawGround(ctx, W, H);

      // ── Phase logic ────────────────────────────────────────────────
      if (currentPhase === 'intro') {
        if (frame - phaseFrame > 72) beginWave(0);
      } else if (currentPhase === 'playing') {
        const wconf = WAVES[Math.min(currentWave, WAVES.length - 1)];

        // Spawn
        if (spawned < wconf.count && frame - lastSpawn >= wconf.spawnEvery) {
          ducks.push(makeDuck(currentWave, W, H));
          spawned++;
          lastSpawn = frame;
        }

        // Update ducks
        for (const d of ducks) {
          if (d.gone) continue;
          if (d.hit) {
            d.hitTimer++;
            d.fallVY += 0.55;
            d.y += d.fallVY;
            if (d.y > H + 24) d.gone = true;
          } else {
            d.x += d.vx;
            d.y = d.baseY + Math.sin(frame * d.sinSpeed + d.sinOffset) * d.sinAmp;
            const offScreen = (d.dir === 1 && d.x > W + 42) || (d.dir === -1 && d.x < -42);
            if (offScreen) {
              d.gone = true;
              currentLives = Math.max(0, currentLives - 1);
              setLives(currentLives);
              if (currentLives <= 0) {
                currentPhase = 'game-over';
                phaseFrame = frame;
                setPhase('game-over');
              }
            }
          }
        }

        // Wave done?
        if (currentPhase === 'playing' && spawned >= wconf.count && ducks.every((d) => d.gone)) {
          if (currentWave >= WAVES.length - 1) {
            currentPhase = 'victory';
            phaseFrame = frame;
            setPhase('victory');
            setScore(currentScore);
          } else {
            currentPhase = 'wave-clear';
            phaseFrame = frame;
            setPhase('wave-clear');
          }
        }
      } else if (currentPhase === 'wave-clear') {
        if (frame - phaseFrame > 100) beginWave(currentWave + 1);
      }

      // ── Draw ducks ────────────────────────────────────────────────
      for (const d of ducks) {
        if (d.gone && (!d.hit || d.hitTimer > 32)) continue;
        drawDuck(ctx, d, accentRef.current, frame);
      }

      // ── Draw ripples ──────────────────────────────────────────────
      ripples = ripples.filter((r) => r.timer > 0);
      for (const r of ripples) {
        const progress = 1 - r.timer / 22;
        ctx.save();
        ctx.globalAlpha = (r.timer / 22) * 0.75;
        ctx.strokeStyle = r.hit ? accentRef.current : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, progress * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        r.timer--;
      }

      raf = requestAnimationFrame(tick);
    }

    // Click handler
    function handleClick(e: MouseEvent) {
      const rect = gameCanvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (W / rect.width);
      const cy = (e.clientY - rect.top) * (H / rect.height);
      if (currentPhase !== 'playing') return;

      let hit = false;
      for (const d of ducks) {
        if (d.hit || d.gone) continue;
        if (Math.hypot(cx - d.x, cy - d.y) < d.size * 1.85) {
          d.hit = true;
          d.hitTimer = 0;
          d.fallVY = 0;
          currentScore += (currentWave + 1) * 100;
          setScore(currentScore);
          hit = true;
          break;
        }
      }
      ripples.push({ x: cx, y: cy, timer: 22, hit });
    }

    // Init
    currentPhase = 'intro';
    phaseFrame = 0;
    setPhase('intro');
    setScore(0);
    setLives(LIVES_MAX);
    setWave(0);

    canvas.addEventListener('click', handleClick);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('click', handleClick);
    };
  }, []);

  // Mount + restart
  useEffect(() => {
    const cleanup = startGame();
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartKey.current]);

  // ⌘R restart
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === 'r') {
        e.preventDefault();
        restartKey.current++;
        startGame();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [startGame]);

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <motion.div
      key="duck-hunt"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
      style={{ overflow: 'hidden', borderTop: '1px solid var(--c-b1)' }}
    >
      {/* HUD */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 var(--sp-4)',
          height: 32,
          borderBottom: '1px solid var(--c-b1)',
          fontSize: 11,
          fontFamily: 'var(--font-mono)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ color: 'var(--c-t5)' }}>SCORE</span>
          <span style={{ color: 'var(--accent)', fontWeight: 700, minWidth: 38 }}>
            {String(score).padStart(5, '0')}
          </span>
          <span style={{ color: 'var(--c-t5)' }}>WAVE</span>
          <span style={{ color: 'var(--c-t2)' }}>
            {wave + 1}/{WAVES.length}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', gap: 5 }}>
            {Array.from({ length: LIVES_MAX }).map((_, i) => (
              <span
                key={i}
                style={{
                  color: i < lives ? 'var(--accent)' : 'var(--c-b3)',
                  fontSize: 13,
                  lineHeight: 1,
                }}
              >
                ♥
              </span>
            ))}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--c-t5)',
              fontSize: 16,
              lineHeight: 1,
              padding: '0 2px',
              fontFamily: 'var(--font-mono)',
            }}
          >
            ×
          </button>
        </div>
      </div>

      {/* Canvas area */}
      <div style={{ position: 'relative', cursor: 'crosshair', background: 'var(--background)' }}>
        <canvas
          ref={canvasRef}
          width={600}
          height={CANVAS_H}
          style={{ display: 'block', width: '100%', height: `${CANVAS_H}px` }}
        />

        {/* Overlay: intro */}
        {phase === 'intro' && (
          <Overlay>
            <div style={{ fontSize: 13, color: 'var(--c-t2)', letterSpacing: 2 }}>DUCK HUNT</div>
            <div style={{ fontSize: 10, color: 'var(--c-t5)', marginTop: 5 }}>
              click to shoot · esc to close · ⌘R restart
            </div>
          </Overlay>
        )}

        {/* Overlay: wave clear */}
        {phase === 'wave-clear' && (
          <Overlay>
            <div style={{ fontSize: 11, color: 'var(--accent)', letterSpacing: 1 }}>
              WAVE {wave + 1} CLEARED
            </div>
            <div style={{ fontSize: 10, color: 'var(--c-t5)', marginTop: 4 }}>next wave…</div>
          </Overlay>
        )}

        {/* Overlay: game over */}
        {phase === 'game-over' && (
          <Overlay>
            <div style={{ fontSize: 13, color: 'var(--c-t3)', letterSpacing: 1 }}>GAME OVER</div>
            <div
              style={{
                fontSize: 22,
                color: 'var(--accent)',
                fontWeight: 700,
                margin: '8px 0 10px',
              }}
            >
              {String(score).padStart(5, '0')}
            </div>
            <EndButtons
              onRestart={() => {
                restartKey.current++;
                startGame();
              }}
              onClose={onClose}
            />
          </Overlay>
        )}

        {/* Overlay: victory */}
        {phase === 'victory' && (
          <Overlay>
            <div style={{ fontSize: 13, color: 'var(--accent)', letterSpacing: 1 }}>
              ALL WAVES CLEARED
            </div>
            <div
              style={{
                fontSize: 22,
                color: 'var(--foreground)',
                fontWeight: 700,
                margin: '8px 0 10px',
              }}
            >
              {String(score).padStart(5, '0')}
            </div>
            <EndButtons
              onRestart={() => {
                restartKey.current++;
                startGame();
              }}
              onClose={onClose}
            />
          </Overlay>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          padding: '5px var(--sp-4)',
          borderTop: '1px solid var(--c-b1)',
          fontSize: 10,
          fontFamily: 'var(--font-mono)',
          color: 'var(--c-t6)',
        }}
      >
        <span>click · shoot</span>
        <span>esc · close</span>
        <span>⌘R · restart</span>
      </div>
    </motion.div>
  );
}

// ── Small sub-components ───────────────────────────────────────────────────

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.52)',
        fontFamily: 'var(--font-mono)',
      }}
    >
      {children}
    </div>
  );
}

function EndButtons({ onRestart, onClose }: { onRestart: () => void; onClose: () => void }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <button onClick={onRestart} style={btnStyle}>
        restart
      </button>
      <button onClick={onClose} style={{ ...btnStyle, color: 'var(--muted-foreground)' }}>
        close
      </button>
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  background: 'var(--accent)',
  border: '1px solid var(--border)',
  color: 'var(--c-t2)',
  cursor: 'pointer',
  fontFamily: 'var(--font-mono)',
  fontSize: 11,
  padding: '4px 14px',
  borderRadius: 'var(--r-sm)',
};
