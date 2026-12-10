# SecVerify 実機ラボ（Docker レンジ）

本物のツール（`nmap` / `curl` / `sqlite3` / `tshark` / `python3`）で、隔離された環境の中の「わざと脆弱な」アプリを攻撃して、旗（`FLAG{...}`）を集めます。
見つけた旗は、SecVerify の **演習 → 🐳 実機ラボ (PC)** に提出してください。

## 構成

| コンテナ | 役割 | 接続するネットワーク |
|---|---|---|
| `target-web` | 脆弱な Web API（Node.js + 実 SQLite）。ポート 8080 | `dmz`, `backend` |
| `target-internal` | 内部専用のメタデータ API。ポート 9000 | `backend` のみ |
| `attacker` | 分析・攻撃用ツールボックス（Alpine） | `dmz` のみ |

## 安全設計

- すべてのネットワークが `internal: true`。**ホスト・LAN・インターネットから到達できず、コンテナからも外へ出られません。**
- ホストへ公開するポートは **ありません**（`ports:` なし）。
- `target-internal` は `backend` にだけ接続。`attacker` から直接は届きません（`target-web` の SSRF を使って横断します）。
- 各コンテナは `cap_drop: ALL`、`no-new-privileges`。攻撃対象は `read_only`。

## ローカル（PC）で動かす

Docker Desktop（または Docker Engine + Compose v2）が必要です。

```powershell
git clone https://github.com/TsukimoriYuki/secverify-platform.git
cd secverify-platform/labs/docker-range
docker compose up -d --build
docker compose exec attacker bash
```

attacker の中で、すぐに試せます。

```bash
cat /workspace/MISSIONS.txt
nmap target-web -p 8080 --script http-robots.txt
curl -s http://target-web:8080/
tshark -r /workspace/captures/exfil_traffic.pcap
```

終了と片付け（コンテナ・ネットワーク・ボリュームを削除）:

```powershell
docker compose down -v
```

## GitHub Codespaces で動かす

リポジトリの Codespaces 起動リンク、または SecVerify の「🚀 GitHub Codespaces で起動」ボタンから、
`.devcontainer/real-lab/devcontainer.json` を選んで起動します。起動後のターミナルは、そのまま `attacker` コンテナです。

> Codespaces では VS Code サーバー導入のため、`attacker` にだけ外向き通信を許す `docker-compose.codespaces.yml` を重ねます。
> 攻撃対象（`target-web` / `target-internal`）は、これまでどおり外へ出られません。

## ミッション

1. **偵察・設定不備**: `nmap` / `curl` で、隠されたエンドポイントと、漏れたバックアップを見つける
2. **本物の SQL インジェクション**: `/api/products?q=` から、隠しテーブルを `UNION SELECT` で抜く
3. **内部 SSRF 横断**: `/api/fetch-preview` を踏み台に、内部メタデータ API へ到達する
4. **PCAP フォレンジック**: `/workspace/captures/exfil_traffic.pcap` から、持ち出されたデータを復元する

## 注意（法的・倫理的）

- このレンジの**中のコンテナにだけ**、ツールを実行してください。
- **許可のない第三者のシステム・ネットワークへ、nmap・sqlmap などを実行してはいけません**（不正アクセス禁止法等に抵触するおそれがあります）。
- 旗や手法を、学習以外の目的で使わないでください。
