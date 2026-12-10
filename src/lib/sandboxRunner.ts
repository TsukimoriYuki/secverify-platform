/**
 * 使い捨て Blob Worker による隔離実行エンジン。
 *
 * 【方針】
 * - eval / new Function は使わない（本番 CSP に 'unsafe-eval' は無い）。
 *   ユーザーコードとハーネスを 1 本の JS 文字列に結合し、Blob URL の Worker として実行する。
 * - 終了時は必ず worker.terminate() と URL.revokeObjectURL() を行う。タイムアウト（既定 500ms）超過で強制終了する。
 *
 * 【隔離の構造（スクリプト全体）】
 *   1 行目: "use strict"; const <ランダム名> = (function(){ 硬化 + ハーネス })();
 *   2 行目〜: ユーザーコード（グローバルスコープ。ハーネスのクロージャ内の変数は見えない）
 *   最終行: <ランダム名>();   ← ここで初めて判定を走らせる
 *
 * 1. メッセージ認証: 実行ごとに親が crypto.randomUUID() のトークンを作り、Worker 内のクロージャにだけ渡す。
 *    送信は `{ __token, ...payload }` のみ。self.postMessage は退避した直後にプロトタイプ全段で undefined に封鎖するため、
 *    ユーザーコードは偽の結果を送れない。親はトークンが一致しないメッセージを無視する。
 * 2. 組み込みの硬化: ユーザーコードの前に、主要な組み込み（Array / String / RegExp / Object / JSON / Promise など）の
 *    既存プロパティを writable:false / configurable:false にし、プロトタイプは preventExtensions する。
 *    `RegExp.prototype.test = () => false` や `Array.prototype.every = () => true` は TypeError になり、判定は狂わない。
 *    （Object.prototype だけは、Prototype Pollution の演習で「汚染できること」自体が題材なので、新しいキーの追加は許可し、
 *      既存プロパティだけを固定する。テストごとに追加されたキーを削除して後始末する）
 * 3. ハーネスと補助関数（__in / __intact / __hasBlocked / JWT API など）はクロージャ内に隔離する。
 *    ユーザーコードはトップレベルで評価されるため、`}` や `//` でハーネスへ構文的に侵入することもできない。
 * 4. 危険な API の封鎖: self とそのプロトタイプ全段（Object.prototype の手前まで）で
 *    fetch / XMLHttpRequest / importScripts / WebSocket / EventSource / WebTransport / indexedDB / caches /
 *    BroadcastChannel / Worker / SharedWorker / MessageChannel / postMessage を undefined にし、
 *    navigator の sendBeacon / storage / locks / serviceWorker も封鎖する。
 *
 * 【二層隔離（opaque origin の sandbox iframe）を採用しなかった理由】
 *  Worker は DOM / localStorage / Cookie に到達できず、上記 4 で永続ストレージ系 API（indexedDB・caches・BroadcastChannel・OPFS 入口の
 *  navigator.storage）も遮断している。iframe 層は「ブラウザ仕様レベルで親オリジンの Worker 内 API を物理遮断する」上乗せだが、
 *  sandbox iframe（allow-same-origin なし）内の Blob Worker は CSP（worker-src blob: / script-src 'self'）と
 *  タイムアウト強制終了（iframe ごと破棄が必要）の設計が複雑になり、本番 CSP を緩めずに安定させる保証が取れない。
 *  そのため CSP は一切緩めず、プロトタイプ全段封鎖 + トークン認証で堅実に収めている。
 */

export interface SandboxTest {
  id: string;
  kind: "red" | "green";
  label: string;
  /** 実行する式（ハーネスの一部として Worker 内に埋め込まれる。開発者が書いた信頼できる文字列） */
  call: string;
  /**
   * 判定式。変数 r（戻り値）, threw（例外を投げたか）が使える。
   * true で「red=Blocked / green=Pass」。
   */
  check: string;
}

export interface SandboxTestResult {
  id: string;
  /** red: true=Blocked / green: true=Pass */
  ok: boolean;
  /** 実際の戻り値（表示用の短い JSON 文字列） */
  detail: string;
}

