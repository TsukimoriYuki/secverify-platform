/**
 * 使い捨て Blob Worker による隔離実行エンジン。
 * - eval / new Function は使わない（本番 CSP に 'unsafe-eval' は無い）。
 *   ユーザーコードとハーネスを 1 本の JS 文字列に結合し、Blob URL の Worker として実行する。
 * - Worker 先頭で fetch / XMLHttpRequest / importScripts / WebSocket / EventSource などを無効化し、外部通信を遮断する。
 * - 実行ごとにタイムアウト（既定 500ms）。超過したら worker.terminate() し、無限ループ・ReDoS の可能性として返す。
 * - 終了時は必ず terminate() と URL.revokeObjectURL() を行う。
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

const BLOCKED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "importScripts",
  "WebSocket",
  "EventSource",
  "Worker",
  "SharedWorker",
  "indexedDB",
  "caches",
  "BroadcastChannel",
];

/** 先頭 1 行（改行を含めない）。行番号のずれを PRELUDE_LINES で補正する */
export function buildPrelude(): string {
  const names = JSON.stringify(BLOCKED_GLOBALS);
  return (
    `"use strict";const __post=self.postMessage.bind(self);__post({type:"start"});` +
    `for(const __n of ${names}){try{Object.defineProperty(self,__n,{value:undefined,writable:false,configurable:false});}catch(_e){}}` +
    `try{if(self.navigator){Object.defineProperty(self.navigator,"sendBeacon",{value:undefined});}}catch(_e){}`
  );
}

/** 画面に出すエラーメッセージから、Worker の内部事情を除いて読みやすくする */
function friendlyError(msg: string): string {
  return msg.replace(/^Uncaught\s+/, "");
}

function harness(tests: SandboxTest[], fnName: string): string {
  const items = tests
    .map(
      (t) =>
        `__run(${JSON.stringify(t.id)},()=>(${t.call}),(r,threw)=>(${t.check}));`
    )
    .join("\n");
  return `
;(function(){
const __protoKeys=new Set(Object.getOwnPropertyNames(Object.prototype));
function __clean(){for(const k of Object.getOwnPropertyNames(Object.prototype)){if(!__protoKeys.has(k)){try{delete Object.prototype[k];}catch(_e){}}}}
function __short(v){try{const s=typeof v==="string"?JSON.stringify(v):(v===undefined?"undefined":JSON.stringify(v));return s.length>160?s.slice(0,157)+"…":s;}catch(_e){return String(v);}}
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
      if(n==="href"){const v=__entities(av).replace(/[\\u0000-\\u0020]/g,"").toLowerCase();hrefs.push(__entities(av));if(/^(javascript|data|vbscript):/.test(v))bad("危険なスキームの href");}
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
  __post({type:"result",id:id,ok:ok,detail:detail});
  __clean();
}
try{
  if(typeof ${fnName}!=="function"){__post({type:"fatal",message:"関数 ${fnName} が定義されていません（名前を変えていませんか？）"});return;}
}catch(e){__post({type:"fatal",message:"関数 ${fnName} が定義されていません（名前を変えていませんか？）"});return;}
${items}
__post({type:"done"});
})();
`;
}

interface RunOptions {
  userCode: string;
  fnName: string;
  /** ユーザーコードの前に置く共通の補助コード（テスト用データなど。ユーザーには見えない） */
  setup?: string;
  tests: SandboxTest[];
  timeoutMs?: number;
}

/** Worker に渡す JS 全文を組み立てる（1 行目 = 無効化処理 + 共通ヘルパー、2 行目以降 = ユーザーコード） */
export function buildSandboxScript(opts: Pick<RunOptions, "userCode" | "fnName" | "setup" | "tests">): string {
  const setup = (opts.setup ?? "").replace(/\n/g, " ");
  return `${buildPrelude()}${setup}\n${opts.userCode}\n${harness(opts.tests, opts.fnName)}`;
}

export interface RawRunResult {
  status: SandboxStatus;
  /** Worker が post した、start / done / fatal 以外のメッセージ（到着順） */
  messages: unknown[];
  message?: string;
  line?: number;
  elapsedMs: number;
}

/**
 * 組み立て済みの Worker スクリプトを、使い捨ての Blob Worker で実行する共通処理。
 * - start を受け取った時点で input を送り、タイムアウト（既定 500ms）の計測を始める
 * - 終了・タイムアウト・エラーのどの場合も worker.terminate() と URL.revokeObjectURL() を必ず行う
 */
export function runRawWorker(script: string, opts: { timeoutMs?: number; input?: unknown } = {}): Promise<RawRunResult> {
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

    try {
      blobUrl = URL.createObjectURL(new Blob([script], { type: "application/javascript" }));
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
      const d = ev.data as { type?: string; message?: string } | null;
      if (d?.type === "start") {
        // Worker の起動時間を除き、ユーザーコードの実行開始からタイムアウトを数える
        if (timer) clearTimeout(timer);
        timer = setTimeout(onTimeout, timeoutMs);
        if (opts.input !== undefined) worker?.postMessage(opts.input);
      } else if (d?.type === "done") {
        finish({ status: "done" });
      } else if (d?.type === "fatal") {
        finish({ status: "runtime-error", message: String(d.message ?? "実行エラー") });
      } else {
        messages.push(ev.data);
      }
    };
    worker.onerror = (ev: ErrorEvent) => {
      ev.preventDefault();
      const line = typeof ev.lineno === "number" && ev.lineno > offset ? ev.lineno - offset : undefined;
      const msg = friendlyError(ev.message || "実行エラー");
      const isSyntax = /SyntaxError|Unexpected|Invalid or unexpected|missing \)|Unterminated/i.test(msg);
      finish({
        status: isSyntax ? "syntax-error" : "runtime-error",
        message: isSyntax ? `構文エラー: ${msg}` : `実行時エラー: ${msg}`,
        line,
      });
    };
    // 起動待ちのガード（start を受け取るとタイムアウト計測を開始し直す）
    timer = setTimeout(onTimeout, 3000);
  });
}

export async function runInSandbox(opts: RunOptions): Promise<SandboxRunResult> {
  const raw = await runRawWorker(buildSandboxScript(opts), { timeoutMs: opts.timeoutMs });
  const results: SandboxTestResult[] = [];
  for (const m of raw.messages) {
    const d = m as { type?: string; id?: string; ok?: boolean; detail?: string };
    if (d?.type === "result" && typeof d.id === "string") results.push({ id: d.id, ok: d.ok === true, detail: String(d.detail ?? "") });
  }
  return { status: raw.status, results, message: raw.message, line: raw.line, elapsedMs: raw.elapsedMs };
}
