/** 攻撃 → 検知 → 修正 の流れ。SVG パスを stroke-dashoffset で流す（Animated Beam 風）。 */
export function FlowDiagram() {
  const nodes = [
    { x: 20, label: "リクエスト", sub: "攻撃者の入力", tone: "#F87171" },
    { x: 215, label: "脆弱な 1 行", sub: "PR に紛れ込む", tone: "#FBBF24" },
    { x: 410, label: "Request Changes", sub: "マージ前に差し戻し", tone: "#60A5FA" },
    { x: 605, label: "安全な実装", sub: "Safe Replacement", tone: "#34D399" },
  ];
  return (
    <svg viewBox="0 0 800 150" className="w-full h-auto" role="img" aria-label="攻撃から検知、差し戻し、修正までの流れ">
      {nodes.slice(0, -1).map((n, i) => {
        const x1 = n.x + 175;
        const x2 = nodes[i + 1].x;
        return (
          <g key={n.label}>
            <line x1={x1} y1="75" x2={x2} y2="75" stroke="rgb(255 255 255 / 0.12)" strokeWidth="1" />
            <line
              x1={x1}
              y1="75"
              x2={x2}
              y2="75"
              stroke={nodes[i + 1].tone}
              strokeWidth="2"
              strokeLinecap="round"
              className="flow-beam"
              style={{ animationDelay: `${i * -0.45}s` }}
            />
          </g>
        );
      })}
      {nodes.map((n) => (
        <g key={n.label}>
          <rect x={n.x} y="40" width="175" height="70" rx="8" fill="#0C0F14" stroke="rgb(255 255 255 / 0.12)" />
          <rect x={n.x} y="40" width="3" height="70" rx="1.5" fill={n.tone} />
          <text x={n.x + 18} y="73" fill="#E4E4E7" fontSize="14" fontWeight="600">
            {n.label}
          </text>
          <text x={n.x + 18} y="93" fill="#A1A1AA" fontSize="11.5">
            {n.sub}
          </text>
        </g>
      ))}
    </svg>
  );
}