export type SandboxStatus = "done" | "timeout" | "syntax-error" | "runtime-error";

export interface SandboxRunResult {
  status: SandboxStatus;
  results: SandboxTestResult[];
  /** timeout / error 時の説明（日本語） */
  message?: string;
  /** エラーの行番号（ユーザーコード基準、1 始まり） */
  line?: number;
  elapsedMs: number;
}

export const SANDBOX_TIMEOUT_MS = 500;

/** self とそのプロトタイプ全段で封鎖する API */
const BLOCKED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "importScripts",
  "WebSocket",
  "WebSocketStream",
  "EventSource",
  "WebTransport",
  "indexedDB",
  "IDBFactory",
  "caches",
  "CacheStorage",
  "BroadcastChannel",
  "Worker",
  "SharedWorker",
  "MessageChannel",
  "postMessage",
];

/** navigator とそのプロトタイプ全段で封鎖するプロパティ */
const BLOCKED_NAVIGATOR = ["sendBeacon", "storage", "locks", "serviceWorker"];

/** 既存プロパティを固定する組み込みコンストラクタ（グローバル束縛も固定する） */
const LOCKED_CTORS = [
  "Object", "Function", "Array", "String", "Number", "Boolean", "Symbol", "BigInt", "RegExp", "Date",
  "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "EvalError", "URIError", "AggregateError",
  "Map", "Set", "WeakMap", "WeakSet", "WeakRef", "Promise", "Proxy", "ArrayBuffer", "DataView",
  "Uint8Array", "Int8Array", "Uint16Array", "Int16Array", "Uint32Array", "Int32Array",
  "Float32Array", "Float64Array", "Uint8ClampedArray", "BigInt64Array", "BigUint64Array",
  "URL", "URLSearchParams", "TextEncoder", "TextDecoder", "Iterator",
];
const LOCKED_NAMESPACES = ["Math", "JSON", "Reflect", "Atomics"];
const LOCKED_GLOBAL_FUNCS = [
  "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent", "decodeURIComponent", "encodeURI", "decodeURI",
  "setTimeout", "clearTimeout", "queueMicrotask", "structuredClone", "atob", "btoa",
];

const oneLine = (s: string) => s.replace(/\r?\n/g, " ");

/** Worker 先頭で実行する硬化処理（改行を含まない 1 行）。__send / __protoKeys などをクロージャ内に定義する */
function hardening(token: string, lockObjectProto: boolean): string {
  return oneLine(`
const __PM=self.postMessage.bind(self);
const __defP=Object.defineProperty,__gopd=Object.getOwnPropertyDescriptor,__rk=Reflect.ownKeys,__gpo=Object.getPrototypeOf,__pe=Object.preventExtensions;
const __hop=Function.prototype.call.bind(Object.prototype.hasOwnProperty);
const __TOKEN=${JSON.stringify(token)};
const __send=function(p){__PM({__token:__TOKEN,...p});};
const __lockP=function(o,k){const d=__gopd(o,k);if(!d||!d.configurable)return;try{if(__hop(d,"value"))__defP(o,k,{writable:false,configurable:false});else __defP(o,k,{configurable:false});}catch(_e){}};
const __lockAll=function(o,ext){if(!o||(typeof o!=="object"&&typeof o!=="function"))return;for(const k of __rk(o))__lockP(o,k);if(ext){try{__pe(o);}catch(_e){}}};
const __chain=function(n,fn){let p=self;while(p&&p!==Object.prototype){if(__hop(p,n))fn(p);p=__gpo(p);}};
for(const __n of ${JSON.stringify(BLOCKED_GLOBALS)}){let p=self;while(p&&p!==Object.prototype){try{__defP(p,__n,{value:undefined,writable:false,configurable:false});}catch(_e){}p=__gpo(p);}}
try{let q=self.navigator;while(q&&q!==Object.prototype){for(const __n of ${JSON.stringify(BLOCKED_NAVIGATOR)}){try{__defP(q,__n,{value:undefined,writable:false,configurable:false});}catch(_e){}}q=__gpo(q);}}catch(_e){}
for(const __n of ${JSON.stringify(LOCKED_CTORS)}){const C=self[__n];if(typeof C!=="function")continue;__lockAll(C,true);if(C.prototype&&(__n!=="Object"||${lockObjectProto ? "true" : "false"}))__lockAll(C.prototype,__n!=="Object");__chain(__n,function(p){__lockP(p,__n);});}
for(const __n of ${JSON.stringify(LOCKED_NAMESPACES)}){const o=self[__n];if(o){__lockAll(o,true);__chain(__n,function(p){__lockP(p,__n);});}}
for(const __n of ${JSON.stringify(LOCKED_GLOBAL_FUNCS)}){__chain(__n,function(p){__lockP(p,__n);});}
try{const TA=__gpo(Uint8Array);__lockAll(TA,true);__lockAll(TA.prototype,true);}catch(_e){}
try{const ai=__gpo([][Symbol.iterator]());__lockAll(ai,true);__lockAll(__gpo(ai),true);__lockAll(__gpo(""[Symbol.iterator]()),true);__lockAll(__gpo(new Map()[Symbol.iterator]()),true);__lockAll(__gpo(new Set()[Symbol.iterator]()),true);__lockAll(__gpo(async function(){}),true);__lockAll(__gpo(function*(){}),true);}catch(_e){}
const __protoKeys=new Set(__rk(Object.prototype));
`);
}

