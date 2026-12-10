"use client";

import { useEffect, useRef } from "react";
import createGlobe, { type Arc, type Globe } from "cobe";

export type PulseKind = "attack" | "patch";
export interface GlobePulse {
  kind: PulseKind;
  /** 増えるたびに 1 本のアークを発射する */
  n: number;
}

/** 守る側の拠点（東京）と、攻撃元に見立てた世界の主要都市（座標のみ。実在の攻撃データではない） */
const HQ: [number, number] = [35.68, 139.65];
const SITES: [number, number][] = [
  [37.77, -122.42],
  [40.71, -74.0],
  [51.5, -0.12],
  [52.52, 13.4],
  [55.75, 37.62],
  [1.35, 103.82],
  [-23.55, -46.63],
  [28.61, 77.21],
  [-33.87, 151.2],
  [30.04, 31.24],
];

const RED: [number, number, number] = [0.97, 0.44, 0.44];
const AMBER: [number, number, number] = [0.98, 0.75, 0.14];
const EMERALD: [number, number, number] = [0.2, 0.83, 0.6];

interface Live {
  arc: Arc;
  t0: number;
  ms: number;
}

/** cobe の WebGL グローブ。アンマウント時に必ず destroy し、タブ非表示中は描画を止める。 */
export default function GlobeCanvas({ pulse, reducedMotion }: { pulse: GlobePulse; reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<Live[]>([]);
  const lastN = useRef(0);
  const seq = useRef(0);

  useEffect(() => {
    // 発射は ref 経由で受け取る（描画ループとは分離）
    if (pulse.n === lastN.current) return;
    lastN.current = pulse.n;
    if (reducedMotion) return;
    const site = SITES[(seq.current++ * 3 + pulse.n) % SITES.length];
    const attack = pulse.kind === "attack";
    liveRef.current.push({
      arc: {
        from: attack ? site : HQ,
        to: attack ? HQ : site,
        color: attack ? (pulse.n % 3 === 0 ? AMBER : RED) : EMERALD,
        progress: [0, 0],
      },
      t0: performance.now(),
      ms: attack ? 1700 : 1400,
    });
    if (liveRef.current.length > 8) liveRef.current.shift();
  }, [pulse, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let phi = 4.3;
    let raf = 0;
    let globe: Globe | null = null;
    let lastSize = 0;
    let timer = 0;

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      globe?.destroy();
      globe = null;
    };

    const build = () => {
      stop();
      const size = Math.max(280, Math.min(canvas.clientWidth || 560, 720));
      lastSize = size;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      try {
        globe = createGlobe(canvas, {
          devicePixelRatio: dpr,
          width: size * dpr,
          height: size * dpr,
          phi,
          theta: 0.28,
          dark: 1,
          diffuse: 1.1,
          mapSamples: 12000,
          mapBrightness: 5,
          baseColor: [0.16, 0.18, 0.22],
          markerColor: RED,
          glowColor: [0.07, 0.1, 0.13],
          markers: [{ location: HQ, size: 0.06, color: EMERALD }],
          arcs: [],
          arcColor: RED,
          arcWidth: 0.5,
          arcHeight: 0.32,
          markerElevation: 0.01,
        });
      } catch {
        globe = null; // WebGL が使えない環境ではキャンバスを空のままにする
        return;
      }
      if (reducedMotion) {
        // 動きを減らす設定: 描画ループを回さず、静止画として 1 回だけ描く
        globe.update({ phi, arcs: [] });
        return;
      }
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (document.hidden) return;
        phi += 0.0028;
        const live = liveRef.current;
        const arcs: Arc[] = [];
        for (let i = live.length - 1; i >= 0; i--) {
          const l = live[i];
          const t = (now - l.t0) / l.ms;
          if (t > 1.35) {
            live.splice(i, 1);
            continue;
          }
          arcs.push({ ...l.arc, progress: [Math.max(0, t - 0.35), Math.min(1, t)] });
        }
        globe?.update({ phi, arcs });
      };
      raf = requestAnimationFrame(frame);
    };

    build();

    // 親の幅が変わったら（回転・リサイズ・レイアウト変更）、新しい幅で描き直す
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = Math.max(280, Math.min(canvas.clientWidth || 560, 720));
        if (Math.abs(next - lastSize) >= 8) build();
      }, 150);
    });
    ro.observe(canvas);

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      stop();
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full aspect-square"
      aria-label="攻撃（赤・琥珀）と防御パッチ（緑）が飛び交う世界地図の 3D 可視化"
      role="img"
    />
  );
}
