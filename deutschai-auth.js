/* Maya account UI and local-first, account-scoped cloud state. */
(() => {
  'use strict';
  // Activate a preloaded, scoped view stylesheet only when its view is opened.
  // Preserve the original runtime insertion order, including replayed onboarding.
  function enableAccountSkin(id) {
    const link=document.getElementById(id);
    if(link&&link.media!=='all'){
      document.head.append(link);
      link.media='all';
    }
  }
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
  const inFlight = new Set();
  const outboxKey = () => prefix()+'__maya_outbox_v1';
  function dirtyKeys(){try{const keys=JSON.parse(get(outboxKey())||'[]');return new Set(Array.isArray(keys)?keys.filter(k=>typeof k==='string'&&syncKeys(k)):[])}catch{return new Set()}}
  function markDirty(key,dirty){const keys=dirtyKeys();dirty?keys.add(key):keys.delete(key);try{keys.size?put(outboxKey(),JSON.stringify([...keys])):del(outboxKey())}catch(error){console.warn('Maya outbox:',error?.name)}}
  function queueSave(key,delay=850){clearTimeout(timers.get(key));timers.set(key,setTimeout(()=>{timers.delete(key);void savePending(key)},delay));}
  function resumePending(){if(!auth||!origin)return;for(const key of dirtyKeys()){const raw=get(prefix()+key);if(typeof raw==='string'){pending.set(key,{raw,owner:auth.user.id,attempt:0});queueSave(key)}}}
  window.addEventListener('online',resumePending);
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
    const entry=pending.get(key);
    if(entry.owner!==auth.user.id||inFlight.has(key))return;
    if(navigator.onLine===false)return;
    inFlight.add(key);
    try {
      await request('/state',{method:'PUT',body:JSON.stringify({bucket:bucket(key),data:{raw:entry.raw}})});
      if(auth?.user?.id===entry.owner&&pending.get(key)===entry){pending.delete(key);markDirty(key,false)}
    } catch(error) {
      if(auth?.user?.id===entry.owner&&pending.get(key)===entry&&(!error.status||error.status===429||error.status>=500)&&entry.attempt<5){entry.attempt++;queueSave(key,Math.min(30000,1000*2**entry.attempt))}
      console.warn('Maya bulut kayıt hatası:',key,error?.status||error?.name);
    } finally {
      inFlight.delete(key);
      if(auth?.user?.id===entry.owner&&pending.has(key)&&pending.get(key)!==entry&&!timers.has(key))queueSave(key);
    }
  }
  const store = {
    getItem(key) { return get(origin ? prefix() + key : String(key)); },
    setItem(key,value) {
      const k=String(key),v=String(value);
      put(origin ? prefix()+k : k,v);
      if (origin && auth && syncKeys(k)) {
        markDirty(k,true);
        pending.set(k,{raw:v,owner:auth.user.id,attempt:0});
        queueSave(k);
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
    const dirtyBuckets=new Set([...dirtyKeys()].map(bucket));
    for (const [id,entry] of Object.entries(data.buckets || {})) {
      if(dirtyBuckets.has(id))continue;
      const key=match.get(id)||id;
      const value=entry?.data?.raw;
      if (typeof value === 'string' && get(prefix()+key)!==value) {
        put(prefix()+key,value);
        changed=true;
      }
    }
    return changed;
  }
  
  
  
  function overlay() {
    let node=document.getElementById('da-auth-screen');
    if(!node){node=document.createElement('div');node.id='da-auth-screen';document.body.append(node);}
    node.hidden=false;
    return node;
  }
  
  const mayaPrivacyVersion='2026-12-26-v2';
  function mayaPrivacyNotice(requireAcknowledgement=true){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='maya-privacy-dialog';dialog.setAttribute('aria-labelledby','maya-privacy-title');
      dialog.innerHTML='<header><small>MAYA AI · GİZLİLİK</small><h2 id="maya-privacy-title">Kişisel verilerin hakkında</h2><p>KVKK aydınlatma metni</p></header><div class="maya-privacy-scroll" tabindex="0"><h3>Veri sorumlusu</h3><p>Maya AI hizmetinin veri sorumlusu Faruk Yalçın. İletişim: <a href="mailto:faarukyalcin@gmail.com">faarukyalcin@gmail.com</a>.</p><h3>Hangi veriler işlenir?</h3><p>Ad, soyad, kullanıcı adı, e-posta, parola özeti, profil fotoğrafı ve isteğe bağlı profil bilgileri; ders, sınav, öğrenme hedefi, cevap, rozet, çalışma süresi, giriş ve güvenlik kayıtları.</p><h3>Ne için ve nasıl?</h3><p>Bilgiler kayıt formlarından, uygulama etkinliklerinden ve öğrenme oturumlarından elektronik olarak alınır. Hesabı oluşturmak ve hizmeti sunmak için sözleşmenin kurulması veya ifasıyla doğrudan ilgili gerekli veriler; oturum güvenliği ve kötüye kullanımın önlenmesi için temel haklarına zarar vermemek koşuluyla meşru menfaat kapsamında gerekli veriler işlenir. İsteğe bağlı sesli özellik ayrı izin gerektirir.</p><h3>Kimler erişebilir?</h3><p>Yetkili yöneticiler hesap bilgilerini ve çalışma kayıtlarını yönetebilir. Görünen ad, fotoğraf, seviye ve rozetler giriş yapmış topluluk üyelerine gösterilir. Hesap ve öğrenme verileri Cloudflare altyapısında saklanır. Yapay zekâ yanıtları için ilgili eğitim girdileri Google Gemini hizmetine gönderilebilir.</p><h3>Mikrofon ve ses</h3><p>Kayıt sırasında mikrofon açılmaz. Sesli asistanı veya konuşma alıştırmasını başlatırsan cihaz izni istenir. Ses ve konuşma dökümleri yanıt üretmek için Google Gemini ile işlenebilir; öğrenme tercihleri, ilerleme ve kısa eğitim notları hesabında saklanabilir. Ham sesin sağlayıcı tarafındaki saklama koşulları ayrıca doğrulanmalıdır. Sesli özelliği kullanmak zorunda değilsin.</p><h3>Yurt dışı aktarımı ve saklama</h3><p>Cloudflare ve Google altyapıları nedeniyle veriler Türkiye dışında işlenebilir. Aktarım mekanizması ve kesin saklama süreleri hizmet sağlayıcı koşullarıyla birlikte veri sorumlusu tarafından belirlenmelidir.</p><h3>KVKK kapsamındaki hakların</h3><p>Kanunun 11. maddesi uyarınca verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, işleme amacı ve alıcıları öğrenme, düzeltme, şartları oluştuğunda silme/yok etme, üçüncü kişilere bildirim, otomatik analiz sonucuna itiraz ve zararın giderilmesini isteme hakların bulunur.</p><h3>Veri sorumlusu ve başvuru</h3><p>Kişisel verilerinle ilgili başvuru yöntemi hakkında bilgi almak için Faruk Yalçın ile <a href="mailto:faarukyalcin@gmail.com">faarukyalcin@gmail.com</a> adresinden iletişime geçebilirsin. Başvurular için gerekli kimlik doğrulaması ayrıca yürütülür; e-postaya şifre veya kurtarma kodu ekleme.</p><small>Sürüm: '+mayaPrivacyVersion+'</small></div><label class="maya-privacy-check"><input type="checkbox" id="maya-privacy-read"> <span>Aydınlatma metnini okudum ve kişisel verilerimin işlenmesi hakkında bilgilendirildim.</span></label><footer><button type="button" data-privacy-cancel>Geri dön</button><button type="button" data-privacy-next disabled>Devam et</button></footer>';
      document.body.append(dialog);const check=dialog.querySelector('#maya-privacy-read'),next=dialog.querySelector('[data-privacy-next]');
      check.onchange=()=>next.disabled=!check.checked;
      let done=false;const finish=value=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(value)};
      next.onclick=()=>{if(check.checked)finish(true)};dialog.querySelector('[data-privacy-cancel]').onclick=()=>finish(false);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false)});if(!requireAcknowledgement){dialog.querySelector('.maya-privacy-check').hidden=true;next.hidden=true;dialog.querySelector('[data-privacy-cancel]').textContent='Kapat';}
      dialog.showModal();
    });
  }
  
  let guidedDraft=null;
  function firstVisit(){
    const screen=overlay();guidedDraft=null;
    window.MayaGuide.start(screen,()=>show('login'),draft=>{guidedDraft=draft;show('register');});
  }
  function show(mode='login',message='') {
    const screen=overlay();
    if (!origin) {
      screen.innerHTML='<div class="da-card"><h1>Maya</h1><p>Hesap sunucusu henüz yapılandırılmadı.</p></div>';
      return;
    }
    screen.innerHTML='<div class="da-login-shell da-login-modern '+(mode==='register'?'da-register-mode':'da-welcome-mode')+'">'
      +'<section class="da-login-hero"><div class="da-login-brand"><span class="da-brand-mark"><img src="./favicon.svg?v=maya-2" alt="" width="30" height="30"></span><strong>Maya</strong><span class="da-brand-pill">DE · TR</span></div>'
      +'<div class="da-hero-content"><h1>Almanca, artık daha kişisel.</h1><p>Maya ile konuş, öğren ve kendi hızında geliş.</p>'
      +'<div class="da-hero-highlights"><span>✦ Kişisel AI öğretmen</span><span>◉ Canlı sesli pratik</span><span>↻ Akıllı tekrar (A1–C2)</span></div></div></section>'
      +'<section class="da-card da-login-card">'
      +'<h2>'+(mode==='register'?'Hesabını oluştur':'Hoş geldin.')+'</h2><p class="da-login-intro">'+(mode==='register'?'Almanca öğrenmeye bugün başla.':'Kaldığın yerden devam et.')+'</p>'
      +'<form id="da-auth-form" autocomplete="on"><label>Kullanıcı adı<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required placeholder="Kullanıcı adın"></label>'
      +(mode==='register'?'<div class="da-name-row"><label>Ad<input name="firstName" autocomplete="given-name" maxlength="80" required placeholder="Adın"></label><label>Soyad<input name="lastName" autocomplete="family-name" maxlength="80" required placeholder="Soyadın"></label></div><label>E-posta<input name="email" type="email" autocomplete="email" autocapitalize="none" required placeholder="ornek@eposta.com"></label>':'')
      +'<label>Şifre<span class="da-password-wrap"><input name="password" type="password" minlength="'+(mode==='register'?'10':'1')+'" autocomplete="'+(mode==='register'?'new-password':'current-password')+'" required placeholder="'+(mode==='register'?'En az 10 karakter':'Şifren')+'"><button type="button" id="da-password-toggle" aria-label="Şifreyi göster" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg></button></span></label>'
      +(mode==='login'?'<label class="da-remember-login"><input type="checkbox" id="da-remember-login" '+(get(rememberKey)==='1'?'checked':'')+'><span>Beni hatırla<small>Bu cihazda oturumumu 7 güne kadar açık tut. Ortak cihazlarda kullanma.</small></span></label>':'')
      +'<p class="da-error" role="alert">'+safe(message)+'</p><button class="da-login-submit" type="submit">'+(mode==='register'?'Hesap oluştur':'Giriş yap')+' <span aria-hidden="true">→</span></button></form>'
      +'<div class="da-login-demo-row"><button type="button" class="da-login-demo-btn" id="da-guest-demo-btn">✦ Kayıtsız dene (30 sn mini demo)</button>'+(mode==='login'?'<button type="button" id="da-forgot-btn" class="da-forgot-link">Şifremi unuttum</button>':'')+'</div><p class="da-login-switch">'+(mode==='register'?'Zaten hesabın var mı? <button type="button" id="da-switch-mode">Giriş yap</button>':'<button type="button" id="da-switch-mode">Yeni hesap oluştur</button>')+'</p><details class="da-login-discover"><summary>Maya&#39;ni keşfet</summary><div class="da-discover-list"><div><b>Maya ile öğren</b><small>Yapay zekâ destekli Almanca konuşma pratiği.</small></div><div><b>Kendi seviyende ilerle</b><small>Seviye tespiti, dersler, kelime ve gramer çalışmaları.</small></div><div><b>Gelişimini takip et</b><small>Kişisel program, rozetler ve öğrenci topluluğu.</small></div></div></details><details class="da-login-privacy"><summary>Hesap ve gizlilik</summary><p>Öğrenme ilerlemen hesabında saklanır. Görünen adın, fotoğrafın, seviyen ve rozetlerin giriş yapmış topluluk üyelerine görünür. Yöneticiler giriş günlerini ve yaklaşık aktif çalışma sürelerini görebilir. API anahtarı gerekmez.</p><button type="button" id="da-privacy-open" class="da-forgot-link">KVKK aydınlatma metni</button></details></section></div>';
    const form=screen.querySelector('#da-auth-form');
    const back=document.createElement('button');back.type='button';back.className='mg-return';back.textContent='← Hedefini seç ve ilk dersi dene';back.onclick=firstVisit;form.before(back);
    screen.querySelector('#da-privacy-open').onclick=()=>mayaPrivacyNotice(false);
    screen.querySelector('#da-switch-mode').onclick=()=>show(mode==='login'?'register':'login');screen.querySelector('#da-guest-demo-btn')?.addEventListener('click',()=>window.MayaLaunchUI?.openGuestDemo?.());screen.querySelector('#da-forgot-btn')?.addEventListener('click',()=>window.MayaLaunchUI?.openPasswordHelp?.());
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
        saveSession();sessionStorage.removeItem('da-hydrated');if(mode==='register'){sessionStorage.setItem('maya-new-account',auth.user.id);if(guidedDraft)sessionStorage.setItem('maya-entry:'+auth.user.id,JSON.stringify(guidedDraft));}
        location.reload();
      } catch(e) {screen.querySelector('.da-error').textContent=e.message;submit.disabled=false;submit.innerHTML=original;form.removeAttribute('aria-busy');}
    };
  }
  async function logout() {
    window.MayaSpeech?.reset();
    try {await request('/auth/logout',{method:'POST'});} catch {}
    auth=null;clearSession();sessionStorage.removeItem('da-hydrated');location.reload();
  }
  
  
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
          if(data.accountManagement){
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
    let step=0;
    let path=['zero','experienced'].includes(saved.path)?saved.path:'zero';
    let goal='conversation';
    let dailyMinutes=20,targetLevel='',deadline='';
    const entryKey='maya-entry:'+auth.user.id;
    let draft=null;
    if(!replay&&sessionStorage.getItem('maya-new-account')===String(auth.user.id)){
      try{draft=JSON.parse(sessionStorage.getItem(entryKey));}catch{}
      if(!draft||!Object.hasOwn(MayaGuide.goals,draft.goal)||!Object.hasOwn(MayaGuide.paths,draft.path)||![10,15,20,30,45].includes(draft.minutes))draft=null;
    }
    const dialog=overlay();
    enableAccountSkin('maya-onboarding-style');
    const goalLabels=MayaGuide.goals;
    const applyChoices=()=>{
      try{
        const prof=JSON.parse(store.getItem('deutschai-ai-profile-v1')||'{}');
        if(draft){
          prof.entryPath=draft.path;
          if(draft.path==='known'&&MayaGuide.levels.includes(draft.level))prof.level=draft.level;
          prof.guide={history:[{title:MayaGuide.sceneFor(goal)[0],missed:!!draft.review}]};
        }
        prof.dailyMinutes=dailyMinutes;prof.learningPath=path;prof.onboardingComplete=true;
        store.setItem('deutschai-ai-profile-v1',JSON.stringify(prof));
        const app=JSON.parse(store.getItem('deutschai-online-v1')||'{}');
        app.daily=dailyMinutes;
        store.setItem('deutschai-online-v1',JSON.stringify(app));
        const learningGoal={type:goal,details:draft?MayaGuide.paths[draft.path]+(draft.path==='unsure'?' · kısa kontrol '+draft.score+'/5, kesin seviye değil':''):'',label:goalLabels[goal]||goalLabels.general,dailyMinutes,targetLevel:goal==='goethe'&&targetLevel?targetLevel:null,deadline:['goethe','ydt'].includes(goal)&&deadline?deadline:null,updatedAt:new Date().toISOString()};
        store.setItem('deutschai-learning-goal-v1',JSON.stringify(learningGoal));
        store.setItem('deutschai-felcan-settings-v1',JSON.stringify({minutes:dailyMinutes,goal,focus:draft?.path==='quiet'?'speaking':goal==='ydt'?'vocabulary':'balanced'}));
        window.deutschaiApplyLearningGoal?.(learningGoal);
        if(typeof window.deutschaiChooseLearningPath==='function')window.deutschaiChooseLearningPath(path,{navigate:false});
      }catch{}
    };
    const finish=async(status='done')=>{
      if(!replay){
        if(status==='done')applyChoices();
        tourSave(2,status,path);
        sessionStorage.removeItem('maya-new-account');
        const owner=auth?.user?.id;
        try{await request('/state',{method:'PUT',body:JSON.stringify({bucket:tourKey,data:{raw:store.getItem(tourKey)}})})}catch{}
        if(auth?.user?.id!==owner)return;
      }
      dialog.hidden=true;dialog.innerHTML='';
      if(replay||status==='skipped')return;
      if(draft){sessionStorage.removeItem(entryKey);window.setPage?.(draft.path==='quiet'?'maya':path==='zero'?'lessons':draft.path==='known'?'home':'placement');}
      else window.setPage?.(path==='zero'?'lessons':'placement');
    };
    if(draft){
      goal=draft.goal;dailyMinutes=draft.minutes;targetLevel=MayaGuide.levels.includes(draft.target)?draft.target:'';deadline=draft.deadline||'';
      path=['zero','few'].includes(draft.path)||(draft.path==='unsure'&&draft.score<=2)?'zero':'experienced';
      void finish('done');return true;
    }
    const render=()=>{
      let body='';
      if(step===0)body='<span class="da-ob-caption">1 / 3 · HEDEFİN</span><h1>Merhaba, '+safe(auth.user.firstName||'')+'! Almancayı ne için öğreniyorsun?</h1><p>Maya derslerini doğrudan bu hedefe göre şekillendirecek.</p><div class="da-ob-choices">'+Object.entries(goalLabels).map(([id,label])=>'<button type="button" class="da-ob-choice" data-ob-goal="'+id+'" aria-pressed="'+(goal===id)+'"><strong>'+label+'</strong></button>').join('')+'</div>';
      else if(step===1)body='<span class="da-ob-caption">2 / 3 · TEMPO & SEVİYE</span><h1>Günde kaç dakika ayırırsın?</h1><div class="da-ob-pills">'+[10,15,20,30,45].map(m=>'<button type="button" data-ob-min="'+m+'" aria-pressed="'+(dailyMinutes===m)+'">'+m+' dk</button>').join('')+'</div><p style="margin-top:10px">Şu anki Almanca durumun nedir?</p><div class="da-ob-choices"><button type="button" class="da-ob-choice" data-ob-path="zero" aria-pressed="'+(path==='zero')+'"><strong>Hiç bilmiyorum / yeniyim</strong><small>İlk kelimelerden sakin bir başlangıç yapalım.</small></button><button type="button" class="da-ob-choice" data-ob-path="experienced" aria-pressed="'+(path==='experienced')+'"><strong>Biraz veya iyi biliyorum</strong><small>Kısa seviye tespitiyle doğru yerden başlayalım.</small></button></div>';
      else body='<span class="da-ob-caption">3 / 3 · HAZIRSIN!</span><h1>İlk kelimeni hemen dene.</h1><p>Anlamını görmek için karta dokun, ardından ilk dersine geç.</p><button type="button" class="da-ob-word" id="da-ob-flip"><strong lang="de">Hallo!</strong><span id="da-ob-meaning">Anlamını görmek için dokun</span></button><p>Günlük '+dailyMinutes+' dk · '+safe(goalLabels[goal])+'</p>';
      if(step===0&&['goethe','ydt'].includes(goal))body+='<div class="da-ob-exam">'+(goal==='goethe'?'<label>Hedef seviye (isteğe bağlı)<select id="da-ob-target"><option value="">Henüz bilmiyorum</option>'+['A1','A2','B1','B2','C1','C2'].map(l=>'<option '+(targetLevel===l?'selected':'')+'>'+l+'</option>').join('')+'</select></label>':'')+'<label>Sınav tarihi (isteğe bağlı)<input id="da-ob-deadline" type="date" value="'+safe(deadline)+'"></label></div>';
      dialog.innerHTML='<section class="da-card da-onboard" role="dialog" aria-modal="true" aria-labelledby="da-ob-title"><div class="da-ob-shell"><header class="da-ob-top"><div class="da-ob-brand"><img src="./favicon.svg?v=maya-2" alt="">Maya</div><button type="button" class="da-ob-skip" id="da-ob-skip">'+(replay?'Kapat':'Atla')+'</button></header><div class="da-ob-progress" aria-hidden="true">'+[0,1,2].map(n=>'<i class="'+(n<=step?'on':'')+'"></i>').join('')+'</div><div class="da-ob-content">'+body+'</div><footer class="da-ob-actions">'+(step?'<button type="button" id="da-ob-back">Geri</button>':'')+'<button type="button" class="da-ob-primary" id="da-ob-next">'+(step===2?(replay?'Bitir':'Başla →'):'Devam et →')+'</button></footer></div></section>';
      const q=s=>dialog.querySelector(s);
      const title=q('h1');title.id='da-ob-title';title.tabIndex=-1;title.focus({preventScroll:true});
      if(q('#da-ob-target'))q('#da-ob-target').onchange=e=>{targetLevel=e.target.value;};
      if(q('#da-ob-deadline'))q('#da-ob-deadline').onchange=e=>{deadline=e.target.value;};
      dialog.querySelectorAll('[data-ob-goal]').forEach(btn=>btn.onclick=()=>{goal=btn.dataset.obGoal;render()});
      dialog.querySelectorAll('[data-ob-min]').forEach(btn=>btn.onclick=()=>{dailyMinutes=Number(btn.dataset.obMin);render()});
      dialog.querySelectorAll('[data-ob-path]').forEach(btn=>btn.onclick=()=>{path=btn.dataset.obPath;render()});
      if(q('#da-ob-flip'))q('#da-ob-flip').onclick=()=>{const el=q('#da-ob-meaning');el.textContent=el.textContent==='Merhaba!'?'Anlamını görmek için dokun':'Merhaba!'};
      if(q('#da-ob-back'))q('#da-ob-back').onclick=()=>{step--;render()};
      q('#da-ob-skip').onclick=()=>{void finish('skipped')};
      q('#da-ob-next').onclick=()=>{if(step===2){q('#da-ob-next').disabled=true;void finish('done');return}step++;render()};
    };
    render();return true;
  }
  
  function account() {
    if (!auth?.user || document.getElementById('da-account-action')) return;
    const key='deutschai-personal-profile-v1';
    const read=k=>{try{return JSON.parse(store.getItem(k)||'null')||{}}catch{return {}}};
    const levels=['A1','A2','B1','B2','C1','C2'];
    const measuredLevel=()=>{const p=read('deutschai-ai-placement-v1'),exam=read('deutschai-ai-placement-exam-v1');if(exam.status==='completed'&&levels.includes(exam.results?.level))return {level:exam.results.level,provisional:exam.results.confidence==='Düşük'||exam.results.source==='local-fallback'};return levels.includes(p.level)?{level:p.level,provisional:Number(p.confidence)<.65}:null;};
    const validPhoto=v=>typeof v==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<60000;
    const b=document.createElement('button');b.id='da-account-action';b.className='da-account-button';b.setAttribute('aria-haspopup','dialog');
    enableAccountSkin('maya-profile-style');
    function avatar(photo,name){const s=document.createElement('span');s.className='da-profile-avatar';if(validPhoto(photo)){const img=document.createElement('img');img.src=photo;img.alt='';s.append(img)}else{const img=document.createElement('img');img.src=mayaAvatar(auth.user.username||name);img.alt='';s.append(img)}return s}
    function refresh(){const p=read(key);const label=document.createElement('span');label.className='da-profile-label';label.textContent=p.displayName||auth.user.firstName;b.setAttribute('aria-label',label.textContent+' · Profilim');const measured=measuredLevel();b.replaceChildren(avatar(p.photo,auth.user.firstName),label);if(measured){const tag=document.createElement('span');tag.className='da-level-tag';tag.textContent=measured.level;tag.title=measured.provisional?'Geçici seviye tahmini':'Seviye tespit sonucu';b.append(tag)}else b.append(document.createTextNode('▾'))}
    refresh();window.addEventListener('deutschai:placement-updated',refresh);(document.querySelector('.study-tools')||document.body).append(b);
    b.onclick=()=>{
      const e=overlay(),p=read(key),learning=read('deutschai-ai-profile-v1'),placement=read('deutschai-ai-placement-v1'),progress=read('deutschai-online-v1');
      const measured=measuredLevel(),level=measured?.level||'Belirlenmedi';
      const fullName=[auth.user.firstName,auth.user.lastName].filter(Boolean).join(' ');
      e.innerHTML='<div class="da-card da-profile-card da-profile-v2 da-profile-c1 da-profile-aurora" role="dialog" aria-modal="true" aria-label="Profilim" tabindex="-1"><div class="da-profile-actions da-profile-top"><strong>Profilim <small class="da-profile-kicker">MAYA AI · HESABIM</small></strong><button type="button" id="da-close" aria-label="Kapat">✕</button></div><div id="da-profile-main"><section class="da-profile-summary"><div class="da-profile-head"><span id="da-profile-photo"></span><div><h2 id="da-profile-name"></h2><small id="da-profile-handle"></small><button class="c1-profile-edit-link" type="button" id="da-profile-edit">Profili düzenle ›</button>'+(measured?'<span class="da-level-tag">'+safe(measured.level)+'</span>':'')+'</div></div><div class="da-profile-level"><small class="da-profile-muted">Almanca seviyen</small><h2 style="margin:5px 0">'+safe(({A1:'Başlangıç',A2:'Temel',B1:'Orta seviye',B2:'Orta üstü',C1:'İleri',C2:'Yetkin'})[level]||level)+'</h2>'+(measured?'<span class="c1-profile-level-tag">'+safe(level)+'</span>':'')+'<small class="da-profile-muted">'+(measured?(measured.provisional?'Geçici seviye tahmini':'Seviye tespit sınavı sonucu'):'Henüz ölçülmedi')+'</small><button type="button" id="da-profile-placement">'+(measured?'Sonucu görüntüle':'Seviye tespitine başla')+'<span>›</span></button></div><div class="da-profile-stats"><div class="da-profile-stat"><b>'+safe(Array.isArray(progress.completed)?progress.completed.length:0)+'</b><small>Ders</small></div><div class="da-profile-stat"><b>'+safe(Number(progress.xp)||0)+'</b><small>XP</small></div><div class="da-profile-stat"><b>'+safe(Number(learning.dailyMinutes)||Number(progress.daily)||0)+'</b><small>Günlük dk.</small></div></div><p id="da-profile-bio" class="da-profile-muted"></p><div id="da-own-awards" class="da-community-badges" hidden></div></section><section class="da-profile-settings"><h3 class="c1-profile-group">Öğrenme</h3><div class="da-profile-menu"><button type="button" data-profile-route="program"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg></span>Hedeflerim ve ders programım<span>›</span></button><button type="button" data-profile-route="progress"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/></svg></span>Öğrenme tercihlerim<span>›</span></button><button type="button" data-profile-route="progress"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5m0 14h16M8 15l4-5 4 2 4-7"/></svg></span>İlerleme raporum<span>›</span></button><button type="button" id="da-community-open"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></svg></span>Öğrenci topluluğu<span>›</span></button></div><h3 class="c1-profile-group">Hesap ve ayarlar</h3><div class="da-profile-menu"><button type="button" id="da-profile-appearance"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/></svg></span>Görünüm<span>›</span></button><button type="button" id="da-profile-account"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg></span>Hesap bilgilerim<span>›</span></button><button type="button" id="da-tour-replay"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg></span>Uygulama turu<span>›</span></button><button type="button" id="da-profile-privacy"><span class="da-profile-icon" aria-hidden="true">ⓘ</span>KVKK aydınlatması<span>›</span></button></div></section></div><form id="da-profile-form" hidden><button type="button" id="da-profile-back">‹ Profilim</button><h2>Profili düzenle</h2><div class="da-edit-photo da-photo-studio"><div class="da-photo-portrait"><span id="da-edit-avatar"></span><button type="button" id="da-photo-open" aria-label="Profil fotoğrafı seç"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/></svg></button></div><strong id="da-edit-name"></strong><small id="da-edit-handle"></small><div class="da-photo-actions"><button type="button" id="da-gallery-open">Galeriden seç</button><button type="button" id="da-camera-open">Kamera</button><button type="button" id="da-avatar-open" aria-expanded="false">Avatar seç</button></div><input type="file" accept="image/*" id="da-profile-file" class="da-edit-file" tabindex="-1"><input type="file" accept="image/*" capture="user" id="da-profile-camera" class="da-edit-file" tabindex="-1"><div id="da-avatar-grid" hidden aria-label="Hazır avatarlar"></div><button type="button" id="da-profile-remove">Otomatik avatara dön</button><small>Fotoğrafın kaydetmeden önce burada görünür.</small></div><section class="da-edit-fields"><header><strong>Profil bilgileri</strong><small>Hesabını kendine göre kişiselleştir.</small></header><label><span>Görünen ad</span><input placeholder="Adını yaz" name="displayName" maxlength="60" autocomplete="nickname"></label><label><span>Biyografi</span><textarea placeholder="Kendinden kısaca bahset…" name="bio" maxlength="240" rows="3"></textarea></label><div class="da-edit-private"><span>Özel bilgiler</span><small>Yalnızca sen görebilirsin.</small></div><label><span>Şehir</span><input name="city" maxlength="60" placeholder="Şehrin"></label><label><span>Doğum tarihi <small>İsteğe bağlı</small></span><input name="birthday" type="date"></label><label><span>Hedef seviye</span><select name="goal"><option value="">Hedefini seç</option>'+levels.map(x=>'<option>'+x+'</option>').join('')+'</select></label></section><p class="da-profile-muted">Görünen adın, fotoğrafın, seviyen ve rozetlerin giriş yapmış topluluk üyelerine görünür. Şehir, doğum tarihi ve biyografin paylaşılmaz.</p><button type="submit">Değişiklikleri kaydet</button></form><p id="da-profile-status" role="status" class="da-profile-muted"></p><div id="da-profile-bottom" class="da-profile-menu da-profile-bottom">'+(auth.user.role==='admin'?'<button id="da-admin"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 4v5c0 5-4 8-9 10-5-2-9-5-9-10V7Z"/><path d="m8 12 3 3 5-6"/></svg></span><span class="da-bottom-copy"><strong>Yönetim merkezi</strong><small>Hesaplar ve yetkiler</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button>':'<button type="button" id="da-claim-admin"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg></span><span class="da-bottom-copy"><strong>Kurucu doğrulaması</strong><small>Kurucu anahtarıyla giriş</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button>')+'<button id="da-logout"><span class="da-profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4H4v16h7m3-12 5 4-5 4m-5-4h10"/></svg></span><span class="da-bottom-copy"><strong>Çıkış yap</strong><small>Bu cihazdaki oturumu kapat</small></span><span class="da-bottom-chevron" aria-hidden="true">›</span></button></div></div>';
      const q=s=>e.querySelector(s),form=q('#da-profile-form'),status=q('#da-profile-status');
      const recovery=document.createElement('button');recovery.type='button';recovery.textContent='Kurtarma kodu oluştur';recovery.onclick=()=>window.MayaLaunchUI?.openRecoveryCode();q('#da-logout')?.before(recovery);
      let photo=validPhoto(p.photo)?p.photo:'',busy=false;
      const paint=()=>{q('#da-profile-photo').replaceChildren(avatar(photo,fullName));q('#da-edit-avatar').replaceChildren(avatar(photo,fullName));};q('#da-edit-name').textContent=p.displayName||fullName;q('#da-edit-handle').textContent='@'+auth.user.username;
      paint();const awardHost=q('#da-own-awards');request('/badges').then(r=>{if(!awardHost.isConnected)return;for(const badge of r.badges||[]){const chip=document.createElement('span');chip.className='da-custom-award';chip.textContent=badge.icon+' '+badge.label;awardHost.append(chip)}awardHost.hidden=!awardHost.childElementCount}).catch(()=>{});q('#da-profile-name').textContent=p.displayName||fullName;q('#da-profile-handle').textContent='@'+auth.user.username+' · '+(auth.user.role==='admin'?'Yönetici':'Öğrenci');
      q('#da-profile-bio').textContent=[p.city,p.bio,p.goal?'Hedef: '+p.goal:''].filter(Boolean).join(' · ');
      for(const field of ['displayName','city','birthday','bio','goal'])form.elements[field].value=p[field]||'';
      q('#da-profile-placement').onclick=()=>{e.hidden=true;window.setPage?.('placement')};q('#da-community-open').onclick=community;q('#da-tour-replay').onclick=()=>showWelcomeTour(true);q('#da-profile-privacy').onclick=()=>mayaPrivacyNotice(false);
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
  const editRoutes=['home','learn','maya','lessons','program','grammar','words','practice','writing','exam','placement','progress','community','profile'];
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
    return {curriculumNext:window.deutschaiNextEducation?.()||null,welcomeTour:tourState(),conversationMemory:editMemory(),mastery:window.deutschaiMasterySummary?.()||null,learningGoal:window.deutschaiGetLearningGoal?.()||null,weeklyProgram:window.deutschaiWeeklyContext?.()||null,level,placementLevel:levels.includes(t.level)?t.level:null,goal:levels.includes(personal.goal)?personal.goal:null,dailyMinutes:Number(p.dailyMinutes)||Number(s.daily)||20,completedLessons:Array.isArray(s.completed)?s.completed.length:0,learnedWords:Object.keys(s.learned||{}).length,focusAreas:Array.isArray(p.focusAreas)?p.focusAreas.filter(x=>typeof x==='string').slice(0,10).map(x=>x.slice(0,100)):[],planDate:d.date||null,plan:Array.isArray(d.content?.schedule)?d.content.schedule.slice(0,12).map((x,i)=>({title:String(x.activity||x.title||'').slice(0,150),minutes:Number(x.minutes)||0,done:s.dailyPlanProgress?.date===d.date&&!!s.dailyPlanProgress?.completed?.[i]})):[],theme:s.theme||'dark',shortcuts:Array.isArray(s.mobileShortcuts)?window.MayaCore?.shortcuts(s.mobileShortcuts,editRoutes)||s.mobileShortcuts.slice(0,4):['home','learn','program','progress']};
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
  function felkan(intent='auto'){window.MayaSpeech?.stop();startFelcanVoice(intent)}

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
    button.innerHTML='<img class="da-felcan-logo" src="./favicon.svg?v=maya-2" alt=""><span class="da-felcan-text">Maya<span class="da-felcan-sub">Konuşmak için dokun</span></span>';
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
    if(!auth){if(window.MayaGuide&&get(rememberKey)!=='1')firstVisit();else show();return;}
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
      resumePending();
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