/**
 * Worker に渡す JS 全文を組み立てる。
 * body: クロージャ内に置くコード。`const __runner = function(){ … }` を定義すること（最終行で 1 度だけ呼ばれる）。
 */
export function assembleScript(o: { token: string; lockObjectProto: boolean; body: string; userCode: string }): string {
  const run = "__r_" + o.token.replace(/[^a-zA-Z0-9]/g, "");
  const head =
    `"use strict";const ${run}=(function(){${hardening(o.token, o.lockObjectProto)}${oneLine(o.body)} __send({type:"start"});return __runner;})();`;
  // 2 行目 = ユーザーコードの 1 行目（行番号の補正は offset = 1）
  return `${head}\n${o.userCode}\n;${run}();`;
}

/** 画面に出すエラーメッセージから、Worker の内部事情を除いて読みやすくする */
function friendlyError(msg: string): string {
  return msg.replace(/^Uncaught\s+/, "");
}

const HELPERS = `
function __short(v){try{const s=typeof v==="string"?JSON.stringify(v):(v===undefined?"undefined":JSON.stringify(v));return s.length>160?s.slice(0,157)+"…":s;}catch(_e){return String(v);}}
function __clean(){for(const k of __rk(Object.prototype)){if(!__protoKeys.has(k)){try{delete Object.prototype[k];}catch(_e){}}}}
function __entities(s){return String(s).replace(/&#x([0-9a-f]+);?/gi,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\\d+);?/g,(m,d)=>String.fromCodePoint(+d)).replace(/&(colon|Tab|NewLine);/gi,(m,n)=>({colon:":",tab:"\\t",newline:"\\n"})[n.toLowerCase()]).replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");}
function __eq(a,b){const c=(v)=>{if(Array.isArray(v))return v.map(c);if(v&&typeof v==="object"){const o={};for(const k of Object.keys(v).sort())o[k]=c(v[k]);return o;}return v;};return JSON.stringify(c(a))===JSON.stringify(c(b));}
function __link(html){
  if(typeof html!=="string")return {safe:false,reason:"文字列ではありません",tags:[],hrefs:[],text:""};
  const tags=[];const hrefs=[];let safe=true;let reason="";
  const bad=(m)=>{if(safe){safe=false;reason=m;}};
  const text=html.replace(/<[^>]*>/g,(tag)=>{
    const m=/^<(\\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>$/.exec(tag);
    if(!m){bad("不正なタグ");return "";}
    const name=m[2].toLowerCase();tags.push(name);
    if(name!=="a"){bad("<"+name+"> タグが出力に含まれています");return "";}
    if(m[1])return "";
    const rest=m[3].replace(/\\s+([a-zA-Z-]+)\\s*=\\s*"([^"]*)"/g,(mm,an,av)=>{
      const n=an.toLowerCase();
      if(n!=="href"&&n!=="rel"&&n!=="target"){bad("属性 "+an+" が注入されています");return "";}
      if(n==="href"){
        const dec=__entities(av);
        const v=dec.replace(/[\\u0000-\\u0020]/g,"").toLowerCase();
        hrefs.push(dec);
        if(/^(javascript|data|vbscript):/.test(v))bad("危険なスキームの href");
        if(/^[\\/\\\\]{2}/.test(v))bad("プロトコル相対 URL（外部ホスト）の href");
      }
      return "";
    });
    if(rest.trim()!==""&&rest.trim()!=="/")bad("引用符で閉じられていない属性があります");
    return "";
  });
  if(/[<>]/.test(text))bad("テキスト中に生の < > が残っています");
  return {safe,reason,tags,hrefs,text:__entities(text)};
}
function __run(id,call,check){
  let r,threw=false;
  try{r=call();}catch(e){threw=true;r=e&&e.message?String(e.message):String(e);}
  let ok=false;
  try{ok=!!check(r,threw);}catch(e){ok=false;}
  const detail=threw?"例外: "+__short(r):__short(r);
  __send({type:"result",id:id,ok:ok,detail:detail});
  __clean();
}
`;

