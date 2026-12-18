/* Password lock: media files are AES-GCM encrypted; they are decrypted in the browser after the right password. */
(function(){
  /* Page 1 opened from page 2's "one more surprise" button: a refresh starts the whole surprise again from page 2 */
  if(location.hash === '#from2'){
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if(nav && nav.type === 'reload'){ location.replace(location.origin + '/happy-birthday-b2/'); return; }
  }
  const KEY_STORE = 'bday-key';
  const css = `
#lock *{all:revert;box-sizing:border-box}
#lock{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;
  background:radial-gradient(circle at 30% 20%,#ffd6e7,transparent 55%),radial-gradient(circle at 80% 90%,#d9c9ff,transparent 50%),#fff4f8;
  font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#3a2230;transition:opacity .8s}
#lock.hide{opacity:0;pointer-events:none}
#lock .lk-box{width:min(340px,100%);text-align:center}
#lock .lk-heart{font-size:54px;animation:lkbeat 1.4s ease-in-out infinite}
#lock h1{font:600 1.35rem/1.3 Georgia,serif;margin:14px 0 6px}
#lock p{font-size:.92rem;opacity:.7;margin:0 0 22px}
#lock form{display:flex;gap:8px}
#lock input{flex:1;min-width:0;font-size:1.15rem;letter-spacing:.08em;text-align:center;padding:14px 12px;border-radius:14px;border:1.5px solid #e9b7cb;background:#fff;color:#3a2230;outline:none}
#lock input:focus{border-color:#e8457a;box-shadow:0 0 0 4px #e8457a22}
#lock button{font-size:1.2rem;width:54px;border:none;border-radius:14px;background:#e8457a;color:#fff;cursor:pointer}
#lock .lk-err{color:#c2185b;font-size:.85rem;min-height:1.3em;margin-top:12px}
#lock .lk-bar{height:4px;border-radius:4px;background:#f2d3df;margin-top:18px;overflow:hidden;display:none}
#lock .lk-bar i{display:block;height:100%;width:0;background:#e8457a;transition:width .2s}
#lock.loading form,#lock.loading .lk-err{display:none}#lock.loading .lk-bar{display:block}
#lock.shake .lk-box{animation:lkshake .4s}
@keyframes lkbeat{50%{transform:scale(1.15)}}
@keyframes lkshake{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const ov = document.createElement('div'); ov.id = 'lock';
  ov.innerHTML = '<div class="lk-box"><div class="lk-heart">💗</div><h1>This surprise is just for you</h1><p>Enter the password to open it</p>' +
    '<form autocomplete="off"><input type="password" aria-label="password" placeholder="password" autocapitalize="off" autocorrect="off" spellcheck="false" autofocus><button aria-label="open">→</button></form>' +
    '<div class="lk-err"></div><div class="lk-bar"><i></i></div></div>';
  document.body.appendChild(ov);
  const inp = ov.querySelector('input'), err = ov.querySelector('.lk-err'), bar = ov.querySelector('.lk-bar i');

  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const BLOB = {};
  let man, key;

  async function derive(pw){
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:b64(man.salt), iterations:man.iter}, base, 256);
    return new Uint8Array(bits);
  }
  const imp = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  async function dec(buf){ const u = new Uint8Array(buf); return crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(0,12)}, key, u.slice(12)); }
  async function tryKey(raw){ key = await imp(raw); try{ await dec(b64(man.check)); return true }catch(e){ return false } }

  async function load(path){
    const m = man.files[path];
    const r = await fetch(m.f); if(!r.ok) throw new Error(path);
    const url = URL.createObjectURL(new Blob([await dec(await r.arrayBuffer())], {type:m.t}));
    BLOB[path] = url;
    if(m.t.startsWith('image/')) document.documentElement.style.setProperty('--em-' + path.replace(/[^a-z0-9]/gi, '-'), 'url("' + url + '")');
    return url;
  }
  function swap(el){
    for(const a of ['src','poster']){
      const d = el.getAttribute('data-e' + a);
      if(d && BLOB[d]){ el.setAttribute(a, BLOB[d]); el.removeAttribute('data-e' + a);
        if(a === 'src' && el.tagName === 'VIDEO'){ const r = el.getBoundingClientRect();
          if(el.muted && r.bottom > 0 && r.top < innerHeight) el.play().catch(()=>{}); } }
    }
  }
  const sweep = root => { if(root.matches && root.matches('[data-esrc],[data-eposter]')) swap(root); root.querySelectorAll && root.querySelectorAll('[data-esrc],[data-eposter]').forEach(swap); };

  /* JS that sets el.src = 'media/..' directly gets the decrypted copy */
  for(const P of [HTMLImageElement.prototype, HTMLMediaElement.prototype]){
    const d = Object.getOwnPropertyDescriptor(P, 'src');
    Object.defineProperty(P, 'src', {configurable:true, get(){ return d.get.call(this) }, set(v){ d.set.call(this, (typeof v === 'string' && BLOB[v]) || v) }});
  }

  async function open(raw){
    ov.classList.add('loading');
    try{ localStorage.setItem(KEY_STORE, btoa(String.fromCharCode(...raw))) }catch(e){}
    const paths = Object.keys(man.files), early = t => t.startsWith('image/') || t.startsWith('audio/'), imgs = paths.filter(p => early(man.files[p].t)), vids = paths.filter(p => !early(man.files[p].t));
    let done = 0, i = 0;
    await Promise.all(Array.from({length:6}, async () => { while(i < imgs.length){ const p = imgs[i++]; try{ await load(p) }catch(e){} bar.style.width = (++done / imgs.length * 100) + '%'; } }));
    sweep(document);
    new MutationObserver(ms => ms.forEach(m => { m.addedNodes.forEach(n => n.nodeType === 1 && sweep(n)); if(m.type === 'attributes') swap(m.target); }))
      .observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['data-esrc','data-eposter']});
    document.querySelectorAll('script[type="text/x-locked"]').forEach(s => { const n = document.createElement('script'); n.textContent = s.textContent; s.replaceWith(n); });
    scrollTo(0,0);
    ov.classList.add('hide'); setTimeout(() => ov.remove(), 900);
    for(const p of vids){ try{ await load(p); sweep(document) }catch(e){} }
  }

  ov.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    const pw = inp.value.trim(); if(!pw) return;
    const raw = await derive(pw);
    if(!(await tryKey(raw))){ err.textContent = 'Wrong password, try again 💭'; ov.classList.remove('shake'); void ov.offsetWidth; ov.classList.add('shake'); inp.select(); return; }
    open(raw);
  });

  fetch('e/manifest.json').then(r => r.json()).then(async m => {
    man = m;
    const saved = localStorage.getItem(KEY_STORE);
    if(saved){ const raw = b64(saved); if(await tryKey(raw)) return open(raw); localStorage.removeItem(KEY_STORE); }
    inp.focus();
  }).catch(() => { err.textContent = 'Could not load. Check your internet and refresh.'; });
})();
