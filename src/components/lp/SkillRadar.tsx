/** 5 軸スキルレーダー（サンプル表示用の軽量 SVG）。値は 0〜1 */
export const RADAR_AXES = ["攻撃再現力", "コードレビュー力", "防御実装力", "フォレンジック", "AIセキュリティ対応力"];
const AXES = RADAR_AXES;
const SAMPLE = [0.9, 0.82, 0.88, 0.7, 0.76];

export function SkillRadar({ values = SAMPLE, light = false, label = "5軸スキルレーダーチャートのサンプル" }: { values?: number[]; light?: boolean; label?: string }) {
  const grid = light ? "rgba(15,23,42,0.18)" : "rgba(255,255,255,0.12)";
  const accent = light ? "#0e7490" : "#22d3ee";
  const fill = light ? "rgba(14,116,144,0.18)" : "rgba(34,211,238,0.22)";
  const text = light ? "#0f172a" : "#d4d4d8";
  const cx = 210;
  const cy = 140;
  const R = 80;
  const pt = (i: number, r: number) => {
    const a = (-90 + (360 / AXES.length) * i) * (Math.PI / 180);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const ring = (k: number) => AXES.map((_, i) => pt(i, R * k).join(",")).join(" ");
  const poly = values.map((v, i) => pt(i, R * v).join(",")).join(" ");
  const anchor = (i: number) => {
    const [x] = pt(i, R + 18);
    return x < cx - 4 ? "end" : x > cx + 4 ? "start" : "middle";
  };
  return (
    <svg viewBox="0 0 420 290" role="img" aria-label={label} className="w-full max-w-[420px] mx-auto">
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={ring(k)} fill="none" stroke={grid} strokeWidth="1" />
      ))}
      {AXES.map((_, i) => {
        const [x, y] = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={grid} strokeWidth="1" />;
      })}
      <polygon points={poly} fill={fill} stroke={accent} strokeWidth="2" strokeLinejoin="round" />
      {values.map((v, i) => {
        const [x, y] = pt(i, R * v);
        return <circle key={i} cx={x} cy={y} r="3.5" fill={accent} />;
      })}
      {AXES.map((label, i) => {
        const [x, y] = pt(i, R + 18);
        return (
          <text key={label} x={x} y={y + 4} textAnchor={anchor(i)} fontSize="11" fill={text}>
            {label}
          </text>
        );
      })}
    </svg>
  );
}
