// IRIE Kids TV parent landing page. Every visible decision here is a Flagsmith flag.
import flagsmith from '@flagsmith/flagsmith';

const EPISODES = [
  { id: 'IhCYrO9xgTI', title: 'Wonder Crew: The Great Jump Mystery', tag: 'Science · 6–11' },
  { id: 'vOJZNSK0iPU', title: 'Rainbow Colours', tag: 'Colours · 1–5' },
  { id: 'GE8IfmhiZLE', title: 'Star Count', tag: 'Numbers · 1–5' },
  { id: 'Qa8cToEhfUc', title: 'Shape Hunt', tag: 'Shapes · 1–5' },
  { id: 'vXhUgRBcKOg', title: 'Moon Night', tag: 'Bedtime · 1–5' },
  { id: '3w3IJX_HJdo', title: 'Puddle Jump', tag: 'Play · 1–5' },
];
const CHANNEL = 'https://www.youtube.com/@IRIEKidsTV?sub_confirmation=1';
const CREW = [
  { name: 'Prism & Sunny', role: 'the dreamer and her yellow goat', color: '#8b5cf6' },
  { name: 'Ziggy', role: 'a rainbow frog who tests everything', color: '#22c55e' },
  { name: 'Riff', role: 'a raccoon in a pink hoodie who asks "why?"', color: '#ec4899' },
  { name: 'Scout', role: 'the hooded nature explorer', color: '#0ea5e9' },
];

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);

function parentId() {
  // ?pid= lets the browser-driven test run as many distinct parents.
  if (params.get('pid')) return params.get('pid');
  let id = localStorage.getItem('irie_parent_id');
  if (!id) { id = 'parent-' + crypto.randomUUID(); localStorage.setItem('irie_parent_id', id); }
  return id;
}

function track(event, opts = {}) {
  flagsmith.trackEvent(event, opts);
  window.__events = (window.__events || []).concat(event);
}

function heroClassic() {
  return `
  <section class="hero classic" data-variant="classic">
    <p class="eyebrow">New episodes every week</p>
    <h1>Bright, kind cartoons your kids can watch while you breathe.</h1>
    <p class="lede">Original IRIE Kids TV shows about colours, counting, shapes and big science questions. Made for ages 1–11, with nothing scary and nothing violent.</p>
    <div class="ctas"><a class="btn primary" id="subscribe" href="${CHANNEL}" target="_blank" rel="noopener">Subscribe on YouTube</a>
    <button class="btn ghost" id="preview">Watch a 1-minute episode</button></div>
  </section>`;
}

function heroStory() {
  return `
  <section class="hero story" data-variant="story_first">
    <p class="eyebrow">Meet the Wonder Crew</p>
    <h1>Four friends. One big question every episode.</h1>
    <div class="crew">${CREW.map((c) => `
      <div class="crewcard" style="--c:${c.color}"><div class="blob" aria-hidden="true"></div><b>${c.name}</b><span>${c.role}</span></div>`).join('')}
    </div>
    <div class="player" id="player"><button class="playbtn" id="preview" aria-label="Play a 1-minute episode">▶</button>
      <div class="ptext"><b>The Great Jump Mystery</b><span>48 seconds · Why do we always come back down?</span></div></div>
    <div class="ctas"><a class="btn primary" id="subscribe" href="${CHANNEL}" target="_blank" rel="noopener">Subscribe for the next mystery</a></div>
  </section>`;
}

function shelf(v2, bedtime) {
  const eps = bedtime ? [...EPISODES].sort((a, b) => (b.tag.includes('Bedtime') - a.tag.includes('Bedtime'))) : EPISODES;
  if (!v2) {
    return `<section class="shelf"><h2>Episodes</h2><ul class="list">${eps.map((e) =>
      `<li><a href="https://youtu.be/${e.id}" target="_blank" rel="noopener">${e.title}</a> <small>${e.tag}</small></li>`).join('')}</ul></section>`;
  }
  return `<section class="shelf v2"><h2>Pick tonight's episode <small class="pill">new shelf</small></h2><div class="row">${eps.map((e) => `
    <a class="card" href="https://youtu.be/${e.id}" target="_blank" rel="noopener" data-ep="${e.id}">
      <img loading="lazy" alt="" src="https://i.ytimg.com/vi/${e.id}/mqdefault.jpg"><b>${e.title}</b><small>${e.tag}</small></a>`).join('')}</div></section>`;
}

