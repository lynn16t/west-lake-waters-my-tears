const visitKey = 'west-lake-journal-visits-v1';
const modeKey = 'west-lake-journal-unlocked';

function links(sources = []) {
  return `<ul class="source-list">${sources.map(([title, url]) =>
    `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${title}</a></li>`).join('')}</ul>`;
}

function chapterPage(item, portrait, side) {
  return `
    ${item.quote ? `<blockquote>${item.quote}</blockquote><p class="citation">${item.credit}</p>` : ''}
    <h3>史实依据</h3><p>${item.history}</p>
    <h3>场景演绎</h3><p>${item.staging}</p>
    ${portrait ? `<h3>人物画法</h3><p>${portrait.detail}</p>${links(portrait.sources)}` : ''}
    ${side ? `<h3>${side.title} · ${side.role}</h3><p>${side.evidence}</p>${links(side.sources)}` : ''}
    <h3>史料出处</h3>${links(item.sources)}`;
}

function sitePage(site, story, guests) {
  return `
    ${story?.quote ? `<blockquote>${story.quote}</blockquote><p class="citation">${story.person} · ${story.title}</p>` : ''}
    <h3>景观沿革</h3><p>${site.note}</p>
    ${story ? `<h3>${story.title}</h3><p>${story.note}</p>` : ''}
    ${guests.filter(g => g.source).map(g => `
      <h3>${g.person} · ${g.title}</h3><p>${g.source.note}</p>
      ${links([[g.source.title,g.source.url]])}`).join('')}
    <h3>史料出处</h3>${links([['景观沿革与构成',site.url], ...(story?.url ? [['查看原文',story.url]] : [])])}`;
}