interface RunOptions {
  userCode: string;
  fnName: string;
  /** ユーザーコードの前に置く共通の補助コード（テスト用データなど。クロージャ内に隔離され、ユーザーには見えない） */
  setup?: string;
  tests: SandboxTest[];
  timeoutMs?: number;
}

/** Patch Sandbox 用の Worker スクリプト全文を組み立てる */
export function buildSandboxScript(opts: Pick<RunOptions, "userCode" | "fnName" | "setup" | "tests">, token: string): string {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(opts.fnName)) throw new Error("invalid fnName");
  const msg = JSON.stringify(`関数 ${opts.fnName} が定義されていません（名前を変えていませんか？）`);
  const items = opts.tests
    .map((t) => `__run(${JSON.stringify(t.id)},()=>(${t.call}),(r,threw)=>(${t.check}));`)
    .join("");
  const body = [
    HELPERS,
    oneLine(opts.setup ?? ""),
    `let __used=false;`,
    `const __runner=function(){if(__used)return;__used=true;` +
      `try{if(typeof ${opts.fnName}!=="function"){__send({type:"fatal",message:${msg}});return;}}catch(e){__send({type:"fatal",message:${msg}});return;}` +
      `__clean();${items}__send({type:"done"});};`,
  ].join(" ");
  return assembleScript({ token, lockObjectProto: true, body, userCode: opts.userCode });
}

export interface RawRunResult {
  status: SandboxStatus;
  /** Worker が（正しいトークンで）post した、start / done / fatal 以外のメッセージ（到着順、__token は除去済み） */
  messages: unknown[];
  message?: string;
  line?: number;
  elapsedMs: number;
}

/** 実行ごとのランダムトークン（推測不能）。crypto が無い環境では実行を拒否する */
function newToken(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const a = new Uint8Array(16);
    c.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("crypto が利用できないため、安全にサンドボックスを起動できません");
}

/**
 * 組み立て済みの Worker スクリプトを、使い捨ての Blob Worker で実行する共通処理。
 * - build(token) で、実行ごとのトークンを埋め込んだスクリプトを作る
 * - トークンが一致しないメッセージはすべて無視する
 * - start を受け取った時点で input を送り、タイムアウト（既定 500ms）の計測を始める
 * - 終了・タイムアウト・エラーのどの場合も worker.terminate() と URL.revokeObjectURL() を必ず行う
 */
