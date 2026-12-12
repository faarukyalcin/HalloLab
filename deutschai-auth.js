/* Maya account UI and local-first, account-scoped cloud state. */
(() => {
  'use strict';
  const avatarThemes=[['#6655ce','#c395ff'],['#176b92','#70dbe8'],['#b14c83','#ffb4b9'],['#2d856f','#94e0b5'],['#b76b36','#ffd18c'],['#414c9b','#9fb9ff']];
  function mayaAvatar(seed,choice){
    const hash=Array.from(String(seed||'maya')).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);
    const index=Number.isInteger(choice)?choice:hash%avatarThemes.length;
    const [a,b]=avatarThemes[index%avatarThemes.length];
    const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const c=canvas.getContext('2d');
    const g=c.createLinearGradient(0,0,160,160);g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(0,0,160,160);
    c.fillStyle='#ffffff24';c.beginPath();c.arc(132,20,65,0,Math.PI*2);c.fill();c.beginPath();c.arc(12,150,48,0,Math.PI*2);c.fill();
    c.fillStyle='#ffffffb8';c.beginPath();c.arc(80,62,27,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(80,145,51,49,0,0,Math.PI*2);c.fill();
    c.strokeStyle='#ffffff8c';c.lineWidth=3;c.beginPath();c.arc(80,80,72,0,Math.PI*2);c.stroke();
    return canvas.toDataURL('image/jpeg',.87);
  }

  const origin = String(window.DEUTSCHAI_API_URL || '').replace(/\/$/, '');
  const get = localStorage.getItem.bind(localStorage);
  const put = localStorage.setItem.bind(localStorage);
  const del = localStorage.removeItem.bind(localStorage);
  const authKey = 'deutschai:auth:v2';
  const usernameKey = 'deutschai:last-username';
  const rememberKey = 'deutschai:remember-login';
  if(get(rememberKey)!=='1')del(usernameKey);
  const rememberUsername = name => {
    if(typeof name==='string'&&/^[a-zA-Z0-9_]{3,32}$/.test(name))put(usernameKey,name);
  };
  const persistentKey='deutschai:remembered-session:v1';
  const clearSession=()=>{sessionStorage.removeItem(authKey);del(persistentKey);del(authKey)};
  let auth=null;
  const validSession=s=>!!(s?.token&&s?.user?.id)&&(!s.expiresAt||s.expiresAt>Date.now());
  const parseSession=raw=>{try{return JSON.parse(raw||'null')}catch{return null}};
  const saveSession=()=>{
    sessionStorage.setItem(authKey,JSON.stringify(auth));
    if(get(rememberKey)==='1'&&auth?.expiresAt>Date.now())put(persistentKey,JSON.stringify(auth));
    else del(persistentKey);
  };
  del(authKey); // Retire the old, unscoped persistent session key.
  const tabSession=parseSession(sessionStorage.getItem(authKey));
  const savedSession=get(rememberKey)==='1'?parseSession(get(persistentKey)):null;
  if(validSession(tabSession))auth=tabSession;
  else if(validSession(savedSession)&&savedSession.expiresAt>Date.now())auth=savedSession;
  if(auth){saveSession()}else{clearSession()}

  const prefix = () => 'deutschai:user:' + (auth?.user?.id || 'guest') + ':';
  const syncKeys = key => /^deutschai-|^felkan_/.test(key);
  const pending = new Map();
  const timers = new Map();
  const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function request(path, options = {}) {
    if (!origin) throw Error('Backend kurulumu henüz tamamlanmadı');
    const response = await fetch(origin + path, {
      ...options, cache:'no-store',
      headers: {
        'Content-Type':'application/json',
        ...(auth?.token ? {'Authorization':'Bearer ' + auth.token} : {}),
        ...(options.headers || {})
      }
    });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(Error(value.error || 'Sunucu hatası'),{status:response.status});
    return value;
  }
  function bucket(key) {
    return String(key).replace(/[^a-z0-9_-]/gi, '_').slice(0,39).toLowerCase();
  }
  async function savePending(key) {
    if (!auth || !origin || !pending.has(key)) return;
    const raw = pending.get(key);
    pending.delete(key);
    try {
      await request('/state', {method:'PUT',body:JSON.stringify({bucket:bucket(key),data:{raw}})});
    } catch (error) {
      console.warn('Maya bulut kayıt hatası:',key,error);
    }
  }
  const store = {
    getItem(key) { return get(origin ? prefix() + key : String(key)); },
    setItem(key,value) {
      const k=String(key),v=String(value);
      put(origin ? prefix()+k : k,v);
      if (origin && auth && syncKeys(k)) {
        pending.set(k,v);
        clearTimeout(timers.get(k));
        timers.set(k,setTimeout(() => savePending(k),850));
      }
    },
    removeItem(key) { del(origin ? prefix()+key : String(key)); },
    key(index) {
      if(!origin) return localStorage.key(index);
      return Object.keys(localStorage).filter(k=>k.startsWith(prefix()))[index]?.slice(prefix().length) || null;
    },
    get length() {
      return origin ? Object.keys(localStorage).filter(k=>k.startsWith(prefix())).length : localStorage.length;
    }
  };
  function hydrate(data) {
    if (!auth||!data) return false;
    const match = new Map(Object.keys(localStorage).filter(k=>k.startsWith(prefix())).map(k=>{
      const key=k.slice(prefix().length);
      return [bucket(key),key];
    }));
    let changed=false;
    for (const [id,entry] of Object.entries(data.buckets || {})) {
      const key=match.get(id)||id;
      const value=entry?.data?.raw;
      if (typeof value === 'string' && get(prefix()+key)!==value) {
        put(prefix()+key,value);
        changed=true;
      }
    }
    return changed;
  }
  const style=document.createElement('style');
  style.textContent = [
    'body #da-felcan-float{display:grid!important;place-items:center;left:auto;right:max(14px,env(safe-area-inset-right));top:50%;bottom:auto;transform:translateY(-50%);width:50px;height:50px;padding:0;border-radius:18px;animation:none}',
    '#da-felcan-float .da-felcan-text{display:none}',
    'body #da-felcan-float[data-voice="speaking"]{border-color:#e4c4ff;box-shadow:0 0 20px #ac79ee90}',
    '.da-admin-action-dialog{max-width:calc(100vw - 32px);border:1px solid #aa94ed70;border-radius:26px;padding:28px;background:linear-gradient(150deg,#292346,#15182e);color:#f8f5ff;box-shadow:0 26px 80px #080917a8;font:15px/1.5 system-ui}',
    '.da-admin-action-dialog::backdrop{background:#070a1bb0;backdrop-filter:blur(5px)}',
    '.da-admin-action-dialog button{border:1px solid #c6abff65;background:#654bd0;color:white;border-radius:12px;padding:10px 15px;font:700 14px system-ui;cursor:pointer}',
    '.da-admin-action-dialog button:disabled{opacity:.65;cursor:wait}',
    '#da-auth-screen .da-admin-toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px}',
    '#da-auth-screen .da-admin-toolbar label{grid-column:1/-1;margin:0}',
    '#da-auth-screen .da-admin-toolbar input,.da-admin-action-dialog input{min-width:0;width:100%;padding:10px;border:1px solid #a891db7a;border-radius:10px;background:#101327;color:#fff;font:inherit}',
    '#da-auth-screen .da-admin-user{align-items:flex-start;background:#222644;border-color:#b3a0ef3f}',
    '#da-auth-screen .da-admin-user[hidden]{display:none}',
    '#da-auth-screen .da-admin-actions,.da-admin-action-dialog .da-admin-actions{display:flex;flex-wrap:wrap;gap:7px;align-items:center}',
    '#da-auth-screen .da-admin-actions{justify-content:flex-end}',
    '#da-auth-screen .da-admin-actions button{padding:8px 10px;white-space:nowrap}',
    '#da-auth-screen .da-admin-danger,.da-admin-action-dialog .da-admin-danger{background:#78374b;color:#fff1f5;border-color:#ff9fb16e}',
    '.da-admin-action-dialog{width:min(440px,calc(100vw - 32px))}',
    '.da-admin-action-dialog h2{margin:0;font-size:21px}',
    '.da-admin-action-dialog label{display:grid;gap:6px}',
    '.da-admin-action-dialog [role="alert"]{color:#ffa8b7}',
    '@media(max-width:999px){body #da-felcan-float{display:none!important}}',
    '@media(max-width:650px){#da-auth-screen .da-admin-user{flex-direction:column}#da-auth-screen .da-admin-actions{justify-content:flex-start}}',
    '#da-auth-screen{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;padding:18px;background:radial-gradient(circle at 15% 10%,#4e3895,#130d2c 56%,#080b19);color:#f4f1ff;font:15px system-ui}',
    '#da-auth-screen[hidden]{display:none}',
    '#da-auth-screen .da-card{width:min(420px,100%);max-height:95dvh;overflow:auto;padding:26px;border:1px solid #af9cef65;border-radius:25px;background:#251d4cdd;box-shadow:0 20px 65px #0008;backdrop-filter:blur(23px)}',
    '#da-auth-screen h1{margin:0 0 8px;font-size:26px}',
    '#da-auth-screen p{color:#c9c1e4;line-height:1.5}',
    '#da-auth-screen label{display:grid;gap:5px;margin:10px 0;font-size:13px;color:#dcd5ff}',
    '#da-auth-screen input{width:100%;padding:12px;border:1px solid #7866bf;border-radius:12px;background:#151132;color:#fff;font:16px system-ui}',
    '#da-auth-screen button,.da-account-button{cursor:pointer;border:1px solid #a893f1;border-radius:13px;padding:10px 13px;background:linear-gradient(135deg,#8d66e6,#5939b6);color:white;font-weight:750}',
    '#da-auth-screen .da-tabs{display:flex;gap:8px;margin:15px 0}.da-tabs button{flex:1}',
    '#da-auth-screen .da-error{color:#ffb2c3;min-height:21px}',
    '#da-auth-screen{background:radial-gradient(ellipse 60% 75% at 14% 10%,#6745b071,transparent 70%),radial-gradient(ellipse 55% 75% at 87% 80%,#4b429a60,transparent 70%),linear-gradient(140deg,#0a0e22,#12112f 63%,#090c21);overflow-y:auto;align-items:center}',
    '#da-auth-screen .da-login-shell{display:grid;grid-template-columns:minmax(0,1.18fr) minmax(335px,.82fr);width:min(1110px,100%);min-height:min(680px,calc(100dvh - 48px));border:1px solid #c6a7ff44;border-radius:32px;overflow:hidden;background:linear-gradient(110deg,#292653aa,#13172dd9);box-shadow:0 35px 100px #040617b0;backdrop-filter:blur(30px)}',
    '#da-auth-screen .da-login-hero{position:relative;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;padding:33px clamp(22px,4vw,54px);background:radial-gradient(circle at 74% 45%,#b88bff37,transparent 42%),linear-gradient(140deg,#342b6b98,#25254d66 58%,#11193488);border-right:1px solid #e2cbff25}',
    '#da-auth-screen .da-login-hero::after{content:"";position:absolute;width:500px;height:250px;right:-200px;top:-170px;transform:rotate(-19deg);border-radius:50%;border:1px solid #ceb0ff65;background:linear-gradient(160deg,#c899ff32,transparent);box-shadow:inset 0 -20px 55px #bd8bff1d;pointer-events:none}',
    '#da-auth-screen .da-login-brand{display:flex;align-items:center;gap:11px;font-size:19px;font-weight:800;position:relative;z-index:1}',
    '#da-auth-screen .da-brand-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:13px;background:linear-gradient(150deg,#a98af7,#6149a8);border:1px solid #dec8ff99;box-shadow:0 7px 22px #673fb777}',
    '#da-auth-screen .da-brand-pill{margin-left:auto;font-size:9px;letter-spacing:.09em;color:#ded0ff;border:1px solid #c5afff44;border-radius:99px;padding:7px 10px}',
    '#da-auth-screen .da-hero-content{position:relative;z-index:1;padding:27px 0}',
    '#da-auth-screen .da-login-kicker,#da-auth-screen .da-form-kicker{color:#ba9cf9;font-size:11px;font-weight:800;letter-spacing:.19em}',
    '#da-auth-screen .da-login-hero h1{font-size:clamp(34px,4.1vw,60px);line-height:1.09;letter-spacing:-.045em;max-width:560px;margin:19px 0 15px}',
    '#da-auth-screen .da-login-hero h1 em{font-style:normal;color:#cfb3ff}',
    '#da-auth-screen .da-login-hero p{font-size:15px;line-height:1.7;max-width:490px;color:#d2cbea}',
    '#da-auth-screen .da-hero-maya{width:90px;height:90px;filter:drop-shadow(0 12px 22px #835be588);animation:da-felcan-fly 4s ease-in-out infinite}',
    '#da-auth-screen .da-login-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:17px}',
    '#da-auth-screen .da-login-stats>div{padding:14px 11px;border:1px solid #d0b7ff36;border-radius:17px;background:#ffffff0b;backdrop-filter:blur(15px)}',
    '#da-auth-screen .da-login-stats b{display:block;font-size:21px;color:#fff}',
    '#da-auth-screen .da-login-stats span{display:block;color:#c8bfe0;font-size:10px;line-height:1.5;margin-top:4px}',
    '#da-auth-screen .da-hero-note{margin:10px 0 0;font-size:12px;color:#beb7db}',
    '#da-auth-screen .da-login-card{margin:0;width:100%;max-height:none;overflow-y:auto;box-shadow:none;border:0;border-radius:0;background:linear-gradient(150deg,#1c1d3acc,#12142fe6);padding:clamp(24px,4vw,55px);display:flex;flex-direction:column;justify-content:center}',
    '#da-auth-screen .da-login-card h2{font-size:clamp(25px,3vw,35px);letter-spacing:-.035em;margin:11px 0 5px}',
    '#da-auth-screen .da-login-card p{font-size:13px;line-height:1.55}',
    '#da-auth-screen .da-login-card .da-tabs{background:#100e2a;border:1px solid #a992e94f;border-radius:14px;padding:5px;margin:24px 0 14px}',
    '#da-auth-screen .da-login-card .da-tabs button{background:transparent;border:0;box-shadow:none;color:#afa7d0;font-size:13px}',
    '#da-auth-screen .da-login-card .da-tabs button[aria-pressed="true"]{color:#fff;background:linear-gradient(135deg,#9774ed,#6044bd);box-shadow:0 5px 17px #6044bd77}',
    '#da-auth-screen .da-login-card label{margin:9px 0 13px;font-size:12px;font-weight:600}',
    '#da-auth-screen .da-login-card input{border:1px solid #baa7fa57;border-radius:13px;background:#0e112caa;transition:border-color .2s,box-shadow .2s}',
    '#da-auth-screen .da-login-card input:focus{outline:0;border-color:#cbb6ff;box-shadow:0 0 0 3px #b28bff33}',
    '#da-auth-screen .da-name-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '#da-auth-screen .da-login-submit{display:block;width:100%;margin-top:10px;padding:14px 18px;font-size:14px;box-shadow:0 9px 27px #7455d255}',
    '#da-auth-screen .da-login-secure{margin:20px 0 0!important;text-align:center;font-size:11px!important}',
    '@media(max-width:780px){#da-auth-screen{padding:10px;align-items:flex-start}#da-auth-screen .da-login-shell{grid-template-columns:1fr;min-height:unset;border-radius:23px}#da-auth-screen .da-login-hero{padding:22px 23px 17px;border-right:0;border-bottom:1px solid #e2cbff25}#da-auth-screen .da-login-hero h1{font-size:33px}#da-auth-screen .da-login-stats{margin:16px 0 0}#da-auth-screen .da-brand-pill{display:none}#da-auth-screen .da-login-card{padding:24px 23px 30px}#da-auth-screen .da-hero-content{padding:20px 0 0}#da-auth-screen .da-login-hero p{font-size:13px}#da-auth-screen .da-login-stats b{font-size:17px}}',
    '@media(max-width:370px){#da-auth-screen .da-name-row{grid-template-columns:1fr}#da-auth-screen .da-login-stats>div{padding:9px 7px}#da-auth-screen .da-login-stats span{font-size:9px}}',
    '#da-auth-screen .da-admin-card{width:min(1040px,100%);max-height:calc(100dvh - 32px);padding:clamp(16px,3vw,30px);background:#17192f;border-color:#bcaaff45;overflow:auto}',
    '#da-auth-screen .da-admin-top{display:flex;justify-content:space-between;align-items:start;gap:12px}',
    '#da-auth-screen .da-admin-top button{white-space:nowrap}',
    '#da-auth-screen .da-admin-stat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:15px 0}',
    '#da-auth-screen .da-admin-stat-grid>div{border:1px solid #c6b0ff55;border-radius:16px;background:#ffffff0a;padding:15px}',
    '#da-auth-screen .da-admin-stat-grid b{display:block;font-size:29px;color:#e1c5ff}',
    '#da-auth-screen .da-admin-stat-grid small{font-size:11px;color:#cbbfe6}',
    '#da-auth-screen .da-admin-section{margin:16px 0;padding:17px;border:1px solid #cbb5ff44;background:#1b173d8a;border-radius:19px}',
    '#da-auth-screen .da-admin-section h2{font-size:19px;margin:0 0 7px}',
    '#da-auth-screen .da-admin-users{display:grid;gap:9px;max-height:45dvh;overflow-y:auto;margin:13px 0}',
    '#da-auth-screen .da-admin-user{display:flex;align-items:center;justify-content:space-between;gap:11px;padding:12px;border:1px solid #a88aee55;border-radius:13px;background:#342a5970}',
    '#da-auth-screen .da-admin-user-info{min-width:0;overflow-wrap:anywhere}',
    '#da-auth-screen .da-admin-user-info strong{display:block;font-size:13px}',
    '#da-auth-screen .da-admin-user-info small{display:block;color:#b9acd9;margin-top:4px;font-size:11px}',
    '#da-auth-screen .da-admin-user select{max-width:128px;min-width:103px;border:1px solid #ab90e7;border-radius:10px;background:#211b43;color:#fff;padding:10px;font:12px system-ui}',
    '#da-auth-screen .da-admin-activity{margin-top:12px;border:1px solid #bfa3fc66;border-radius:15px;padding:12px;background:#16152a88}',
    '#da-auth-screen .da-admin-activity-summary{font-size:12px;color:#e2d5ff;margin:4px 0 11px}',
    '#da-auth-screen .da-admin-daygrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}',
    '#da-auth-screen .da-admin-day{display:flex;flex-direction:column;gap:5px;min-width:0;text-align:center;border:1px solid #bca3f541;border-radius:9px;padding:7px 2px;background:#28234388}',
    '#da-auth-screen .da-admin-day.visited{background:#674aaf77;border-color:#b49bfa9e}',
    '#da-auth-screen .da-admin-day b{font-size:10px;color:#fff}',
    '#da-auth-screen .da-admin-day small{font-size:9px;color:#d1c3ef;line-height:1.3}',
    '#da-auth-screen .da-admin-user-extra{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}',
    '#da-auth-screen .da-admin-user-extra span{font-size:10px;border:1px solid #bea5f643;padding:4px 7px;border-radius:8px;color:#e2d3fd}',

    '@media(max-width:600px){#da-auth-screen .da-admin-card{max-height:calc(100dvh - 20px)}#da-auth-screen .da-admin-stat-grid{gap:6px}#da-auth-screen .da-admin-stat-grid>div{padding:9px}#da-auth-screen .da-admin-stat-grid b{font-size:22px}#da-auth-screen .da-admin-user{flex-direction:column;align-items:stretch}#da-auth-screen .da-admin-user select{max-width:none}}',
    '#da-account-action{position:fixed;top:97px;right:12px;z-index:98;font-size:12px}',
    '#da-felcan-float{position:fixed;right:22px;bottom:24px;z-index:1200;display:flex;align-items:center;gap:10px;cursor:pointer;border:1px solid #d9c6ff77;border-radius:24px;padding:7px 16px 7px 8px;background:linear-gradient(135deg,#6550a9b8,#242148e3);color:#fff;backdrop-filter:blur(26px) saturate(150%);box-shadow:0 16px 45px #160d4570,inset 0 1px #ffffff50;font:700 13px system-ui;animation:da-felcan-fly 5s ease-in-out infinite}',
    '#da-felcan-float:hover{border-color:#e2ceff;box-shadow:0 18px 48px #6c43b766;animation-play-state:paused}',
    '#da-felcan-float .da-felcan-sub{display:block;font-size:10px;font-weight:500;color:#ded5fa;margin-top:2px}',
    '#da-felcan-window{position:fixed;right:20px;bottom:96px;z-index:1201;width:min(415px,calc(100vw - 24px));height:min(610px,calc(100dvh - 116px));min-height:320px;overflow:hidden;border:1px solid #e2cfff60;border-radius:26px;background:linear-gradient(150deg,#282348f5,#11152cf8);backdrop-filter:blur(30px);box-shadow:0 25px 90px #09071dbb,inset 0 1px #fff4;display:flex;flex-direction:column;animation:da-felcan-appear .3s ease both}',
    '#da-felcan-window[hidden]{display:none}',
    '#da-felcan-window .da-felcan-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;color:#f8f3ff;border-bottom:1px solid #c9b5fc33;background:#9a80e712}',
    '#da-felcan-window .da-felcan-head strong{font-size:14px}',
    '#da-felcan-window .da-felcan-head span{font-size:11px;color:#c5b8e8}',
    '#da-felcan-window .da-felcan-close{border:1px solid #cfbaff66;border-radius:11px;background:#7661b655;color:#fff;font:600 12px system-ui;padding:9px 11px;cursor:pointer}',
    '#da-felcan-window iframe{flex:1;width:100%;min-height:0;border:0;background:transparent}',
    '#da-felcan-window .da-explain{border:1px solid #c5a6ff77;background:#6844b886;color:white;border-radius:11px;padding:8px 9px;cursor:pointer;font:600 11px system-ui}',
    '#da-felcan-window[hidden]{display:none!important}',

    '#da-felcan-runtime{position:fixed!important;left:-10px!important;bottom:-10px!important;width:2px!important;height:2px!important;opacity:0!important;overflow:hidden!important;pointer-events:none!important;z-index:-1!important}',
    '#da-felcan-runtime iframe{width:2px;height:2px;border:0;display:block}',
    '#da-felcan-hello{position:fixed;right:25px;bottom:116px;z-index:990;width:min(310px,calc(100vw - 36px));padding:14px 35px 14px 16px;border:1px solid #d7c0ff76;border-radius:19px;background:linear-gradient(135deg,#504079ed,#242044ef);color:#fff;box-shadow:0 15px 45px #0c062d8c;backdrop-filter:blur(26px);font:600 13px/1.5 system-ui;cursor:pointer;animation:da-felcan-appear .4s ease both}',
    '#da-felcan-hello::after{content:"";position:absolute;right:31px;bottom:-8px;width:13px;height:13px;transform:rotate(45deg);background:#31284f;border-right:1px solid #d7c0ff76;border-bottom:1px solid #d7c0ff76}',
    '#da-felcan-hello .da-hello-dismiss{position:absolute;right:9px;top:7px;border:0;background:transparent;color:#ede3ff;font:23px system-ui;cursor:pointer}',
    '@media(max-width:600px){#da-felcan-hello{right:12px;bottom:160px}}',
    '@keyframes da-felcan-fly{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}',
    '@keyframes da-felcan-appear{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}',
    '@media(prefers-reduced-motion:reduce){#da-felcan-float,#da-felcan-window{animation:none}}',
    '@media(min-width:1000px){#da-account-action{top:70px;right:23px}}'
  ].join('');
  document.head.append(style);
  const editLayer=document.createElement('style');editLayer.textContent='body #da-felcan-float,body #da-felcan-hello{z-index:1200!important}body #da-felcan-window{z-index:1201!important}body:has(#da-auth-screen:not([hidden])) #da-felcan-float{visibility:hidden}';document.head.append(editLayer);
  const loginStyle=document.createElement('style');
  loginStyle.textContent=`
    #da-auth-screen:has(.da-login-modern){box-sizing:border-box;padding:clamp(12px,4vw,40px);background:radial-gradient(ellipse at 12% 12%,#6441a46b,transparent 56%),radial-gradient(ellipse at 88% 88%,#4550ad50,transparent 58%),#101226;align-items:center;justify-items:center}
    #da-auth-screen .da-login-modern{box-sizing:border-box;min-height:0;max-width:960px;grid-template-columns:1fr minmax(360px,.9fr);border-radius:32px;border-color:#c6b0ff55;box-shadow:0 24px 90px #0007,inset 0 1px 0 #fff4;background:#24233f80;-webkit-backdrop-filter:blur(32px) saturate(155%);backdrop-filter:blur(32px) saturate(155%)}
    #da-auth-screen .da-login-modern .da-login-hero{padding:32px;min-height:440px;background:radial-gradient(ellipse at 65% 50%,#ae7fff28,transparent 65%),linear-gradient(145deg,#ffffff0e,#ffffff02)}
    #da-auth-screen .da-login-modern .da-brand-mark svg{width:24px;height:24px;fill:none;stroke:#fff;stroke-width:1.7;stroke-linejoin:round}
    #da-auth-screen .da-login-modern .da-hero-content h1{font-size:clamp(30px,4vw,45px);line-height:1.18;letter-spacing:-.05em}
    #da-auth-screen .da-login-modern .da-hero-content h1 em{display:block;font-size:.65em;letter-spacing:-.035em;margin-top:8px}
    #da-auth-screen .da-login-modern .da-login-card{box-sizing:border-box;min-width:0;padding:32px;background:#15162c50}
    #da-auth-screen .da-login-mobile-brand{display:none}
    #da-auth-screen .da-login-modern .da-tabs{margin:0 0 24px;padding:4px;background:#090b1e55;border-radius:15px;border-color:#d4c0ff25}
    #da-auth-screen .da-login-modern .da-tabs button{min-height:40px;border-radius:11px}
    #da-auth-screen .da-login-modern .da-tabs button[aria-pressed="true"]{background:linear-gradient(145deg,#b391f34d,#7960c238);border:1px solid #d2b7ff44;box-shadow:inset 0 1px 0 #ffffff33}
    #da-auth-screen .da-login-modern h2{margin:0;font-size:clamp(28px,6vw,36px);letter-spacing:-.045em}
    #da-auth-screen .da-login-modern .da-login-intro{margin:5px 0 22px;color:#c9c1df}
    #da-auth-screen .da-login-modern label{margin:12px 0;gap:7px}
    #da-auth-screen .da-login-modern input{box-sizing:border-box;min-width:0;min-height:49px;border-radius:14px;background:#080b204d;border-color:#c0a8f33a;color:#fff}
    #da-auth-screen .da-login-modern input::placeholder{color:#aaa4c1}
    #da-auth-screen .da-login-modern .da-password-wrap{display:block;position:relative}
    #da-auth-screen .da-login-modern .da-password-wrap input{padding-right:52px}
    #da-auth-screen .da-login-modern #da-password-toggle{position:absolute;right:5px;top:5px;width:40px;height:40px;display:grid;place-items:center;padding:0;border:0;background:none;color:#c8b8ed;box-shadow:none}
    #da-auth-screen .da-login-modern #da-password-toggle svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.7}
    #da-auth-screen .da-login-modern #da-password-toggle[aria-pressed="true"]{color:white;background:#b696ff24}
    #da-auth-screen .da-login-modern .da-error:empty{display:none}
    #da-auth-screen .da-login-modern .da-error:not(:empty){padding:10px;border-radius:10px;background:#ec668519;color:#ffbdca;margin:10px 0}
    #da-auth-screen .da-login-modern .da-login-submit{display:flex;justify-content:center;align-items:center;gap:12px;min-height:50px;margin-top:19px;border-radius:15px;background:linear-gradient(145deg,#a27cf1,#7450c8);box-shadow:inset 0 1px 0 #ffffff50,0 7px 22px #7954cb50}
    #da-auth-screen .da-login-modern .da-login-submit:disabled{opacity:.65;cursor:wait}
    #da-auth-screen .da-login-modern .da-remember-login{display:flex;align-items:flex-start;gap:10px;margin:12px 0;color:#eee6ff;cursor:pointer}
    #da-auth-screen .da-login-modern .da-remember-login input{flex:none;width:19px;height:19px;min-height:0;margin:2px 0 0;padding:0;accent-color:#a27cf1}
    #da-auth-screen .da-login-modern .da-remember-login small{display:block;font-size:11px;font-weight:400;color:#bdb4d8;line-height:1.4;margin-top:3px}
    #da-auth-screen .da-login-modern .da-login-switch{text-align:center;margin:19px 0 12px}
    #da-auth-screen .da-login-modern .da-login-switch button{padding:4px;border:0;background:none;color:#d4bfff;font-size:13px}
    #da-auth-screen .da-login-privacy{text-align:center;color:#bdb4d8;font-size:11px}
    #da-auth-screen .da-login-privacy summary{cursor:pointer;list-style:none}
    #da-auth-screen .da-login-privacy summary::before{content:"ⓘ ";color:#cbb3ff}
    #da-auth-screen .da-login-privacy p{text-align:left;font-size:11px;margin:9px 0 0}
    @media(max-width:780px){#da-auth-screen:has(.da-login-modern){padding:max(12px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom));align-items:center}#da-auth-screen .da-login-modern{width:min(440px,100%);grid-template-columns:minmax(0,1fr);border-radius:28px;overflow:visible}#da-auth-screen .da-login-modern .da-login-hero{display:none}#da-auth-screen .da-login-modern .da-login-card{padding:23px 22px;border-radius:inherit;background:linear-gradient(150deg,#ffffff09,#10132955)}#da-auth-screen .da-login-mobile-brand{display:flex;align-items:center;gap:10px;margin-bottom:24px;font-size:19px}#da-auth-screen .da-login-mobile-brand small{margin-left:auto;font-size:10px;letter-spacing:.1em;color:#c8b9eb}#da-auth-screen .da-login-modern .da-tabs{margin-bottom:20px}#da-auth-screen .da-login-modern .da-login-intro{margin-bottom:15px}}
    @media(max-width:370px){#da-auth-screen .da-login-modern .da-login-card{padding:18px 15px}#da-auth-screen .da-login-modern .da-name-row{grid-template-columns:1fr 1fr;gap:7px}}
    #da-auth-screen .da-welcome-stage{position:relative;isolation:isolate;display:grid;place-items:center;min-height:145px;margin:5px auto;max-width:300px;width:100%}
    #da-auth-screen .da-welcome-stage::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse,#b179ff35,transparent 68%);z-index:-1}
    #da-auth-screen .da-welcome-bubble{position:absolute;display:grid;padding:7px 9px;border-radius:14px;border:1px solid #d0b1ff50;background:#42325e75;color:#eee0ff;font-size:11px;white-space:nowrap;backdrop-filter:blur(10px)}
    #da-auth-screen .da-welcome-bubble span{grid-area:1/1;opacity:0;animation:da-welcome-phrases 12s infinite}
    #da-auth-screen .da-welcome-bubble span:nth-child(2){animation-delay:4s}
    #da-auth-screen .da-welcome-bubble span:nth-child(3){animation-delay:8s}
    #da-auth-screen .da-bubble-left{left:0;top:28px}#da-auth-screen .da-bubble-right{right:0;bottom:25px}
    @keyframes da-welcome-phrases{0%,30%{opacity:1}33%,100%{opacity:0}}
    #da-auth-screen .da-login-modern .da-hero-content{display:flex;flex-direction:column;align-items:center;text-align:center;padding:10px 0}
    #da-auth-screen .da-login-modern .da-hero-content h1{order:1;font-size:clamp(24px,3.5vw,38px);margin:6px 0}
    #da-auth-screen .da-login-modern .da-hero-content p{order:2;margin:0;font-size:13px}
    #da-auth-screen .da-welcome-features{display:flex;justify-content:center;gap:12px;flex-wrap:wrap;font-size:11px;color:#d8c1ff;margin-top:12px}
    #da-auth-screen .da-login-modern .da-login-switch button{display:block;width:100%;min-height:46px;border:1px solid #c5a5f34d;border-radius:14px;background:#ffffff06;color:#e0cdff}
    #da-auth-screen .da-login-discover{font-size:12px;text-align:center;color:#d0b9fa;margin:2px 0 12px}
    #da-auth-screen .da-login-discover summary{cursor:pointer;list-style:none;padding:6px}
    #da-auth-screen .da-login-discover summary::after{content:" ›"}
    #da-auth-screen .da-discover-list{display:grid;gap:8px;text-align:left;padding:10px;border:1px solid #ffffff19;border-radius:12px;background:#ffffff05}
    #da-auth-screen .da-discover-list small{display:block;font-size:11px;color:#c9c1df;margin-top:3px}
    @media(max-width:780px){#da-auth-screen:has(.da-login-modern){align-items:start;padding-top:max(14px,env(safe-area-inset-top))}#da-auth-screen .da-login-modern{border:0;background:none;box-shadow:none;gap:15px;backdrop-filter:none;-webkit-backdrop-filter:none}#da-auth-screen .da-login-modern .da-login-hero{display:flex;min-height:0;padding:4px 6px 0;border:0;background:none;overflow:visible}#da-auth-screen .da-login-modern .da-login-hero::after{display:none}#da-auth-screen .da-login-modern .da-brand-pill{display:block;border:0;padding:0;font-size:10px}#da-auth-screen .da-login-modern .da-hero-content{padding:0}#da-auth-screen .da-login-modern .da-hero-content h1{font-size:25px}#da-auth-screen .da-welcome-stage{min-height:128px}#da-auth-screen .da-login-modern .da-login-card{border:1px solid #c6b0ff45;box-shadow:inset 0 1px 0 #ffffff20,0 12px 40px #0003;padding:20px;border-radius:25px}#da-auth-screen .da-login-modern .da-login-intro{margin-bottom:12px}#da-auth-screen .da-login-modern .da-login-switch{margin:10px 0}#da-auth-screen .da-register-mode .da-hero-content,#da-auth-screen .da-register-mode .da-welcome-features{display:none}}
    @media(prefers-reduced-motion:reduce){#da-auth-screen .da-welcome-bubble span{animation:none;opacity:0}#da-auth-screen .da-welcome-bubble span:first-child{opacity:1}#da-auth-screen .da-welcome-stage .da-hero-maya{animation:none}}

  `;
  document.head.append(loginStyle);
  function overlay() {
    let node=document.getElementById('da-auth-screen');
    if(!node){node=document.createElement('div');node.id='da-auth-screen';document.body.append(node);}
    node.hidden=false;
    return node;
  }
  const compactIntro=document.createElement('style');compactIntro.textContent=`
  @media(max-width:780px){
   html body #da-auth-screen .da-login-modern .da-login-hero{padding:4px 6px!important;gap:4px!important;min-height:0!important}
   html body #da-auth-screen .da-login-modern .da-hero-content{padding:0!important}
   html body #da-auth-screen .da-login-modern .da-hero-content h1{font-size:23px!important;margin:8px 0 4px!important;line-height:1.15!important}
   html body #da-auth-screen .da-login-modern .da-hero-content p{font-size:12px!important;line-height:1.4!important;margin:0!important}
   html body #da-auth-screen .da-login-modern .da-welcome-stage{min-height:76px!important;margin:0 auto!important}
   html body #da-auth-screen .da-login-modern .da-hero-maya{width:58px!important;height:58px!important;animation:mayaShortIntro .7s ease-out both!important}
   html body #da-auth-screen .da-login-modern .da-welcome-bubble span{animation:mayaShortIntro .7s ease-out both!important}
   html body #da-auth-screen .da-login-modern .da-welcome-bubble span:not(:first-child){display:none!important}
   html body #da-auth-screen .da-login-modern .da-welcome-features{display:none!important}
  }
  @keyframes mayaShortIntro{from{opacity:0;transform:translateY(5px) scale(.94)}to{opacity:1;transform:none}}
  @media(prefers-reduced-motion:reduce){html body #da-auth-screen .da-login-modern :is(.da-hero-maya,.da-welcome-bubble span){animation:none!important}}
  `;document.head.append(compactIntro);
  const mayaPrivacyVersion='2026-12-01-v1';
  function mayaPrivacyNotice(){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='maya-privacy-dialog';dialog.setAttribute('aria-labelledby','maya-privacy-title');
      dialog.innerHTML='<header><small>MAYA AI · GİZLİLİK</small><h2 id="maya-privacy-title">Kişisel verilerin hakkında</h2><p>Kayıt öncesi KVKK aydınlatması</p></header><div class="maya-privacy-scroll" tabindex="0"><h3>Hangi veriler işlenir?</h3><p>Ad, soyad, kullanıcı adı, e-posta, parola özeti, profil fotoğrafı ve isteğe bağlı profil bilgileri; ders, sınav, öğrenme hedefi, cevap, rozet, çalışma süresi, giriş ve güvenlik kayıtları.</p><h3>Ne için ve nasıl?</h3><p>Bilgiler kayıt formlarından, uygulama etkinliklerinden ve öğrenme oturumlarından elektronik olarak alınır. Hesabı oluşturmak ve hizmeti sunmak için sözleşmenin kurulması veya ifasıyla doğrudan ilgili gerekli veriler; oturum güvenliği ve kötüye kullanımın önlenmesi için temel haklarına zarar vermemek koşuluyla meşru menfaat kapsamında gerekli veriler işlenir. İsteğe bağlı sesli özellik ayrı izin gerektirir.</p><h3>Kimler erişebilir?</h3><p>Yetkili yöneticiler hesap bilgilerini ve çalışma kayıtlarını yönetebilir. Görünen ad, fotoğraf, seviye ve rozetler giriş yapmış topluluk üyelerine gösterilir. Hesap ve öğrenme verileri Cloudflare altyapısında saklanır. Yapay zekâ yanıtları için ilgili eğitim girdileri Google Gemini hizmetine gönderilebilir.</p><h3>Mikrofon ve ses</h3><p>Kayıt sırasında mikrofon açılmaz. Sesli asistanı veya konuşma alıştırmasını başlatırsan cihaz izni istenir. Ses ve konuşma dökümleri yanıt üretmek için Google Gemini ile işlenebilir; öğrenme tercihleri, ilerleme ve kısa eğitim notları hesabında saklanabilir. Ham sesin sağlayıcı tarafındaki saklama koşulları ayrıca doğrulanmalıdır. Sesli özelliği kullanmak zorunda değilsin.</p><h3>Yurt dışı aktarımı ve saklama</h3><p>Cloudflare ve Google altyapıları nedeniyle veriler Türkiye dışında işlenebilir. Aktarım mekanizması ve kesin saklama süreleri hizmet sağlayıcı koşullarıyla birlikte veri sorumlusu tarafından belirlenmelidir.</p><h3>KVKK kapsamındaki hakların</h3><p>Kanunun 11. maddesi uyarınca verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, işleme amacı ve alıcıları öğrenme, düzeltme, şartları oluştuğunda silme/yok etme, üçüncü kişilere bildirim, otomatik analiz sonucuna itiraz ve zararın giderilmesini isteme hakların bulunur.</p><h3>Veri sorumlusu ve başvuru</h3><p>Maya AI işletmecisinin yasal kimliği ve KVKK başvuru adresi henüz doğrulanmamıştır. Bu metin taslak niteliğindedir; işletmeci tarafından tamamlanmalıdır.</p><small>Sürüm: '+mayaPrivacyVersion+'</small></div><label class="maya-privacy-check"><input type="checkbox" id="maya-privacy-read"> <span>Aydınlatma metnini okudum ve kişisel verilerimin işlenmesi hakkında bilgilendirildim.</span></label><footer><button type="button" data-privacy-cancel>Geri dön</button><button type="button" data-privacy-next disabled>Devam et</button></footer>';
      document.body.append(dialog);const check=dialog.querySelector('#maya-privacy-read'),next=dialog.querySelector('[data-privacy-next]');
      check.onchange=()=>next.disabled=!check.checked;
      let done=false;const finish=value=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(value)};
      next.onclick=()=>{if(check.checked)finish(true)};dialog.querySelector('[data-privacy-cancel]').onclick=()=>finish(false);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false)});dialog.showModal();
    });
  }
  const mayaPrivacyStyle=document.createElement('style');mayaPrivacyStyle.textContent=`
  .maya-privacy-dialog{box-sizing:border-box;width:min(540px,calc(100vw - 28px));max-height:88dvh;padding:22px;border:1px solid #ad93ef66;border-radius:24px;background:var(--paper,#19172a);color:var(--ink,#f1ebff);box-shadow:0 20px 90px #0007;overflow:auto}
  .maya-privacy-dialog::backdrop{background:#090715b8;backdrop-filter:blur(8px)}
  .maya-privacy-dialog header small{color:#ac95ed;font-size:11px;letter-spacing:.13em}.maya-privacy-dialog h2{font-size:23px;margin:8px 0}.maya-privacy-dialog header p{font-size:13px;opacity:.8;margin:0 0 15px}
  .maya-privacy-scroll{max-height:42dvh;overflow:auto;padding:14px;border:1px solid #ac95ed35;border-radius:14px;font-size:13px;line-height:1.65;overscroll-behavior:contain}.maya-privacy-scroll h3{font-size:14px;margin:12px 0 4px}.maya-privacy-scroll p{margin:0 0 9px}.maya-privacy-check{display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5;margin:16px 0}.maya-privacy-check input{accent-color:#8f70e5;flex:none;width:19px;height:19px}
  .maya-privacy-dialog footer{display:grid;grid-template-columns:1fr 1.4fr;gap:10px}.maya-privacy-dialog footer button{border:1px solid #a68be966;border-radius:12px;padding:12px;background:transparent;color:inherit;font-weight:650;cursor:pointer}.maya-privacy-dialog footer button[data-privacy-next]{background:#7855d2;color:white}.maya-privacy-dialog footer button:disabled{opacity:.4;cursor:default}
  `;document.head.append(mayaPrivacyStyle);
  function show(mode='login',message='') {
    const screen=overlay();
    if (!origin) {
      screen.innerHTML='<div class="da-card"><h1>Maya</h1><p>Hesap sunucusu henüz yapılandırılmadı.</p></div>';
      return;
    }
    screen.innerHTML='<div class="da-login-shell da-login-modern '+(mode==='register'?'da-register-mode':'da-welcome-mode')+'">'
      +'<section class="da-login-hero"><div class="da-login-brand"><span class="da-brand-mark"><img src="./favicon.svg?v=maya-1" alt="" width="30" height="30"></span><strong>Maya</strong><span class="da-brand-pill">DE · TR</span></div>'
      +'<div class="da-hero-content"><h1>Almanca, artık daha kişisel.</h1><p>Maya ile konuş, öğren ve kendi hızında geliş.</p>'
      +'<div class="da-welcome-stage" aria-hidden="true"><div class="da-welcome-bubble da-bubble-left"><span>Hallo!</span><span>Guten Tag!</span><span>Sehr gut!</span></div><img class="da-hero-maya" src="./favicon.svg?v=maya-1" alt=""><div class="da-welcome-bubble da-bubble-right"><span>Wie geht&#39;s?</span><span>Alles klar!</span><span>Bis bald!</span></div></div></div><div class="da-welcome-features"><span>✦ Yapay zekâ</span><span>◉ Canlı konuşma</span><span> A1–C2</span></div></section>'
      +'<section class="da-card da-login-card">'
      +'<h2>'+(mode==='register'?'Hesabını oluştur':'Hoş geldin.')+'</h2><p class="da-login-intro">'+(mode==='register'?'Almanca öğrenmeye bugün başla.':'Kaldığın yerden devam et.')+'</p>'
      +'<form id="da-auth-form" autocomplete="on"><label>Kullanıcı adı<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required placeholder="Kullanıcı adın"></label>'
      +(mode==='register'?'<div class="da-name-row"><label>Ad<input name="firstName" autocomplete="given-name" maxlength="80" required placeholder="Adın"></label><label>Soyad<input name="lastName" autocomplete="family-name" maxlength="80" required placeholder="Soyadın"></label></div><label>E-posta<input name="email" type="email" autocomplete="email" autocapitalize="none" required placeholder="ornek@eposta.com"></label>':'')
      +'<label>Şifre<span class="da-password-wrap"><input name="password" type="password" minlength="'+(mode==='register'?'10':'1')+'" autocomplete="'+(mode==='register'?'new-password':'current-password')+'" required placeholder="'+(mode==='register'?'En az 10 karakter':'Şifren')+'"><button type="button" id="da-password-toggle" aria-label="Şifreyi göster" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg></button></span></label>'
      +(mode==='login'?'<label class="da-remember-login"><input type="checkbox" id="da-remember-login" '+(get(rememberKey)==='1'?'checked':'')+'><span>Beni hatırla<small>Bu cihazda oturumumu 7 güne kadar açık tut. Ortak cihazlarda kullanma.</small></span></label>':'')
      +'<p class="da-error" role="alert">'+safe(message)+'</p><button class="da-login-submit" type="submit">'+(mode==='register'?'Hesap oluştur':'Giriş yap')+' <span aria-hidden="true">→</span></button></form>'
      +'<p class="da-login-switch">'+(mode==='register'?'Zaten hesabın var mı? <button type="button" id="da-switch-mode">Giriş yap</button>':'<button type="button" id="da-switch-mode">Yeni hesap oluştur</button>')+'</p><details class="da-login-discover"><summary>Maya&#39;ni keşfet</summary><div class="da-discover-list"><div><b>Maya ile öğren</b><small>Yapay zekâ destekli Almanca konuşma pratiği.</small></div><div><b>Kendi seviyende ilerle</b><small>Seviye tespiti, dersler, kelime ve gramer çalışmaları.</small></div><div><b>Gelişimini takip et</b><small>Kişisel program, rozetler ve öğrenci topluluğu.</small></div></div></details><details class="da-login-privacy"><summary>Hesap ve gizlilik</summary><p>Öğrenme ilerlemen hesabında saklanır. Görünen adın, fotoğrafın, seviyen ve rozetlerin giriş yapmış topluluk üyelerine görünür. Yöneticiler giriş günlerini ve yaklaşık aktif çalışma sürelerini görebilir. API anahtarı gerekmez.</p></details></section></div>';
    const form=screen.querySelector('#da-auth-form');
    screen.querySelector('#da-switch-mode').onclick=()=>show(mode==='login'?'register':'login');
    const reveal=screen.querySelector('#da-password-toggle');
    reveal.onclick=()=>{const field=form.elements.password,shown=field.type==='password';field.type=shown?'text':'password';reveal.setAttribute('aria-pressed',String(shown));reveal.setAttribute('aria-label',shown?'Şifreyi gizle':'Şifreyi göster')};
    if(mode==='login'){
      const username=get(rememberKey)==='1'?(get(usernameKey)||''):'';
      const remember=form.querySelector('#da-remember-login');
      remember.onchange=()=>{if(!remember.checked){del(rememberKey);del(usernameKey);del(persistentKey);}};
      form.elements.username.value=username;
      // Keep the keyboard closed until the learner taps a field.
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      const submit=screen.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;const original=submit.innerHTML;submit.textContent=mode==='login'?'Giriş yapılıyor…':'Hesap oluşturuluyor…';form.setAttribute('aria-busy','true');screen.querySelector('.da-error').textContent='';
      const fields=Object.fromEntries(new FormData(form));
      try {
        if(mode==='register'){
          if(!await mayaPrivacyNotice()){submit.disabled=false;submit.innerHTML=original;form.removeAttribute('aria-busy');return}
          fields.privacyNoticeRead=true;fields.privacyNoticeVersion=mayaPrivacyVersion;
        }
        auth=await request('/auth/'+(mode==='login'?'login':'register'),{method:'POST',body:JSON.stringify(fields)});
        if(mode==='login'&&form.querySelector('#da-remember-login')?.checked){put(rememberKey,'1');rememberUsername(auth?.user?.username);}else{del(rememberKey);del(usernameKey);}
        auth.expiresAt=Date.now()+Math.min(7*86400,Number(auth.expiresIn)||7*86400)*1000;
        saveSession();sessionStorage.removeItem('da-hydrated');if(mode==='register')sessionStorage.setItem('maya-new-account',auth.user.id);
        location.reload();
      } catch(e) {screen.querySelector('.da-error').textContent=e.message;submit.disabled=false;submit.innerHTML=original;form.removeAttribute('aria-busy');}
    };
  }
  async function logout() {
    try {await request('/auth/logout',{method:'POST'});} catch {}
    auth=null;clearSession();sessionStorage.removeItem('da-hydrated');location.reload();
  }
  const adminLayout=document.createElement('style');
  adminLayout.textContent=`
  #da-auth-screen .da-admin-v2{width:min(900px,100%);padding:clamp(14px,3vw,26px);max-height:calc(100dvh - 20px);overflow:auto}
  #da-auth-screen .da-admin-v2 [hidden]{display:none!important}
  #da-auth-screen .da-admin-v2 .da-admin-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;padding:5px;margin:16px 0;border:1px solid var(--line,#ffffff30);border-radius:15px;background:var(--bg,#15152a)}
  #da-auth-screen .da-admin-v2 .da-admin-tabs button{min-width:0;padding:11px 5px;font-size:12px;background:transparent;border:0;box-shadow:none;white-space:normal}
  #da-auth-screen .da-admin-v2 .da-admin-tabs button[aria-pressed=true]{background:var(--accent,#7650ca);color:white}
  #da-auth-screen .da-admin-v2 h2{font-size:19px;margin:14px 0}
  #da-auth-screen .da-admin-v2 .da-admin-section{margin:0;padding:0;background:none;border:0;box-shadow:none}
  #da-auth-screen .da-admin-v2 .da-admin-users{max-height:none;overflow:visible}
  #da-auth-screen .da-admin-v2 .da-admin-user{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:14px}
  #da-auth-screen .da-admin-v2 .da-admin-user strong{font-size:14px}
  #da-auth-screen .da-admin-v2 details{min-width:0;margin-top:10px;font-size:12px}
  #da-auth-screen .da-admin-v2 summary{cursor:pointer;color:var(--accent,var(--ink,#fff));padding:8px 0;font-weight:650}
  #da-auth-screen .da-admin-v2 .da-admin-manage{margin:0;min-width:130px}
  #da-auth-screen .da-admin-v2 .da-admin-actions{display:grid;justify-content:stretch;gap:6px}
  #da-auth-screen .da-admin-v2 .da-admin-actions select{width:100%;max-width:none}
  #da-auth-screen .da-admin-v2 .da-admin-toolbar select{grid-column:1/-1;width:100%;padding:10px}
  #da-auth-screen .da-admin-v2 .da-admin-overview-links{display:grid;gap:10px;margin:15px 0}
  #da-auth-screen .da-admin-v2 .da-admin-overview-links button{display:grid;grid-template-columns:1fr auto;text-align:left;gap:4px;padding:16px}
  #da-auth-screen .da-admin-v2 .da-admin-overview-links small{grid-column:1;font-weight:400}
  #da-auth-screen .da-admin-v2 .da-admin-overview-links span{grid-column:2;grid-row:1/3;align-self:center;font-size:25px}
  #da-auth-screen .da-admin-v2 .da-admin-note{font-size:12px}
  #da-auth-screen .da-admin-v2 #da-admin-form{display:grid;gap:12px;max-width:600px}
  #da-auth-screen .da-admin-v2 #da-admin-form label{display:grid;gap:8px}
  #da-auth-screen .da-admin-v2 .da-admin-key-state{padding:13px;border-radius:12px;border:1px solid var(--line,#fff3);margin:0}
  #da-auth-screen .da-admin-v2 .da-admin-key-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #da-auth-screen .da-admin-v2 .da-admin-primary{background:var(--accent,#7650ca);color:#fff}
  #da-auth-screen .da-admin-v2 .da-admin-danger-zone{border-top:1px solid var(--line,#fff3);padding-top:16px;margin-top:8px}
  #da-auth-screen .da-admin-v2 .da-admin-danger-zone p{font-size:12px;margin:7px 0}
  @media(max-width:600px){#da-auth-screen .da-admin-v2 .da-admin-user{grid-template-columns:1fr;gap:5px}#da-auth-screen .da-admin-v2 .da-admin-manage{border-top:1px solid var(--line,#fff3)}#da-auth-screen .da-admin-v2 .da-admin-daygrid{grid-template-columns:repeat(5,minmax(0,1fr))}#da-auth-screen .da-admin-v2 .da-admin-tabs button{font-size:11px}#da-auth-screen .da-admin-v2 .da-admin-stat-grid small{font-size:10px}}
  `;document.head.append(adminLayout);
  const adminStudioStyle=document.createElement('style');adminStudioStyle.textContent=`
  body #da-auth-screen:has(.da-admin-studio){padding:0!important;background:var(--bg,#15152b)!important;backdrop-filter:none!important}
  body #da-auth-screen .da-admin-studio{width:min(1100px,100%)!important;max-width:100%!important;height:100dvh;max-height:100dvh!important;padding:clamp(18px,4vw,40px)!important;border:0!important;border-radius:0!important;background:var(--bg,#15152b)!important;box-shadow:none!important;overflow:auto}
  body #da-auth-screen .da-admin-studio .da-admin-top{padding-bottom:18px;border:0}
  body #da-auth-screen .da-admin-studio .da-admin-heading h1{font-size:30px;letter-spacing:-.05em}
  body #da-auth-screen .da-admin-studio .da-admin-tabs{position:sticky;top:0;z-index:2;gap:0;padding:0;margin:0 0 26px;border:0;border-bottom:1px solid var(--line);border-radius:0;background:var(--bg)!important}
  body #da-auth-screen .da-admin-studio .da-admin-tabs button{background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important;color:var(--muted)!important;padding:14px 6px;font-size:13px}
  body #da-auth-screen .da-admin-studio .da-admin-tabs button[aria-pressed=true]{color:var(--green)!important;border-bottom:2px solid var(--accent)!important}
  body #da-auth-screen .da-admin-studio h2{font-size:22px;letter-spacing:-.03em;margin:0 0 12px}
  body #da-auth-screen .da-admin-studio .da-admin-welcome{margin:0 0 24px;font-size:14px}
  body #da-auth-screen .da-admin-studio .da-admin-stat-grid{gap:0;border-block:1px solid var(--line);margin:24px 0}
  body #da-auth-screen .da-admin-studio .da-admin-stat-grid>div{padding:18px 8px;background:none;border:0;border-radius:0;box-shadow:none}
  body #da-auth-screen .da-admin-studio .da-admin-stat-grid>div+div{border-left:1px solid var(--line)}
  body #da-auth-screen .da-admin-studio .da-admin-stat-grid b{font-size:clamp(24px,5vw,38px)}
  body #da-auth-screen .da-admin-studio .da-admin-overview-links{gap:0}
  body #da-auth-screen .da-admin-studio .da-admin-overview-links button{background:transparent!important;box-shadow:none!important;border:0!important;border-bottom:1px solid var(--line)!important;border-radius:0;padding:18px 0}
  body #da-auth-screen .da-admin-studio .da-admin-toolbar{grid-template-columns:minmax(0,1fr) auto;gap:10px}
  body #da-auth-screen .da-admin-studio .da-admin-toolbar select{grid-column:1/-1}
  .da-admin-sr{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip-path:inset(50%)}
  body #da-auth-screen .da-admin-studio .da-admin-users{gap:0;margin:0}
  body #da-auth-screen .da-admin-studio .da-admin-user{display:block;padding:0;background:transparent!important;box-shadow:none!important;border:0!important;border-bottom:1px solid var(--line)!important;border-radius:0}
  body #da-auth-screen .da-admin-studio .da-admin-user[hidden]{display:none!important}
  body #da-auth-screen .da-admin-studio .da-admin-person{display:flex;align-items:center;text-align:left;gap:11px;width:100%;padding:14px 0;background:transparent!important;border:0!important;box-shadow:none!important}
  .da-admin-person-avatar{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:50%;background:var(--mint);color:var(--green);font-size:14px;font-weight:800}
  .da-admin-person-name{flex:1;min-width:0;overflow-wrap:anywhere}.da-admin-person-name strong,.da-admin-person-name small{display:block}.da-admin-person-name small{font-size:11px;margin-top:3px}
  .da-admin-person-role{font-size:11px;color:var(--muted);flex:none}.da-admin-arrow{font-size:23px;color:var(--muted)}
  .da-admin-detail-head{display:flex;gap:14px;align-items:center;margin:24px 0}.da-admin-detail-head .da-admin-person-avatar{width:58px;height:58px;font-size:20px}
  .da-admin-detail-section{padding:20px 0;border-top:1px solid var(--line)}.da-admin-detail-section h2{font-size:17px!important}
  body #da-auth-screen .da-admin-studio .da-admin-user-extra{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  body #da-auth-screen .da-admin-studio .da-admin-user-extra span{background:none;border:0;padding:8px 0;font-size:12px}
  body #da-auth-screen .da-admin-studio .da-admin-actions{display:grid;grid-template-columns:1fr;gap:10px;max-width:480px}
  body #da-auth-screen .da-admin-studio #da-admin-form{max-width:560px}
  body #da-auth-screen .da-admin-studio .da-admin-primary{background:var(--accent-deep)!important;color:white!important}
  body #da-auth-screen .da-admin-studio .da-admin-danger{color:#db6483!important}
  body #da-auth-screen .da-admin-studio button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
  @media(max-width:600px){body #da-auth-screen .da-admin-studio{padding:max(18px,env(safe-area-inset-top)) 18px max(20px,env(safe-area-inset-bottom))!important}.da-admin-person-role{font-size:10px}}
  `;document.head.append(adminStudioStyle);
  function admin() {
    if(auth?.user.role!=='admin')return;
    const e=overlay();
    e.innerHTML='<div class="da-card da-admin-card da-admin-v2 da-admin-studio da-admin-aurora"><div class="da-admin-top"><div class="da-admin-heading"><span class="da-admin-emblem" aria-hidden="true">✦</span><div><small>MAYA</small><h1>Yönetim</h1></div></div><button type="button" id="da-admin-close" aria-label="Kapat">✕</button></div>'
      +'<nav class="da-admin-tabs" aria-label="Yönetim bölümleri"><button type="button" data-admin-tab="overview" aria-pressed="true">Genel bakış</button><button type="button" data-admin-tab="accounts" aria-pressed="false">Hesaplar</button><button type="button" data-admin-tab="api" style="display:none!important" aria-pressed="false">Gemini API</button></nav><section data-admin-panel="overview"><h2>Genel bakış</h2><p class="da-admin-welcome">Hesaplarını ve uygulama bağlantısını buradan yönet.</p><div class="da-admin-stat-grid"><div><b id="da-users-count">—</b><small>Toplam kayıtlı hesap</small></div><div><b id="da-admins-count">—</b><small>Yöneticiler</small></div><div><b id="da-members-count">—</b><small>Öğrenciler</small></div></div><div class="da-admin-overview-links"><button type="button" id="da-admin-claim-key"><strong>Kurucu KEY doğrulaması</strong><small>Korunan ana kurucu yetkisini etkinleştir</small><span>›</span></button><button type="button" data-admin-go="accounts"><strong>Hesap yönetimi</strong><small>Öğrenciler, roller ve çalışma kayıtları</small><span>›</span></button><button type="button" data-admin-go="api" style="display:none!important"><strong>Gemini bağlantısı</strong><small id="da-api-overview">Durum sorgulanıyor…</small><span>›</span></button></div><p id="da-admin-overview-note" class="da-admin-note"></p></section>'
      +'<section class="da-admin-section" data-admin-panel="accounts" hidden><h2>Hesaplar</h2><div class="da-admin-toolbar"><label class="da-admin-sr" for="da-user-search">Hesap ara</label><input id="da-user-search" type="search" placeholder="Ad, kullanıcı adı veya e-posta"><button type="button" id="da-reload-users">Yenile</button><select id="da-role-filter" aria-label="Hesap türü"><option value="all">Tüm hesaplar</option><option value="user">Öğrenciler</option><option value="admin">Yöneticiler</option></select></div><p id="da-filter-count" class="da-admin-note"></p><p id="da-admin-account-status" role="status"></p><div class="da-admin-users" id="da-admin-users" aria-live="polite">Üyeler yükleniyor…</div></section>'
      +'<section data-admin-panel="detail" hidden><button type="button" id="da-admin-detail-back">‹ Hesaplar</button><div id="da-admin-detail-content"></div></section><section class="da-admin-section" data-admin-panel="api" hidden><h2>Gemini API</h2><p>Ortak anahtarı yalnızca kurucular değiştirebilir. Mevcut anahtar tarayıcıya geri gönderilmez.</p><form id="da-admin-form"><label>Yeni Gemini API anahtarı<input name="apiKey" type="password" autocomplete="off" required></label><p id="da-key-status" class="da-admin-key-state" role="status">Anahtar durumu sorgulanıyor…</p><p class="da-error" role="alert"></p><div class="da-admin-key-actions"><button type="submit" class="da-admin-primary">Anahtarı kaydet</button><button type="button" id="da-key-clear">Alanı temizle</button></div><div class="da-admin-danger-zone"><strong>Anahtarı kaldır</strong><p>AI özellikleri yeni anahtar girilene kadar durur. Öğrenci verileri korunur.</p><button type="button" id="da-key-delete" class="da-admin-danger">Kayıtlı anahtarı sil</button></div></form></section></div>';
    const panel=e.querySelector('.da-admin-v2');
    let canManageGemini=false;
    const showTab=id=>{if(id==='api'&&!canManageGemini)return;for(const el of panel.querySelectorAll('[data-admin-panel]'))el.hidden=el.dataset.adminPanel!==id;for(const b of panel.querySelectorAll('[data-admin-tab]'))b.setAttribute('aria-pressed',String(b.dataset.adminTab===id));panel.scrollTop=0;};
    for(const b of panel.querySelectorAll('[data-admin-tab],[data-admin-go]'))b.onclick=()=>showTab(b.dataset.adminTab||b.dataset.adminGo);
    const detailHost=panel.querySelector('#da-admin-detail-content');
    panel.querySelector('#da-admin-detail-back').onclick=()=>{detailHost.replaceChildren();showTab('accounts')};
    const roleFilter=e.querySelector('#da-role-filter');
    const list=e.querySelector('#da-admin-users');
    const search=e.querySelector('#da-user-search');
    const accountStatus=e.querySelector('#da-admin-account-status');
    const filter=()=>{
      const query=search.value.trim().toLocaleLowerCase('tr-TR');
      let visible=0,total=0;for(const item of list.querySelectorAll('.da-admin-user')){total++;item.hidden=!item.dataset.search.includes(query)||(roleFilter.value!=='all'&&item.dataset.role!==roleFilter.value);if(!item.hidden)visible++;}e.querySelector('#da-filter-count').textContent=visible+' / '+total+' hesap';
    };
    search.oninput=filter;roleFilter.onchange=filter;
    function accountAction(user,kind){
      const deleting=kind==='delete';
      const dialog=document.createElement('dialog');dialog.className='da-admin-action-dialog';
      dialog.innerHTML='<form><h2></h2><p></p><label><span></span><input required></label><p role="alert"></p><div class="da-admin-actions"><button type="button">Vazgeç</button><button type="submit"></button></div></form>';
      const form=dialog.querySelector('form');
      const input=form.querySelector('input');
      const status=form.querySelector('[role="alert"]');
      const submit=form.querySelector('[type="submit"]');
      form.querySelector('h2').textContent=deleting?'@'+user.username+' hesabını sil':'@'+user.username+' için yeni parola';
      form.querySelector('h2').id='da-admin-action-title';
      dialog.setAttribute('aria-labelledby','da-admin-action-title');
      form.querySelector('p').textContent=deleting?'Hesap, ilerleme ve çalışma geçmişi kalıcı olarak silinir.':'Yeni parola belirlenir ve açık oturumlar kapanır.';
      form.querySelector('label span').textContent=deleting?'Onaylamak için @ işareti olmadan '+user.username+' yaz':'Yeni parola (10–128 karakter)';
      input.type=deleting?'text':'password';
      input.autocomplete=deleting?'off':'new-password';
      if(!deleting){input.minLength=10;input.maxLength=128}
      submit.textContent=deleting?'Hesabı kalıcı sil':'Parolayı kaydet';
      if(deleting)submit.className='da-admin-danger';
      form.querySelector('[type="button"]').onclick=()=>dialog.close();
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      form.onsubmit=async event=>{
        event.preventDefault();
        if(deleting&&input.value!==user.username){status.textContent='Kullanıcı adı eşleşmiyor.';return}
        submit.disabled=true;
        status.textContent='';
        try{
          const payload=deleting?{userId:user.id,confirmUsername:input.value}:{userId:user.id,password:input.value};
          await request(deleting?'/admin/users':'/admin/users/password',{method:deleting?'DELETE':'PUT',body:JSON.stringify(payload)});
          dialog.close();
          await load();showTab('accounts');detailHost.replaceChildren();
          accountStatus.textContent=deleting?'Hesap silindi.':'Parola değişti ve açık oturumlar kapatıldı.';
        }catch(error){status.textContent=error.message;submit.disabled=false}
      };
      document.body.append(dialog);
      dialog.showModal();
    }
    const minutes=seconds=>{const n=Math.max(0,Number(seconds)||0);return Math.floor(n/3600)+' sa '+Math.floor(n%3600/60)+' dk'};

    e.querySelector('#da-admin-close').onclick=()=>e.hidden=true;
    const load=async()=>{
      list.textContent='Hesaplar yükleniyor…';
      try{
        const data=await request('/admin/users');
        const users=Array.isArray(data.users)?data.users:[];
        accountStatus.textContent=data.accountManagement?'':'Silme ve parola sıfırlama için sunucu güncellemesi bekleniyor.';
        e.querySelector('#da-users-count').textContent=String(data.total??users.length);
        e.querySelector('#da-admins-count').textContent=String(users.filter(u=>u.role==='admin').length);
        e.querySelector('#da-members-count').textContent=String(users.filter(u=>u.role!=='admin').length);e.querySelector('#da-admin-overview-note').textContent=data.total>users.length?'Rol sayıları ilk '+users.length+' hesaba aittir.':'';
        list.replaceChildren();detailHost.replaceChildren();
        if(data.isFounder===false&&!users.some(u=>u.isFounder)&&data.total===users.length){const setup=document.createElement('button');setup.type='button';setup.textContent='Kurucu hesabını doğrula';setup.onclick=claimAdmin;list.append(setup)}
        if(!users.length)list.textContent='Henüz kayıtlı hesap yok.';
        for(const u of users){
          const item=document.createElement('article');item.className='da-admin-user';if(u.isFounder||u.role==='admin')item.dataset.staff=u.isFounder?'founder':'admin';
          item.dataset.role=u.role;item.dataset.search=[u.firstName,u.lastName,u.username,u.email,u.id].join(' ').toLocaleLowerCase('tr-TR');
          const details=document.createElement('div');details.className='da-admin-user-info';
          const title=document.createElement('strong');title.textContent=(u.firstName||'')+' '+(u.lastName||'')+' · @'+u.username+(u.isFounder?' · 👑 Kurucu':'');
          const meta=document.createElement('small');meta.textContent=(u.email||'')+' · '+(u.createdAt?new Date(u.createdAt*1000).toLocaleDateString('tr-TR'):'Tarih yok');
          const summary=document.createElement('div');summary.className='da-admin-user-extra';
          for(const [label,value] of [['Son 7 gün',minutes(u.last7Seconds)],['Toplam süre',minutes(u.totalSeconds)],['Ziyaret günü',u.visitedDays??0],['Son ziyaret',u.lastVisit||'Yok']]){
            const chip=document.createElement('div');chip.className='da-admin-mini-stat';const k=document.createElement('small');k.textContent=label;const v=document.createElement('strong');v.textContent=value;chip.append(k,v);summary.append(chip);
          }
          const historyBtn=document.createElement('button');historyBtn.type='button';historyBtn.textContent='Son 30 günü göster';
          historyBtn.style.marginTop='8px';
          const activity=document.createElement('div');activity.className='da-admin-activity';activity.hidden=true;
          historyBtn.onclick=async()=>{
            if(!activity.hidden){activity.hidden=true;historyBtn.textContent='Son 30 günü göster';return}
            activity.hidden=false;historyBtn.textContent='Takvimi gizle';activity.textContent='Günlük kayıtlar yükleniyor…';
            try{
              const result=await request('/admin/users/activity?userId='+encodeURIComponent(u.id));
              const byDay=new Map((result.days||[]).map(day=>[day.day,day]));
              const grid=document.createElement('div');grid.className='da-admin-daygrid';
              // Date keys are relative to Istanbul, matching server recording.
              const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
              const ymd=dateParts.year+'-'+dateParts.month+'-'+dateParts.day;
              const [yy,mm,dd]=ymd.split('-').map(Number);
              const base=Date.UTC(yy,mm-1,dd);
              for(let i=29;i>=0;i--){
                const date=new Date(base-i*86400000).toISOString().slice(0,10),d=byDay.get(date);
                const cell=document.createElement('div');cell.className='da-admin-day'+(d?' visited':'');
                const lbl=document.createElement('b');lbl.textContent=date.slice(5);
                const detail=document.createElement('small');detail.textContent=d?(minutes(d.activeSeconds)+' / '+(d.logins||0)+' giriş'):'Kayıt yok';
                cell.title=date+(d?' · Aktif ekran '+minutes(d.activeSeconds)+' · '+(d.logins||0)+' giriş':' · Kayıt bulunamadı');
                cell.append(lbl,detail);grid.append(cell);
              }
              activity.replaceChildren();
              const info=document.createElement('p');info.className='da-admin-activity-summary';
              info.textContent='Son 30 gün · Türkiye saati · Mor günler ziyaret kaydı bulunan günlerdir. Süre, aktif ve görünür sekmede yaklaşık geçirilen zamandır. Eski geçmiş geriye dönük doldurulmaz.';
              activity.append(info,grid);
            }catch(err){activity.textContent='Günlük kayıtlar alınamadı: '+err.message}
          };
          details.append(title);const identity=document.createElement('dl');identity.className='da-admin-identity';for(const [label,value] of [['Ad soyad',[u.firstName,u.lastName].filter(Boolean).join(' ')],['Kullanıcı adı','@'+u.username],['E-posta',u.email],['Hesap rolü',u.isRootFounder?'Ana kurucu':u.isFounder?'Kurucu':u.role==='admin'?'Yönetici':'Öğrenci'],['Kayıt tarihi',u.createdAt?new Date(u.createdAt*1000).toLocaleDateString('tr-TR'):''],['Hesap kimliği',u.id]]){const row=document.createElement('div');const dt=document.createElement('dt');dt.textContent=label;const dd=document.createElement('dd');dd.textContent=value||'—';row.append(dt,dd);identity.append(row)}details.append(identity);
          const select=document.createElement('select');select.setAttribute('aria-label','@'+u.username+' hesabının rolü');
          for(const [v,label] of [['user','Öğrenci'],['admin','Yönetici']]){
            const option=document.createElement('option');option.value=v;option.textContent=label;option.selected=v===u.role;select.append(option);
          }
          if(u.id===auth.user.id||u.isFounder||data.isFounder===false)select.disabled=true;
          if(u.isFounder){select.replaceChildren(new Option(u.isRootFounder?'Ana kurucu · Korumalı':'Kurucu','admin',true,true));}
          select.onchange=async()=>{
            const next=select.value;
            if(!confirm('@'+u.username+' hesabının rolü '+(next==='admin'?'yönetici':'öğrenci')+' olarak değiştirilsin mi? Kullanıcının oturumu kapatılır.')){select.value=u.role;return}
            select.disabled=true;
            try{await request('/admin/users/role',{method:'PUT',body:JSON.stringify({userId:u.id,role:next})});await load();showTab('accounts')}
            catch(error){alert(error.message);select.value=u.role;select.disabled=u.id===auth.user.id}
          };
          const actions=document.createElement('div');actions.className='da-admin-actions';
          actions.append(select);
          if(data.isFounder===true&&!u.isFounder&&u.id!==auth.user.id){
            const grant=document.createElement('button');grant.type='button';grant.textContent='Kurucu yetkisi ver';
            grant.onclick=async()=>{if(!confirm('@'+u.username+' hesabına kurucu yetkisi verilsin mi? Bu kişi başka kurucular atayabilir. Ana kurucu bu yetkiyi geri alabilir.'))return;grant.disabled=true;try{await request('/admin/founder/grant',{method:'PUT',body:JSON.stringify({userId:u.id})});await load();showTab('accounts')}catch(err){alert(err.message);grant.disabled=false}};
            actions.append(grant);
          }
          if(data.isRootFounder===true&&u.isFounder&&!u.isRootFounder&&u.id!==auth.user.id){
            const revoke=document.createElement('button');revoke.type='button';revoke.textContent='Kurucu yetkisini kaldır';revoke.className='da-admin-danger';
            revoke.onclick=async()=>{if(!confirm('@'+u.username+' hesabının kuruculuğu kaldırılsın mı? Yönetici yetkileri korunur.'))return;revoke.disabled=true;try{await request('/admin/founder/revoke',{method:'PUT',body:JSON.stringify({userId:u.id})});await load();showTab('accounts')}catch(err){alert(err.message);revoke.disabled=false}};
            actions.append(revoke);
          }
          if(data.isFounder===true&&u.id===auth.user.id){
            const hide=document.createElement('button');hide.type='button';hide.textContent=data.founderHidden?'Kuruculuğumu göster':'Kuruculuğumu gizle · VIP görünümü';
            hide.onclick=async()=>{hide.disabled=true;try{await request('/admin/founder/visibility',{method:'PUT',body:JSON.stringify({hidden:!data.founderHidden})});await load();showTab('accounts')}catch(err){alert(err.message);hide.disabled=false}};
            actions.append(hide);
          }
          if(data.isRootFounder===true&&data.rootSecurity===true){
            const security=document.createElement('button');security.type='button';security.textContent='Hesap güvenliği';
            security.onclick=async()=>{
              security.disabled=true;
              try{
                const info=await request('/admin/users/security?userId='+encodeURIComponent(u.id));
                const dialog=document.createElement('dialog');dialog.className='da-admin-action-dialog';
                const heading=document.createElement('h2');heading.textContent='@'+u.username+' · Hesap güvenliği';
                const summary=document.createElement('p');summary.textContent='Durum: '+(info.suspended?'Askıda':'Aktif')+' · Açık oturum: '+info.activeSessions+' · Son etkinlik: '+(info.lastSeen?new Date(info.lastSeen*1000).toLocaleString('tr-TR'):'Kayıt yok');
                const status=document.createElement('p');status.setAttribute('role','status');
                const row=document.createElement('div');row.className='da-admin-actions';
                const close=document.createElement('button');close.type='button';close.textContent='Kapat';close.onclick=()=>dialog.close();row.append(close);
                if(!info.protected){
                  for(const [action,label] of [[info.suspended?'restore':'suspend',info.suspended?'Hesabı yeniden aç':'Hesabı askıya al'],['revoke','Tüm oturumları kapat']]){
                    const btn=document.createElement('button');btn.type='button';btn.textContent=label;
                    btn.onclick=async()=>{
                      if(!confirm('@'+u.username+' · '+label+'?'))return;
                      for(const b of row.querySelectorAll('button'))b.disabled=true;
                      try{await request('/admin/users/security',{method:'PUT',body:JSON.stringify({userId:u.id,action})});dialog.close();await load();showTab('accounts');accountStatus.textContent='Hesap güvenliği güncellendi.'}
                      catch(err){status.textContent=err.message;for(const b of row.querySelectorAll('button'))b.disabled=false}
                    };row.append(btn);
                  }
                }
                dialog.append(heading,summary,status,row);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
              }catch(err){accountStatus.textContent=err.message}finally{security.disabled=false}
            };actions.append(security);
          }
          if(data.accountManagement&&data.isRootFounder===true){
            if(u.role==='user'){
              const reset=document.createElement('button');reset.type='button';reset.textContent='Parolayı sıfırla';
              reset.onclick=()=>accountAction(u,'password');actions.append(reset);
            }
            if(u.id!==auth.user.id&&!u.isFounder&&(u.role!=='admin'||data.isFounder!==false)){
              const remove=document.createElement('button');remove.type='button';remove.textContent='Hesabı sil';remove.className='da-admin-danger';
              remove.onclick=()=>accountAction(u,'delete');actions.append(remove);
            }
          }
          const open=document.createElement('button');open.type='button';open.className='da-admin-person';open.setAttribute('aria-label','@'+u.username+' hesabını aç');
          const face=document.createElement('span');face.className='da-admin-person-avatar';const portrait=document.createElement('img');portrait.alt='';portrait.loading='lazy';portrait.src=typeof u.photo==='string'&&u.photo.length<60000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.photo)?u.photo:mayaAvatar(u.username);portrait.onerror=()=>{portrait.onerror=null;portrait.src=mayaAvatar(u.username)};face.append(portrait);
          const line=document.createElement('div');line.className='da-admin-person-name';const name=document.createElement('strong');name.textContent=[u.firstName,u.lastName].filter(Boolean).join(' ')||u.username;const handle=document.createElement('small');handle.textContent='@'+u.username;const mail=document.createElement('small');mail.className='da-admin-email';mail.textContent=u.email||'E-posta kayıtlı değil';line.append(name,handle,mail);
          const role=document.createElement('span');role.className='da-admin-person-role';role.textContent=u.isFounder?'Kurucu':u.role==='admin'?'Yönetici':'Öğrenci';
          const arrow=document.createElement('span');arrow.className='da-admin-arrow';arrow.textContent='›';
          open.append(face,line,role,arrow);item.append(open);list.append(item);
          open.onclick=()=>{
            detailHost.replaceChildren();
            const head=document.createElement('div');head.className='da-admin-detail-head';const avatar=face.cloneNode(true);head.append(avatar,details);
            const stats=document.createElement('section');stats.className='da-admin-detail-section da-admin-study-detail';const h=document.createElement('h2');h.textContent='Çalışma bilgileri';stats.append(h,summary,historyBtn,activity);
            const manage=document.createElement('section');manage.className='da-admin-detail-section da-admin-manage-detail';const mh=document.createElement('h2');mh.textContent='Hesap işlemleri';manage.append(mh,actions);
            const awards=document.createElement('section');awards.className='da-admin-detail-section da-admin-awards';const ah=document.createElement('h2');ah.textContent='Özel rozetler';const badgeList=document.createElement('div');badgeList.className='da-award-list';const msg=document.createElement('p');msg.setAttribute('role','status');const badgeForm=document.createElement('form');badgeForm.className='da-award-form';badgeForm.innerHTML='<label>Rozet simgesi<select name="icon" aria-label="Rozet simgesi"></select></label><label>Rozet adı<input name="label" maxlength="40" required placeholder="Örn. VIP Öğrenci"></label><button type="submit">Rozet ver</button>';for(const emoji of ['🏅','⭐','🏆','🔥','💎','🎯','🚀','🎓','✨','💜'])badgeForm.elements.icon.add(new Option(emoji,emoji));const updateBadges=items=>{badgeList.replaceChildren();if(!items.length)badgeList.textContent='Henüz özel rozet yok.';for(const badge of items){const chip=document.createElement('div');chip.className='da-award-chip';const label=document.createElement('span');label.textContent=badge.icon+' '+badge.label;const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',badge.label+' rozetini kaldır');remove.onclick=async()=>{if(!confirm('Rozet kaldırılsın mı?'))return;remove.disabled=true;try{const r=await request('/admin/users/badges',{method:'DELETE',body:JSON.stringify({userId:u.id,badgeId:badge.id})});updateBadges(r.badges);msg.textContent='Rozet kaldırıldı.'}catch(err){msg.textContent=err.message;remove.disabled=false}};chip.append(label,remove);badgeList.append(chip)}};badgeForm.onsubmit=async ev=>{ev.preventDefault();const submit=badgeForm.querySelector('button');submit.disabled=true;try{const r=await request('/admin/users/badges',{method:'POST',body:JSON.stringify({userId:u.id,label:badgeForm.elements.label.value,icon:badgeForm.elements.icon.value})});updateBadges(r.badges);badgeForm.elements.label.value='';msg.textContent='Rozet verildi.'}catch(err){msg.textContent=err.message}finally{submit.disabled=false}};awards.append(ah,badgeList,badgeForm,msg);detailHost.append(head,stats,manage,awards);showTab('detail');request('/admin/users/badges?userId='+encodeURIComponent(u.id)).then(r=>updateBadges(r.badges)).catch(err=>{msg.textContent='Rozetler alınamadı: '+err.message});
          };
        }
        filter();
        if(data.total>users.length){const caption=document.createElement('p');caption.textContent='İlk '+users.length+' hesap görüntüleniyor.';list.append(caption)}
      }catch(error){list.textContent='Liste alınamadı: '+error.message+' — Backend güncellemesinin yayımlandığından emin ol.'}
    };
    e.querySelector('#da-reload-users').onclick=load;
    const keyForm=e.querySelector('#da-admin-form'),keyInput=keyForm.elements.apiKey,keyStatus=e.querySelector('#da-key-status'),keyError=keyForm.querySelector('.da-error'),keyDelete=e.querySelector('#da-key-delete');
    const setGeminiAccess=allowed=>{canManageGemini=allowed===true;for(const el of panel.querySelectorAll('[data-admin-tab="api"],[data-admin-go="api"]')){if(canManageGemini)el.style.removeProperty('display');else el.style.setProperty('display','none','important');}if(!canManageGemini&&!panel.querySelector('[data-admin-panel="api"]').hidden)showTab('overview');};
    const keyRefresh=async()=>{try{const s=await request('/admin/status');setGeminiAccess(s.isFounder);keyStatus.textContent=s.geminiConfigured?(s.geminiReadable===false?'Anahtar kayıtlı ancak şifresi çözülemiyor. Yeni anahtar gir veya sil.':'Anahtar kayıtlı (erişim doğrulanmadı).'):'Kayıtlı API anahtarı yok.';e.querySelector('#da-api-overview').textContent=s.geminiConfigured?(s.geminiReadable===false?'Anahtar okunamıyor':'Anahtar kayıtlı'):'Anahtar tanımlı değil';keyDelete.disabled=!s.geminiConfigured;}catch(err){setGeminiAccess(false);keyStatus.textContent='Anahtar durumu alınamadı: '+err.message;e.querySelector('#da-api-overview').textContent='Durum alınamadı';keyDelete.disabled=false;}};
    let keyBusy=false;
    const keyAction=async(method)=>{
      if(keyBusy||!canManageGemini)return;
      const value=keyInput.value.trim();
      if(method==='PUT'&&(value.length<20||value.length>200||/\s/.test(value))){keyError.textContent='Geçerli bir API anahtarı gir.';return;}
      if(method==='DELETE'&&!window.confirm('Ortak Gemini anahtarı silinsin mi? Yeni anahtar kaydedilene kadar AI özellikleri çalışmaz. Öğrenci verileri korunur.'))return;
      keyBusy=true;keyError.textContent='';keyForm.querySelectorAll('button').forEach(b=>b.disabled=true);
      try{await request('/admin/gemini-key',{method,...(method==='PUT'?{body:JSON.stringify({apiKey:value})}:{})});keyForm.reset();keyError.textContent=method==='PUT'?'Yeni anahtar güvenli olarak kaydedildi.':'Kayıtlı anahtar silindi.';}
      catch(err){keyError.textContent=err.message+(err.status===404&&method==='DELETE'?' — Backend güncellemesi henüz yayımlanmamış.':'');}
      finally{keyBusy=false;keyForm.querySelectorAll('button').forEach(b=>b.disabled=false);await keyRefresh();}
    };
    keyForm.onsubmit=ev=>{ev.preventDefault();void keyAction('PUT')};
    e.querySelector('#da-key-clear').onclick=()=>{keyInput.value='';keyError.textContent='Giriş alanı temizlendi. Kayıtlı anahtar değişmedi.';keyInput.focus()};
    e.querySelector('#da-admin-claim-key').onclick=claimAdmin;
    keyDelete.onclick=()=>void keyAction('DELETE');
    void keyRefresh();
    load();
  }
  function claimAdmin() {
    const e=overlay();
    e.innerHTML='<div class="da-card"><h1>Kurucu anahtarını doğrula</h1><p>Cloudflare üzerinde oluşturduğun ADMIN_BOOTSTRAP_SECRET değerini gir. Sıfırlama sonrası ana kurucu yetkisini yalnızca korumalı hesabın sahibi etkinleştirebilir. Anahtar tarayıcıda saklanmaz. Diğer kurucular panelden atanabilir; ana kurucunun korumalı yetkisini alamazlar.</p><form id="da-claim"><label>Kurulum sırrı<input name="bootstrapSecret" type="password" autocomplete="off" required></label><p class="da-error" role="alert"></p><button type="submit">Kurucu Hesabımı Doğrula</button> <button type="button" id="da-close">Kapat</button></form></div>';
    e.querySelector('#da-close').onclick=()=>e.hidden=true;
    e.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const b=e.querySelector('[type=submit]');b.disabled=true;
      try {
        await request('/admin/claim',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))});
        const response=await request('/auth/me');auth.user=response.user;saveSession();location.reload();
      } catch(err) {e.querySelector('.da-error').textContent=err.message;b.disabled=false;}
    };
  }
  async function community() {
    const e=overlay();
    e.innerHTML='<div class="da-card da-profile-card da-community-card"><div class="da-profile-actions" style="justify-content:space-between;margin:0"><h2 style="margin:0">Öğrenci topluluğu</h2><button type="button" id="da-community-close">✕</button></div><p>Birlikte öğren, seviyeleri keşfet ve başarıları kutla.</p><p>Toplulukta görünen ad, fotoğraf, seviye ve rozetler üyelerle paylaşılır. Özel hesap bilgileri gizlidir.</p><div id="da-community-list" aria-live="polite">Öğrenciler yükleniyor…</div><button type="button" id="da-community-more" hidden>Weitere · Daha fazla</button></div>';
    const list=e.querySelector('#da-community-list'),more=e.querySelector('#da-community-more');
    e.querySelector('#da-community-close').onclick=()=>e.hidden=true;
    let offset=0;
    async function load(){
      more.disabled=true;
      try{
        const data=await request('/community?offset='+offset+'&refresh='+Date.now(),{cache:'no-store'});
        if(!list.isConnected)return;
        if(offset===0)list.replaceChildren();
        for(const m of data.members||[]){
          const card=document.createElement('article');card.className='da-community-member da-profile-level';if(['founder','vip','admin'].includes(m.role))card.dataset.staff=m.role;
          const avatar=document.createElement('span');avatar.className='da-profile-avatar';
          const name=m.displayName||m.username;
          if(typeof m.photo==='string'&&m.photo.length<60000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.photo)){const img=document.createElement('img');img.src=m.photo;img.alt='';avatar.append(img)}else {const img=document.createElement('img');img.src=mayaAvatar(m.username);img.alt='';avatar.append(img)}
          const body=document.createElement('div');body.style.minWidth='0';const title=document.createElement('strong');title.textContent=name;const meta=document.createElement('small');meta.textContent='@'+m.username+(m.visible?' · '+(m.level||'Seviye belirlenmedi'):' · Seviye belirlenmedi');body.append(title,meta);if(/^(A1|A2|B1|B2|C1|C2)$/.test(m.assessedLevel||'')||(m.badges||[]).includes('Seviye tespiti')&&/^(A1|A2|B1|B2|C1|C2)$/.test(m.level||'')){const tag=document.createElement('span');tag.className='da-level-tag';tag.textContent=m.assessedLevel||m.level;tag.title=m.provisional?'Geçici seviye tahmini':'Seviye tespit sonucu';body.append(tag)}
          if(['founder','vip','admin'].includes(m.role)){const roles=document.createElement('div');roles.className='da-community-badges';const chip=document.createElement('span');chip.className='da-community-role-chip';chip.textContent=m.role==='founder'?'♛ KURUCU':m.role==='vip'?'✦ VIP':'🛡️ Yönetici';roles.append(chip);body.append(roles)}
          if(m.visible!==false){const info=document.createElement('small');info.textContent=String(m.lessons||0)+' tamamlanan ders';body.append(info)}{const badges=document.createElement('div');badges.className='da-community-badges';for(const badge of m.badges||[]){const chip=document.createElement('span');chip.textContent='🏅 '+badge;badges.append(chip)}for(const badge of m.customBadges||[]){const chip=document.createElement('span');chip.className='da-custom-award';chip.textContent=(badge.icon||'🏅')+' '+badge.label;chip.title='Yönetim tarafından verilen özel rozet';badges.append(chip)}if((m.customBadges||[]).length){const heading=document.createElement('small');heading.className='da-community-special-title';heading.textContent='Özel rozetler';body.append(heading)}const count=badges.childElementCount;if(count){const total=document.createElement('small');total.className='da-community-award-count';total.textContent=count+' rozet';body.append(total)}if(count)body.append(badges)}
          card.append(avatar,body);list.append(card);
        }
        if(!list.childElementCount)list.textContent='Henüz topluluk üyesi yok.';
        offset=data.nextOffset;more.hidden=offset==null;
      }catch(err){if(list.isConnected)list.textContent='Topluluk yüklenemedi: '+err.message}
      finally{more.disabled=false}
    }
    more.onclick=load;await load();
  }
  const tourKey='deutschai-welcome-tour-v1';
  function tourState(){try{return JSON.parse(store.getItem(tourKey)||'null')||{step:0,status:'new'}}catch{return {step:0,status:'new'}}}
  function tourSave(step,status,path){store.setItem(tourKey,JSON.stringify({step,status,path,version:2,updatedAt:new Date().toISOString()}))}
  const tourFeatures=[
    {title:'Kelime kartların',desc:'Kelimenin üzerine dokun, anlamını gör. Daha sonra kendini test et.',route:'words',icon:'book',label:'Kelime kartları',where:'Alt menü veya çalışma menüsü'},
    {title:'Derslerin ve gramer',desc:'Yeni kelimeleri cümlelere dönüştür. Maya konuyu örneklerle anlatır.',route:'lessons',icon:'layers',label:'Dersler',where:'Çalışma menüsü → Dersler'},
    {title:'Maya her an yanında',desc:'Maya simgesine dokunarak konuşabilir veya soru sorabilirsin. Öğrenme hafızası kaldığın yeri saklar.',route:'live',icon:'voice',label:'Maya AI',where:'Ortadaki Maya düğmesi / masaüstü menüsü'},
    {title:'Kişisel çalışma programın',desc:'Bugünkü görevlerini, haftalık planını ve sonraki derslerini burada gör.',route:'program',icon:'calendar',label:'Ders programı',where:'Çalışma menüsü → Program'},
    {title:'Gelişimini takip et',desc:'Alıştırmalar, yanlışların, seviye tespiti ve ilerleme raporların burada.',route:'progress',icon:'chart',label:'İlerleme',where:'Çalışma menüsü → İlerleme'},
    {title:'Profilin ve topluluk',desc:'Fotoğrafını düzenle, seviyeni ve rozetlerini gör, diğer öğrencilerle tanış.',route:'home',icon:'user',label:'Profilim',where:'Profil düğmesi → Öğrenci topluluğu'}
  ];
  function showWelcomeTour(replay=false){
    if(!auth)return false;
    const saved=tourState();if(!replay&&['done','skipped'].includes(saved.status))return false;
    let step=replay||saved.version!==2?0:Math.max(0,Math.min(8,Number(saved.step)||0));
    let path=saved.version===2&&['zero','experienced'].includes(saved.path)?saved.path:null;
    const dialog=overlay();
    const routes=['home','words','lessons','live','program','progress'];
    const icons={book:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h6"/>',layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',voice:'<path d="M3 12h2m3-4v8m4-12v16m4-12v8m3-4h2"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',chart:'<path d="M4 4v16h16M8 15l4-5 4 2 4-6"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'};
    const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[k]||icons.book)+'</svg>';
    if(!document.getElementById('da-tour-style')){
      const css=document.createElement('style');css.id='da-tour-style';css.textContent=`
      html body #da-auth-screen:has(.da-onboard){padding:0!important;background:#101120!important;overflow:hidden;display:block!important}
      html body #da-auth-screen .da-onboard{width:100%!important;height:100dvh!important;max-height:100dvh!important;max-width:none!important;border:0!important;border-radius:0!important;margin:0!important;padding:max(18px,env(safe-area-inset-top)) max(22px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(22px,env(safe-area-inset-left))!important;box-sizing:border-box;overflow:auto;background:radial-gradient(ellipse at 70% 5%,#5f459a45,transparent 55%),radial-gradient(ellipse at 0% 90%,#315a8a25,transparent 55%),#101120!important;color:#f6f2ff!important;display:flex;flex-direction:column;align-items:center}
      .da-ob-shell{width:min(100%,560px);min-height:100%;display:flex;flex-direction:column;gap:18px;margin:auto}
      .da-ob-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .da-ob-brand{display:flex;align-items:center;gap:9px;font-weight:700;letter-spacing:-.03em}.da-ob-brand img{width:34px;height:34px}
      .da-ob-top small,.da-ob-caption{font-size:11px;color:#bcb3d5;letter-spacing:.08em}
      .da-ob-progress{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:5px}.da-ob-progress i{height:3px;border-radius:99px;background:#ffffff19}.da-ob-progress i.on{background:#aa91ff}
      .da-ob-content{flex:1;display:flex;flex-direction:column;justify-content:center;gap:15px;min-height:0;padding:10px 0}
      #da-auth-screen .da-onboard h1{font-size:clamp(25px,5vw,38px);letter-spacing:-.045em;line-height:1.15;margin:0;color:#fff!important}
      #da-auth-screen .da-onboard p{margin:0;color:#c6bfd9!important;font-size:14px;line-height:1.6}
      .da-ob-art{display:grid;place-items:center;min-height:130px;border-radius:25px;background:radial-gradient(circle,#a48bf32c,transparent 70%),#ffffff05;border:1px solid #ffffff14}
      .da-ob-art img{width:95px;height:95px;filter:drop-shadow(0 0 24px #a68df480)}
      .da-ob-art svg,.da-ob-feature svg{width:46px;height:46px;fill:none;stroke:#c1adff;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
      #da-auth-screen .da-onboard button{font:inherit;cursor:pointer;color:#f5f0ff!important;background:#ffffff08!important;border:1px solid #ffffff22!important;border-radius:15px!important;padding:13px 14px;min-height:44px;white-space:normal;text-align:center}
      #da-auth-screen .da-onboard button.da-ob-primary{background:linear-gradient(120deg,#7656cc,#4974b8)!important;border:0!important;font-weight:700}
      #da-auth-screen .da-onboard button:focus-visible{outline:2px solid #c1adff;outline-offset:3px}
      .da-ob-choices{display:grid;gap:10px}
      #da-auth-screen .da-onboard .da-ob-choice{text-align:left;display:grid;gap:5px;padding:16px}
      .da-ob-choice small{color:#c6bfd9;font-size:12px;line-height:1.45}
      .da-ob-choice[aria-pressed=true]{border-color:#ba9fff!important;background:#a990ff22!important}
      .da-ob-actions{display:flex;gap:8px;margin-top:auto}.da-ob-actions button{flex:1}
      .da-ob-word{display:grid;place-items:center;gap:12px;min-height:160px;padding:20px;border-radius:24px;background:linear-gradient(145deg,#423361,#24213c);border:1px solid #b79cf54d;text-align:center}.da-ob-word strong{font-size:36px;letter-spacing:-.045em}.da-ob-word span{color:#d9caff;font-size:15px}
      .da-ob-feature{display:flex;align-items:center;gap:15px;border:1px solid #b79cf53d;background:#a990ff0b;border-radius:20px;padding:18px}.da-ob-feature svg{flex:none;width:32px;height:32px}.da-ob-feature div{display:grid;gap:5px}.da-ob-feature small{font-size:12px;color:#c6bfd9}
      @media(min-width:850px){.da-ob-shell{width:min(100%,700px)}.da-ob-content{padding:18px 40px}.da-ob-art{min-height:180px}}
      @media(max-height:670px){.da-ob-shell{gap:10px}.da-ob-content{gap:9px}.da-ob-art{min-height:90px}.da-ob-art img{width:65px;height:65px}.da-ob-word{min-height:110px}}
      `;document.head.append(css);
    }
    const choose=()=>{try{const p=JSON.parse(store.getItem('deutschai-ai-profile-v1')||'{}');if(p.learningPath===path)return;window.deutschaiChooseLearningPath?.(path,{navigate:false})}catch{}};
    const finish=async()=>{if(!replay){if(!path)return;choose();tourSave(8,'done',path);sessionStorage.removeItem('maya-new-account');const owner=auth?.user?.id;try{await request('/state',{method:'PUT',body:JSON.stringify({bucket:tourKey,data:{raw:store.getItem(tourKey)}})})}catch{}if(auth?.user?.id!==owner)return;}dialog.hidden=true;dialog.innerHTML='';if(replay)return;window.setPage?.(path==='zero'?'lessons':'placement')};
    const render=()=>{
      if(!replay)tourSave(step,'in_progress',path);
      let body='';
      if(step===0)body='<div class="da-ob-art"><img src="./favicon.svg" alt=""></div><span class="da-ob-caption">MAYA AI · HOŞ GELDİN</span><h1>Merhaba, '+safe(auth.user.firstName||'')+'!</h1><p>Ben Maya, kişisel Almanca öğretmenin. Önce seni tanıyacağım, sonra uygulamayı birlikte keşfedeceğiz.</p>';
      else if(step===1)body='<span class="da-ob-caption">SENİ TANIYALIM</span><h1>Almancayı ne kadar biliyorsun?</h1><p>Sana uygun eğitim yolunu seçelim.</p><div class="da-ob-choices"><button type="button" class="da-ob-choice" data-ob-path="zero" aria-pressed="'+(path==='zero')+'"><strong>Hiç bilmiyorum / yeniyim</strong><small>İlk kelimelerden başlayalım. Sınav zorunlu değil.</small></button><button type="button" class="da-ob-choice" data-ob-path="experienced" aria-pressed="'+(path==='experienced')+'"><strong>Biraz veya iyi biliyorum</strong><small>Seviyeni ölçüp bildiklerini tekrar etmeden ilerleyelim.</small></button></div>';
      else if(step===2)body='<span class="da-ob-caption">İLK KELİME KARTIN</span><h1>Birlikte deneyelim.</h1><p>Almanca kelimenin anlamını görmek için karta dokun.</p><button type="button" class="da-ob-word" id="da-ob-flip"><strong lang="de">Hallo!</strong><span id="da-ob-meaning">Anlamını görmek için dokun</span></button><p>Kelime kartlarında böyle çalışacak, sonra öğrendiklerini alıştırmalarla pekiştireceksin.</p>';
      else {const f=tourFeatures[step-3];body='<span class="da-ob-caption">UYGULAMAYI KEŞFET</span><div class="da-ob-art">'+icon(f.icon)+'</div><h1>'+f.title+'</h1><p>'+f.desc+'</p><div class="da-ob-feature">'+icon(f.icon)+'<div><strong>'+f.label+'</strong><small>'+f.where+'</small></div></div>'+(step===8?'<p>Hazırsan artık kişisel eğitimine başlayabilirsin.</p>':'');}
      dialog.innerHTML='<section class="da-card da-onboard" role="dialog" aria-modal="true" aria-labelledby="da-ob-title"><div class="da-ob-shell"><header class="da-ob-top"><div class="da-ob-brand"><img src="./favicon.svg" alt="">Maya AI</div><small>'+(step+1)+' / 9</small>'+(replay?'<button type="button" id="da-ob-close">Kapat</button>':'')+'</header><div class="da-ob-progress" aria-hidden="true">'+Array.from({length:9},(_,n)=>'<i class="'+(n<=step?'on':'')+'"></i>').join('')+'</div><div class="da-ob-content">'+body+'</div><footer class="da-ob-actions">'+(step?'<button type="button" id="da-ob-back">Geri</button>':'')+'<button type="button" class="da-ob-primary" id="da-ob-next" '+(step===1&&!path?'disabled':'')+'>'+(step===8?(replay?'Bitir':'Eğitime başla'):'Devam et →')+'</button></footer></div></section>';
      const q=id=>dialog.querySelector(id);
      const title=q('h1');title.id='da-ob-title';title.tabIndex=-1;title.focus({preventScroll:true});
      for(const btn of dialog.querySelectorAll('[data-ob-path]'))btn.onclick=()=>{path=btn.dataset.obPath;render()};
      if(q('#da-ob-flip'))q('#da-ob-flip').onclick=()=>{const el=q('#da-ob-meaning');el.textContent=el.textContent==='Merhaba!'?'Anlamını görmek için dokun':'Merhaba!'};
      if(q('#da-ob-back'))q('#da-ob-back').onclick=()=>{step--;render()};
      if(q('#da-ob-close'))q('#da-ob-close').onclick=()=>{dialog.hidden=true;dialog.innerHTML=''};
      q('#da-ob-next').onclick=()=>{if(step===1&&!path)return;if(step===8){q('#da-ob-next').disabled=true;void finish();return}step++;render()};
    };
    render();return true;
  }
  const c1ProfileStyle=document.createElement('style');c1ProfileStyle.textContent=`
  body #da-auth-screen .da-profile-c1 .da-profile-head{margin:22px 0;gap:15px}
  body #da-auth-screen .da-profile-c1 .da-profile-head .da-profile-avatar{width:68px;height:68px}
  body #da-auth-screen .da-profile-c1 .c1-profile-edit-link{display:block;padding:5px 0;background:none!important;border:0!important;box-shadow:none!important;font-size:12px;color:var(--green)!important}
  body #da-auth-screen .da-profile-c1 .da-profile-level{padding:18px;min-height:106px}
  body #da-auth-screen .da-profile-c1 .da-profile-level h2{max-width:70%;font-size:22px}
  .c1-profile-level-tag{position:absolute;right:16px;top:18px;border-radius:16px;padding:12px 14px;background:var(--paper);border:1px solid var(--line);color:var(--green);font-size:27px;font-weight:800}
  body #da-auth-screen .da-profile-c1 #da-profile-placement{background:none!important;border:0!important;padding:8px 0;margin-top:8px}
  body #da-auth-screen .da-profile-c1 .da-profile-stats{gap:0;padding:12px 0;border:1px solid var(--line);border-radius:17px;background:color-mix(in srgb,var(--paper) 80%,transparent)}
  body #da-auth-screen .da-profile-c1 .da-profile-stat{background:none;border:0;box-shadow:none;border-radius:0}
  body #da-auth-screen .da-profile-c1 .da-profile-stat+.da-profile-stat{border-left:1px solid var(--line)}
  .c1-profile-group{font-size:13px;color:var(--muted);margin:20px 0 7px;font-weight:650}
  body #da-auth-screen .da-profile-c1 .da-profile-menu{margin:0 0 12px;background:color-mix(in srgb,var(--paper) 82%,transparent)}
  body #da-auth-screen .da-profile-c1 .da-profile-menu button{min-height:48px;padding:12px}
  body #da-auth-screen .da-profile-c1 .da-profile-bottom{margin-top:10px}
  body #da-auth-screen .da-profile-c1 form{gap:15px;padding:10px 0}
  body #da-auth-screen .da-profile-c1 form label{display:grid;gap:6px}
  `;document.head.append(c1ProfileStyle);
  function account() {
    if (!auth?.user || document.getElementById('da-account-action')) return;
    const key='deutschai-personal-profile-v1';
    const read=k=>{try{return JSON.parse(store.getItem(k)||'null')||{}}catch{return {}}};
    const levels=['A1','A2','B1','B2','C1','C2'];
    const measuredLevel=()=>{const p=read('deutschai-ai-placement-v1'),exam=read('deutschai-ai-placement-exam-v1');if(exam.status==='completed'&&levels.includes(exam.results?.level))return {level:exam.results.level,provisional:exam.results.confidence==='Düşük'||exam.results.source==='local-fallback'};return levels.includes(p.level)?{level:p.level,provisional:Number(p.confidence)<.65}:null;};
    const validPhoto=v=>typeof v==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<60000;
    const b=document.createElement('button');b.id='da-account-action';b.className='da-account-button';b.setAttribute('aria-haspopup','dialog');
    const style=document.createElement('style');
    style.textContent=`
      #da-account-action{display:flex;align-items:center;gap:7px}
      .study-header .study-tools:has(#da-account-action){display:flex;align-items:center;gap:6px;flex-wrap:nowrap}
      .study-header #da-account-action{position:relative!important;inset:auto!important;z-index:auto;flex:none;max-width:125px;min-width:0;padding:5px 8px;border-radius:14px;background:linear-gradient(145deg,#ffffff20,#ffffff08);border:1px solid #b8a9ed60;box-shadow:inset 0 1px 0 #ffffff30;color:var(--ink,#fff);font-size:12px;white-space:nowrap}
      .study-header #da-account-action .da-profile-label{overflow:hidden;text-overflow:ellipsis;max-width:68px}
      @media(max-width:600px){body .app.study-app>.study-header .study-brand{font-size:clamp(12px,3.6vw,17px);gap:7px}body .app.study-app>.study-header .study-mark{width:34px;height:34px} .study-header #da-account-action{max-width:100px;padding:4px 6px;gap:4px;min-height:40px}.study-header #da-account-action .da-profile-avatar{width:27px;height:27px}.study-header #da-account-action .da-profile-label{max-width:45px}body .app.study-app>.study-header .study-appearance>summary{width:36px;height:40px}}
      @media(max-width:360px){.study-header #da-account-action .da-profile-label{max-width:34px}.study-header #da-account-action{padding:4px;gap:3px}}
      .da-profile-avatar{display:inline-grid;place-items:center;overflow:hidden;flex:none;border-radius:50%;background:linear-gradient(145deg,color-mix(in srgb,var(--green,#b59aff) 65%,var(--paper,#252347)),var(--paper,#252347));color:var(--ink,#fff);font-weight:800;width:32px;height:32px;border:1px solid var(--line,#ffffff65)}
      .da-profile-avatar img{width:100%;height:100%;object-fit:cover}
      #da-auth-screen:has(.da-profile-card){background:color-mix(in srgb,var(--bg,#101329) 38%,transparent);backdrop-filter:blur(9px) saturate(120%);-webkit-backdrop-filter:blur(9px) saturate(120%);color:var(--ink,#fff)}
      #da-auth-screen .da-profile-card{box-sizing:border-box;width:min(470px,100%);max-height:calc(100dvh - 36px);padding:22px;border-radius:28px;background:radial-gradient(ellipse at 5% 0%,color-mix(in srgb,var(--green,#b59aff) 24%,transparent),transparent 55%),radial-gradient(ellipse at 100% 100%,color-mix(in srgb,var(--green,#b59aff) 16%,transparent),transparent 55%),linear-gradient(145deg,color-mix(in srgb,var(--paper,#252347) 87%,transparent),color-mix(in srgb,var(--bg,#101329) 80%,transparent));border:1px solid color-mix(in srgb,var(--green,#b59aff) 42%,var(--line,#ffffff44));box-shadow:inset 0 1px 1px #ffffff55,inset 0 -1px 14px color-mix(in srgb,var(--green,#b59aff) 14%,transparent),0 24px 80px #0006;backdrop-filter:blur(32px) saturate(160%);-webkit-backdrop-filter:blur(32px) saturate(160%);color:var(--ink,#fff)}
      .da-profile-head{display:flex;gap:15px;align-items:center;margin:15px 0}.da-profile-head .da-profile-avatar{width:72px;height:72px;font-size:25px}
      .da-profile-head h2{margin:0;overflow-wrap:anywhere}#da-auth-screen .da-profile-card :is(p,label,small,.da-profile-muted){color:var(--muted,#c9c1e4)}
      .da-profile-level,.da-profile-stat{border:1px solid var(--line,#ffffff33);border-radius:16px;background:linear-gradient(145deg,color-mix(in srgb,var(--green,#b59aff) 10%,transparent),color-mix(in srgb,var(--paper,#252347) 38%,transparent));padding:12px;box-shadow:inset 0 1px 0 #ffffff20}
      .da-profile-level h2{color:var(--green,#b59aff)}
      .da-profile-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:10px 0}.da-profile-stat{text-align:center}.da-profile-stat b{display:block;font-size:20px}.da-profile-stat small{font-size:11px}
      #da-auth-screen .da-profile-card button{color:var(--ink,#fff);background:linear-gradient(145deg,color-mix(in srgb,var(--green,#b59aff) 25%,var(--paper,#252347)),color-mix(in srgb,var(--green,#b59aff) 10%,var(--paper,#252347)));border-color:color-mix(in srgb,var(--green,#b59aff) 38%,var(--line,#ffffff44));box-shadow:inset 0 1px 0 #ffffff28}
      #da-auth-screen .da-profile-card input,#da-auth-screen .da-profile-card textarea,#da-auth-screen .da-profile-card select{width:100%;box-sizing:border-box;background:var(--paper,#252347);color:var(--ink,#fff);border:1px solid var(--line,#ffffff44);border-radius:10px;padding:10px;font:inherit}
      .da-community-card{width:min(540px,100%)!important}.da-community-member{display:flex;gap:12px;align-items:flex-start;margin:10px 0;overflow-wrap:anywhere}.da-community-member .da-profile-avatar{width:48px;height:48px}.da-community-member small{display:block;margin:4px 0}.da-community-badges{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.da-community-badges span{font-size:11px;padding:5px 8px;border-radius:999px;border:1px solid var(--line,#ffffff33);background:color-mix(in srgb,var(--green,#b59aff) 12%,transparent)}
      /* Shared theme glass for management, with subtle purple staff accents. */
      #da-auth-screen:has(.da-admin-card){background:color-mix(in srgb,var(--bg,#101329) 35%,#09091d44);-webkit-backdrop-filter:blur(10px) saturate(125%);backdrop-filter:blur(10px) saturate(125%);color:var(--ink,#fff)}
      #da-auth-screen .da-admin-card{box-sizing:border-box;width:min(1040px,100%);max-height:calc(100dvh - 36px);padding:clamp(14px,3vw,28px);border-radius:28px;color:var(--ink,#fff);border:1px solid color-mix(in srgb,var(--green,#b59aff) 35%,var(--line,#ffffff44));background:radial-gradient(ellipse at 5% 0%,color-mix(in srgb,var(--green,#b59aff) 19%,transparent),transparent 50%),linear-gradient(145deg,color-mix(in srgb,var(--paper,#252347) 94%,transparent),color-mix(in srgb,var(--bg,#101329) 88%,transparent));-webkit-backdrop-filter:blur(32px) saturate(160%);backdrop-filter:blur(32px) saturate(160%);box-shadow:inset 0 1px 0 #ffffff55,0 24px 80px #0006;overscroll-behavior:contain}
      #da-auth-screen .da-admin-heading{display:flex;align-items:center;gap:12px;min-width:0}#da-auth-screen .da-admin-heading h1{font-size:clamp(20px,4.5vw,29px);letter-spacing:-.045em;margin:3px 0}#da-auth-screen .da-admin-heading small{font-size:10px;letter-spacing:.13em;font-weight:800;color:var(--green,#b59aff)}#da-auth-screen .da-admin-heading p{font-size:12px;margin:0}
      #da-auth-screen .da-admin-emblem{display:grid;place-items:center;flex:none;width:45px;height:45px;border:1px solid color-mix(in srgb,var(--green,#b59aff) 40%,transparent);border-radius:15px;background:color-mix(in srgb,var(--green,#b59aff) 20%,transparent);box-shadow:inset 0 1px 0 #ffffff30;color:var(--green,#b59aff);font-size:26px}
      #da-auth-screen .da-admin-top{align-items:center;padding-bottom:14px;border-bottom:1px solid var(--line,#ffffff33)}#da-auth-screen #da-admin-close{border-radius:50%;width:36px;height:36px;padding:0;flex:none}
      #da-auth-screen .da-admin-card :is(p,label,small,.da-admin-activity-summary){color:var(--muted,#c9c1e4)}
      #da-auth-screen .da-admin-card :is(.da-admin-section,.da-admin-stat-grid>div,.da-admin-user,.da-admin-activity,.da-admin-day){background:linear-gradient(145deg,color-mix(in srgb,var(--green,#b59aff) 8%,var(--paper,#252347)),color-mix(in srgb,var(--paper,#252347) 65%,transparent));border:1px solid var(--line,#ffffff33);box-shadow:inset 0 1px 0 #ffffff19}
      #da-auth-screen .da-admin-card .da-admin-section{border-radius:21px;padding:clamp(12px,3vw,18px)}#da-auth-screen .da-admin-card .da-admin-stat-grid{margin-top:16px}#da-auth-screen .da-admin-card .da-admin-stat-grid b{color:var(--green,#b59aff);font-variant-numeric:tabular-nums}
      #da-auth-screen .da-admin-card :is(input,select){background:var(--paper,#252347);color:var(--ink,#fff);border:1px solid var(--line,#ffffff44);border-radius:12px}
      #da-auth-screen .da-admin-card button{background:linear-gradient(145deg,color-mix(in srgb,var(--green,#b59aff) 20%,var(--paper,#252347)),color-mix(in srgb,var(--green,#b59aff) 8%,var(--paper,#252347)));color:var(--ink,#fff);border-color:color-mix(in srgb,var(--green,#b59aff) 35%,var(--line,#ffffff44));box-shadow:inset 0 1px 0 #ffffff22;border-radius:12px}
      #da-auth-screen .da-admin-card .da-admin-danger{background:color-mix(in srgb,#dc557b 17%,var(--paper,#252347));color:var(--ink,#fff);border-color:#dc557b80}
      #da-auth-screen .da-admin-card .da-admin-user-extra span{background:color-mix(in srgb,var(--green,#b59aff) 10%,transparent);color:var(--ink,#fff);border-color:var(--line,#ffffff33)}
      #da-auth-screen .da-admin-card .da-admin-day b{color:var(--ink,#fff)}#da-auth-screen .da-admin-card .da-admin-day.visited{background:color-mix(in srgb,var(--green,#b59aff) 22%,var(--paper,#252347));border-color:var(--green,#b59aff)}
      #da-auth-screen :is(.da-community-member,.da-admin-user)[data-staff]{border:1px solid #b28aff85;background:radial-gradient(ellipse at 0% 0%,#ad7aff20,transparent 72%),color-mix(in srgb,var(--paper,#252347) 85%,transparent);box-shadow:0 0 15px #a16bfa25,inset 0 1px 0 #c5a5ff44}
      #da-auth-screen :is(.da-community-member,.da-admin-user)[data-staff="founder"]{border-color:#c2a0ffb0;box-shadow:0 0 20px #b17aff38,inset 0 1px 0 #d9c2ff60}
      html body #da-auth-screen .da-community-member[data-staff="founder"],html body #da-auth-screen .da-community-member[data-staff="vip"]{position:relative;isolation:isolate;overflow:visible!important;border-radius:20px!important;padding:15px!important}
      html body #da-auth-screen .da-community-member[data-staff="founder"]{border:1px solid #c59bff!important;background:radial-gradient(ellipse at 5% 0%,#9253e941,transparent 75%),var(--paper,#211b36)!important;box-shadow:0 0 22px #ad72fa45,inset 0 0 18px #b57aff18!important}
      html body #da-auth-screen .da-community-member[data-staff="vip"]{border:1px solid #e7b96b!important;background:radial-gradient(ellipse at 0% 0%,#d9a74a33,transparent 78%),var(--paper,#211b36)!important;box-shadow:0 0 18px #f6c66b38,inset 0 0 18px #f5c45a15!important}
      html body #da-auth-screen .da-community-member[data-staff="founder"] .da-community-role-chip,html body #da-auth-screen .da-community-member[data-staff="vip"] .da-community-role-chip{font-weight:800!important;letter-spacing:.13em;padding:5px 11px!important;border-radius:9px!important}
      html body #da-auth-screen .da-community-member[data-staff="founder"] .da-community-role-chip{color:#e0c4ff!important;background:#7541a8!important;border-color:#d8b5ff!important;text-shadow:0 0 9px #e6c4ff70}
      html body #da-auth-screen .da-community-member[data-staff="vip"] .da-community-role-chip{color:#ffe4a1!important;background:#6a4b22!important;border-color:#e9be6c!important;text-shadow:0 0 10px #ffd16a80}
      html body #da-auth-screen .da-community-member[data-staff="vip"] .da-profile-avatar{border:2px solid #eac574!important;box-shadow:0 0 16px #ffcb6655!important}
      html body #da-auth-screen .da-community-member[data-staff="founder"] .da-profile-avatar{border:2px solid #c49aff!important;box-shadow:0 0 18px #c08aff80!important}
      @media(prefers-reduced-motion:no-preference){
        #da-auth-screen .da-community-member[data-staff="founder"] .da-community-role-chip{animation:mayaFounderGlow 3s ease-in-out infinite}
        #da-auth-screen .da-community-member[data-staff="vip"] .da-community-role-chip{animation:mayaVipGlow 3.4s ease-in-out infinite}
      }
      @keyframes mayaFounderGlow{0%,100%{box-shadow:0 0 4px #bc87ff40}50%{box-shadow:0 0 15px #bc87ff99}}
      @keyframes mayaVipGlow{0%,100%{box-shadow:0 0 4px #ffd17b40}50%{box-shadow:0 0 14px #ffd17b99}}
      #da-auth-screen .da-community-member[data-staff] .da-profile-avatar{border-color:#c2a0ffb0;box-shadow:0 0 12px #b184ff55}
      #da-auth-screen .da-community-member[data-staff] .da-community-badges span{border-color:#b28aff70}
      @media(max-width:600px){#da-auth-screen:has(.da-admin-card){padding:10px}#da-auth-screen .da-admin-card{max-height:calc(100dvh - 20px);padding:14px;border-radius:24px}#da-auth-screen .da-admin-heading{gap:8px}#da-auth-screen .da-admin-emblem{width:38px;height:38px}#da-auth-screen .da-admin-actions{flex-wrap:wrap;gap:6px}#da-auth-screen .da-admin-actions button{flex:1;min-height:40px}}
      .da-level-tag{display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--accent,#9670ed) 20%,var(--paper,#252347));border:1px solid color-mix(in srgb,var(--accent,#9670ed) 55%,transparent);color:var(--ink,#fff);font-size:10px;font-weight:800;line-height:1;padding:5px 6px;border-radius:8px;flex:none}
      #da-auth-screen .da-profile-v2{padding:18px;width:min(420px,100%);overflow:auto;max-height:calc(100dvh - 30px)}
      #da-auth-screen .da-profile-v2 .da-profile-top{margin:0;justify-content:space-between;align-items:center}#da-auth-screen .da-profile-v2 #da-close{width:35px;height:35px;padding:0;border-radius:50%}
      #da-auth-screen .da-profile-v2 .da-profile-head{margin:17px 0;gap:12px}#da-auth-screen .da-profile-v2 .da-profile-head .da-profile-avatar{width:58px;height:58px}#da-auth-screen .da-profile-v2 .da-profile-head h2{font-size:21px}#da-auth-screen .da-profile-v2 .da-profile-head .da-level-tag{margin-top:6px}
      #da-auth-screen .da-profile-v2 .da-profile-level{position:relative;padding:13px}#da-auth-screen .da-profile-v2 .da-profile-level h2{font-size:23px}
      #da-auth-screen .da-profile-v2 #da-profile-placement{display:flex;justify-content:space-between;width:100%;margin-top:10px;padding:8px 10px;font-size:12px}
      #da-auth-screen .da-profile-v2 .da-profile-stat{padding:9px 4px}#da-auth-screen .da-profile-v2 .da-profile-stat b{font-size:19px}
      #da-auth-screen .da-profile-v2 .da-profile-menu{display:grid;gap:0;border:1px solid var(--line,#ffffff33);border-radius:16px;overflow:hidden;margin:12px 0}
      #da-auth-screen .da-profile-v2 .da-profile-menu button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;padding:12px 10px;background:transparent;box-shadow:none;border:0;border-radius:0;font-size:13px;font-weight:600}
      #da-auth-screen .da-profile-v2 .da-profile-menu button+button{border-top:1px solid var(--line,#fff3)}#da-auth-screen .da-profile-v2 .da-profile-menu button span:last-child{margin-left:auto;color:var(--muted,#bdb4d2);font-size:20px}
      .da-profile-icon{width:25px;height:25px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent,#9670ed) 15%,transparent);border-radius:8px;color:var(--accent,#b59aff);font-size:16px}
      #da-auth-screen .da-profile-v2 #da-logout{color:#e66b8a}#da-auth-screen .da-profile-v2 #da-profile-bio{font-size:13px;margin:10px 0}#da-auth-screen .da-profile-v2 .da-profile-bottom{margin-bottom:0}
      @media(max-width:600px){.study-header #da-account-action:has(.da-level-tag){max-width:120px}.study-header #da-account-action:has(.da-level-tag) .da-profile-label{max-width:32px}}
      .da-profile-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.da-profile-card form{display:grid;gap:10px}.da-profile-card [hidden]{display:none!important}

      #da-auth-screen .da-profile-aurora{width:min(850px,100%)!important;padding:24px!important;border-radius:30px!important;background:radial-gradient(ellipse at 8% 0%,#8b70e326,transparent 45%),linear-gradient(150deg,var(--paper,#19182c),var(--bg,#101122))!important;box-shadow:0 28px 90px #0007!important}
      #da-auth-screen .da-profile-aurora .da-profile-top{position:sticky;top:0;z-index:2;padding:0 0 16px;border-bottom:1px solid var(--line,#ffffff22);background:var(--paper,#19182c);border-radius:12px}
      .da-profile-aurora .da-profile-top strong{font-size:23px;letter-spacing:-.04em}
      .da-profile-aurora .da-profile-kicker{display:block;font-size:9px;letter-spacing:.14em;margin-top:4px;font-weight:600}
      #da-auth-screen .da-profile-aurora #da-profile-main:not([hidden]){display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr);gap:20px;align-items:start;padding-top:18px}
      .da-profile-aurora .da-profile-summary,.da-profile-aurora .da-profile-settings{min-width:0}
      #da-auth-screen .da-profile-aurora .da-profile-head{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;margin:0 0 14px;padding:26px 12px 18px;border-radius:24px;border:1px solid #a48cf43b;background:radial-gradient(ellipse at 50% 0%,#9676f02c,transparent 80%),#a28bff08}
      #da-auth-screen .da-profile-aurora .da-profile-head .da-profile-avatar{width:88px;height:88px;font-size:30px;border:2px solid #b6a1ff99;box-shadow:0 0 0 6px #a68cff14,0 0 30px #9878ff30}
      #da-auth-screen .da-profile-aurora .da-profile-head h2{font-size:clamp(20px,3vw,26px);letter-spacing:-.04em;margin:0}
      #da-auth-screen .da-profile-aurora #da-profile-edit{display:block;margin:10px auto 0;padding:8px 15px;border-radius:999px;font-size:12px;background:#9d86ee14;border:1px solid #ad97f443}
      #da-auth-screen .da-profile-aurora .da-profile-level{border-radius:20px;padding:17px;background:linear-gradient(135deg,#a990ff15,#54cce509);box-shadow:none}
      #da-auth-screen .da-profile-aurora .da-profile-stat{padding:14px 5px;border-radius:17px;box-shadow:none;background:#a990ff09}
      #da-auth-screen .da-profile-aurora .da-profile-stat b{font-size:23px;letter-spacing:-.035em}
      #da-auth-screen .da-profile-aurora .c1-profile-group{margin:3px 0 9px;font-size:12px;letter-spacing:.07em;color:var(--muted,#c2b9dc);font-weight:650}
      #da-auth-screen .da-profile-aurora .da-profile-menu{margin:0 0 18px;border-radius:20px;background:#a990ff07;border:1px solid var(--line,#ffffff22)}
      #da-auth-screen .da-profile-aurora .da-profile-menu button{min-height:54px;padding:10px 13px;gap:12px;font-size:13px;transition:background .15s}
      #da-auth-screen .da-profile-aurora .da-profile-menu button:hover{background:#a990ff14}
      #da-auth-screen .da-profile-aurora .da-profile-icon{width:34px;height:34px;flex:none;border-radius:11px;background:#a990ff15;color:#b19bf5}
      .da-profile-aurora .da-profile-icon svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}
      #da-auth-screen .da-profile-aurora #da-profile-bottom{margin:8px 0 0}
      #da-auth-screen .da-profile-aurora #da-profile-form:not([hidden]){grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding-top:18px}
      #da-auth-screen .da-profile-aurora #da-profile-form :is(h2,p,button[type=submit],#da-profile-back){grid-column:1/-1}
      #da-auth-screen .da-profile-aurora #da-profile-form label{display:grid;gap:7px;font-size:13px;align-content:start}
      #da-auth-screen .da-profile-aurora #da-profile-form :is(input,textarea,select){border-radius:13px;padding:12px}
      #da-auth-screen .da-profile-aurora #da-profile-form button[type=submit]{min-height:46px;border-radius:15px;background:linear-gradient(110deg,#725bc5,#486cae);color:white}
      @media(max-width:640px){#da-auth-screen .da-profile-aurora{width:min(440px,100%)!important;padding:16px!important;border-radius:25px!important;max-height:calc(100dvh - 24px)}#da-auth-screen .da-profile-aurora #da-profile-main:not([hidden]),#da-auth-screen .da-profile-aurora #da-profile-form:not([hidden]){grid-template-columns:minmax(0,1fr);gap:13px}#da-auth-screen .da-profile-aurora .da-profile-head{padding:19px 10px 15px}#da-auth-screen .da-profile-aurora .da-profile-head .da-profile-avatar{width:76px;height:76px}}

      #da-auth-screen .da-profile-aurora .da-profile-level{display:grid!important;grid-template-columns:minmax(0,1fr) auto;column-gap:12px;row-gap:4px;align-items:center}
      #da-auth-screen .da-profile-aurora .da-profile-level>small{grid-column:1;min-width:0;overflow-wrap:anywhere}
      #da-auth-screen .da-profile-aurora .da-profile-level>h2{grid-column:1;grid-row:2;min-width:0;overflow-wrap:anywhere;font-size:clamp(16px,4vw,22px);line-height:1.2}
      #da-auth-screen .da-profile-aurora .c1-profile-level-tag{position:static!important;grid-column:2;grid-row:1/span 3;align-self:center;padding:8px 10px;font-size:23px;margin:0;min-width:0}
      #da-auth-screen .da-profile-aurora #da-profile-placement{grid-column:1/-1;min-width:0}
      #da-auth-screen .da-profile-aurora #da-profile-form:not([hidden]){display:flex;flex-direction:column;gap:0;max-width:570px;margin:auto;padding:20px 0 8px}
      #da-auth-screen .da-profile-aurora #da-profile-back{align-self:flex-start;background:transparent;border:0;box-shadow:none;padding:8px 0;color:var(--muted)}
      #da-auth-screen .da-profile-aurora #da-profile-form h2{font-size:25px;letter-spacing:-.04em;margin:12px 0 20px}
      .da-edit-photo{display:flex;align-items:center;gap:16px;padding:18px;border:1px solid var(--line);border-radius:22px;background:#a990ff0b;margin-bottom:14px}
      .da-edit-photo .da-profile-avatar{width:74px;height:74px;font-size:26px}
      .da-edit-photo>div{min-width:0;display:grid;gap:6px}
      .da-edit-photo strong{overflow-wrap:anywhere}
      #da-auth-screen .da-profile-aurora #da-profile-form .da-edit-photo-link{display:block;color:#a9a2ff;cursor:pointer;font-weight:650}
      .da-edit-file{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;opacity:0;overflow:hidden}
      #da-auth-screen .da-profile-aurora #da-profile-remove{background:transparent;border:0;box-shadow:none;color:#e58aa4;padding:0;text-align:left;font-size:12px}
      #da-auth-screen .da-profile-aurora #da-profile-form>label{padding:14px 0;border-bottom:1px solid var(--line);display:grid;gap:6px}
      #da-auth-screen .da-profile-aurora #da-profile-form>label :is(input,textarea,select){background:transparent;border:0;padding:5px 0;border-radius:0;font-size:15px}
      #da-auth-screen .da-profile-aurora #da-profile-form>label select option{background:var(--paper);color:var(--ink)}
      #da-auth-screen .da-profile-aurora #da-profile-form>p{font-size:12px;line-height:1.5;margin:16px 0}
      body #da-auth-screen .da-admin-aurora{width:min(1050px,100%)!important;border-radius:28px!important;padding:clamp(16px,3vw,30px)!important;background:radial-gradient(ellipse at 10% 0%,#9676f01b,transparent 48%),var(--paper)!important}
      body #da-auth-screen .da-admin-aurora .da-admin-tabs{display:flex;gap:8px;padding:6px;background:#a990ff0a;border:1px solid var(--line);border-radius:16px;margin:18px 0;overflow:auto}
      body #da-auth-screen .da-admin-aurora .da-admin-tabs button{flex:1;min-width:max-content;border-radius:11px!important;padding:10px 14px!important}
      body #da-auth-screen .da-admin-aurora .da-admin-tabs button[aria-pressed="true"]{background:#9276e82c!important;color:var(--ink)!important}
      body #da-auth-screen .da-admin-aurora .da-admin-stat-grid>div{padding:20px 12px!important;border:1px solid var(--line)!important;border-radius:19px!important;background:#a990ff0b!important}
      body #da-auth-screen .da-admin-aurora .da-admin-user{padding:0 12px!important;margin:8px 0;border:1px solid var(--line)!important;border-radius:16px!important;background:#a990ff08!important}
      body #da-auth-screen .da-admin-aurora .da-admin-person{padding:13px 2px!important}
      .da-admin-aurora .da-admin-email{font-size:12px;opacity:.8;overflow-wrap:anywhere}
      .da-admin-aurora .da-admin-person-role{padding:6px 9px;border-radius:999px;background:#a990ff17;color:var(--ink)}
      .da-admin-aurora .da-admin-detail-head{align-items:flex-start;padding:20px 16px;border:1px solid var(--line);border-radius:20px;background:#a990ff09}
      .da-admin-aurora .da-admin-user-info{flex:1;min-width:0}
      .da-admin-identity{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 0}
      .da-admin-identity>div{min-width:0;padding:12px;border:1px solid var(--line);border-radius:12px}
      .da-admin-identity dt{font-size:11px;color:var(--muted);margin-bottom:5px}
      .da-admin-identity dd{margin:0;overflow-wrap:anywhere;font-size:13px;color:var(--ink)}
      body #da-auth-screen .da-admin-aurora .da-admin-detail-section{padding:18px 0}
      body #da-auth-screen .da-admin-aurora .da-admin-actions{max-width:none;grid-template-columns:repeat(2,minmax(0,1fr))}
      @media(max-width:600px){.da-admin-identity{grid-template-columns:minmax(0,1fr)}.da-admin-aurora .da-admin-detail-head{flex-direction:column}.da-admin-aurora .da-admin-user-info{width:100%}body #da-auth-screen .da-admin-aurora .da-admin-actions{grid-template-columns:minmax(0,1fr)}}

/* Aurora administration: final scoped overrides, loaded after legacy styles. */
html body #da-auth-screen .da-admin-studio.da-admin-aurora{box-sizing:border-box!important;padding:22px!important;background:var(--bg,#13121f)!important}
html body #da-auth-screen .da-admin-aurora .da-admin-tabs{position:sticky;top:0;display:flex!important;gap:5px!important;padding:5px!important;border:1px solid var(--line)!important;border-radius:15px!important;background:var(--paper,#201d30)!important;margin:0 0 18px!important}
html body #da-auth-screen .da-admin-aurora .da-admin-tabs button{border:0!important;border-radius:10px!important;padding:10px 8px!important;font-size:13px!important}
html body #da-auth-screen .da-admin-aurora .da-admin-tabs button[aria-pressed=true]{background:#a38bf32a!important;color:var(--ink)!important;border:0!important}
html body #da-auth-screen .da-admin-aurora #da-admin-detail-content{display:grid;gap:14px;margin-top:14px;min-width:0}
html body #da-auth-screen .da-admin-aurora .da-admin-detail-head{margin:0!important;padding:16px!important;display:flex;flex-direction:row;gap:12px;border-radius:20px!important;border:1px solid var(--line)!important;background:#a990ff09!important;box-shadow:none!important;min-width:0}
html body #da-auth-screen .da-admin-aurora .da-admin-user-info{min-width:0;flex:1;width:auto!important}
html body #da-auth-screen .da-admin-aurora .da-admin-user-info>strong{font-size:14px;overflow-wrap:anywhere}
html body #da-auth-screen .da-admin-aurora .da-admin-person-avatar{width:44px;height:44px;border-radius:15px;background:#9b83f326;color:var(--ink)}
html body #da-auth-screen .da-admin-aurora .da-admin-identity{display:grid;grid-template-columns:minmax(0,1fr);gap:0;margin:10px 0 0}
html body #da-auth-screen .da-admin-aurora .da-admin-identity>div{padding:7px 0;border:0;border-bottom:1px solid var(--line);border-radius:0}
html body #da-auth-screen .da-admin-aurora .da-admin-identity dt{font-size:10px;margin-bottom:3px}
html body #da-auth-screen .da-admin-aurora .da-admin-identity dd{font-size:12px;overflow-wrap:anywhere}
html body #da-auth-screen .da-admin-aurora .da-admin-detail-section{min-width:0;margin:0!important;padding:16px!important;border:1px solid var(--line)!important;border-radius:20px!important;background:#a990ff08!important;box-shadow:none!important}
html body #da-auth-screen .da-admin-aurora .da-admin-detail-section h2{font-size:16px!important;margin:0 0 14px!important}
html body #da-auth-screen .da-admin-aurora .da-admin-user-extra{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px!important}
.da-admin-mini-stat{display:grid;gap:6px;min-width:0;padding:11px;border:1px solid var(--line);border-radius:13px;background:#a990ff09}
.da-admin-mini-stat small{font-size:11px}.da-admin-mini-stat strong{font-size:15px;font-weight:650;overflow-wrap:anywhere;letter-spacing:-.025em}
html body #da-auth-screen .da-admin-aurora .da-admin-actions{display:grid!important;grid-template-columns:minmax(0,1fr);gap:8px!important;max-width:none!important}
html body #da-auth-screen .da-admin-aurora .da-admin-actions :is(button,select){min-height:43px;border-radius:12px!important;padding:10px 12px!important;font-size:13px!important;text-align:left}
html body #da-auth-screen .da-admin-aurora #da-admin-detail-back{font-size:12px;padding:8px 12px;border-radius:10px!important}
html body #da-auth-screen .da-profile-aurora .c1-profile-level-tag{position:static!important;align-self:center!important;justify-self:end!important;display:inline-flex!important;align-items:center;justify-content:center;font-size:12px!important;font-weight:650!important;line-height:1.2!important;padding:5px 8px!important;border-radius:8px!important;width:auto!important;height:auto!important;min-width:0!important;min-height:0!important;box-shadow:none!important}
html body #da-auth-screen .da-profile-aurora .da-profile-level>h2{font-size:18px!important;line-height:1.25!important}
@media(min-width:850px){
html body #da-auth-screen .da-admin-studio.da-admin-aurora{width:min(1200px,96vw)!important;height:auto!important;max-height:94dvh!important;border:1px solid var(--line)!important;border-radius:24px!important;padding:28px!important}
html body #da-auth-screen .da-admin-aurora #da-admin-detail-content{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:16px}
html body #da-auth-screen .da-admin-aurora .da-admin-detail-head{grid-row:span 2}
html body #da-auth-screen .da-admin-aurora .da-admin-identity{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
html body #da-auth-screen .da-admin-aurora .da-admin-identity>div{padding:10px;border:1px solid var(--line);border-radius:10px}
html body #da-auth-screen .da-admin-aurora .da-admin-toolbar{grid-template-columns:minmax(0,1fr) auto auto!important}
html body #da-auth-screen .da-admin-aurora .da-admin-toolbar select{grid-column:auto!important}
html body #da-auth-screen .da-admin-aurora .da-admin-person-name{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr) minmax(0,1.4fr);align-items:center;gap:12px}
html body #da-auth-screen .da-admin-aurora .da-admin-person-name small{margin:0}
}
@media(max-width:600px){html body #da-auth-screen .da-admin-studio.da-admin-aurora{padding:16px!important;height:100dvh!important;border-radius:0!important}html body #da-auth-screen .da-admin-aurora .da-admin-heading h1{font-size:25px!important}html body #da-auth-screen .da-admin-aurora .da-admin-detail-section{padding:13px!important}.da-admin-mini-stat strong{font-size:14px}}
      .da-award-list{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;font-size:12px;color:var(--muted)}
      .da-award-chip,.da-community-badges .da-custom-award{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;border:1px solid #a990ff60;background:#a990ff16;color:var(--ink);overflow-wrap:anywhere}
      #da-auth-screen .da-award-chip button{padding:0 6px;border-radius:50%;font-size:15px}
      #da-auth-screen .da-award-form{display:grid;grid-template-columns:75px minmax(0,1fr);gap:8px;align-items:end}
      #da-auth-screen .da-award-form label{min-width:0;display:grid;gap:5px;font-size:12px}
      #da-auth-screen .da-award-form input,#da-auth-screen .da-award-form select{width:100%;min-width:0;box-sizing:border-box;padding:10px}
      #da-auth-screen .da-award-form button{grid-column:1/-1;min-height:40px}

/* Level card: reserve the full line for the heading, even in narrow desktop columns. */
html body #da-auth-screen .da-profile-aurora .da-profile-level{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;grid-template-rows:auto auto auto auto!important;gap:7px 6px!important;padding:14px!important;min-width:0!important}
html body #da-auth-screen .da-profile-aurora .da-profile-level>small:first-child{grid-column:1!important;grid-row:1!important;align-self:center;white-space:normal!important;overflow-wrap:normal!important;font-size:11px!important}
html body #da-auth-screen .da-profile-aurora .c1-profile-level-tag{grid-column:2!important;grid-row:1!important;align-self:center!important;justify-self:end!important;font-size:11px!important;padding:4px 7px!important}
html body #da-auth-screen .da-profile-aurora .da-profile-level>h2{grid-column:1/-1!important;grid-row:2!important;width:100%!important;min-width:0!important;margin:0!important;font-size:clamp(15px,2vw,18px)!important;line-height:1.25!important;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important;hyphens:none!important}
html body #da-auth-screen .da-profile-aurora .da-profile-level>small:not(:first-child){grid-column:1/-1!important;grid-row:3!important;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important;font-size:11px!important;line-height:1.4!important}
html body #da-auth-screen .da-profile-aurora #da-profile-placement{grid-column:1/-1!important;grid-row:4!important;margin-top:3px!important;min-height:34px!important;padding:8px!important;font-size:11px!important;gap:6px;white-space:normal!important;text-align:left!important}

html body #da-auth-screen .da-profile-aurora .da-photo-studio{display:flex!important;flex-direction:column!important;align-items:center!important;gap:9px!important;text-align:center;padding:25px 16px!important;border-radius:24px!important;background:radial-gradient(ellipse at 50% 0%,#ac91ff24,transparent 75%),#a990ff08!important}
html body #da-auth-screen .da-profile-aurora .da-photo-studio .da-photo-portrait{display:block!important;position:relative;margin:0 0 7px}
html body #da-auth-screen .da-profile-aurora .da-photo-studio .da-profile-avatar{width:104px!important;height:104px!important;border:3px solid #bca9ff80;box-shadow:0 0 0 6px #bca9ff12}
html body #da-auth-screen .da-profile-aurora #da-photo-open{position:absolute;right:-4px;bottom:0;display:grid;place-items:center;width:34px;height:34px;padding:0!important;border-radius:50%!important;background:#7961cc!important;color:white!important;border:2px solid var(--paper)!important}
#da-photo-open svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7}
html body #da-auth-screen .da-profile-aurora .da-photo-actions{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px!important;width:100%;margin-top:8px}
html body #da-auth-screen .da-profile-aurora .da-photo-actions button{font-size:12px!important;min-height:42px;border-radius:13px!important;padding:7px!important}
html body #da-auth-screen .da-profile-aurora #da-avatar-grid:not([hidden]){display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;width:100%;max-width:300px;padding:8px}
html body #da-auth-screen .da-profile-aurora #da-avatar-grid button{padding:5px!important;border-radius:18px!important;aspect-ratio:1;min-width:0}
#da-avatar-grid img{display:block;width:100%;border-radius:50%}
html body #da-auth-screen .da-profile-aurora #da-avatar-grid button[aria-pressed=true]{outline:2px solid #b49cff}
html body #da-auth-screen .da-profile-aurora #da-profile-form>button[type=submit]{position:sticky;bottom:0;z-index:1;width:100%;box-shadow:0 -8px 22px #0003!important}
@media(min-width:850px){html body #da-auth-screen .da-profile-aurora #da-profile-form:not([hidden]){display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px 24px;max-width:740px}html body #da-auth-screen .da-profile-aurora .da-photo-studio{grid-column:1;grid-row:3/span 5;align-self:start}html body #da-auth-screen .da-profile-aurora #da-profile-form>label{grid-column:2}html body #da-auth-screen .da-profile-aurora #da-profile-form>p{grid-column:1/-1}}

html body #da-auth-screen .da-admin-person-avatar{overflow:hidden;border-radius:50%!important;flex-shrink:0}
html body #da-auth-screen .da-admin-person-avatar img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
html body #da-auth-screen .da-community-member>div{flex:1;min-width:0;overflow:visible!important}html body #da-auth-screen .da-community-badges .da-custom-award{display:inline-flex!important;visibility:visible!important;opacity:1!important;position:static!important;color:var(--ink,#eee5ff)!important;background:#9670db22!important;border:1px solid #b58aff88!important;max-height:none!important}html body #da-auth-screen .da-community-special-title{font-size:11px!important;color:var(--muted,#bba9d9);margin-top:8px!important}
html body #da-auth-screen .da-community-badges{display:flex!important;flex-wrap:wrap!important;overflow:visible!important;gap:6px!important;max-height:none!important}
html body #da-auth-screen .da-community-badges span{display:inline-flex!important;align-items:center;white-space:normal;overflow-wrap:anywhere;max-width:100%;font-size:11px!important}
html body #da-auth-screen .da-profile-aurora .da-edit-fields{display:flex;flex-direction:column;gap:15px;min-width:0;padding:18px;border:1px solid var(--line);border-radius:22px;background:color-mix(in srgb,var(--paper) 86%,transparent)}
.da-edit-fields header,.da-edit-private{display:grid;gap:5px}.da-edit-fields header strong{font-size:18px;letter-spacing:-.03em}.da-edit-fields header small,.da-edit-private small{font-size:12px;color:var(--muted)}
html body #da-auth-screen .da-profile-aurora .da-edit-fields label{display:grid!important;gap:7px;padding:0!important;margin:0!important;border:0!important;min-width:0}
.da-edit-fields label>span{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:650;color:var(--ink)}.da-edit-fields label>span small{font-size:10px;color:var(--muted);font-weight:400}
html body #da-auth-screen .da-profile-aurora .da-edit-fields :is(input,textarea,select){display:block!important;width:100%!important;min-width:0;box-sizing:border-box;border:1px solid var(--line)!important;border-radius:12px!important;background:var(--bg)!important;color:var(--ink)!important;padding:12px!important;min-height:44px;font-size:16px!important;box-shadow:none!important}
html body #da-auth-screen .da-profile-aurora .da-edit-fields :is(input,textarea,select):focus{outline:2px solid #ab8cf3;outline-offset:1px}
.da-edit-fields textarea{resize:vertical;min-height:90px}.da-edit-private{padding-top:13px;border-top:1px solid var(--line);font-weight:650;font-size:13px}
@media(min-width:850px){html body #da-auth-screen .da-profile-aurora #da-profile-form:not([hidden]){grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr)!important;align-items:start;gap:16px!important;max-width:820px!important}html body #da-auth-screen .da-profile-aurora .da-photo-studio{grid-column:1!important;grid-row:auto!important}html body #da-auth-screen .da-profile-aurora .da-edit-fields{grid-column:2!important;grid-row:auto!important}html body #da-auth-screen .da-profile-aurora #da-profile-form>button[type=submit]{grid-column:1/-1!important}}
@media(max-width:849px){html body #da-auth-screen .da-profile-aurora .da-edit-fields{padding:15px!important;margin-top:12px}}

html body #da-auth-screen .da-profile-aurora #da-profile-bottom:not([hidden]){display:grid!important;gap:8px!important;padding:0!important;margin:16px 0 0!important;border:0!important;background:transparent!important;box-shadow:none!important;overflow:visible!important}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom>button{display:grid!important;grid-template-columns:40px minmax(0,1fr) 14px!important;align-items:center!important;gap:12px!important;text-align:left!important;width:100%!important;min-height:64px!important;padding:12px!important;box-sizing:border-box;border:1px solid var(--line)!important;border-radius:16px!important;background:var(--paper)!important;box-shadow:none!important}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom .da-profile-icon{width:40px!important;height:40px!important;margin:0!important;border-radius:13px!important;display:grid!important;place-items:center;background:#a990ff17!important;color:#bca7ff!important}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom .da-profile-icon svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom .da-bottom-copy{display:grid!important;gap:4px;min-width:0;margin:0!important;color:var(--ink)!important;text-align:left}
.da-bottom-copy strong{font-size:13px;font-weight:650}.da-bottom-copy small{font-size:11px;font-weight:400;color:var(--muted);line-height:1.4}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom .da-bottom-chevron{font-size:20px;color:var(--muted);margin:0!important;justify-self:end}
html body #da-auth-screen .da-profile-aurora #da-logout .da-bottom-copy strong{color:#e9879c!important}
html body #da-auth-screen .da-profile-aurora #da-logout .da-profile-icon{background:#e9879c17!important;color:#e9879c!important}
html body #da-auth-screen .da-profile-aurora #da-profile-bottom>button:hover{border-color:#a990ff80!important}
    `;document.head.append(style);
    function avatar(photo,name){const s=document.createElement('span');s.className='da-profile-avatar';if(validPhoto(photo)){const img=document.createElement('img');img.src=photo;img.alt='';s.append(img)}else{const img=document.createElement('img');img.src=mayaAvatar(auth.user.username||name);img.alt='';s.append(img)}return s}
    function refresh(){const p=read(key);const label=document.createElement('span');label.className='da-profile-label';label.textContent=p.displayName||auth.user.firstName;b.setAttribute('aria-label',label.textContent+' · Profilim');const measured=measuredLevel();b.replaceChildren(avatar(p.photo,auth.user.firstName),label);if(measured){const tag=document.createElement('span');tag.className='da-level-tag';tag.textContent=measured.level;tag.title=measured.provisional?'Geçici seviye tahmini':'Seviye tespit sonucu';b.append(tag)}else b.append(document.createTextNode('▾'))}
    refresh();window.addEventListener('deutschai:placement-updated',refresh);(document.querySelector('.study-tools')||document.body).append(b);
    b.onclick=()=>{
      const e=overlay(),p=read(key),learning=read('deutschai-ai-profile-v1'),placement=read('deutschai-ai-placement-v1'),progress=read('deutschai-online-v1');
      const measured=measuredLevel(),level=measured?.level||'Belirlenmedi';
      const fullName=[auth.user.firstName,auth.user.lastName].filter(Boolean).join(' ');
      e.innerHTML='<div class="da-card da-profile-card da-profile-v2 da-profile-c1 da-profile-aurora" role="dialog" aria-modal="true" aria-label="Profilim" tabindex="-1"><div class="da-profile-actions da-profile-top"><strong>Profilim <small class="da-profile-kicker">MAYA AI · HESABIM</small></strong><button type="button" id="da-close" aria-label="Kapat">✕</button></div><div id="da-profile-main"><section class="da-profile-summary"><div class="da-profile-head"><span id="da-profile-photo"></span><div><h2 id="da-profile-name"></h2><small id="da-profile-handle"></small><button class="c1-profile-edit-link" type="button" id="da-profile-edit">Profili düzenle ›</button>'+(measured?'<span class="da-level-tag">'+safe(measured.level)+'</span>':'')+'</div></div><div class="da-profile-level"><small class="da-profile-muted">Almanca seviyen</small><h2 style="margin:5px 0">'+safe(({A1:'Başlangıç',A2:'Temel',B1:'Orta seviye',B2:'Orta üstü',C1:'İleri',C2:'Yetkin'})[level]||level)+'</h2>'+(measured?'<span class="c1-profile-level-tag">'+safe(level)+'</span>':'')+'<small class="da-profile-muted">'+(measured?(measured.provisional?'Geçici seviye tahmini':'Seviye tespit sınavı sonucu'):'Henüz ölçülmedi')+'</small><button type="button" id="da-profile-placement">'+(measured?'Sonucu görüntüle':'Seviye tespitine başla')+'<span>›</span></button></div><div class="da-profile-stats"><div class="da-profile-stat"><b>'+safe(Array.isArray(progress.completed)?progress.completed.length:0)+'</b><small>Ders</small></div><div class="da-profile-stat"><b>'+safe(Number(progress.xp)||0)+'</b><small>XP</small></div><div class="da-profile-stat"><b>'+safe(Number(learning.dailyMinutes)||Number(progress.daily)||0)+'</b><small>Günlük dk.</small></div></div><p id="da-profile-bio" class="da-profile-muted"></p><div id="da-own-awards" class="da-community-badges" hidden></div></section><section class="da-profile-settings"><h3 class="c1-profile-group">Öğrenme</h3><div class="da-profile-menu"><button type="button" data-profile-route="program"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg></span>Hedeflerim ve ders programım<span>›</span></button><button type="button" data-profile-route="progress"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/></svg></span>Öğrenme tercihlerim<span>›</span></button><button type="button" data-profile-route="progress"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M8 15l4-5 4 2 4-7"/></svg></span>İlerleme raporum<span>›</span></button><button type="button" id="da-community-open"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg></span>Öğrenci topluluğu<span>›</span></button></div><h3 class="c1-profile-group">Hesap ve ayarlar</h3><div class="da-profile-menu"><button type="button" id="da-profile-appearance"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/></svg></span>Görünüm<span>›</span></button><button type="button" id="da-profile-account"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg></span>Hesap bilgilerim<span>›</span></button><button type="button" id="da-tour-replay"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg></span>Uygulama turu<span>›</span></button></div></section></div><form id="da-profile-form" hidden><button type="button" id="da-profile-back">‹ Profilim</button><h2>Profili düzenle</h2><div class="da-edit-photo da-photo-studio"><div class="da-photo-portrait"><span id="da-edit-avatar"></span><button type="button" id="da-photo-open" aria-label="Profil fotoğrafı seç"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/></svg></button></div><strong id="da-edit-name"></strong><small id="da-edit-handle"></small><div class="da-photo-actions"><button type="button" id="da-gallery-open">Galeriden seç</button><button type="button" id="da-camera-open">Kamera</button><button type="button" id="da-avatar-open" aria-expanded="false">Avatar seç</button></div><input type="file" accept="image/*" id="da-profile-file" class="da-edit-file" tabindex="-1"><input type="file" accept="image/*" capture="user" id="da-profile-camera" class="da-edit-file" tabindex="-1"><div id="da-avatar-grid" hidden aria-label="Hazır avatarlar"></div><button type="button" id="da-profile-remove">Otomatik avatara dön</button><small>Fotoğrafın kaydetmeden önce burada görünür.</small></div><section class="da-edit-fields"><header><strong>Profil bilgileri</strong><small>Hesabını kendine göre kişiselleştir.</small></header><label><span>Görünen ad</span><input placeholder="Adını yaz" name="displayName" maxlength="60" autocomplete="nickname"></label><label><span>Biyografi</span><textarea placeholder="Kendinden kısaca bahset…" name="bio" maxlength="240" rows="3"></textarea></label><div class="da-edit-private"><span>Özel bilgiler</span><small>Yalnızca sen görebilirsin.</small></div><label><span>Şehir</span><input name="city" maxlength="60" placeholder="Şehrin"></label><label><span>Doğum tarihi <small>İsteğe bağlı</small></span><input name="birthday" type="date"></label><label><span>Hedef seviye</span><select name="goal"><option value="">Hedefini seç</option>'+levels.map(x=>'<option>'+x+'</option>').join('')+'</select></label></section><p class="da-profile-muted">Görünen adın, fotoğrafın, seviyen ve rozetlerin giriş yapmış topluluk üyelerine görünür. Şehir, doğum tarihi ve biyografin paylaşılmaz.</p><button type="submit">Değişiklikleri kaydet</button></form><p id="da-profile-status" role="status" class="da-profile-muted"></p><div id="da-profile-bottom" class="da-profile-menu da-profile-bottom">'+(auth.user.role==='admin'?'<button id="da-admin"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 4v5c0 5-4 8-9 10-5-2-9-5-9-10V7Z"/><path d="m8 12 3 3 5-6"/></svg></span><span class="da-bottom-copy"><strong>Yönetim merkezi</strong><small>Hesaplar ve yetkiler</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button>':'<button type="button" id="da-claim-admin"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg></span><span class="da-bottom-copy"><strong>Kurucu doğrulaması</strong><small>Kurucu anahtarıyla giriş</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button>')+'<button id="da-logout"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4H4v16h7m3-12 5 4-5 4m-5-4h10"/></svg></span><span class="da-bottom-copy"><strong>Çıkış yap</strong><small>Bu cihazdaki oturumu kapat</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button></div></div>';
      const q=s=>e.querySelector(s),form=q('#da-profile-form'),status=q('#da-profile-status');
      let photo=validPhoto(p.photo)?p.photo:'',busy=false;
      const paint=()=>{q('#da-profile-photo').replaceChildren(avatar(photo,fullName));q('#da-edit-avatar').replaceChildren(avatar(photo,fullName));};q('#da-edit-name').textContent=p.displayName||fullName;q('#da-edit-handle').textContent='@'+auth.user.username;
      paint();const awardHost=q('#da-own-awards');request('/badges').then(r=>{if(!awardHost.isConnected)return;for(const badge of r.badges||[]){const chip=document.createElement('span');chip.className='da-custom-award';chip.textContent=badge.icon+' '+badge.label;awardHost.append(chip)}awardHost.hidden=!awardHost.childElementCount}).catch(()=>{});q('#da-profile-name').textContent=p.displayName||fullName;q('#da-profile-handle').textContent='@'+auth.user.username+' · '+(auth.user.role==='admin'?'Yönetici':'Öğrenci');
      q('#da-profile-bio').textContent=[p.city,p.bio,p.goal?'Hedef: '+p.goal:''].filter(Boolean).join(' · ');
      for(const field of ['displayName','city','birthday','bio','goal'])form.elements[field].value=p[field]||'';
      q('#da-profile-placement').onclick=()=>{e.hidden=true;window.setPage?.('placement')};q('#da-community-open').onclick=community;q('#da-tour-replay').onclick=()=>showWelcomeTour(true);
      const editView=on=>{form.hidden=!on;q('#da-profile-main').hidden=on;q('#da-profile-bottom').hidden=on;e.querySelector('.da-profile-c1').scrollTop=0;(on?form.elements.displayName:q('#da-profile-edit')).focus({preventScroll:true});};q('#da-profile-edit').onclick=q('#da-profile-account').onclick=()=>editView(true);q('#da-profile-back').onclick=()=>editView(false);
      for(const route of e.querySelectorAll('[data-profile-route]'))route.onclick=()=>{e.hidden=true;window.setPage?.(route.dataset.profileRoute)};
      q('#da-profile-appearance').onclick=()=>{e.hidden=true;const picker=document.querySelector('.study-appearance');if(picker?.tagName==='DETAILS')picker.open=true;else picker?.querySelector('summary')?.click();};
      q('#da-profile-remove').onclick=()=>{photo='';q('#da-profile-file').value='';q('#da-profile-camera').value='';paint()};
      q('#da-gallery-open').onclick=q('#da-photo-open').onclick=()=>q('#da-profile-file').click();
      q('#da-camera-open').onclick=()=>q('#da-profile-camera').click();
      const grid=q('#da-avatar-grid');q('#da-avatar-open').onclick=()=>{grid.hidden=!grid.hidden;q('#da-avatar-open').setAttribute('aria-expanded',String(!grid.hidden))};
      avatarThemes.forEach((theme,index)=>{const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','Avatar '+(index+1));const img=document.createElement('img');img.alt='';img.src=mayaAvatar(auth.user.username,index);button.append(img);button.onclick=()=>{if(busy)return;photo=img.src;paint();grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));status.textContent='Avatar seçildi. Kaydetmeyi unutma.'};grid.append(button)});
      q('#da-profile-file').onchange=q('#da-profile-camera').onchange=async ev=>{
        const file=ev.target.files?.[0];if(!file)return;
        if(!file.type.startsWith('image/')||file.size>15000000){status.textContent='15 MB altında bir görsel seç.';return}
        busy=true;const url=URL.createObjectURL(file);
        try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const n=Math.min(image.width,image.height);canvas.getContext('2d').drawImage(image,(image.width-n)/2,(image.height-n)/2,n,n,0,0,160,160);const data=canvas.toDataURL('image/jpeg',.75);if(!validPhoto(data))throw Error('Görsel çok büyük.');photo=data;paint();status.textContent='Fotoğraf hazır; kaydetmeyi unutma.'}catch(err){status.textContent='Fotoğraf açılamadı. JPEG veya PNG dene.'}finally{URL.revokeObjectURL(url);busy=false}
      };
      form.onsubmit=async ev=>{
        ev.preventDefault();if(busy)return;
        const data=Object.fromEntries(new FormData(form));const value={displayName:data.displayName.trim().slice(0,60),city:data.city.trim().slice(0,60),birthday:data.birthday,bio:data.bio.trim().slice(0,240),goal:levels.includes(data.goal)?data.goal:'',photo,communityVisible:true};
        const raw=JSON.stringify(value),submit=form.querySelector('[type=submit]');submit.disabled=true;
        try{await request('/state',{method:'PUT',body:JSON.stringify({bucket:bucket(key),data:{raw}})});put(prefix()+key,raw);refresh();b.click();e.querySelector('#da-profile-status').textContent='Profil kaydedildi.'}catch(err){status.textContent='Profil kaydedilemedi: '+err.message;submit.disabled=false}
      };
      q('#da-logout').onclick=logout;
      const panel=q('.da-profile-card');
      const opener=document.activeElement;
      const close=()=>{e.hidden=true;(opener?.getClientRects().length?opener:b).focus({preventScroll:true});};
      q('#da-close').onclick=close;
      e.onclick=event=>{if(event.target===e&&panel.isConnected)close();};
      panel.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();close();return;}
        if(event.key!=='Tab')return;
        const controls=[...panel.querySelectorAll('button,input,textarea,select,a[href]')].filter(el=>!el.disabled&&el.getClientRects().length);
        const first=controls[0],last=controls.at(-1);
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      });
      panel.focus({preventScroll:true});
      if(auth.user.role==='admin')q('#da-admin').onclick=admin;else q('#da-claim-admin').onclick=claimAdmin;
    };
  }


  // Maya speaks as a small animated character; a same-origin, visually-hidden
  // iframe keeps the Live connection alive while the learner navigates lessons.
  let lastFelcanContext='', felcanReady=false, felcanRequested=false;
  let felcanFocusedQuestion=null;
  const felcanQuestionSelector='.question, .da-question, .adaptive-question, .placement-question';
  const editRoutes=['home','lessons','program','grammar','words','practice','writing','exam','placement','progress','community','profile'];
  function editOpenSection(page){
    if(!auth||!editRoutes.includes(page))return false;
    const overlay=document.getElementById('da-auth-screen');
    if(page==='profile'){const button=document.getElementById('da-account-action');if(!button)return false;button.click();return !!document.querySelector('#da-auth-screen:not([hidden]) .da-profile-card')}
    if(page==='community'){community();return !!document.querySelector('#da-auth-screen:not([hidden]) .da-community-card')}
    if(overlay&&!overlay.hidden)return false;
    if(typeof window.setPage!=='function')return false;
    window.setPage(page);
    return document.querySelector('#nav [aria-current="page"]')?.dataset.page===page;
  }
    async function readTeachingLedger(query=''){
 const owner=auth?.user?.id;if(!owner)return {success:false,error:'Oturum açık değil.'};
 try{const r=await request('/learning/ledger?q='+encodeURIComponent(String(query).slice(0,120)));if(auth?.user?.id!==owner)return {success:false,error:'Hesap değişti.'};return {success:true,...r}}catch(err){return {success:false,error:err.message}}
 }
 async function saveTeachingLedger(items){
 const owner=auth?.user?.id;if(!owner)return {success:false,error:'Oturum açık değil.'};
 try{const r=await request('/learning/ledger',{method:'POST',body:JSON.stringify({items})});if(auth?.user?.id!==owner)return {success:false,error:'Hesap değişti.'};return {success:true,saved:r.saved}}catch(err){return {success:false,error:err.message}}
 }
