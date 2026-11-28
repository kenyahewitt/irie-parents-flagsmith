'use strict';
// IRIE Parents page. Flag decisions come from /api/irie-parents/flags (a Netlify Function).
// No keys, no third-party scripts, no cookies, no browser storage: the visit ID lives in memory only.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const qs = new URLSearchParams(location.search);
  // ?preview=classic|story_first shows a version for review only: no flags call, no tracking.
  const forced = ['classic', 'story_first'].includes(qs.get('preview')) ? qs.get('preview') : null;
  const pid = crypto.randomUUID();
  const hour = forced && qs.has('hour') ? Number(qs.get('hour')) : new Date().getHours();
  const sent = new Set();

  function track(event, once = true) {
    if (forced || (once && sent.has(event))) return;
    sent.add(event);
    const body = JSON.stringify({ pid, event });
    // sendBeacon survives the tab switching to YouTube; fetch keepalive as fallback.
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/irie-parents/track', new Blob([body], { type: 'application/json' })))) {
      fetch('/api/irie-parents/track', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    }
  }

  async function getFlags() {
    if (forced) return { hero: forced, updates: true, shelfV2: qs.has('shelf'), bedtime: hour >= 19 || hour < 6, live: false };
    try {
      const r = await fetch('/api/irie-parents/flags', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid, hour }) });
      if (r.ok) return await r.json();
    } catch { /* fall through */ }
    return { hero: 'classic', updates: true, shelfV2: false, bedtime: false, live: false };
  }

  async function getCatalog() {
    try { return (await (await fetch('/catalog.json')).json()).videos || []; } catch { return []; }
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ages = (v) => (v.ageBand ? `Ages ${v.ageBand.replace('-', '–')}` : '');
  const shortTitle = (t) => t.replace(/\s*\|\s*IRIE Kids TV.*$/i, '');

  function renderShelf(videos, v2, bedtime) {
    const body = $('#shelf-body'); body.textContent = '';
    let list = videos.slice();
    if (bedtime) list.sort((a, b) => /moon|star|night/i.test(b.title) - /moon|star|night/i.test(a.title));
    if (!list.length) { body.append(el('p', 'muted', 'Episodes are on our home page.')); return; }
    if (!v2) {
      $('#shelf-title').textContent = 'Episodes';
      const ul = el('ul', 'list');
      for (const v of list) { const li = el('li'); const a = el('a', null, shortTitle(v.title)); a.href = '/#watch'; li.append(a, ' ', el('small', null, ages(v))); ul.append(li); }
      body.append(ul); return;
    }
    $('#shelf-title').textContent = bedtime ? 'Pick tonight’s episode ' : 'Pick an episode ';
    $('#shelf-title').append(el('span', 'pill', 'new shelf'));
    const row = el('div', 'row');
    for (const v of list) {
      const a = el('a', 'card'); a.href = '/#watch';
      const img = el('img'); img.alt = ''; img.loading = 'lazy'; img.src = v.poster;
      a.append(img, el('b', null, shortTitle(v.title)), el('small', null, ages(v)));
      row.append(a);
    }
    body.append(row);
  }

  function setupPreview(video) {
    const fig = $('#preview'), player = $('#preview-video');
    if (!video) { $$('.js-open-preview').forEach((b) => b.remove()); return () => {}; }
    player.src = video.src; player.poster = video.poster || '';
    $('#preview-caption').textContent = `${shortTitle(video.title)} · ${Math.round(video.duration || 0)} seconds · ${ages(video)}`;
    player.addEventListener('play', () => track('episode_preview_play'));
    return (open) => { fig.hidden = !open; };
  }

  async function main() {
    const [flags, videos] = await Promise.all([getFlags(), getCatalog()]);
    const variant = flags.hero === 'story_first' ? 'story_first' : 'classic';
    document.body.classList.toggle('bedtime', !!flags.bedtime);
    $('#bedtime-note').hidden = !flags.bedtime;
    $('.v-classic').hidden = variant !== 'classic';
    $('.v-story').hidden = variant !== 'story_first';
    const hero = $('#hero'); hero.classList.remove('is-loading'); hero.removeAttribute('aria-busy');
    if (variant === 'story_first') $('.h1-story').id = 'hero-title';

    const featured = videos.find((v) => /wonder crew/i.test(v.series || v.title)) || videos[0];
    const showPreview = setupPreview(featured);
    if (variant === 'story_first') showPreview(true); // story_first shows the episode up front
    $$('.js-open-preview').forEach((b) => b.addEventListener('click', () => { showPreview(true); $('#preview-video').play().catch(() => {}); }));
    $$('.js-subscribe').forEach((a) => a.addEventListener('click', () => track('subscribe_click')));
    $('#updates').hidden = !flags.updates;
    $('.js-updates').addEventListener('click', () => track('alerts_signup'));
    renderShelf(videos, !!flags.shelfV2, !!flags.bedtime);
    if (qs.has('debug')) {
      const d = el('pre', 'debug', JSON.stringify({ variant, ...flags, preview: !!forced }, null, 1));
      document.body.append(d);
    }
    window.__ready = { variant, live: !!flags.live };
  }
  main();
})();
