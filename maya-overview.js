(() => {
  const number = new Intl.NumberFormat('tr-TR');
  const weekday = new Intl.DateTimeFormat('tr-TR', {weekday:'short'});
  const fullDate = new Intl.DateTimeFormat('tr-TR', {weekday:'long', day:'numeric', month:'long'});
  const month = new Intl.DateTimeFormat('tr-TR', {day:'numeric', month:'short'});
  const brand = './favicon.svg?v=maya-1';
  const cardArt = {
    live: '<path fill="#73e8fb" d="M6 6h33v23H21l-9 7v-7H6z"/><path fill="#2ea9d2" d="M25 25h24v17h-5v5l-9-5H25z"/><path stroke="#104a64" stroke-width="3" stroke-linecap="round" d="M14 17h1m7 0h1m7 0h1"/>',
    grammar: '<path fill="#c8b7ff" d="M12 5h26l7 9v33H12z"/><path fill="#9172e9" d="M38 5v10h7z"/><path fill="none" stroke="#5942ac" stroke-width="3" d="m17 26 5-11 5 11m-8-3h6m-8 10h18m-18 6h13"/><path stroke="#f5adf1" stroke-width="5" stroke-linecap="round" d="m32 40 14-15"/>',
    words: '<path fill="#e7f9ff" d="m5 12 21 6 21-6v29l-21 6-21-6z"/><path fill="#5be1f4" d="m5 16 21 7v24L5 40z"/><path fill="#36a4e4" d="m26 23 21-7v24l-21 7z"/><path stroke="#ddf8ff" stroke-width="2.5" d="m11 25 10 3m-10 3 10 3m10-6 10-3m-10 9 10-3"/>',
    writing: '<path fill="#b89eff" d="M5 11h29v21H17l-8 6v-6H5z"/><path fill="#f7a9da" d="M25 25h23v17h-5v5l-8-5H25z"/><path stroke="#583c92" stroke-width="2.5" stroke-linecap="round" d="M13 22h2l2-5 4 10 2-5h3"/><path stroke="#873e87" stroke-width="2.5" stroke-linecap="round" d="M31 34h10"/>'
  };
  const mobileCards = [
    ['live','Konuşmalar','Maya ile günlük Almanca konuş.'],
    ['grammar','Temel Gramer','Kuralları örneklerle pekiştir.'],
    ['words','Kelime Kartları','Yeni kelimeler öğren ve hatırla.'],
    ['writing','Yazma ve Konuşma','Kendini Almanca ifade et.']
  ];

  const desktopRoutes = ['home','lessons','program','words','grammar','practice','progress'];
  const menu = (icon, selected = false) => `<button type="button" class="maya-icon-button" data-maya-menu${selected ? ' data-current' : ''} aria-label="Çalışma menüsü" aria-controls="mobile-more-menu" aria-expanded="false">${icon('menu')}</button>`;
  const voiceIcons = () => `<span class="maya-voice-glyph" aria-hidden="true">
    <svg data-icon="mic" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zm-3 6a6 6 0 0 0 12 0m-6 6v4m-3 0h6"/></svg>
    <svg data-icon="pause" viewBox="0 0 24 24"><rect x="6.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/></svg>
    <svg data-icon="play" viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.7c0-.9 1-1.4 1.7-.9l9.2 6.3c.7.4.7 1.4 0 1.8l-9.2 6.3c-.7.5-1.7 0-1.7-.9z"/></svg>
  </span>`;

  function navigation({esc, icon, navItems, shortcuts, active = 'home'}) {
    const nav = (id, label, mobile = false) => `<button type="button" data-maya-route="${id}" aria-label="${esc(label)}" title="${esc(label)}"${id === active ? ' aria-current="page"' : ''}>${id === 'live' ? `<img src="${brand}" alt="">` : icon(id === 'lessons' ? 'book' : id)}${mobile && id !== 'live' ? `<span>${esc(label)}</span>` : ''}</button>`;
    const navById = (id, mobile) => nav(id, navItems.find(item => item[0] === id)?.[2] || 'Maya AI', mobile);
    return {
      rail: `<aside class="maya-rail"><button type="button" data-maya-route="home" class="maya-brand" aria-label="Maya ana sayfa"><img src="${brand}" alt=""></button><nav aria-label="Masaüstü çalışma menüsü">${desktopRoutes.map(id => navById(id)).join('')}</nav><div class="maya-rail-bottom">${navById('live')}${nav('profile','Profilim')}${menu(icon)}</div></aside>`,
      dock: `<nav class="maya-dock" aria-label="Mobil çalışma menüsü">${navById(shortcuts[0], true)}${navById(shortcuts[1], true)}${navById('live', true)}${navById(shortcuts[2], true)}${menu(icon,active!=='live'&&!shortcuts.includes(active))}</nav>`
    };
  }

  function create({esc, icon, navItems, shortcuts, stats, goal, firstName, level, completed, total, lesson, secondary, skills, today, week, chart}) {
    const pct = total ? Math.round(completed / total * 100) : 0;
    const route = (id, label, classes = '', name = '') => `<button type="button" class="${classes}" data-maya-route="${id}"${name ? ` aria-label="${esc(name)}"` : ''}>${label}</button>`;
    const {rail,dock}=navigation({esc,icon,navItems,shortcuts});
    const ring = (percent, caption) => `<div class="maya-progress-ring" style="--maya-percent:${percent}%" role="img" aria-label="${esc(caption)}">${percent}%</div>`;
    const lessonCard = ({title, label, value, action, button}) => `<article class="maya-lesson"><h3>${esc(title)}</h3><p>${esc(label)}</p>${value === null ? '' : `<progress max="100" value="${value}" aria-label="${esc(title)} ilerlemesi">%${value}</progress>`}<button type="button" class="maya-pill" data-maya-lesson="${action}">${button}</button></article>`;
    const greeting = firstName ? `Merhaba, ${esc(firstName)}. Ben Maya.` : 'Merhaba, ben Maya.';
    const dayButtons = week.map(({date}, i) => `<button type="button" data-maya-day="${i}" aria-label="${esc(fullDate.format(date))}" aria-pressed="${i === today}" ${i === today ? 'aria-current="date"' : ''}><span>${weekday.format(date)}</span><strong>${date.getDate()}</strong></button>`).join('');
    const weekLabel = `${month.format(week[0].date)} – ${month.format(week[6].date)}`;
    const activityChart = `<section class="maya-chart" aria-label="Haftalık çalışma süresi"><header><h2>Çalışma süren</h2><select aria-label="Çalışma haftası" data-maya-chart>${chart.map(({label}, i) => `<option value="${i}">${esc(label)}</option>`).join('')}</select></header><div class="maya-chart-body"></div></section>`;
    return `<div class="maya-overview">
      ${rail}
      <header class="maya-topbar">
        <div class="maya-phone-greeting"><span>Merhaba,</span><strong>${firstName ? esc(firstName) : 'Maya’ya hoş geldin'}</strong></div>
        <h1>Genel bakış</h1>
        <form class="hl-search maya-search" id="hl-dashboard-search" role="search">
          <label for="hl-search-input" class="hl-visually-hidden">Ders, konu veya kelime ara</label>
          ${icon('search')}<input id="hl-search-input" type="search" placeholder="Ders veya kelime ara" autocomplete="off" aria-controls="hl-search-results" aria-expanded="false" role="combobox" aria-autocomplete="list">
          <div class="hl-search-results" hidden><div id="hl-search-results" role="listbox" aria-label="Arama sonuçları"></div><div class="hl-search-preview" hidden></div></div><span class="hl-visually-hidden" aria-live="polite" id="hl-search-status"></span>
        </form>
        <div class="maya-toolbar"><span class="maya-tools-slot"></span></div>
      </header>
      <div class="maya-desktop">
        <section class="maya-panel maya-spotlight" aria-labelledby="maya-spotlight-title">
          <div class="maya-spotlight-copy">
            <p class="maya-spotlight-name">${icon('ai')} Maya AI</p>
            <h2 id="maya-spotlight-title">${greeting}</h2>
            <p>Almanca bir cümle yaz, bir konu sor ya da birlikte konuşalım.</p>
          </div>
          <div class="maya-spotlight-art" aria-hidden="true"><div class="maya-spotlight-light"></div><div class="maya-orb"><i></i><i></i><img src="${brand}" alt=""><span></span></div></div>
          <div class="maya-spotlight-controls">
            <div class="maya-chat-log" role="log" aria-label="Maya ile yazışma" hidden></div>
            <p class="maya-chat-status" role="status" hidden></p>
            <form class="maya-chat-form">
              <label for="maya-chat-input" class="hl-visually-hidden">Maya’ya mesaj yaz</label>
              <input id="maya-chat-input" name="message" type="text" maxlength="600" placeholder="Maya’ya mesaj yaz…" autocomplete="off" required>
              <button type="submit">${icon('send')} Gönder</button>
            </form>
            <div class="maya-spotlight-actions">
              ${route('live', `${voiceIcons()}<span data-maya-voice-label>Sesli konuş</span>`, 'maya-ask')}
              <button type="button" class="maya-chat-prompt" data-maya-prompt="seviyeme uygun bir konuşma pratiği başlat.">Konuşma pratiği</button>
              <button type="button" class="maya-chat-prompt" data-maya-prompt="Almanca artikelleri kısa örneklerle anlat.">Gramer sor</button>
            </div>
          </div>
        </section>
        <section class="maya-panel maya-calendar"><header><h2>Ders programı</h2>${route('program', icon('program'), 'maya-icon-button', 'Ders programını aç')}</header><div class="maya-calendar-caption">${weekLabel}</div><div class="maya-days">${dayButtons}</div><div class="maya-agenda" aria-live="polite"></div>${route('program','Haftalık program','maya-outline')}</section>
        <section class="maya-panel maya-recent"><header><h2>Öğrenmeye devam et</h2>${route('lessons', 'Tüm dersler', 'maya-text-button')}</header>${lessonCard(lesson)}${lessonCard(secondary)}</section>
        <div class="maya-column">
          <section class="maya-panel maya-metrics" aria-label="Çalışma özeti"><div><strong>${number.format(stats.xp)}</strong><span>Toplam XP</span></div><div><strong>${number.format(stats.today)} / ${number.format(goal)}</strong><span>Bugün · dakika</span></div></section>
          <section class="maya-panel maya-level"><div><strong>${completed}/${total}</strong><span>${esc(level)} dersleri</span></div>${ring(pct, `${level} ders ilerlemesi yüzde ${pct}`)}</section>
          <div class="maya-panel">${activityChart}</div>
        </div>
      </div>
      <div class="maya-mobile">
        <p class="maya-mobile-heading">Bugün ne çalışmak istersin?</p>
        <div class="maya-filters" aria-label="Öğrenme kartlarını filtrele">${[['all','Tümü'],['live','Konuşma'],['grammar','Gramer'],['words','Kelime'],['writing','Yazma']].map(([id, label]) => `<button type="button" data-maya-filter="${id}" aria-pressed="${id === 'all'}">${label}</button>`).join('')}</div>
        <section class="maya-learning-cards" aria-label="Öğrenme alanları">${mobileCards.map(([id,title,description]) => `<button type="button" class="maya-learning-card" data-maya-route="${id}" data-maya-card="${id}">${skills[id] == null ? '' : `<span class="maya-skill-score" style="--maya-percent:${skills[id]}%" aria-label="Yüzde ${skills[id]}">${skills[id]}%</span>`}<svg viewBox="0 0 54 54" aria-hidden="true">${cardArt[id]}</svg><strong>${title}</strong><span>${description}</span></button>`).join('')}</section>
        ${activityChart}
      </div>
      ${dock}
    </div>`;
  }

  function agenda(week, index, today, esc, icon) {
    const {date, tasks} = week[index];
    return `<h3>${index === today ? 'Bugünkü plan' : esc(fullDate.format(date))}</h3>${tasks.length ? tasks.map((task, i) => `<article><span class="maya-agenda-icon" aria-hidden="true">${icon(task.done ? 'practice' : task.route)}</span><div><p>${task.done ? 'Tamamlandı' : task.minutes ? `${esc(task.minutes)} dk` : 'Planlanan çalışma'}</p><h4>${esc(task.activity || 'Almanca çalışması')}</h4><button type="button" class="maya-pill" data-maya-task="${i}">${task.done ? 'Tekrar et' : 'Başla'}</button></div></article>`).join('') : `<div class="maya-agenda-empty"><span class="maya-agenda-icon" aria-hidden="true">${icon('program')}</span><div><strong>Planlanmış çalışma yok</strong><p>Haftalık programından çalışma ekleyebilirsin.</p></div></div>`}`;
  }

  function chart({days}, esc) {
    const max = Math.max(15, Math.ceil(Math.max(...days.map(day => day.minutes)) / 15) * 15);
    const step = max / 3;
    return `<div class="maya-chart-scale" aria-hidden="true">${[max, step * 2, step, 0].map(value => `<span>${number.format(value)}</span>`).join('')}</div><ul class="maya-bars">${days.map(({date, minutes, today}) => `<li aria-label="${esc(fullDate.format(date))}, ${number.format(minutes)} dakika"${today ? ' class="is-today"' : ''}><span class="maya-track" title="${number.format(minutes)} dk"><i style="--maya-bar:${minutes / max * 100}%"></i></span><span class="maya-chart-day" aria-hidden="true">${weekday.format(date)}</span></li>`).join('')}</ul><span class="hl-visually-hidden">Süre, dakika cinsindendir.</span>`;
  }

  window.MayaOverview = {create, agenda, chart, navigation, desktopRoutes, voiceIcons};
})();