const editMemoryKey='deutschai-edit-memory-v1';
  function editMemory(){
    if(!auth)return {notes:[],lastStudy:null};
    try{const m=JSON.parse(store.getItem(editMemoryKey)||'null');return {notes:Array.isArray(m?.notes)?m.notes.slice(-18):[],lastStudy:m?.lastStudy||null};}catch{return {notes:[],lastStudy:null}}
  }
  function editMemoryClean(v,max=240){
    return String(v||'').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[e-posta]').replace(/\b(?:api[_ -]?key|password|şifre|parola|token)\s*[:=]\s*\S+/gi,'[gizli bilgi]').trim().slice(0,max);
  }
  let memoryWrites=Promise.resolve();
  function saveEditMemory(input){
    const owner=auth?.user?.id;
    if(!owner)return Promise.resolve({success:false,error:'Oturum açık değil.'});
    const category=String(input?.category||'');
    if(!['preference','difficulty','study_context','next_step'].includes(category))return Promise.resolve({success:false,error:'Yalnız eğitim notları saklanabilir.'});
    const note=editMemoryClean(input?.note);
    if(!note||/api\s*anahtarı|şifre|parola|password|token|kimlik numarası|telefon numarası/i.test(note))return Promise.resolve({success:false,error:'Gizli veya boş not kaydedilemez.'});
    const job=async()=>{
      if(auth?.user?.id!==owner)return {success:false,error:'Hesap değişti.'};
      const m=editMemory(),entry={category,note,at:new Date().toISOString()};
      m.notes=m.notes.filter(x=>x.note.toLocaleLowerCase('tr')!==note.toLocaleLowerCase('tr'));
      m.notes.push(entry);m.notes=m.notes.slice(-18);
      if(category==='next_step'||category==='study_context')m.lastStudy=entry;
      try{await request('/state',{method:'PUT',body:JSON.stringify({bucket:editMemoryKey,data:{raw:JSON.stringify(m)}})});if(auth?.user?.id!==owner)return {success:false,error:'Hesap değişti.'};put(prefix()+editMemoryKey,JSON.stringify(m));return {success:true,memory:m};}catch(e){return {success:false,error:'Not sunucuya kaydedilemedi.'}}
    };
    const result=memoryWrites.then(job,job);memoryWrites=result.catch(()=>{});return result;
  }
  function editLearningSummary(){
    const read=k=>{try{return JSON.parse(store.getItem(k)||'null')||{}}catch{return {}}};
    const s=read('deutschai-online-v1'),p=read('deutschai-ai-profile-v1'),t=read('deutschai-ai-placement-v1'),d=read('deutschai-ai-daily-v1'),personal=read('deutschai-personal-profile-v1');
    const levels=['A1','A2','B1','B2','C1','C2'];
    const level=[t.level,p.level,s.level].find(x=>levels.includes(x))||'A1';
    return {curriculumNext:window.deutschaiNextEducation?.()||null,welcomeTour:tourState(),conversationMemory:editMemory(),mastery:window.deutschaiMasterySummary?.()||null,learningGoal:window.deutschaiGetLearningGoal?.()||null,weeklyProgram:window.deutschaiWeeklyContext?.()||null,level,placementLevel:levels.includes(t.level)?t.level:null,goal:levels.includes(personal.goal)?personal.goal:null,dailyMinutes:Number(p.dailyMinutes)||Number(s.daily)||20,completedLessons:Array.isArray(s.completed)?s.completed.length:0,learnedWords:Object.keys(s.learned||{}).length,focusAreas:Array.isArray(p.focusAreas)?p.focusAreas.filter(x=>typeof x==='string').slice(0,10).map(x=>x.slice(0,100)):[],planDate:d.date||null,plan:Array.isArray(d.content?.schedule)?d.content.schedule.slice(0,12).map((x,i)=>({title:String(x.activity||x.title||'').slice(0,150),minutes:Number(x.minutes)||0,done:s.dailyPlanProgress?.date===d.date&&!!s.dailyPlanProgress?.completed?.[i]})):[],theme:s.theme||'dark',shortcuts:Array.isArray(s.mobileShortcuts)?s.mobileShortcuts.filter(x=>editRoutes.includes(x)).slice(0,3):['home','lessons','practice']};
  }
  function felcanScreenContext(questionNumber){
    const root=document.getElementById('view');
    if(!root)return null;
    const practiceItems=window.deutschaiPracticeItems?.();
    const practiceRoot=practiceItems?root.querySelector('#questions'):null;
    const nodes=[...(practiceRoot||root).querySelectorAll(felcanQuestionSelector)].filter(node=>node.getClientRects().length);
    const total=practiceRoot?practiceItems.length:nodes.length;
    const height=window.innerHeight;
    const visible=nodes.map((node,index)=>({number:index+1,rect:node.getBoundingClientRect()}))
      .filter(({rect})=>rect.bottom>0&&rect.top<height);
    const chosen=nodes.indexOf(felcanFocusedQuestion)+1;
    const selected=visible.some(item=>item.number===chosen)?chosen:0;
    const centered=visible.find(({rect})=>rect.top<=height/2&&rect.bottom>=height/2)?.number||visible[0]?.number||0;
    const requested=Number.isInteger(questionNumber)&&questionNumber>0?questionNumber:0;
    const numbers=requested?(requested<=total?[requested]:[]):[...new Set([selected,centered,...visible.slice(0,6).map(item=>item.number)].filter(Boolean))];
    if(!requested&&!numbers.length&&total===1)numbers.push(1);
    const questions=numbers.map(number=>{
      const node=nodes[number-1];
      const placement=node?.classList.contains('placement-question')?node.closest('.placement-card'):null;
      const saved=practiceRoot?practiceItems[number-1]:null;
      const prompt=saved?.prompt|| (placement?node.textContent.trim():'')||node?.querySelector('p b, b, legend, .da-question-title, .placement-prompt')?.textContent?.trim()||'';
      const passage=saved?.passage||(placement||node)?.querySelector('.study-prompt, .adaptive-question > .muted, .placement-passage')?.textContent?.trim()||'';
      const options=saved?.options||[...((placement||node)?.querySelectorAll('.option, .da-opts button, .adaptive-option, .placement-option, label:has(input[type="radio"])')||[])].map(option=>option.textContent.trim());
      return {number,prompt,passage,options,feedback:node?.querySelector('.feedback, .da-feedback, .adaptive-feedback')?.textContent?.trim()||''};
    });
    const activeOverlay=document.querySelector('#da-auth-screen:not([hidden])');
    const surface=activeOverlay?.querySelector('.da-community-card')?'community':activeOverlay?.querySelector('.da-admin-card')?'admin':activeOverlay?.querySelector('.da-profile-card')?'profile':null;
    const pageCode=document.querySelector('#nav [aria-current="page"]')?.dataset.page||'home';
    // Only read learner-facing study content. Never send account forms, admin records, secrets or community member data to the model.
    const currentLesson=!surface&&['lessons','grammar'].includes(pageCode)?root.querySelector('.lesson-flow'):null;
    const lessonDetails=currentLesson?{stage:Number(currentLesson.dataset.lessonStep)||0,text:[...currentLesson.querySelectorAll('h3,p,.example,.adaptive-example')].filter(n=>n.getClientRects().length).map(n=>n.textContent.trim().slice(0,500)).filter(Boolean).join('\n').slice(0,3200)}:null;
    const studyText=!surface&&pageCode!=='placement'&&pageCode!=='exam'?[...root.querySelectorAll('h1,h2,h3,.lesson p,.lesson li,.example,.study-prompt,.adaptive-passage,.adaptive-word-card span,.adaptive-word-card small')].filter(n=>n.getClientRects().length).slice(0,35).map(n=>n.textContent.trim().slice(0,240)).filter(Boolean).join('\n').slice(0,3600):'';
    return {
      surface:surface||pageCode,sections:editRoutes,learning:editLearningSummary(),studyText,lessonDetails,currentWord:!surface&&pageCode==='words'?window.deutschaiCurrentWord?.():null,
      title:root.querySelector('.top h1, h1, .placement-card h2')?.textContent?.trim()||'Maya',
      page:document.querySelector('#nav [aria-current="page"]')?.dataset.page||'home',
      selectedQuestion:selected,centeredQuestion:centered,visibleQuestions:visible.map(item=>item.number),
      questionCount:total,questions,
      grammar:root.querySelector('details[open]')?.textContent?.trim().slice(0,1800)||'',
      lesson:root.querySelector('.classroom-lead, .placement-card')?.textContent?.trim().slice(0,800)||''
    };
  }
  function felcanFrame(){
    return document.querySelector('#da-felcan-runtime iframe');
  }
  function sendFelcanContext(force=false,explain=false){
    const frame=felcanFrame();
    if(!frame?.contentWindow||!felcanReady)return;
    const context=felcanScreenContext();if(!context)return;
    const serialized=JSON.stringify(context);
    if(!force&&serialized===lastFelcanContext)return;
    lastFelcanContext=serialized;
    frame.contentWindow.postMessage({type:explain?'deutschai:explain':'deutschai:context',context},location.origin);
  }

  let mayaHologramRequested=false;
  let mayaHologramFrame=0;
  let mayaVoiceState='idle',mayaVoiceMessage='';
  const activeVoiceStates=['connecting','listening','speaking','muted','audio-blocked','mic-blocked'];
  function showMayaHologram(){
    let el=document.getElementById('maya-voice-panel');
    if(!el){
      el=document.createElement('section');
      el.id='maya-voice-panel';
      el.setAttribute('aria-label','Maya AI sesli görüşme');
      el.innerHTML="<svg class=\"maya-voice-hologram\" viewBox=\"0 0 240 280\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\" aria-label=\"Maya AI konuşma hologramı\"><defs>\n<linearGradient id=\"ehSkin2\" x2=\".8\" y2=\"1\"><stop stop-color=\"#ffe0d1\"/><stop offset=\".6\" stop-color=\"#e7aa9d\"/><stop offset=\"1\" stop-color=\"#b5798f\"/></linearGradient><linearGradient id=\"ehHair2\" x2=\".9\" y2=\"1\"><stop stop-color=\"#a47a75\"/><stop offset=\".35\" stop-color=\"#573744\"/><stop offset=\"1\" stop-color=\"#211c38\"/></linearGradient><linearGradient id=\"ehJacket2\" x2=\".8\" y2=\"1\"><stop stop-color=\"#8193e3\"/><stop offset=\".5\" stop-color=\"#4657a2\"/><stop offset=\"1\" stop-color=\"#242b59\"/></linearGradient><radialGradient id=\"ehAura2\"><stop stop-color=\"#726dff\" stop-opacity=\".34\"/><stop offset=\"1\" stop-color=\"#8f70ff\" stop-opacity=\"0\"/></radialGradient></defs>\n<ellipse cx=\"120\" cy=\"144\" rx=\"119\" ry=\"130\" fill=\"url(#ehAura2)\"/><g class=\"eh-figure\">\n<ellipse cx=\"124\" cy=\"40\" rx=\"31\" ry=\"30\" fill=\"url(#ehHair2)\" stroke=\"#b3a0ff\" stroke-width=\"2\"/><path d=\"M75 134Q54 105 63 67Q73 27 118 30Q174 24 183 76Q189 108 164 150Z\" fill=\"url(#ehHair2)\" stroke=\"#a3a0ff\" stroke-width=\"1.5\"/>\n<path d=\"M106 150V174L77 183 120 221 161 183 135 174V150\" fill=\"url(#ehSkin2)\"/><path d=\"M100 172L120 192 140 172 172 183Q192 193 199 255L43 255Q47 202 66 185Z\" fill=\"url(#ehJacket2)\" stroke=\"#b3c3ff\" stroke-width=\"1.6\"/><path d=\"M103 175L120 195 137 175 132 253H108Z\" fill=\"#c6d8ff\"/><path d=\"M99 173L82 190 106 210 99 222 117 254M141 173L158 190 134 210 141 222 123 254\" fill=\"#6176c4\" stroke=\"#a3b5ff\" stroke-width=\"1.2\"/><circle cx=\"155\" cy=\"214\" r=\"8\" fill=\"#e4dcff\"/><text x=\"155\" y=\"217\" font-size=\"8\" font-weight=\"bold\" text-anchor=\"middle\" fill=\"#5350a6\">HL</text>\n<g class=\"eh-arm\"><path d=\"M67 189Q49 195 41 215L26 191 12 200 29 241Q39 257 54 244L83 211Z\" fill=\"url(#ehJacket2)\" stroke=\"#a6b8ff\" stroke-width=\"1.6\"/><path d=\"M27 194L17 175Q13 167 8 168Q3 170 8 181L1 177Q-3 181 5 190L15 200Q22 204 27 194Z\" transform=\"translate(4 0)\" fill=\"url(#ehSkin2)\" stroke=\"#efc5c9\" stroke-width=\"1.2\"/><path d=\"M13 185L20 190\" stroke=\"#ae7786\" fill=\"none\"/></g>\n<g class=\"eh-hand-right\"><path d=\"M174 190Q195 203 198 230L218 244 210 256 183 248 165 211Z\" fill=\"url(#ehJacket2)\" stroke=\"#a6b8ff\" stroke-width=\"1.6\"/><path d=\"M210 243Q220 239 227 245L235 251Q237 256 229 256L215 254Z\" fill=\"url(#ehSkin2)\" stroke=\"#efc5c9\"/></g>\n<g class=\"eh-head\"><path d=\"M75 78Q80 45 119 44Q160 43 169 79L164 117Q159 148 139 162Q120 174 101 162Q79 148 76 117Z\" fill=\"url(#ehSkin2)\" stroke=\"#edc9e4\" stroke-width=\"1.2\"/><path d=\"M74 96Q60 65 81 45Q103 22 133 36Q169 39 176 70L168 93Q159 74 142 66Q125 60 115 48Q103 73 79 81Z\" fill=\"url(#ehHair2)\" stroke=\"#a99aff\" stroke-width=\"1.3\"/><path d=\"M79 71Q93 42 115 40M132 42Q160 50 168 72\" fill=\"none\" stroke=\"#d6a5ae\" stroke-opacity=\".6\" stroke-width=\"2\"/>\n<g class=\"eh-brows\" stroke=\"#563745\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\"><path d=\"M86 96Q98 88 110 95\"/><path d=\"M130 95Q142 88 154 96\"/></g>\n<g class=\"eh-eyes\"><path d=\"M84 108Q97 95 112 107Q99 119 84 108M128 107Q142 95 156 108Q141 119 128 107\" fill=\"#fff9ff\" stroke=\"#6c465e\" stroke-width=\"1.5\"/><circle cx=\"99\" cy=\"107\" r=\"6\" fill=\"#8b5a42\"/><circle cx=\"141\" cy=\"107\" r=\"6\" fill=\"#8b5a42\"/><circle cx=\"99\" cy=\"107\" r=\"3.4\" fill=\"#292139\"/><circle cx=\"141\" cy=\"107\" r=\"3.4\" fill=\"#292139\"/><circle cx=\"101\" cy=\"105\" r=\"1.7\" fill=\"white\"/><circle cx=\"143\" cy=\"105\" r=\"1.7\" fill=\"white\"/></g>\n<path d=\"M120 109L116 126Q120 130 125 126\" fill=\"none\" stroke=\"#b87e8c\" stroke-width=\"1.5\"/><ellipse cx=\"87\" cy=\"130\" rx=\"9\" ry=\"4\" fill=\"#ea7991\" opacity=\".4\"/><ellipse cx=\"153\" cy=\"130\" rx=\"9\" ry=\"4\" fill=\"#ea7991\" opacity=\".4\"/>\n<g class=\"eh-mouth\"><path class=\"eh-lips\" d=\"M105 141Q113 136 120 139Q127 136 135 141Q120 154 105 141\" fill=\"#bd526e\"/><ellipse class=\"eh-mouth-open\" cx=\"120\" cy=\"143\" rx=\"10\" ry=\"7\" fill=\"#492239\"/><path class=\"eh-teeth\" d=\"M110 140Q120 138 130 140L128 143H112Z\" fill=\"#fff5ee\"/></g>\n<path d=\"M68 104V83Q68 45 120 37Q170 42 174 83V104\" fill=\"none\" stroke=\"#b5b5ff\" stroke-width=\"5\"/><rect x=\"62\" y=\"93\" width=\"15\" height=\"29\" rx=\"7\" fill=\"#5963b6\" stroke=\"#b3d5ff\" stroke-width=\"2\"/><rect x=\"163\" y=\"93\" width=\"15\" height=\"29\" rx=\"7\" fill=\"#5963b6\" stroke=\"#b3d5ff\" stroke-width=\"2\"/><path d=\"M70 117Q71 139 99 143\" fill=\"none\" stroke=\"#b3d5ff\" stroke-width=\"3\"/><rect x=\"95\" y=\"140\" width=\"11\" height=\"5\" rx=\"2.5\" fill=\"#342c64\" stroke=\"#b3d5ff\"/></g></g>\n<ellipse cx=\"120\" cy=\"259\" rx=\"91\" ry=\"12\" fill=\"#745dff\" fill-opacity=\".18\" stroke=\"#b5a3ff\" stroke-width=\"2\"/><ellipse cx=\"120\" cy=\"259\" rx=\"67\" ry=\"7\" fill=\"none\" stroke=\"#a7e7ff\" stroke-width=\"1.6\"/></svg>"+
        '<div class="maya-voice-connecting" aria-hidden="true"><div class="maya-connect-orb"><i></i><i></i><i></i><i></i><i></i></div><strong>Maya bağlanıyor</strong><small>Sesli oturum hazırlanıyor…</small><div class="maya-connect-progress"></div></div><span class="maya-voice-status-sr" data-maya-voice-status role="status"></span>';
      document.body.append(el);
    }
    el.hidden=false;
    return el;
  }
  const hologramMobileFix=document.createElement('style');hologramMobileFix.textContent=`
  #maya-voice-panel .maya-voice-status-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important}
  #maya-voice-panel .maya-voice-hologram{overflow:visible!important;display:block}

  html body #maya-voice-panel{background:transparent!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;pointer-events:none!important}
  #maya-voice-panel .maya-voice-connecting{display:none;box-sizing:border-box;width:160px;padding:4px;background:transparent!important;border:0!important;box-shadow:none!important;color:var(--ink,#e5d7ff);text-align:center;pointer-events:none;align-items:center;justify-content:center;flex-direction:column;gap:6px}
  #maya-voice-panel[data-state="connecting"] .maya-voice-hologram{display:none!important}
  #maya-voice-panel[data-state="connecting"] .maya-voice-connecting{display:flex;animation:mayaConnectIn .35s ease-out both}
  #maya-voice-panel .maya-voice-connecting strong{font-size:12px;font-weight:550;letter-spacing:.04em;text-shadow:0 0 14px #ac87ff80}
  #maya-voice-panel .maya-voice-connecting small,#maya-voice-panel .maya-connect-progress{display:none}
  #maya-voice-panel .maya-connect-orb{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;width:66px;height:66px;margin:0 0 4px;border:0;border-radius:50%;background:radial-gradient(circle,#ae88ff22,transparent 72%);box-shadow:none}
  #maya-voice-panel .maya-connect-orb::before,#maya-voice-panel .maya-connect-orb::after{content:'';position:absolute;inset:4px;border:1px solid #bda0ff33;border-top-color:#d2b7ff;border-bottom-color:#9f75ff;border-radius:50%;animation:mayaConnectOrbit 2.6s linear infinite;filter:drop-shadow(0 0 4px #ba90ff)}
  #maya-voice-panel .maya-connect-orb::after{inset:11px;animation-direction:reverse;animation-duration:3.8s;opacity:.65}
  #maya-voice-panel .maya-connect-orb i{display:block;width:3px;height:19px;border-radius:4px;background:#bda0ff;box-shadow:0 0 7px #bda0ff99;transform:scaleY(.45);animation:mayaConnectWave 1.25s ease-in-out infinite alternate}
  #maya-voice-panel .maya-connect-orb i:nth-child(2){animation-delay:.15s}#maya-voice-panel .maya-connect-orb i:nth-child(3){animation-delay:.3s}#maya-voice-panel .maya-connect-orb i:nth-child(4){animation-delay:.45s}#maya-voice-panel .maya-connect-orb i:nth-child(5){animation-delay:.6s}
  #maya-voice-panel .maya-voice-hologram{transform-origin:50% 100%;opacity:1;transform:translateY(0) scale(1);transition:opacity .38s ease,transform .52s cubic-bezier(.2,.7,.2,1)}
  #maya-voice-panel[data-motion="rise"] .maya-voice-hologram{animation:mayaHologramRise .65s cubic-bezier(.16,1,.3,1) both}
  #maya-voice-panel[data-motion="sink"] .maya-voice-hologram{animation:mayaHologramSink .45s ease-in both}
  @keyframes mayaHologramRise{from{opacity:0;transform:translateY(65px) scale(.85)}to{opacity:1;transform:translateY(0) scale(1)}}
  @keyframes mayaHologramSink{from{opacity:1;transform:translateY(0) scale(1)}to{opacity:0;transform:translateY(65px) scale(.85)}}
  @keyframes mayaConnectIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
  @keyframes mayaConnectOrbit{to{transform:rotate(360deg)}}
  @keyframes mayaConnectWave{from{transform:scaleY(.35)}to{transform:scaleY(1)}}
  @media(prefers-reduced-motion:reduce){#maya-voice-panel .maya-voice-connecting,#maya-voice-panel .maya-connect-orb i,#maya-voice-panel .maya-connect-orb::before,#maya-voice-panel .maya-connect-orb::after,#maya-voice-panel .maya-voice-hologram{animation:none!important;transition:none!important}}
  @media(max-width:780px){#maya-voice-panel .maya-voice-hologram{max-height:38dvh!important;max-width:58vw!important;height:auto!important}}
  `;document.head.append(hologramMobileFix);
  function animateMayaHologram(panel,speaking){
    if(mayaHologramFrame){cancelAnimationFrame(mayaHologramFrame);mayaHologramFrame=0;}
    const mouth=panel.querySelector('.eh-mouth-open'),teeth=panel.querySelector('.eh-teeth');
    const arm=panel.querySelector('.eh-arm'),hand=panel.querySelector('.eh-hand-right');
    mouth?.setAttribute('ry','.5');teeth?.setAttribute('opacity','0');
    arm?.removeAttribute('transform');hand?.removeAttribute('transform');
    if(!speaking||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    let level=0;const began=performance.now();
    const paint=now=>{
      if(panel.hidden||panel.dataset.state!=='speaking'){mayaHologramFrame=0;return;}
      let sample;try{sample=felcanFrame()?.contentWindow?.FelcanVoiceControl?.visualSample?.()}catch{}
      const time=(now-began)/1000;
      const fallback=.24+.18*Math.sin(time*18)+.1*Math.sin(time*29);
      const target=sample?.speaking&&Number(sample.level)>.015?Math.min(1,Number(sample.level)*1.6):Math.max(.08,fallback);
      level+=(target-level)*.42;
      mouth?.setAttribute('ry',String(.7+level*9));
      teeth?.setAttribute('opacity',String(Math.min(1,level*1.4)));
      arm?.setAttribute('transform','rotate('+((Math.sin(time*2.5)*5+level*8).toFixed(2))+' 53 181)');
      hand?.setAttribute('transform','rotate('+((Math.sin(time*2.1+1)*5-level*6).toFixed(2))+' 181 190)');
      mayaHologramFrame=requestAnimationFrame(paint);
    };
    mayaHologramFrame=requestAnimationFrame(paint);
  }
  function refreshVoiceControls(){
    const active=activeVoiceStates.includes(mayaVoiceState);
    const text=mayaVoiceState==='audio-blocked'?'Sesi aç':active?'Duraklat':mayaVoiceState==='paused'?'Devam et':'Sesli konuş';
    const mode=mayaVoiceState==='audio-blocked'?'play':active?'pause':mayaVoiceState==='paused'?'play':'mic';
    for(const button of document.querySelectorAll('#nav [data-page="live"],[data-maya-route="live"],#da-felcan-float')){
      button.dataset.voice=mayaVoiceState;
      button.dataset.voiceMode=mode;
      button.title=mayaVoiceState==='audio-blocked'?'Maya’nın sesini aç':mayaVoiceMessage||text;
      button.setAttribute('aria-label',text==='Sesli konuş'?'Maya AI ile sesli konuş':'Maya AI sesli görüşme: '+text);
      button.setAttribute('aria-pressed',String(active));
      const label=button.querySelector('[data-maya-voice-label],.study-route-label');
      if(label&&label.textContent!==text)label.textContent=text;
    }
  }
  let mayaHologramHideTimer=0;
  function felcanVisual(state,message){
    const previous=mayaVoiceState;
    const changed=previous!==state||mayaVoiceMessage!==message;
    mayaVoiceState=state;
    mayaVoiceMessage=message;
    const panel=document.getElementById('maya-voice-panel');
    if(state==='idle'||state==='paused'){
      if(panel&&!panel.hidden){
        animateMayaHologram(panel,false);
        if(previous!==state||!mayaHologramHideTimer){
          clearTimeout(mayaHologramHideTimer);
          panel.dataset.motion='sink';
          const delay=previous==='connecting'||matchMedia('(prefers-reduced-motion:reduce)').matches?0:460;
          mayaHologramHideTimer=setTimeout(()=>{mayaHologramHideTimer=0;if(['idle','paused'].includes(mayaVoiceState)){panel.hidden=true;panel.dataset.state=state;delete panel.dataset.motion}},delay);
        }
      }
    }else if(mayaHologramRequested){
      clearTimeout(mayaHologramHideTimer);mayaHologramHideTimer=0;
      const wasHidden=!panel||panel.hidden;
      const el=showMayaHologram();
      el.dataset.state=state;
      if(state==='connecting')delete el.dataset.motion;
      else if(wasHidden||['idle','paused','connecting'].includes(previous)||el.dataset.motion==='sink')el.dataset.motion='rise';
      const caption=({connecting:'Bağlanıyor…',speaking:'Maya AI konuşuyor',listening:'Seni dinliyorum',muted:'Mikrofon kapalı',error:message||'Bağlantı hatası','audio-blocked':'Ses bekleniyor','mic-blocked':'Mikrofon izni gerekli'})[state]||message||'Maya AI';
      if(changed&&state==='audio-blocked'){
        const notice=document.querySelector('.hl-error-notice');if(notice&&/sesi açmak|ses bekleniyor/i.test(notice.textContent))notice.remove();
      }else if(changed&&['error','mic-blocked'].includes(state))window.hlNotice?.(message||caption);
      el.querySelector('[data-maya-voice-status]').textContent=caption;
      if(state!=='speaking'||!mayaHologramFrame)animateMayaHologram(el,state==='speaking');
    }
    refreshVoiceControls();
  }
  function ensureFelcanRuntime(){
    if(!auth)return null;
    let runtime=document.getElementById('da-felcan-runtime');
    if(runtime)return runtime;
    runtime=document.createElement('div');
    runtime.id='da-felcan-runtime';
    const iframe=document.createElement('iframe');
    iframe.title='Maya AI sesli bağlantı';
    iframe.allow='microphone; autoplay';
    iframe.tabIndex=-1;
    iframe.setAttribute('aria-hidden','true');
    iframe.src='./felkan.html?compact=1&v=mobile-hologram-3';
    iframe.addEventListener('load',()=>{
      felcanReady=true;
      window.deutschaiApplyTheme?.();
      sendFelcanContext(true);
      if(felcanRequested&&!pendingVoicePaused)startFelcanVoice(pendingVoiceIntent);
    });
    runtime.append(iframe);
    document.body.append(runtime);
    return runtime;
  }
  let pendingVoiceIntent='auto',pendingVoicePaused=false;
  function startFelcanVoice(intent='auto'){
    if(!auth)return show();
    if(typeof intent!=='string')intent='auto';
    mayaHologramRequested=true;
    if(!felcanReady){
      if(felcanRequested)pendingVoicePaused=!pendingVoicePaused;
      else{felcanRequested=true;pendingVoiceIntent=intent;pendingVoicePaused=false;}
      ensureFelcanRuntime();
      felcanVisual(pendingVoicePaused?'paused':'connecting',pendingVoicePaused?'Konuşma duraklatıldı':'Hazırlanıyor…');
      return;
    }
    if(felcanRequested){intent=pendingVoiceIntent;felcanRequested=false;pendingVoicePaused=false;}
    if(!activeVoiceStates.includes(mayaVoiceState))felcanVisual('connecting','Sesli oturum hazırlanıyor…');
    else showMayaHologram();
    try{
      const voice=felcanFrame()?.contentWindow?.FelcanVoiceControl;
      if(!voice?.activate){felcanVisual('error','Bağlantıyı yeniden dene');return;}
      voice.activate(felcanScreenContext(),intent);
    }catch(error){
      console.warn('Maya AI ses bağlantısı:',error);
      felcanVisual('error','Ses başlatılamadı');
    }
  }
  function felkan(intent='auto'){startFelcanVoice(intent)}

  let activityTicker=null;
  function startStudyAttendance(){
    if(!auth||activityTicker)return;
    const isActive=()=>document.visibilityState==='visible' && (document.hasFocus?.()!==false);
    const ping=()=>{if(!auth||!origin)return;request('/activity/ping',{method:'POST',body:JSON.stringify({active:isActive()})}).catch(err=>console.warn('Çalışma süresi kaydedilemedi:',err.message))};
    ping();
    activityTicker=setInterval(ping,60000);
    document.addEventListener('visibilitychange',ping);
    window.addEventListener('focus',ping);
    window.addEventListener('blur',ping);
  }
  function floatingFelcan(){
    if(!auth||document.getElementById('da-felcan-float'))return;
    const button=document.createElement('button');
    button.type='button';button.id='da-felcan-float';
    button.dataset.voice='idle';
    button.title='Maya ile konuş';
    button.setAttribute('aria-label','Maya ile sesli konuşmaya başla');
    button.setAttribute('aria-pressed','false');
    button.innerHTML='<img class="da-felcan-logo" src="./favicon.svg?v=maya-1" alt=""><span class="da-felcan-text">Maya<span class="da-felcan-sub">Konuşmak için dokun</span></span>';
    button.onclick=startFelcanVoice;
    document.getElementById('view')?.addEventListener('click',event=>{
      const question=event.target.closest(felcanQuestionSelector);
      if(question)felcanFocusedQuestion=question;
    },true);
    document.body.append(button);
    button.addEventListener('pointerenter',ensureFelcanRuntime,{once:true});
    button.addEventListener('focus',ensureFelcanRuntime,{once:true});
    const warmMobileVoice=event=>{
      if(event.target.closest('[data-page="live"]'))ensureFelcanRuntime();
    };
    const nav=document.getElementById('nav');
    nav?.addEventListener('pointerover',warmMobileVoice,{passive:true});
    nav?.addEventListener('focusin',warmMobileVoice);
    let syncTimer;const sync=()=>{clearTimeout(syncTimer);syncTimer=setTimeout(()=>sendFelcanContext(),350)};
    const view=document.getElementById('view');if(view)new MutationObserver(sync).observe(view,{childList:true,subtree:true,characterData:true});
    if(nav)new MutationObserver(sync).observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current']});
    document.addEventListener('click',sync,true);window.addEventListener('scroll',sync,{passive:true});
    setInterval(()=>{if(felcanReady&&document.visibilityState==='visible')sendFelcanContext()},5000);
  }
  window.deutschaiStore=store;
  window.DeutschAI={api:request,store,showWelcomeTour:()=>showWelcomeTour(true),getEditMemory:editMemory,saveEditMemory,readTeachingLedger,saveTeachingLedger,openCommunity:community,get user(){return auth?.user||null;},get ready(){return !!origin && !!auth;},logout,showAdmin:admin,openFelkan:felkan,refreshVoiceControls,openStudySection:editOpenSection,getLearningSummary:()=>auth?editLearningSummary():null,getStudyContext:number=>auth?felcanScreenContext(number):null};
  window.addEventListener('message',event=>{
    const frame=felcanFrame();
    if(event.origin!==location.origin||!frame||event.source!==frame.contentWindow)return;
    if(event.data?.type==='deutschai:voice-state'){
      felcanVisual(event.data.state||'idle',String(event.data.message||'').slice(0,90));
      return;
    }
    if(event.data?.type==='deutschai:generate'){
      const page=String(event.data.page||'');
      if(typeof window.deutschaiRegenerateSection==='function')
        window.deutschaiRegenerateSection(page);
      return;
    }
    if(event.data?.type!=='deutschai:navigate')return;
    const ok=editOpenSection(event.data.page);
    event.source?.postMessage({type:'deutschai:navigated',page:event.data.page,ok},event.origin);
    sendFelcanContext(true);
  });
  document.addEventListener('DOMContentLoaded',async()=>{
    if(!origin)return; // Avoid locking the existing GitHub Pages site before backend activation.
    if(!auth){show();return;}
    try{
      const hydratingReload=sessionStorage.getItem('da-hydrated')==='1';
      sessionStorage.removeItem('da-hydrated');
      const [me,cloudState]=await Promise.all([
        request('/auth/me'),
        hydratingReload?null:request('/state').catch(error=>{console.warn('Çalışma durumu yüklenemedi:',error.message);return null})
      ]);
      auth.user=me.user;saveSession();
      if(hydrate(cloudState)){
        sessionStorage.setItem('da-hydrated','1');location.reload();return;
      }
      account();
      floatingFelcan();
      startStudyAttendance();
      if(cloudState||hydratingReload||sessionStorage.getItem('maya-new-account')===auth.user.id){const touring=showWelcomeTour();if(!touring)window.deutschaiMaybeLearningPath?.();}
      // Reset once after successful startup, including state hydration reloads.
      if(document.querySelector('#nav [aria-current="page"]')?.dataset.page==='home'){
        window.deutschaiResetStudyScroll?.();
        requestAnimationFrame(()=>{if(document.querySelector('#nav [aria-current="page"]')?.dataset.page==='home')window.deutschaiResetStudyScroll?.()});
      }
    } catch(error) {
      auth=null;
      if(error.status===401)clearSession();
      show('login',error.message);
    }
  });
})();
