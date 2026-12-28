import { createHash } from 'node:crypto';

/** The only page a stranger ever sees. It is complete in itself: nothing else is served without the passphrase. */
const css = `
:root{color-scheme:light dark}*{box-sizing:border-box;margin:0}
body{min-height:100dvh;display:grid;place-items:center;padding:24px;font:600 18px/1.4 ui-rounded,"SF Pro Rounded","Nunito",system-ui,sans-serif;color:#3a2420;background:#8fb3b0 repeating-linear-gradient(0deg,#0000 0 3px,#fff1 3px 4px) 0 0,#8fb3b0;background-image:repeating-linear-gradient(0deg,rgb(255 255 255/.07) 0 2px,rgb(40 70 70/.06) 2px 4px),repeating-linear-gradient(90deg,rgb(255 255 255/.07) 0 2px,rgb(40 70 70/.06) 2px 4px)}
form{width:min(400px,100%);padding:34px 30px;background:#fbf0d8;border-radius:26px;outline:3px dashed #d98a5c;outline-offset:-12px;box-shadow:0 5px 0 #d8c39a,0 22px 34px rgb(30 50 50/.35);text-align:center}
h1{font-size:34px;line-height:1.05;margin-bottom:8px}p{margin-bottom:18px}
input{width:100%;height:56px;padding:0 16px;font:inherit;color:inherit;border:0;border-radius:14px;background:#fff;box-shadow:inset 0 2px 5px rgb(90 60 30/.35);text-align:center}
input:focus-visible,button:focus-visible{outline:3px solid #2f7f86;outline-offset:3px}
button{width:100%;height:58px;margin-top:14px;font:inherit;font-size:21px;color:#fff;border:0;border-radius:16px;background:#c9502f;box-shadow:0 5px 0 #8f3219,0 10px 14px rgb(60 30 10/.3);cursor:pointer}
button:active{transform:translateY(4px);box-shadow:0 1px 0 #8f3219}
#m{min-height:1.4em;margin:14px 0 0;color:#a52f14}`;
const js = `
const f=document.forms[0],m=document.getElementById('m'),h=new URLSearchParams(location.hash.slice(1));
async function go(k){m.textContent='';try{const r=await fetch('/door',{method:'POST',body:k});
if(r.status===204){h.delete('k');const s=h.toString();history.replaceState(null,'',location.pathname+location.search+(s?'#'+s:''));location.reload();return}
m.textContent=r.status===429?'Too many tries. Wait a minute.':'That is not the word. Try again.'}catch{m.textContent='The town did not answer. Try again.'}}
f.addEventListener('submit',e=>{e.preventDefault();go(f.k.value.trim())});
if(h.get('k'))go(h.get('k'));`;
const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
export const GATE = {
  csp: `default-src 'none'; style-src ${sha(css)}; script-src ${sha(js)}; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  html: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Tuppenny Town</title><style>${css}</style><form><h1>Tuppenny Town</h1><p>Say the magic word to come in.</p><input name="k" type="password" autocomplete="current-password" aria-label="Passphrase" required maxlength="200"><button>Come in</button><p id="m" role="alert"></p></form><script>${js}</script></html>`,
};