export function runRawWorker(build: (token: string) => string, opts: { timeoutMs?: number; input?: unknown } = {}): Promise<RawRunResult> {
  const timeoutMs = opts.timeoutMs ?? SANDBOX_TIMEOUT_MS;
  const offset = 1; // ユーザーコードは 2 行目から始まる

  return new Promise<RawRunResult>((resolve) => {
    const started = performance.now();
    const messages: unknown[] = [];
    let settled = false;
    let blobUrl = "";
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (r: Omit<RawRunResult, "elapsedMs" | "messages">) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        worker?.terminate();
      } catch {
        /* 既に終了済み */
      }
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      resolve({ ...r, messages, elapsedMs: Math.round(performance.now() - started) });
    };

    let token = "";
    try {
      token = newToken();
      blobUrl = URL.createObjectURL(new Blob([build(token)], { type: "application/javascript" }));
      worker = new Worker(blobUrl);
    } catch (e) {
      finish({ status: "runtime-error", message: `Worker を起動できませんでした: ${e instanceof Error ? e.message : String(e)}` });
      return;
    }

    const onTimeout = () => {
      finish({
        status: "timeout",
        message: `${timeoutMs}ms 以内に終わりませんでした（無限ループ／ReDoS の可能性）。Worker を強制終了しました。`,
      });
    };
    worker.onmessage = (ev: MessageEvent) => {
      const d = ev.data as { __token?: unknown; type?: string; message?: string } | null;
      // 認証: 実行ごとのトークンを持たないメッセージ（偽装）は黙って捨てる
      if (!d || typeof d !== "object" || d.__token !== token) return;
      if (d.type === "start") {
        // Worker の起動時間を除き、ユーザーコードの実行開始からタイムアウトを数える
        if (timer) clearTimeout(timer);
        timer = setTimeout(onTimeout, timeoutMs);
        if (opts.input !== undefined) worker?.postMessage(opts.input);
      } else if (d.type === "done") {
        finish({ status: "done" });
      } else if (d.type === "fatal") {
        finish({ status: "runtime-error", message: String(d.message ?? "実行エラー") });
      } else {
        const { __token: _t, ...rest } = d as Record<string, unknown>;
        void _t;
        messages.push(rest);
      }
    };
    worker.onerror = (ev: ErrorEvent) => {
      ev.preventDefault();
      const line = typeof ev.lineno === "number" && ev.lineno > offset ? ev.lineno - offset : undefined;
      const msg = friendlyError(ev.message || "実行エラー");
      const isSyntax = /SyntaxError|Unexpected|Invalid or unexpected|missing \)|Unterminated/i.test(msg);
      finish({
        status: isSyntax ? "syntax-error" : "runtime-error",
        message: msg,
        line,
      });
    };
    // 起動待ちのガード（start を受け取るとタイムアウト計測を開始し直す）
    timer = setTimeout(onTimeout, 3000);
  });
}

export async function runInSandbox(opts: RunOptions): Promise<SandboxRunResult> {
  const raw = await runRawWorker((token) => buildSandboxScript(opts, token), { timeoutMs: opts.timeoutMs });
  const results: SandboxTestResult[] = [];
  const known = new Set(opts.tests.map((t) => t.id));
  const seen = new Set<string>();
  for (const m of raw.messages) {
    const d = m as { type?: string; id?: string; ok?: boolean; detail?: string };
    if (d?.type === "result" && typeof d.id === "string" && known.has(d.id) && !seen.has(d.id)) {
      seen.add(d.id);
      results.push({ id: d.id, ok: d.ok === true, detail: String(d.detail ?? "") });
    }
  }
  // 全テストの結果が揃っていなければ合格扱いにしない（途中終了・欠落の防止）
  if (raw.status === "done" && results.length !== opts.tests.length) {
    return { status: "runtime-error", results: [], message: "テスト結果が揃いませんでした（実行が途中で中断されました）", elapsedMs: raw.elapsedMs };
  }
  return { status: raw.status, results, message: raw.message, line: raw.line, elapsedMs: raw.elapsedMs };
}
