import type { ScaffoldingPilot } from "@/data/scaffoldingPilotData";

/**
 * 足場 UI の横展開 第 2 弾（2/2）：クラウド・コンテナ / 脅威モデリング / PCAP / クラウド監査ログ / インシデント初動。
 * すべて擬似デモで、実際の通信・実行は一切行わない。値はダミー（IP は文書用の予約アドレス）。
 */
export const EXT_PILOTS_4: Record<string, ScaffoldingPilot> = {
  /* ============================== クラウド・コンテナ設定ミス（s22） ============================== */
  s22: {
    id: "s22",
    hook: {
      id: "cloud-hook",
      title: "認証なしの curl 1 本で、全顧客の CSV がダウンロードできた",
      intro:
        "経理チームが外部の監査法人にファイルを渡すため、S3 バケットのポリシーを「公開」にしました。バケットポリシーの Principal を変えるだけで、何が起きるでしょうか？ 擬似デモで確かめます（実際のアクセスはしません）。",
      inputLabel: "バケットポリシーの Principal（編集できます）",
      initial: '"Principal": { "AWS": "arn:aws:iam::123456789012:role/exporter" }',
      chips: [
        { label: "正規：特定のロールだけ", value: '"Principal": { "AWS": "arn:aws:iam::123456789012:role/exporter" }' },
        { label: "攻撃：Principal を * にして公開", value: '"Principal": "*"' },
      ],
      request: (v) => `{ "Effect": "Allow", ${v}, "Action": "s3:GetObject", "Resource": "arn:aws:s3:::acme-customer-exports/*" }\n\n$ curl https://acme-customer-exports.s3.amazonaws.com/all-customers.csv   # 認証なし`,
      simulate: (v) => {
        if (/"Principal"\s*:\s*"\*"|"AWS"\s*:\s*"\*"/.test(v)) {
          return {
            breached: true,
            log: [
              "HTTP/1.1 200 OK",
              "Content-Type: text/csv  Content-Length: 41,203,118",
              "id,name,email,card_last4",
              "1,田中 ***,t***@example.test,4242",
              "2,鈴木 ***,s***@example.test,1881",
              "⚠ URL を知っていれば、誰でも（検索エンジンの収集も含めて）4,100 万バイトの顧客データを取得できます。",
            ],
          };
        }
        return { breached: false, log: ["HTTP/1.1 403 Forbidden", "<Error><Code>AccessDenied</Code></Error>", "（認証のない要求は、拒否されました）"] };
      },
      think: {
        question: "データが誰にでも取れてしまった、直接の原因は？",
        options: [
          "ポリシーで Principal を * にし、認証のない相手にも読み取りを許可した",
          "バケット名が長すぎた",
          "CSV のファイルが大きすぎた",
        ],
        answer: 0,
        explain: "クラウドの設定は「許可した範囲」がそのまま公開範囲です。Principal: * は、世界中の誰にでも、という意味になります（CWE-732）。",
      },
      essence: [
        "クラウドの事故の多くは、脆弱性ではなく設定ミスです。権限は、「誰が・何に・何を」を最小限にします（IAM）。",
        "バケット全体の「ブロックパブリックアクセス」を有効にすると、うっかり公開ポリシーを付けても、遮断されます。",
        "外部に渡すときは、公開せずに「署名付き URL」を、短い有効期限で発行します。コンテナも同様に、非 root・読み取り専用・不要な権限なしで実行します。",
      ],
      fix: {
        beforeLabel: "Before（誰でも読める）",
        before: 'Principal = "*"\nAction    = "s3:*"',
        afterLabel: "After（非公開＋期限付き URL）",
        after:
          'resource "aws_s3_bucket_public_access_block" "exports" {\n  bucket                  = aws_s3_bucket.exports.id\n  block_public_acls       = true\n  block_public_policy     = true\n  ignore_public_acls      = true\n  restrict_public_buckets = true\n}\n// 受け渡しは getSignedUrl({ Bucket, Key, Expires: 900 })',
        note: "認証なしの curl が 403 になること、署名付き URL が期限後に使えなくなることを確かめます。",
      },
    },
    lens: {
      title: "クラウド・コンテナの設定を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：公開バケットは、「鍵をかけ忘れた貸し倉庫」です。住所さえ分かれば、誰でも入れて、中身を持ち出せます。",
          "1 行で：クラウドは、初期状態を非公開にして、必要なぶんだけ開ける。",
        ],
      },
      tech: {
        paragraphs: [
          "IAM ポリシーは、Principal・Action・Resource・Condition で構成されます。* を避け、ロール単位で、必要な操作と対象に絞ります（最小権限）。",
          "コンテナは、privileged・docker.sock のマウント・root 実行・ホストのパスのマウントがあると、ホストへの脱出が容易になります。シークレットは、イメージや環境変数に焼き込まず、シークレット管理（Secrets Manager 等）から実行時に渡します。",
        ],
      },
      ops: {
        paragraphs: [
          "設定は IaC（Terraform など）で管理し、PR レビューと、自動スキャン（tfsec・Checkov 等）を CI に入れます。公開設定の変更は、アラートの対象にします。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- IAM / バケットポリシーで Action と Principal に * を使わない。\n- S3 には必ず public access block を付ける。外部共有は署名付き URL（期限 15 分以内）。\n- Dockerfile は非 root（USER）で実行し、privileged や docker.sock のマウントを使わない。\n- シークレットをコード・イメージ・.env にコミットしない。",
        },
      },
    },
    stickies: {
      filename: "infra/s3.tf",
      code: `resource "aws_s3_bucket" "exports" {
  bucket = "acme-customer-exports"
}

# 経理チームが外部の監査法人に渡せるように公開する
resource "aws_s3_bucket_policy" "exports" {
  bucket = aws_s3_bucket.exports.id
  policy = jsonencode({
    Statement = [{
      Effect    = "Allow"
      Principal = "*"
      Action    = "s3:*"
      Resource  = "arn:aws:s3:::acme-customer-exports/*"
    }]
  })
}`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "顧客データの CSV を置くバケットを定義する IaC です。このコードがそのまま、本番の公開範囲になります。" },
        { line: 11, color: "yellow", title: "Principal = \"*\"", body: "認証のない世界中の誰にでも許可する、という意味です。特定のロールか、署名付き URL に替えます。" },
        { line: 12, color: "yellow", title: "Action = \"s3:*\"", body: "読み取りだけでなく、書き込み・削除・ポリシーの変更まで許可しています。必要な s3:GetObject だけにします。" },
        { line: 5, color: "green", title: "実務メモ：「便利のため」の公開", body: "渡す相手が決まっているなら、公開は不要です。期限付きの署名付き URL を発行し、有効期限をコメントに書きます。" },
        { line: 2, color: "green", title: "実務メモ：public access block を同じファイルに", body: "aws_s3_bucket_public_access_block を同時に定義しておくと、将来の設定ミスも防げます。レビューでは、これがあるかを確認します。" },
      ],
    },
    bridge: {
      title: "クラウドの設定ミスを、コードレビューで見抜こう",
      note: "IaC やアップロード機能の PR に、公開設定のミスは紛れ込みます。",
      actions: [
        { label: "🔍 PR コード監査 #106（公開バケットの IaC）に挑戦", action: { kind: "audit", id: "106" } },
        { label: "🔍 PR コード監査 #093（署名付き URL）に挑戦", action: { kind: "audit", id: "093" } },
        { label: "🔍 PR コード監査 #087（アップロード先の権限）に挑戦", action: { kind: "audit", id: "087" } },
      ],
    },
  },

  /* ============================== 脅威モデリング（s25） ============================== */
  s25: {
    id: "s25",
    hook: {
      id: "stride-hook",
      title: "1 台のノート PC の侵入が、管理 API の全データに広がった",
      intro:
        "この会社の管理 API は、「社内ネットワークからしか届かないので、認証は不要」という設計です。フィッシングで、社員のノート PC 1 台が乗っ取られたとき、何が起きるでしょうか？ 擬似デモで確かめます。",
      inputLabel: "設計の方針（編集できます）",
      initial: "管理 API は、全リクエストを認証・認可し、操作を監査ログに残す",
      chips: [
        { label: "設計 B：毎回、認証・認可・ログ", value: "管理 API は、全リクエストを認証・認可し、操作を監査ログに残す" },
        { label: "設計 A：社内だから認証なし", value: "管理 API は社内ネットワークからのみ到達できるので、認証は不要" },
      ],
      request: (v) => `# 設計ドキュメント（ADR）\n${v}\n\n# 攻撃者：乗っ取ったノート PC（10.0.2.15）から\n$ curl http://admin-api.internal/users/export`,
      simulate: (v) => {
        if (/認証は不要|認証なし|社内だから/.test(v) && !/全リクエストを認証/.test(v)) {
          return {
            breached: true,
            log: [
              "HTTP/1.1 200 OK",
              "[admin-api] 送信元 10.0.2.15 は社内ネットワーク → 認証なしで許可",
              "[admin-api] 操作ログ：なし（社内の人しか使わない想定のため）",
              "users.csv（全従業員 8,214 名）をダウンロード",
              "⚠ 境界の内側を無条件に信頼したため、1 台の侵入が全データの流出になり、誰が操作したかも追えません。",
            ],
          };
        }
        return {
          breached: false,
          log: ["HTTP/1.1 401 Unauthorized", "[admin-api] 認証トークンなし → 拒否", "[audit] 10.0.2.15 からの未認証リクエストを記録・アラート発報"],
        };
      },
      think: {
        question: "被害が広がった設計上の原因は？",
        options: [
          "ネットワークの内側にいるだけで信頼し、API 自体に認証・認可・ログがなかった",
          "ノート PC の OS が古かった",
          "管理 API の URL が長かった",
        ],
        answer: 0,
        explain: "侵入は起こり得るものとして設計します。内側でも毎回確認する（ゼロトラスト）と、1 か所の侵入が全体に広がるのを防げます。",
      },
      essence: [
        "脅威モデリングは、作る前に「どこが、誰に、どう狙われるか」を洗い出す設計手法です。",
        "STRIDE は、脅威を 6 種類に分けます：なりすまし・改ざん・否認・情報漏洩・サービス拒否・権限昇格。",
        "「社内だから安全」という信頼境界の思い込みが、S（なりすまし）・R（否認）・I（漏洩）・E（昇格）を同時に生みます。",
      ],
      fix: {
        beforeLabel: "Before（設計の決定）",
        before: "管理 API は社内ネットワークからのみ到達できる。\nそのため、API 自体の認証は実装しない。",
        afterLabel: "After（STRIDE を当てはめた設計）",
        after:
          "S：全リクエストに認証（SSO＋MFA）を必須にする\nT：変更系は CSRF 対策と入力検証\nR：操作を、監査ログ（誰が・いつ・何を）に残す\nI：エクスポートは権限と件数の上限、持ち出しを検知\nE：ロールごとに最小権限（管理者操作は追加の承認）",
        note: "設計レビューでは、データフロー図の「信頼境界」を線で描き、越える矢印ごとに STRIDE の 6 つを問います。",
      },
    },
    lens: {
      title: "脅威モデリング（STRIDE）を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：家を建てる前に、「泥棒は窓から？ 玄関から？ 隣の屋根から？」と、図面の上で考えることです。",
          "1 行で：作る前に、攻める側の目で、図面を見る。",
        ],
      },
      tech: {
        paragraphs: [
          "データフロー図（DFD）に、アクター・プロセス・データストア・信頼境界を描き、各要素に STRIDE を当てはめます。見つけた脅威は、「緩和・回避・転嫁・受容」のどれにするかを、記録します。",
          "優先度付けには、CVSS や、悪用のしやすさ×影響の簡易的な評価を使います。AI を含むシステムでは、プロンプトインジェクションやツール権限も脅威に入れます。",
        ],
      },
      ops: {
        paragraphs: [
          "新機能のたびに、30 分の脅威モデリングを、設計レビューに組み込みます。結論は、ADR（設計判断記録）に残し、PR のテンプレートからリンクします。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 新しい API を作るときは、認証・認可・監査ログを必ず実装する。「社内限定」を理由に省略しない。\n- 設計の提案には、信頼境界と STRIDE の観点（特に権限昇格と情報漏洩）を含める。\n- 管理者用の操作は、最小権限と追加の確認を入れる。",
        },
      },
    },
    stickies: {
      filename: "docs/adr/0012-admin-api.md",
      code: `# ADR-0012 管理 API の公開範囲

## 決定
管理 API は社内ネットワーク（10.0.0.0/8）からのみ到達できる。
そのため、API 自体の認証は実装しない。

## 影響
- 開発が速い
- 監査ログは取らない（社内の人しか使わないため）`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "ADR は「なぜこう設計したか」の記録です。脅威モデリングの結論を、ここに残すと、後からレビューできます。" },
        { line: 4, color: "yellow", title: "ネットワークの内側を無条件に信頼", body: "社内端末の 1 台が乗っ取られれば、攻撃者も「社内」です。信頼境界が、攻撃者の侵入で崩れる前提にします。" },
        { line: 5, color: "yellow", title: "認証を実装しない（S・E）", body: "誰からのリクエストか分からず、権限の区別もできません。なりすましと権限昇格の入口です。" },
        { line: 9, color: "yellow", title: "監査ログを取らない（R・I）", body: "誰が何をしたかが追えず（否認）、流出した範囲も特定できません。インシデント調査が不可能になります。" },
        { line: 7, color: "green", title: "実務メモ：「影響」に脅威を書く", body: "メリットだけでなく、リスクとその緩和策も、この欄に書く運用にします。STRIDE の 6 つを書くと、抜けが減ります。" },
      ],
    },
    bridge: {
      title: "設計の穴が、コードにどう現れるかを確かめよう",
      note: "STRIDE の各項目は、実在の PR の脆弱性に対応しています。",
      actions: [
        { label: "🔍 PR コード監査 #107（エージェントの権限昇格）に挑戦", action: { kind: "audit", id: "107" } },
        { label: "🔍 PR コード監査 #084（なりすまし：セッション固定化）に挑戦", action: { kind: "audit", id: "084" } },
        { label: "🔍 PR コード監査 #066（情報漏洩：ログ）に挑戦", action: { kind: "audit", id: "066" } },
      ],
    },
  },

  /* ============================== パケット解析（s27） ============================== */
  s27: {
    id: "s27",
    hook: {
      id: "pcap-hook",
      title: "深夜 3 時、Web サーバーから見知らぬ IP へ 48MB が送られていた",
      intro:
        "侵害の疑いがある Web サーバーの PCAP が手元にあります。表示フィルタを絞り込むと、何が見えてくるでしょうか？ 擬似デモで確かめます（これは架空のキャプチャです）。",
      inputLabel: "Wireshark の表示フィルタ（編集できます）",
      initial: "dns",
      chips: [
        { label: "ふだんの通信：dns", value: "dns" },
        { label: "調査：外部 IP への通信に絞る", value: "ip.dst == 203.0.113.50" },
      ],
      request: (v) => `$ tshark -r web01-0312.pcap -Y '${v}'`,
      simulate: (v) => {
        if (/203\.0\.113\.50|POST|http\.request/i.test(v)) {
          return {
            breached: true,
            log: [
              "1204  03:12:41  10.0.1.5 → 203.0.113.50  HTTP  POST /up HTTP/1.1 (application/zip)",
              "1301  03:13:20  10.0.1.5 → 203.0.113.50  TCP   [ACK] Len=1448  × 33,300 パケット",
              "1420  03:14:10  10.0.1.5 → 203.0.113.50  TCP   [FIN, ACK]（転送量 約 48MB）",
              "⚠ 内部サーバーが、深夜に、未知の外部 IP へ大容量の zip を送信しています。データ持ち出しの痕跡（IoC）です。",
            ],
          };
        }
        return {
          breached: false,
          log: ["1190  03:12:40  10.0.1.5 → 10.0.0.2  DNS  Standard query A update.evil.test", "1191  03:12:40  10.0.0.2 → 10.0.1.5  DNS  Standard query response A 203.0.113.50", "（見慣れないドメインの名前解決が 1 件。次は、解決された IP を調べましょう）"],
        };
      },
      think: {
        question: "この通信を「侵害の痕跡」と判断できる、最も強い根拠は？",
        options: [
          "内部サーバーが、深夜に、未知の外部 IP へ大容量のデータを送っている",
          "通信が TCP を使っている",
          "パケットの数が多い",
        ],
        answer: 0,
        explain: "単独では普通でも、「いつ・どこから・どこへ・どのくらい」が、普段と異なるときに怪しくなります。複数の要素を重ねて判断します。",
      },
      essence: [
        "PCAP は、通信の「録画」です。表示フィルタで、時間・IP・プロトコルを絞り込んで、流れを追います。",
        "IoC（侵害指標）は、不審な IP・ドメイン・ハッシュ・User-Agent などの痕跡です。見つけたら、全体のログで同じものを探します。",
        "調査の結論は、時系列（タイムライン）に並べ、誰が見ても検証できる形で記録します。",
      ],
      fix: {
        beforeLabel: "Before（曖昧な調査メモ）",
        before: "夜中に怪しい通信があった。たぶんデータが漏れた。",
        afterLabel: "After（検証できる調査メモ）",
        after:
          "03:12:40 web01 (10.0.1.5) が update.evil.test を名前解決 → 203.0.113.50\n03:12:41 同 IP へ POST /up (application/zip)\n03:14:10 約 48MB の転送完了\nIoC：203.0.113.50 / update.evil.test / UA なし\n根拠：web01-0312.pcap フレーム 1190–1420（SHA-256 を記録）",
        note: "事実（観測）と推測を分けて書き、根拠のファイルのハッシュも残します。",
      },
    },
    lens: {
      title: "パケット解析とフォレンジックを、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：PCAP は、防犯カメラの録画です。何時に、誰が、どこから入って、何を持ち出したかを、巻き戻して確かめます。",
          "1 行で：怪しいと感じたら、時刻・宛先・量で、事実を並べる。",
        ],
      },
      tech: {
        paragraphs: [
          "表示フィルタ（ip.addr, tcp.port, dns.qry.name, http.request.method）で絞り、Follow TCP Stream で通信を再構成します。TLS の内容は読めなくても、宛先・SNI・量・タイミングから、振る舞いを推定できます。",
          "ビーコン（一定間隔の通信）、DNS トンネリング、大容量の外向き通信が、典型的な IoC です。MITRE ATT&CK の技術（Exfiltration など）に対応づけます。",
        ],
      },
      ops: {
        paragraphs: [
          "実務では、PCAP 全量ではなく、NetFlow・プロキシ・DNS ログなどと組み合わせて調べます。証拠の PCAP は、原本のハッシュを記録し、コピーで解析します（証拠保全）。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 調査結果は「観測した事実」「推測」「次の確認事項」に分けて書く。推測を事実のように書かない。\n- IoC は、種類（IP / ドメイン / ハッシュ）・初出時刻・根拠のファイル名を表にする。\n- 原本の PCAP やログは改変せず、SHA-256 を記録してコピーで解析する。",
        },
      },
    },
    stickies: {
      filename: "captures/web01-0312.txt",
      code: `No.   Time      Source       Destination   Proto  Info
1022  03:12:01  10.0.2.15    10.0.1.5      SSH    Client: Encrypted packet
1190  03:12:40  10.0.1.5     10.0.0.2      DNS    Standard query A update.evil.test
1204  03:12:41  10.0.1.5     203.0.113.50  HTTP   POST /up (application/zip)
1301  03:13:20  10.0.1.5     203.0.113.50  TCP    [ACK] Len=1448 x33300
1420  03:14:10  10.0.1.5     203.0.113.50  TCP    [FIN, ACK] total=48230112`,
      stickies: [
        { line: 1, color: "blue", title: "この表の見かた", body: "tshark で書き出したパケットの一覧です。時刻・送信元・宛先・プロトコルを、縦に追って、流れを読みます。" },
        { line: 2, color: "yellow", title: "内部端末から Web サーバーへの SSH", body: "社員の PC（10.0.2.15）が、Web サーバーに入った記録です。普段しない接続なら、横展開（ラテラルムーブメント）の疑いです。" },
        { line: 3, color: "yellow", title: "見慣れないドメインの名前解決", body: "update.evil.test は、更新を装った不審な名前です。C2（遠隔操作）や持ち出し先の IoC になります。" },
        { line: 4, color: "yellow", title: "外部 IP への zip の POST", body: "Web サーバーが、外部へアーカイブを送信しています。データ持ち出し（Exfiltration）の典型です。" },
        { line: 6, color: "green", title: "実務メモ：転送量が判断材料", body: "約 48MB（48,230,112 バイト）という量で、顧客 CSV 一式などの規模感を推定できます。被害範囲の報告に使います。" },
      ],
    },
    bridge: {
      title: "実際の調査で、痕跡を追ってみよう",
      note: "インシデント調査では、ログと PCAP から IoC を集め、タイムラインを作ります。",
      actions: [
        { label: "🚨 インシデント調査：ログと証拠を調べる", action: { kind: "incident" } },
        { label: "🔍 PR コード監査 #066（ログに出る秘密）に挑戦", action: { kind: "audit", id: "066" } },
        { label: "🔍 PR コード監査 #061（平文で流れる Cookie）に挑戦", action: { kind: "audit", id: "061" } },
      ],
    },
  },

  /* ============================== クラウド監査ログ・IoC（s28） ============================== */
  s28: {
    id: "s28",
    hook: {
      id: "audit-hook",
      title: "深夜に作られたアクセスキー 1 本が、侵害の「居座り」の証拠だった",
      intro:
        "クラウドの監査ログ（CloudTrail 型）に、何万件もの記録があります。どのイベントに注目して絞り込むと、侵害の痕跡が見えるでしょうか？ 擬似デモで確かめます（架空のログです）。",
      inputLabel: "イベント名のフィルタ（編集できます）",
      initial: "eventName = ConsoleLogin",
      chips: [
        { label: "ふだん：ConsoleLogin", value: "eventName = ConsoleLogin" },
        { label: "調査：CreateAccessKey に絞る", value: "eventName = CreateAccessKey" },
      ],
      request: (v) => `$ query-audit-log --where '${v}' --since 2026-12-10T00:00Z`,
      simulate: (v) => {
        if (/CreateAccessKey|AttachUserPolicy|GetObject/i.test(v)) {
          return {
            breached: true,
            log: [
              "2026-12-10T18:02:11Z  CreateAccessKey   user=svc-batch   src=198.51.100.7   ua=aws-cli/2.15",
              "2026-12-10T18:05:40Z  ListBuckets       user=svc-batch   src=198.51.100.7",
              "2026-12-10T18:07:02Z  GetObject × 4,812 bucket=acme-customer-exports",
              "⚠ バッチ用アカウントが、見慣れない IP から、新しいキーを作成し、バケットを大量に読んでいます（居座りと持ち出し）。",
            ],
          };
        }
        return { breached: false, log: ["2026-12-10T00:31:08Z  ConsoleLogin  user=tanaka  src=203.0.113.20  MFA=true", "2026-12-10T01:15:44Z  ConsoleLogin  user=suzuki  src=203.0.113.21  MFA=true", "（社員の通常ログインです。異常は見当たりません）"] };
      },
      think: {
        question: "この記録を最も警戒すべき理由は？",
        options: [
          "普段使わない IP から、新しい永続的なキーを作り、続けて大量のデータを読んでいる",
          "ログの量が多い",
          "ログインに MFA を使っている",
        ],
        answer: 0,
        explain: "攻撃者は、侵入後に「居座る」ため、新しい認証情報や権限を作ります。キーの作成・権限の追加は、検知の重要なポイントです。",
      },
      essence: [
        "クラウドの監査ログは、「誰が・いつ・どこから・何をしたか」の記録です。全リージョンで有効にし、改ざんされない場所に保管します。",
        "永続化（CreateAccessKey・AttachUserPolicy）、権限昇格、大量の読み取りは、典型的な IoC です。",
        "IoC を見つけたら、封じ込め（キーの失効）、範囲の特定、全ログでの同じ指標の検索へ進みます。",
      ],
      fix: {
        beforeLabel: "Before（ログを見ない・通知もない）",
        before: "# 監査ログは保存しているだけで、誰も見ていない",
        afterLabel: "After（検知ルールとアラート）",
        after:
          "alert when eventName in [CreateAccessKey, AttachUserPolicy]\n     and sourceIPAddress not in corp_ip_ranges\n     and time outside change_window\n→ 通知先：セキュリティ当番 / 自動：該当キーを一時停止",
        note: "検知ルールは、誤検知が多すぎると無視されます。変更の申請時間帯や、既知の IP を除外して、育てます。",
      },
    },
    lens: {
      title: "クラウド監査ログと IoC を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：建物の入退室記録です。誰が、何時に、どのドアを開けたかを残しておけば、泥棒の動きを後から再現できます。",
          "1 行で：「ふだんと違う」を見つけるために、「ふだん」を知っておく。",
        ],
      },
      tech: {
        paragraphs: [
          "CloudTrail などの管理イベントには、eventName・userIdentity・sourceIPAddress・userAgent が入ります。攻撃の流れは、初期アクセス→権限昇格→永続化→データ収集→持ち出し、という順に、時系列で並べると見えます。",
          "IoC は、IP・ドメイン・ハッシュ・キー ID などの観測可能な痕跡です。MITRE ATT&CK の技術に対応づけて、検知ルールの網羅性を確認します。",
        ],
      },
      ops: {
        paragraphs: [
          "ログは、別アカウントのバケットに、削除不可（オブジェクトロック）で集約します。アラートは、通知だけでなく、対応手順（誰が・何分以内に・何をする）をセットにします。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- ログにパスワード・トークン・個人情報を出力しない（マスクする）。\n- 認証・権限・設定の変更は、必ず監査ログに「誰が・何を・結果」を残す。\n- アクセスキーを新規発行する処理を作る場合は、通知と有効期限を実装する。",
        },
      },
    },
    stickies: {
      filename: "logs/cloudtrail-2026-12-10.json",
      code: `{
  "eventTime": "2026-12-10T18:02:11Z",
  "eventName": "CreateAccessKey",
  "userIdentity": { "type": "IAMUser", "userName": "svc-batch" },
  "sourceIPAddress": "198.51.100.7",
  "userAgent": "aws-cli/2.15 Python/3.11 Linux",
  "requestParameters": { "userName": "svc-batch" },
  "responseElements": { "accessKey": { "accessKeyId": "AKIA****************" } }
}`,
      stickies: [
        { line: 1, color: "blue", title: "この記録の見かた", body: "1 件のイベントが 1 つの JSON です。誰が（userIdentity）・どこから（sourceIPAddress）・何を（eventName）したかを読みます。" },
        { line: 3, color: "yellow", title: "CreateAccessKey：永続化の手口", body: "攻撃者は、侵入口を塞がれても戻れるよう、新しいキーを作ります。普段この操作をしないアカウントなら、要警戒です。" },
        { line: 5, color: "yellow", title: "見慣れない送信元 IP", body: "社内や既知のクラウドの範囲外です。IP の評判や過去のログを突き合わせ、IoC として記録します。" },
        { line: 2, color: "green", title: "実務メモ：時刻は UTC", body: "18:02Z は日本時間の 3:02（深夜）です。報告書では、UTC と JST を併記し、タイムラインの基準を揃えます。" },
        { line: 8, color: "green", title: "実務メモ：キー ID は失効の手がかり", body: "秘密値はログに出ませんが、キー ID は残ります。この ID を使って、該当キーの失効と、その後の使用履歴を調べます。" },
      ],
    },
    bridge: {
      title: "ログの扱いを、コードレビューとインシデント調査で確かめよう",
      note: "「ログに何を残すか」は、調査にも、情報漏洩にも関わります。",
      actions: [
        { label: "🔍 PR コード監査 #066（ログへの秘密の出力）に挑戦", action: { kind: "audit", id: "066" } },
        { label: "🚨 インシデント調査：クラウド侵害の痕跡を追う", action: { kind: "incident" } },
        { label: "🔍 PR コード監査 #087（アップロード先の権限）に挑戦", action: { kind: "audit", id: "087" } },
      ],
    },
  },

  /* ============================== インシデント初動（s29） ============================== */
  s29: {
    id: "s29",
    hook: {
      id: "ir-hook",
      title: "焦ってサーバーを落としたら、侵入経路が二度と分からなくなった",
      intro:
        "Web サーバーの侵害が疑われます。最初の 30 分の対応が、その後の調査を左右します。次の 2 つの初動のうち、どちらを選ぶと何が残るでしょうか？ 擬似デモで確かめます。",
      inputLabel: "初動のコマンド（編集できます）",
      initial: "isolate --host web01 --keep-memory --collect-logs",
      chips: [
        { label: "初動 A：隔離して証拠を保全", value: "isolate --host web01 --keep-memory --collect-logs" },
        { label: "初動 B：とにかく電源を落とす", value: "sudo shutdown -h now" },
      ],
      request: (v) => `$ ${v}\n（web01：侵害の疑い。攻撃者のプロセスが稼働中）`,
      simulate: (v) => {
        if (/shutdown|poweroff|halt|reboot|rm\s+-rf|reinstall/i.test(v)) {
          return {
            breached: true,
            log: [
              "[web01] システム停止 … 完了",
              "[forensics] メモリ上のプロセス・ネットワーク接続・ログインセッション：消失",
              "[forensics] 攻撃者の常駐プロセスと、通信先 IP：確認不能",
              "⚠ 揮発性の証拠が失われ、侵入経路・被害範囲・再発防止の根拠が、不明のままになりました。",
            ],
          };
        }
        return {
          breached: false,
          log: ["[net] web01 をネットワークから隔離（電源は維持）", "[forensics] メモリダンプを取得し、SHA-256 を記録", "[forensics] 認証ログ・Web ログを、読み取り専用で保全", "→ 拡大を止めつつ、調査に必要な証拠が残りました。"],
        };
      },
      think: {
        question: "初動 B の何が問題だった？",
        options: [
          "封じ込めと同時に、メモリや接続情報など消えやすい証拠も失い、原因調査ができなくなった",
          "サーバーを落とすのに時間がかかった",
          "利用者への連絡が遅れた",
        ],
        answer: 0,
        explain: "封じ込めは大切ですが、電源を切ると揮発性の高い証拠（メモリ・接続・プロセス）が消えます。ネットワークから切り離し、証拠を保全してから、次へ進みます。",
      },
      essence: [
        "NIST SP 800-61 の流れは、準備 → 検知と分析 → 封じ込め・根絶・復旧 → 事後対応（教訓）の 4 段階です。",
        "証拠は揮発性の高い順（メモリ→ネットワーク接続→ディスク→ログ）に保全し、原本のハッシュを記録します。",
        "復旧のゴールは、システムを戻すことではなく、原因を断つことです。報告・再発防止までが、インシデント対応です。",
      ],
      fix: {
        beforeLabel: "Before（電源断から始まる手順）",
        before: "1. すぐにサーバーを停止（電源断）\n2. ログを手元に保存して確認する\n3. 復旧したら完了メールを送る",
        afterLabel: "After（保全→封じ込め→根絶→報告）",
        after:
          "1. 時刻・ホスト・アカウントの仮説をメモ（タイムラインの起点）\n2. ネットワーク隔離（電源は維持）＋メモリ・ログの保全（SHA-256 を記録）\n3. 侵入経路の特定 → 認証情報の失効・脆弱性の修正（根絶）\n4. 復旧後に監視を強化し、報告書と再発防止策を、CSIRT に共有",
        note: "手順書は、「誰が・何分以内に・何を」を決めて、定期的に訓練します。",
      },
    },
    lens: {
      title: "インシデント初動を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：火事のとき、まず火元を隔離し、現場を保存してから、原因を調べます。現場を片付けてしまうと、出火原因が分かりません。",
          "1 行で：広げない。消さない。記録する。",
        ],
      },
      tech: {
        paragraphs: [
          "封じ込めには、短期（隔離・アカウント停止・鍵の失効）と長期（パッチ・設定変更）があります。調査では、タイムライン分析で、初期侵入→横展開→持ち出しの順に、事実を並べます。",
          "法的・契約上の報告期限（個人情報の漏えい報告など）があるため、判断の記録と、関係部署への連絡も、初動の一部です。",
        ],
      },
      ops: {
        paragraphs: [
          "CSIRT の役割（指揮・技術調査・広報・法務）と連絡網を、事前に決めておきます。手順書（ランブック）を、机上演習で検証し、更新します。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- インシデント対応の手順を提案するときは、証拠保全（メモリ・ログ・ハッシュ）を封じ込めより前か同時に含める。\n- 破壊的なコマンド（削除・再インストール・電源断）は、証拠への影響を明記してから提案する。\n- 報告書は、事実・推測・対応・再発防止に分けて書く。",
        },
      },
    },
    stickies: {
      filename: "runbooks/ir-first-30min.md",
      code: `# 初動 30 分の手順（Web サーバー侵害の疑い）

1. 影響範囲の仮説をメモする（時刻・ホスト・アカウント）
2. すぐにサーバーを停止（電源断）して拡大を防ぐ
3. ログを手元に保存して確認する
4. 復旧したら、全員に完了メールを送る`,
      stickies: [
        { line: 1, color: "blue", title: "このファイルの役割", body: "インシデントの最初の 30 分に、誰でも同じ動きができるようにするランブック（手順書）です。" },
        { line: 4, color: "yellow", title: "電源断から始めている", body: "メモリ・接続・プロセスという揮発性の証拠が消えます。まずネットワークから隔離し、メモリを取得します。" },
        { line: 5, color: "yellow", title: "ログを手元に保存して「確認」", body: "原本を触ると証拠の信頼性が下がります。読み取り専用で保全し、SHA-256 を記録して、コピーで調べます。" },
        { line: 6, color: "yellow", title: "復旧＝完了になっている", body: "原因の特定・認証情報の失効・再発防止・CSIRT への報告がありません。再侵入を許す手順です。" },
        { line: 3, color: "green", title: "実務メモ：最初の 1 行が、タイムラインの起点", body: "気づいた時刻と、最初の事実を記録します。後で、報告書の時系列の土台になります。" },
      ],
    },
    bridge: {
      title: "初動を、インシデント調査で体験しよう",
      note: "実際のログと証拠を使って、検知から封じ込め・報告までを一通り経験できます。",
      actions: [
        { label: "🚨 インシデント調査：初動から報告まで体験する", action: { kind: "incident" } },
        { label: "🔍 PR コード監査 #066（ログと情報漏洩）に挑戦", action: { kind: "audit", id: "066" } },
        { label: "🔍 PR コード監査 #104（CI の侵害経路）に挑戦", action: { kind: "audit", id: "104" } },
      ],
    },
  },
};