export function createJournal({ dialog, icon, chapters, fabricNotes, spatialSources, supportStories,
  portraitNotes, modernSites, scenicStories, scenicGuestsBySite, go }) {
  const body = dialog.querySelector('#dialog-body');
  const toggle = document.querySelector('#all-pages');
  const stamp = document.querySelector('#visit-stamp');
  let stampTimer;
  const visits = new Set();
  toggle.checked = true;
  try {
    toggle.checked = localStorage.getItem(modeKey) !== 'false';
    const saved = JSON.parse(localStorage.getItem(visitKey) || '[]');
    if (Array.isArray(saved)) saved.forEach(id => visits.add(id));
  } catch { /* In private sessions keep visits in memory. */ }
  toggle.addEventListener('change', () => {
    try { localStorage.setItem(modeKey, String(toggle.checked)); } catch {}
  });

  // Keep the index independent of the rendered 3D world and share the existing sources.
  const volumes = [
    { title:'湖山', pages:modernSites.map(site => ({
      id:site.id, title:site.name, site:true, subtitle:scenicStories[site.id]?.title ?? '湖畔地标',
      read:() => sitePage(site, scenicStories[site.id], scenicGuestsBySite.get(site.id) ?? []),
    })) },
    { title:'人物', pages:chapters.map(item => ({
      id:item.id, title:item.person, subtitle:item.era + ' · ' + item.title,
      place:item.place, read:() => chapterPage(item, portraitNotes[item.id], supportStories[item.id]),
    })) },
    { title:'沿革', pages:fabricNotes.map(item => ({
      title:item.title, subtitle:'地标沿革', read:() => `<p>${item.detail}</p><h3>资料出处</h3>${links(item.sources)}`,
    })) },
    { title:'舆地', pages:[{
      title:'西湖地理与图源', subtitle:'舆图考据',
      read:() => `<h3>山水与道路</h3>
        <p>今景湖岸、道路和建筑基址按 OpenStreetMap 及世界遗产图定位，环湖山脊用 Copernicus GLO-30 高程。历史章节中的岸线、植物与人物动作依各章史料演绎。</p>
        <h3>图卷</h3><p>上海博物馆藏《西湖图卷》，引首为沈周所题「湖山佳处」。画心的李嵩款据馆方鉴定为后加。</p>
        <h3>资料出处</h3>${links(spatialSources)}
        <p lang="en">produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>`,
    }] },
  ];
  let volume = 0;
  let page = 0;
  const current = () => volumes[volume].pages[page];
  const unlocked = p => !p.id || toggle.checked || visits.has(p.id);

  function showPage(index, focusPage = false) {
    const pages = volumes[volume].pages;
    if (!pages[index]) return;
    page = index;
    const item = current();
    const list = body.querySelector('.folio-list');
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const selected = list.children[index];
    selected.setAttribute('aria-current','page');
    selected.scrollIntoView({block:'nearest',inline:'nearest'});
    const leaf = body.querySelector('.folio-text');
    leaf.innerHTML = `
      <div class="leaf-meta">${item.subtitle}${visits.has(item.id) ? '<b>已访</b>' : ''}</div>
      <h2>${item.title}</h2>${item.place ? `<p class="citation">${item.place}</p>` : ''}
      ${unlocked(item) ? item.read() : '<p class="locked-page">行至此处，方可展卷。</p>'}`;
    leaf.scrollTop = 0;
    body.querySelector('[data-turn="-1"]').disabled = index === 0;
    body.querySelector('[data-turn="1"]').disabled = index === pages.length-1;
    body.querySelector('.folio-count').textContent = `${index+1} / ${pages.length}`;
    body.querySelector('[data-visit]').hidden = !item.id;
    if (focusPage) leaf.focus({preventScroll:true});
  }

  function showVolume(index, initial = 0) {
    volume = index;
    body.querySelectorAll('[data-volume]').forEach((button,i) => button.setAttribute('aria-pressed',String(i === index)));
    const { pages } = volumes[index];
    const seen = pages.filter(p => visits.has(p.id)).length;
    body.querySelector('.folio-status').textContent = pages[0].id
      ? `已访 ${seen} / ${pages.length}　${toggle.checked ? '全卷开放' : '到访解锁'}` : `共 ${pages.length} 篇`;
    body.querySelector('.folio-list').innerHTML = pages.map((p,i) =>
      `<button type="button" data-leaf="${i}"><span>${p.title}</span><small>${visits.has(p.id) ? '已访' : unlocked(p) ? (p.place ? p.subtitle.split(' · ')[0] : '') : '待访'}</small></button>`
    ).join('');
    showPage(initial);
  }

  body.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !dialog.classList.contains('journal')) return;
    const data = button.dataset;
    if ('volume' in data) showVolume(Number(data.volume));
    if ('leaf' in data) showPage(Number(data.leaf));
    if ('turn' in data) showPage(page + Number(data.turn), true);
    if ('visit' in data) {
      const item = current();
      dialog.close();
      go(item.id, Boolean(item.site));
    }
  });
  dialog.addEventListener('keydown', event => {
    if (!dialog.classList.contains('journal') || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showPage(page + (event.key === 'ArrowLeft' ? -1 : 1), true);
    }
  });
  return {
    visit(id, placeName) {
      if (!id || visits.has(id)) return;
      visits.add(id);
      try { localStorage.setItem(visitKey, JSON.stringify([...visits])); } catch {}
      if (placeName && !toggle.checked) {
        stamp.textContent = '新收录　' + placeName;
        stamp.hidden = false;
        clearTimeout(stampTimer);
        stampTimer = setTimeout(() => { stamp.hidden = true; }, 2800);
      }
    },
    open(mode, id) {
      const collection = mode === 'collection';
      dialog.classList.add('journal');
      dialog.querySelector('#dialog-title').textContent = collection ? '收集目录' : '历史考据';
      body.innerHTML = `
        <section class="folio-index">
          <div class="volume-tabs">${volumes.map((v,i) => `<button type="button" data-volume="${i}">${v.title}</button>`).join('')}</div>
          <div class="folio-status"></div>
          <div class="folio-list" aria-label="篇目"></div>
        </section>
        <section class="folio-page">
          <article class="folio-text" tabindex="0" aria-live="polite"></article>
          <div class="folio-foot">
            <button type="button" data-turn="-1" aria-label="上一篇">${icon('prev')}</button>
            <span class="folio-count"></span>
            <button type="button" data-turn="1" aria-label="下一篇">${icon('next')}</button>
            <button type="button" data-visit>${icon('compass')}前往寻访</button>
          </div>
        </section>`;
      dialog.showModal();
      const match = volumes.findIndex(v => v.pages.some(p => p.id === id));
      const tab = collection ? 0 : mode === 'all' ? 3 : Math.max(0,match);
      const leaf = volumes[tab].pages.findIndex(p => p.id === id);
      showVolume(tab,Math.max(0,leaf));
    },
  };
}
