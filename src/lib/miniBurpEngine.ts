/**
 * ブラウザ内のモック HTTP サーバー（Mini Burp 用）。
 * サーバーとは一切通信しない。「ハンドラのコード」と「リクエスト」を使い捨ての Blob Worker に渡し、
 * その場でレスポンスを組み立てて返す。eval / new Function は使わない（本番 CSP に 'unsafe-eval' は無い）。
 */
import { assembleScript, runRawWorker, type SandboxStatus } from "@/lib/sandboxRunner";

export interface HttpRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string;
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export type BurpMode = "seq" | "race";

export interface BurpRunResult {
  status: SandboxStatus;
  responses: HttpResponse[];
  /** ハンドラ実行後のモック DB（次のリクエストへ引き継ぐ） */
  state: Record<string, unknown>;
  message?: string;
  line?: number;
  elapsedMs: number;
}

/** デモ用の署名鍵（本物の秘密ではない。教材内でのみ使う） */
export const DEMO_JWT_SECRET = "secverify-demo-hs256-secret";

/** SHA-256 / HMAC / base64url / JWT（同期実装）。Node でのトークン生成テストにも使う */
export const JWT_LIB_SRC = String.raw`
function __sha256(msg){
  const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const l=msg.length;const n=((l+9+63)>>6)<<6;const b=new Uint8Array(n);b.set(msg);b[l]=0x80;
  const dv=new DataView(b.buffer);dv.setUint32(n-4,(l*8)>>>0);dv.setUint32(n-8,Math.floor(l*8/0x100000000));
  const w=new Uint32Array(64);
  for(let o=0;o<n;o+=64){
    for(let i=0;i<16;i++)w[i]=dv.getUint32(o+i*4);
    for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];const s0=((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3);const s1=((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
    let a=H[0],bb=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(let i=0;i<64;i++){
      const S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));const ch=(e&f)^(~e&g);const t1=(h+S1+ch+K[i]+w[i])>>>0;
      const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));const mj=(a&bb)^(a&c)^(bb&c);const t2=(S0+mj)>>>0;
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=bb;bb=a;a=(t1+t2)>>>0;
    }
    H[0]+=a;H[1]+=bb;H[2]+=c;H[3]+=d;H[4]+=e;H[5]+=f;H[6]+=g;H[7]+=h;
  }
  const out=new Uint8Array(32);const ov=new DataView(out.buffer);for(let i=0;i<8;i++)ov.setUint32(i*4,H[i]);return out;
}
function __hmac(key,msg){
  if(key.length>64)key=__sha256(key);
  const ip=new Uint8Array(64+msg.length),op=new Uint8Array(96);
  for(let i=0;i<64;i++){const k=i<key.length?key[i]:0;ip[i]=k^0x36;op[i]=k^0x5c;}
  ip.set(msg,64);op.set(__sha256(ip),64);return __sha256(op);
}
function __b64u(bytes){let s="";for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function __b64uDec(str){const p=String(str).replace(/-/g,"+").replace(/_/g,"/");const bin=atob(p+"=".repeat((4-p.length%4)%4));const o=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)o[i]=bin.charCodeAt(i);return o;}
const __enc=new TextEncoder(),__dec=new TextDecoder();
const __jwtApi={
  sign:function(payload,secret){const h=__b64u(__enc.encode(JSON.stringify({alg:"HS256",typ:"JWT"})));const p=__b64u(__enc.encode(JSON.stringify(payload)));return h+"."+p+"."+__b64u(__hmac(__enc.encode(secret),__enc.encode(h+"."+p)));},
  decode:function(token){try{const p=String(token).split(".");if(p.length!==3)return null;return {header:JSON.parse(__dec.decode(__b64uDec(p[0]))),payload:JSON.parse(__dec.decode(__b64uDec(p[1]))),signature:p[2]};}catch(e){return null;}},
  verify:function(token,secret,opts){
    const algs=opts&&Array.isArray(opts.algorithms)?opts.algorithms:null;
    if(!algs)throw new Error("verify には algorithms（許可するアルゴリズム）を指定してください");
    const p=String(token).split(".");if(p.length!==3)throw new Error("malformed token");
    let header,payload;try{header=JSON.parse(__dec.decode(__b64uDec(p[0])));payload=JSON.parse(__dec.decode(__b64uDec(p[1])));}catch(e){throw new Error("malformed token");}
    if(!algs.includes(header.alg))throw new Error("alg not allowed: "+header.alg);
    if(header.alg==="none")return payload;
    if(header.alg!=="HS256")throw new Error("unsupported alg");
    if(__b64u(__hmac(__enc.encode(secret),__enc.encode(p[0]+"."+p[1])))!==p[2])throw new Error("invalid signature");
    return payload;
  }
};
`;

