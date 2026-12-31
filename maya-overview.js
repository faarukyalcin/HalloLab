(() => {
  const number = new Intl.NumberFormat('tr-TR');
  const weekday = new Intl.DateTimeFormat('tr-TR', {weekday:'short'});
  const fullDate = new Intl.DateTimeFormat('tr-TR', {weekday:'long', day:'numeric', month:'long'});
  const month = new Intl.DateTimeFormat('tr-TR', {day:'numeric', month:'short'});
  const brand = './favicon.svg?v=maya-2';
  const cardArt = {"live":"<rect x=\"9\" y=\"10\" width=\"36\" height=\"27\" rx=\"9\"/><path d=\"m18 37-5 7 13-7M17 23h20M17 28h12\"/>","grammar":"<rect x=\"11\" y=\"6\" width=\"32\" height=\"42\" rx=\"8\"/><path d=\"m18 27 7-14 7 14m-11-5h8M18 34h18M18 40h12\"/>","words":"<rect x=\"12\" y=\"8\" width=\"29\" height=\"35\" rx=\"6\" transform=\"rotate(-9 27 26)\"/><rect x=\"18\" y=\"13\" width=\"29\" height=\"35\" rx=\"6\" fill=\"#182038\"/><path d=\"M25 23h15M25 30h15M25 37h9\"/>","writing":"<rect x=\"8\" y=\"10\" width=\"32\" height=\"34\" rx=\"8\"/><path d=\"M15 22h15M15 29h10m5 10 3-9 12-12 6 6-12 12-9 3Z\"/>"};
  const mobileCards = [
    ['live','Konuşmalar','Maya ile günlük Almanca konuş.'],
    ['grammar','Temel Gramer','Kuralları örneklerle pekiştir.'],
    ['words','Kelime Kartları','Yeni kelimeler öğren ve hatırla.'],
    ['writing','Yazma ve Konuşma','Kendini Almanca ifade et.']
  ];

  const desktopRoutes = window.MayaCore.PRIMARY;
  const menu = (icon, selected = false) => `<button type="button" class="maya-icon-button" data-maya-menu${selected ? ' data-current' : ''} aria-label="Çalışma menüsü" aria-controls="mobile-more-menu" aria-expanded="false">${icon('menu')}</button>`;
  const voiceMark = '<span class="maya-voice-mark" aria-hidden="true"><img src="./maya-voice-mark.svg" alt=""></span>';

  function navigation({esc, icon, navItems, shortcuts, active = 'home'}) {
    const core=window.MayaCore, desktop=core.selectedRoute(active,desktopRoutes),mobile=core.selectedRoute(active,[...shortcuts,'maya']);
    const labels={home:'Ana sayfa',learn:'Öğren',maya:'Maya AI',program:'Program',progress:'İlerleme',words:'Kelimeler',grammar:'Gramer',practice:'Pratik',placement:'Seviye',writing:'Yazma',exam:'Deneme',community:'Topluluk',lessons:'Dersler'};
    const nav = (id, selected) => {const label=labels[id]||navItems.find(item=>item[0]===id)?.[2]||id;return `<button type="button" data-maya-route="${id}" aria-label="${esc(label)}" title="${esc(label)}"${id===selected?' aria-current="page"':''}>${id==='maya'?voiceMark:icon(id==='learn'||id==='lessons'?'book':id)}<span class="maya-nav-label">${esc(label)}</span></button>`;};
    return {
      rail: `<aside class="maya-rail"><div class="maya-brand" aria-label="Maya AI"><img src="${brand}" alt="Maya AI"><strong>Maya</strong></div><nav aria-label="Ana menü">${desktopRoutes.map(id=>nav(id,desktop)).join('')}</nav><div class="maya-rail-bottom"><button type="button" data-maya-route="profile" aria-label="Profilim" title="Profilim">${icon('profile')}</button>${menu(icon)}</div></aside>`,
      dock: `<nav class="maya-dock" aria-label="Mobil ana menü">${[shortcuts[0],shortcuts[1],'maya',shortcuts[2],shortcuts[3]].map(id=>nav(id,mobile)).join('')}</nav>`
    };
  }
  function menuButton(icon){return menu(icon).replace('class="maya-icon-button"','class="maya-icon-button maya-top-menu"');}

  function chatPanel({esc,icon,firstName}){const greeting=firstName?`Merhaba, ${esc(firstName)}. Ben Maya.`:'Merhaba, ben Maya.';return `<section class="maya-panel maya-spotlight" aria-labelledby="maya-spotlight-title">
          <div class="maya-spotlight-copy">
            <p class="maya-spotlight-name">${icon('ai')} Maya AI</p>
            <h2 id="maya-spotlight-title">${greeting}</h2>
            <p>Bir cümle yaz veya sesli pratik yap.</p>
          </div>
          <div class="maya-spotlight-art"><button type="button" class="maya-spotlight-voice" data-maya-route="live" aria-label="Maya AI ile sesli konuş">${voiceMark}<span data-maya-voice-label>Sesli konuş</span></button></div>
          <div class="maya-spotlight-controls">
            <div class="maya-chat-log" role="log" aria-label="Maya ile yazışma" hidden></div>
            <p class="maya-chat-status" role="status" hidden></p>
            <form class="maya-chat-form">
              <label for="maya-chat-input" class="hl-visually-hidden">Maya’ya mesaj yaz</label>
              <input id="maya-chat-input" name="message" type="text" maxlength="600" placeholder="Maya’ya mesaj yaz…" autocomplete="off" required>
              <button type="submit">${icon('send')} Gönder</button>
            </form>
            <div class="maya-spotlight-actions">
              <button type="button" class="maya-chat-prompt" data-maya-prompt="seviyeme uygun bir konuşma pratiği başlat.">Konuşma pratiği</button>
              <button type="button" class="maya-chat-prompt" data-maya-prompt="Almanca artikelleri kısa örneklerle anlat.">Gramer sor</button>
            </div>
          </div>
        </section>`; }

  function create({esc, icon, navItems, shortcuts, stats, goal, firstName, level, completed, total, lesson, secondary, skills, today, week, chart}) {
    const pct = total ? Math.round(completed / total * 100) : 0;
    const route = (id, label, classes = '', name = '') => `<button type="button" class="${classes}" data-maya-route="${id}"${name ? ` aria-label="${esc(name)}"` : ''}>${label}</button>`;
    const {rail,dock}=navigation({esc,icon,navItems,shortcuts});
    const ring = (percent, caption) => `<div class="maya-progress-ring" style="--maya-percent:${percent}%" role="img" aria-label="${esc(caption)}">${percent}%</div>`;
    const lessonCard = ({title, label, value, action, button}) => `<article class="maya-lesson"><h3>${esc(title)}</h3><p>${esc(label)}</p>${value === null ? '' : `<progress max="100" value="${value}" aria-label="${esc(title)} ilerlemesi">%${value}</progress>`}<button type="button" class="maya-pill" data-maya-lesson="${action}">${button}</button></article>`;
    const dayButtons = week.map(({date}, i) => `<button type="button" data-maya-day="${i}" aria-label="${esc(fullDate.format(date))}" aria-pressed="${i === today}" ${i === today ? 'aria-current="date"' : ''}><span>${weekday.format(date)}</span><strong>${date.getDate()}</strong></button>`).join('');
    const weekLabel = `${month.format(week[0].date)} – ${month.format(week[6].date)}`;
    const activityChart = `<section class="maya-chart" aria-label="Haftalık çalışma süresi"><header><h2>Çalışma süren</h2><select aria-label="Çalışma haftası" data-maya-chart>${chart.map(({label}, i) => `<option value="${i}">${esc(label)}</option>`).join('')}</select></header><div class="maya-chart-body"></div></section>`;
    return `<div class="maya-overview">
      ${rail}
      <header class="maya-topbar">
        <div class="maya-phone-greeting"><strong>maya</strong></div>
        <h1>${firstName?`Merhaba, ${esc(firstName)}`:`Bugünkü dersin`}</h1>
        <form class="hl-search maya-search" id="hl-dashboard-search" role="search">
          <label for="hl-search-input" class="hl-visually-hidden">Ders, konu veya kelime ara</label>
          ${icon('search')}<input id="hl-search-input" type="search" placeholder="Ders, kelime ara" autocomplete="off" aria-controls="hl-search-results" aria-expanded="false" role="combobox" aria-autocomplete="list">
          <div class="hl-search-results" hidden><div id="hl-search-results" role="listbox" aria-label="Arama sonuçları"></div><div class="hl-search-preview" hidden></div></div><span class="hl-visually-hidden" aria-live="polite" id="hl-search-status"></span>
        </form>
        <div class="maya-toolbar"><span class="maya-tools-slot"></span>${menuButton(icon)}</div>
      </header>
      <div class="maya-desktop">
        ${chatPanel({esc,icon,firstName})}
        <section class="maya-panel maya-calendar"><header><h2>Bu hafta</h2>${route('program', icon('program'), 'maya-icon-button', 'Ders programını aç')}</header><div class="maya-calendar-caption">${weekLabel}</div><div class="maya-days">${dayButtons}</div><div class="maya-agenda" aria-live="polite"></div>${route('program','Haftalık program','maya-outline')}</section>
        <section class="maya-panel maya-recent"><header><h2>Hazır dersler</h2>${route('lessons', 'Tüm dersler', 'maya-text-button')}</header>${lessonCard(lesson)}${lessonCard(secondary)}</section>
        <div class="maya-column">
          <section class="maya-panel maya-metrics" aria-label="Çalışma özeti"><div><strong>${number.format(stats.xp)}</strong><span>Toplam XP</span></div><div><strong>${number.format(stats.today)} / ${number.format(goal)}</strong><span>Günlük hedef · dk</span></div></section>
          <section class="maya-panel maya-level"><div><strong>${completed}/${total}</strong><span>${esc(level)} dersleri</span></div>${ring(pct, `${level} ders ilerlemesi yüzde ${pct}`)}</section>
          <div class="maya-panel">${activityChart}</div>
        </div>
      </div>
      <div class="maya-mobile">
        <section class="maya-mobile-resume compact-intro">
          <div><h2>${firstName?'Merhaba, '+esc(firstName)+'!':'Hoş geldin!'}</h2><span><i></i> Almanca · ${esc(level)}</span></div>
          <div class="daily-strip"><strong>🔥 ${number.format(stats.streak)} gün</strong><progress max="${Math.max(1,goal)}" value="${Math.min(goal,stats.today)}" aria-label="Günlük hedef"></progress><b>${number.format(stats.today)} / ${number.format(goal)} dk</b></div>
        </section>
        <section class="compact-practice"><h2>Hızlı pratik</h2><div>
          ${[['words','Kelime','M4 6l12-3 4 14-12 3z M8 9l7-2M9 13l7-2'],['listening','Dinleme','M3 15v-3a9 9 0 0118 0v3M3 13h4v8H5a2 2 0 01-2-2zM21 13h-4v8h2a2 2 0 002-2z'],['writing','Yazma','M3 21l1-5L17 3l4 4L8 20zM14 6l4 4'],['live','Konuşma','M9 5a3 3 0 016 0v7a3 3 0 01-6 0zM5 11a7 7 0 0014 0M12 18v4M9 22h6']].map(([id,label,path])=>route(id,`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}`,'quick-link')).join('')}
        </div></section>
        <section class="compact-plan"><header><h2>Bugünkü planın</h2>${route('program','Program ›','plan-link')}</header>
          <div>${week[today].tasks.length?week[today].tasks.slice(0,3).map((task,i)=>`<button data-today-task="${i}"><i>${task.done?'✓':''}</i><span>${esc(task.activity||'Almanca çalışması')}</span><small>${task.done?'Tamamlandı':task.minutes?esc(task.minutes)+' dk':'Başla'}</small></button>`).join(''):route('words','<i></i><span>Kelime tekrarı</span><small>Öneri ›</small>')+route('practice','<i></i><span>Kısa alıştırma</span><small>Öneri ›</small>')}</div>
        </section>
      </div>
      <div class="maya-home-extras" data-home-extras></div>
      ${dock}
    </div>`;
  }

  function agenda(week, index, today, esc, icon) {
    const {date, tasks} = week[index];
    return `<h3>${index === today ? 'Bugünkü plan' : esc(fullDate.format(date))}</h3>${tasks.length ? tasks.map((task, i) => `<article><span class="maya-agenda-icon" aria-hidden="true">${icon(task.done ? 'practice' : task.route)}</span><div><p>${task.done ? 'Tamamlandı' : task.minutes ? `${esc(task.minutes)} dk` : 'Planlanan çalışma'}</p><h4>${esc(task.activity || 'Almanca çalışması')}</h4><button type="button" class="maya-pill" data-maya-task="${i}">${task.history ? 'Defterim' : task.done ? 'Tekrar et' : 'Başla'}</button></div></article>`).join('') : `<div class="maya-agenda-empty"><span class="maya-agenda-icon" aria-hidden="true">${icon('program')}</span><div><strong>Planlanmış çalışma yok</strong><p>Haftalık programından çalışma ekleyebilirsin.</p></div></div>`}`;
  }

  function chart({days}, esc) {
    const max = Math.max(15, Math.ceil(Math.max(...days.map(day => day.minutes)) / 15) * 15);
    const step = max / 3;
    return `<div class="maya-chart-scale" aria-hidden="true">${[max, step * 2, step, 0].map(value => `<span>${number.format(value)}</span>`).join('')}</div><ul class="maya-bars">${days.map(({date, minutes, today}) => `<li aria-label="${esc(fullDate.format(date))}, ${number.format(minutes)} dakika"${today ? ' class="is-today"' : ''}><span class="maya-track" title="${number.format(minutes)} dk"><i style="--maya-bar:${minutes / max * 100}%"></i></span><span class="maya-chart-day" aria-hidden="true">${weekday.format(date)}</span></li>`).join('')}</ul><span class="hl-visually-hidden">Süre, dakika cinsindendir.</span>`;
  }

  window.MayaOverview = {create, agenda, chart, navigation, desktopRoutes, chatPanel, menuButton};
})();