function alertsForm(on) {
  if (!on) return '';
  return `<section class="alerts"><h2>Get a heads-up when a new episode drops</h2>
    <form id="alerts"><input type="email" required placeholder="parent@email.com" aria-label="Email">
    <button class="btn primary">Notify me</button></form>
    <p class="fine" id="alerts-msg">Demo build: your email stays in this browser and is not sent anywhere.</p></section>`;
}

function inspector(flags, hero) {
  if (!params.has('debug')) return '';
  const rows = ['parent_hero', 'alerts_signup_form', 'episode_shelf_v2', 'bedtime_mode'].map((k) => {
    const f = flags[k] || {};
    return `<tr><td>${k}</td><td>${f.enabled ? 'on' : 'off'}</td><td>${f.value ?? ''}</td></tr>`;
  }).join('');
  return `<aside class="inspector"><b>Flagsmith flags</b><table>${rows}</table>
    <div>identity: <code>${flagsmith.identity}</code></div>
    <div>experiment: ${hero?.experiment?.inExperiment ? 'enrolled → ' + hero.value : 'not enrolled'}</div></aside>`;
}

async function main() {
  const cfg = await (await fetch('/api/config')).json();
  const hour = params.has('hour') ? Number(params.get('hour')) : new Date().getHours();
  await flagsmith.init({
    environmentID: cfg.clientKey,
    api: new URL(cfg.flagsApi, location.origin).href,
    enableEvents: true,
    eventProcessorConfig: { eventsApiUrl: new URL(cfg.eventsApi, location.origin).href },
    identity: parentId(),
    traits: { local_hour: hour, simulated: params.has('sim') },
    cacheFlags: false,
  });

  const all = flagsmith.getAllFlags();
  // getExperimentFlag evaluates AND records the exposure, right where the hero renders.
  const hero = flagsmith.getExperimentFlag('parent_hero');
  const variant = hero?.value === 'story_first' ? 'story_first' : 'classic';
  document.body.classList.toggle('bedtime', flagsmith.hasFeature('bedtime_mode'));

  $('#app').innerHTML = `
    <header><div class="logo">IRIE <span>Kids TV</span></div><nav><a href="#episodes">Episodes</a><a href="#alerts-sec">Alerts</a></nav></header>
    ${flagsmith.hasFeature('bedtime_mode') ? '<div class="bedtime-note">🌙 Bedtime mode: calmer colours and wind-down picks</div>' : ''}
    ${variant === 'story_first' ? heroStory() : heroClassic()}
    <div id="episodes">${shelf(flagsmith.hasFeature('episode_shelf_v2'), flagsmith.hasFeature('bedtime_mode'))}</div>
    <div id="alerts-sec">${alertsForm(flagsmith.hasFeature('alerts_signup_form'))}</div>
    <footer>Original shows for ages 1–11. No ads on this page. © IRIE Kids TV</footer>
    ${inspector(all, hero)}`;

  $('#subscribe').addEventListener('click', (ev) => {
    track('subscribe_click');
    if (params.has('sim')) ev.preventDefault();
    flagsmith.flushEvents();
  });
  $('#preview')?.addEventListener('click', () => {
    track('episode_preview_play');
    const p = $('#player') || $('.hero');
    if (!params.has('sim')) {
      p.insertAdjacentHTML('beforeend', `<iframe class="yt" src="https://www.youtube-nocookie.com/embed/IhCYrO9xgTI?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen title="The Great Jump Mystery"></iframe>`);
    }
  });
  $('#alerts')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    localStorage.setItem('irie_alerts_email', ev.target.querySelector('input').value);
    track('alerts_signup');
    $('#alerts-msg').textContent = 'Thanks! (Demo build: saved in this browser only.)';
    flagsmith.flushEvents();
  });
  window.addEventListener('pagehide', () => flagsmith.flushEvents());
  window.__ready = { variant };
}
main().catch((e) => { $('#app').textContent = 'Could not load flags: ' + e.message; window.__ready = { error: e.message }; });