const BURP_RUNTIME = String.raw`
const __SECRET=${JSON.stringify(DEMO_JWT_SECRET)};
const __own=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k);
const __clone=(v)=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const __tick=()=>new Promise((r)=>setTimeout(r,0));
function __json(status,obj,headers){return {status:status,headers:Object.assign({"content-type":"application/json"},headers||{}),body:JSON.stringify(obj)};}
function __tableApi(state,name){
  const t=state.tables&&__own(state.tables,name)?state.tables[name]:null;
  return {
    get:async function(id){await __tick();return t&&__own(t,String(id))?__clone(t[String(id)]):undefined;},
    put:async function(id,v){await __tick();if(t)t[String(id)]=__clone(v);},
    list:async function(){await __tick();return t?Object.keys(t).map(function(k){return __clone(t[k]);}):[];}
  };
}
function __norm(p){const out=[];const abs=String(p).charAt(0)==="/";for(const s of String(p).split("/")){if(s===""||s===".")continue;if(s===".."){out.pop();continue;}out.push(s);}return (abs?"/":"")+out.join("/");}
const __pathApi={normalize:__norm,resolve:function(base,p){p=String(p);return p.charAt(0)==="/"?__norm(p):__norm(String(base)+"/"+p);},basename:function(p){const a=String(p).split("/").filter(Boolean);return a.length?a[a.length-1]:"";}};
function __filesApi(state){return {read:async function(p){await __tick();const k=__norm(p);return __own(state.files,k)?String(state.files[k]):null;}};}
function __httpApi(state){return {get:async function(url){await __tick();let u;try{u=new URL(String(url));}catch(e){return {status:0,body:"invalid url"};}
  const net=state.network||{};const href=u.href;let best="";for(const k of Object.keys(net)){if(href.indexOf(k)===0&&k.length>best.length)best=k;}
  return best?{status:200,body:String(net[best])}:{status:502,body:"unreachable"};}};}
function __makeDb(state){
  return {
    table:function(name){return __tableApi(state,String(name));},
    invoices:{get:async function(id){await __tick();return __own(state.invoices,String(id))?__clone(state.invoices[String(id)]):undefined;}},
    coupons:{
      get:async function(code){await __tick();return __own(state.coupons,code)?__clone(state.coupons[code]):undefined;},
      markUsed:async function(code){await __tick();if(__own(state.coupons,code))state.coupons[code].used=true;},
      claim:async function(code){if(!__own(state.coupons,code)||state.coupons[code].used)return false;state.coupons[code].used=true;return true;}
    },
    users:{
      get:async function(id){await __tick();return __own(state.users,id)?__clone(state.users[id]):undefined;},
      addBalance:async function(id,amt){await __tick();if(__own(state.users,id))state.users[id].balance+=amt;}
    }
  };
}
let __used=false;
const __runner=function(){
  if(__used)return;__used=true;
  if(typeof handle!=="function"){__send({type:"fatal",message:"関数 handle(req, ctx) が定義されていません"});return;}
  self.onmessage=async function(ev){
    const inp=ev.data;const state=inp.state||{};const db=__makeDb(state);
    const run=async function(r){
      const headers={};for(const k of Object.keys(r.headers||{}))headers[k.toLowerCase()]=String(r.headers[k]);
      const req={method:String(r.method||"GET").toUpperCase(),path:String(r.path||"/"),headers:headers,body:String(r.body||"")};
      let parsed;try{parsed=req.body?JSON.parse(req.body):undefined;}catch(e){parsed=undefined;}
      req.json=parsed;
      const sid=/(?:^|;\s*)session=([^;]*)/.exec(headers["cookie"]||"");
      const session=sid&&__own(state.sessions,sid[1])?__clone(state.sessions[sid[1]]):null;
      const ctx={db:db,session:session,json:__json,jwt:__jwtApi,secret:__SECRET,files:__filesApi(state),http:__httpApi(state),path:__pathApi};
      try{
        const res=await handle(req,ctx);
        if(!res||typeof res.status!=="number")return __json(500,{error:"handle() は ctx.json(status, body) の戻り値を返してください"});
        return {status:res.status,headers:res.headers||{},body:typeof res.body==="string"?res.body:JSON.stringify(res.body)};
      }catch(e){return __json(500,{error:"ハンドラ内で例外: "+(e&&e.message?e.message:String(e))});}
    };
    let responses;
    if(inp.mode==="race"){responses=await Promise.all(inp.requests.map(run));}
    else{responses=[];for(const r of inp.requests)responses.push(await run(r));}
    try{__send({type:"burp",responses:__clone(responses),state:__clone(state)});}catch(e){__send({type:"fatal",message:"レスポンスを送信できませんでした"});return;}
    __send({type:"done"});
  };
};
`;

