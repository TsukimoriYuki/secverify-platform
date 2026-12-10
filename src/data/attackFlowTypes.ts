/** 動く攻撃フロー図解のデータ型。アクターは 3〜4 個、各ルートは 4〜5 ステップ。 */
export interface FlowActor {
  id: string;
  icon: string;
  label: string;
  sub?: string;
}

export interface FlowStep {
  from: string;
  to: string;
  /** 矢印に載るペイロード（短く。全角は半分程度の幅で数える） */
  chip: string;
  /** 1〜2 行のやさしい解説 */
  text: string;
  /** 防御ルート：ここで遮断された／攻撃ルート：サーバーが拒否した */
  blocked?: boolean;
}

export interface AttackFlow {
  id: string;
  title: string;
  actors: FlowActor[];
  attack: FlowStep[];
  defense: FlowStep[];
}