/** Worker 全文（1 行目 = 硬化 + ライブラリ + ランタイムをクロージャ内に隔離、2 行目以降 = ユーザーのハンドラ） */
export function buildBurpScript(handlerCode: string, token: string): string {
  const lib = JWT_LIB_SRC.replace(/\n/g, " ");
  return assembleScript({ token, lockObjectProto: false, body: lib + " " + BURP_RUNTIME, userCode: handlerCode });
}

export async function runHandler(opts: {
  handlerCode: string;
  state: Record<string, unknown>;
  requests: HttpRequest[];
  mode: BurpMode;
}): Promise<BurpRunResult> {
  const raw = await runRawWorker((token) => buildBurpScript(opts.handlerCode, token), {
    input: { state: opts.state, requests: opts.requests, mode: opts.mode },
  });
  const msg = raw.messages.find((m) => (m as { type?: string })?.type === "burp") as
    | { responses: HttpResponse[]; state: Record<string, unknown> }
    | undefined;
  if (raw.status === "done" && msg) {
    return { status: "done", responses: msg.responses, state: msg.state, elapsedMs: raw.elapsedMs };
  }
  return {
    status: raw.status === "done" ? "runtime-error" : raw.status,
    responses: [],
    state: opts.state,
    message: raw.message ?? "レスポンスを受け取れませんでした",
    line: raw.line,
    elapsedMs: raw.elapsedMs,
  };
}

/* ------------------------------- 表示・編集用ユーティリティ ------------------------------- */

export function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i <= 0) continue;
    const name = line.slice(0, i).trim();
    if (!name || name === "__proto__") continue;
    out[name] = line.slice(i + 1).trim();
  }
  return out;
}

export function formatHeaders(h: Record<string, string>): string {
  return Object.keys(h)
    .map((k) => `${k}: ${h[k]}`)
    .join("\n");
}

const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  500: "Internal Server Error",
};

export function formatResponse(r: HttpResponse): string {
  const head = `HTTP/1.1 ${r.status} ${STATUS_TEXT[r.status] ?? ""}`.trimEnd();
  let body = r.body;
  try {
    body = JSON.stringify(JSON.parse(r.body), null, 2);
  } catch {
    /* JSON 以外はそのまま */
  }
  return `${head}\n${formatHeaders(r.headers)}\n\n${body}`;
}

export function summarizeRequest(r: HttpRequest): string {
  return `${r.method} ${r.path}`;
}

export function parseJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

/* ---- JWT 編集用（画面側。署名の検証は行わず、組み立てだけ） ---- */

export function b64urlEncodeText(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecodeText(s: string): string | null {
  try {
    const p = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(p + "=".repeat((4 - (p.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

export function splitJwt(token: string): { header: string; payload: string; signature: string } | null {
  const p = token.split(".");
  if (p.length !== 3) return null;
  const header = b64urlDecodeText(p[0]);
  const payload = b64urlDecodeText(p[1]);
  if (header === null || payload === null) return null;
  return { header, payload, signature: p[2] };
}

export function joinJwt(headerJson: string, payloadJson: string, signature: string): string {
  return `${b64urlEncodeText(headerJson)}.${b64urlEncodeText(payloadJson)}.${signature}`;
}
