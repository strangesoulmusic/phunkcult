/* The Vault record crate — a second view, never a second audio player. */
(() => {
  const fmt = value => Number.isFinite(value) && value >= 0
    ? Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0')
    : '0:00';
  const safeArt = 'assets/album-art/tha-slime.jpg';
  const icons = {
    left: '<path d="m14 6-6 6 6 6"/>',
    right: '<path d="m10 6 6 6-6 6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
  };
  const icon = name => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';

  function mount(api) {
    const launcher = document.querySelector('#crate-launch');
    if (!launcher || document.querySelector('#phunk-crate')) return;
    const {tracks, audio} = api;
    const orig = name => document.querySelector('#btn-' + name);
    const dialog = document.createElement('dialog');
    dialog.id = 'phunk-crate';
    dialog.className = 'phunk-crate';
    dialog.setAttribute('aria-labelledby', 'crate-heading');
    dialog.innerHTML = `
      <header class="crate-top">
        <h2 id="crate-heading">Dig the Crates</h2>
        <button class="crate-icon crate-close" type="button" aria-label="Minimise crate player" title="Return to the Vault">${icon('close')}</button>
      </header>
      <div class="crate-content">
        <section class="crate-browser" aria-label="Browse records">
          <div class="crate-scene" aria-label="Record sleeves">
            <div class="crate-back" aria-hidden="true"></div>
            <div class="crate-sleeves"></div>
            <div class="crate-front" aria-hidden="true">
              <div class="crate-fallback"></div>
              <img class="crate-front-image" src="assets/crate-front.webp" alt="" />
              <span class="crate-brand">PHUNK CULT</span>
            </div>
            <div class="crate-empty" hidden>No records in the Vault yet.</div>
          </div>
          <div class="crate-browse-controls">
            <button type="button" class="crate-icon crate-back-record" aria-label="Previous record">${icon('left')}</button>
            <div class="crate-selection" aria-live="polite"><span class="crate-selection-name"></span><span class="crate-count"></span></div>
            <button type="button" class="crate-icon crate-next-record" aria-label="Next record">${icon('right')}</button>
          </div>
          <p class="crate-hint">Scroll or swipe to dig · Tap a sleeve to play</p>
        </section>
        <section class="crate-now" aria-label="Now playing">
          <div class="crate-art-stage">
            <div class="crate-vinyl" aria-hidden="true"><div class="crate-vinyl-label"><img src="assets/eyes.png" alt="" /></div></div>
            <div class="crate-cover"><img class="crate-art" alt="" /></div>
          </div>
          <div class="crate-title-row">
            <div class="crate-track-text"><div class="crate-title"></div><div class="crate-artist"></div></div>
            <button type="button" class="crate-icon crate-download" title="Download this track" aria-label="Download this track">${icon('download')}</button>
          </div>
          <div class="crate-meta"></div>
          <div class="crate-timeline"><span class="crate-elapsed">0:00</span><input class="crate-range crate-progress" type="range" min="0" max="1000" step="1" value="0" aria-label="Track progress"><span class="crate-duration">0:00</span></div>
          <div class="crate-transport">
            <div class="crate-transport-group" role="group" aria-label="Playback controls"></div>
            <div class="crate-volume-group"><button type="button" class="crate-icon crate-mute" aria-label="Mute"></button><input class="crate-range crate-volume" type="range" min="0" max="1" step="0.01" aria-label="Volume"></div>
          </div>
        </section>
      </div>`;
    document.body.appendChild(dialog);
    const $ = selector => dialog.querySelector(selector);
    const scene = $('.crate-scene');
    const sleeves = $('.crate-sleeves');
    const art = $('.crate-art');
    const progress = $('.crate-progress');
    const volume = $('.crate-volume');
    const mute = $('.crate-mute');
    const closeButton = $('.crate-close');
    const transport = $('.crate-transport-group');
    const controls = new Map();
    let browse = 0, lastIndex = -1, wheelAt = 0, swipe = null, suppressClickUntil = 0;
    let closer = launcher;
    function close() {
      if (dialog.open) dialog.close();
    }
    function open() {
      if (dialog.open) return;
      closer = document.activeElement;
      lastIndex = api.currentIndex();
      browse = lastIndex;
      renderSleeves();
      sync(true);
      dialog.showModal();
      launcher.setAttribute('aria-expanded', 'true');
      closeButton.focus();
    }
    launcher.addEventListener('click', open);
    closeButton.addEventListener('click', close);
    dialog.addEventListener('close', () => {
      launcher.setAttribute('aria-expanded', 'false');
      if (closer?.isConnected && !document.querySelector('.download-modal:not([hidden])')) closer.focus();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const b = dialog.getBoundingClientRect();
      if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) close();
    });
    // The existing transport owns shuffle, repeat, playback and mute.
    for (const name of ['shuffle','prev','play','next','repeat']) {
      const source = orig(name);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'crate-icon crate-transport-' + name;
      button.addEventListener('click', () => source.click());
      controls.set(name, button);
      transport.appendChild(button);
    }
    mute.addEventListener('click', () => orig('mute').click());
    volume.addEventListener('input', () => {
      const original = document.querySelector('#volume');
      original.value = volume.value;
      original.dispatchEvent(new Event('input', {bubbles:true}));
    });
    progress.addEventListener('input', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Number(progress.value) / 1000 * audio.duration;
      }
      syncTime();
    });
    $('.crate-download').addEventListener('click', () => {
      close();
      api.download(api.currentIndex());
    });
    const front = $('.crate-front-image');
    front.addEventListener('load', () => scene.classList.add('has-crate-photo'));
    front.addEventListener('error', () => scene.classList.remove('has-crate-photo'));
    if (front.complete && front.naturalWidth) scene.classList.add('has-crate-photo');

    function setImage(img, value) {
      let url;
      try {
        const candidate = new URL(value || safeArt, document.baseURI);
        url = ['https:', 'http:'].includes(candidate.protocol) ? candidate.href : safeArt;
      } catch { url = safeArt; }
      if (img.getAttribute('src') !== url) img.src = url;
      img.onerror = () => {
        if (!img.src.endsWith(safeArt)) img.src = safeArt;
        else img.onerror = null;
      };
    }
    function choose(i, focus = false) {
      if (!tracks.length) return;
      browse = (i + tracks.length) % tracks.length;
      renderSleeves(focus);
    }
    function playRecord(i) {
      if (!tracks[i]) return;
      browse = i;
      api.play(i);
      renderSleeves();
      sync(true);
    }
    function renderSleeves(focus = false) {
      sleeves.replaceChildren();
      const n = tracks.length;
      $('.crate-empty').hidden = n !== 0;
      scene.classList.toggle('is-empty', !n);
      $('.crate-back-record').disabled = n < 2;
      $('.crate-next-record').disabled = n < 2;
      $('.crate-selection-name').textContent = tracks[browse]?.title || 'The Vault';
      $('.crate-hint').textContent = n > 1 ? 'Scroll or swipe to dig · Tap a sleeve to play' : n === 1 ? 'Tap the sleeve to play' : '';
      $('.crate-count').textContent = n ? `${browse + 1} / ${n}` : '0 records';
      for (let depth = Math.min(6,n) - 1; depth >= 0; depth--) {
        const i = (browse + depth) % n;
        const button = document.createElement('button');
        const img = document.createElement('img');
        const title = document.createElement('span');
        button.type = 'button';
        button.className = 'crate-sleeve' + (!depth ? ' is-front' : '');
        button.style.setProperty('--depth', depth);
        button.dataset.index = i;
        button.tabIndex = depth === 0 ? 0 : -1;
        button.setAttribute('aria-label', 'Play ' + tracks[i].title);
        img.alt = '';
        img.draggable = false;
        setImage(img, tracks[i].art);
        title.className = 'crate-sleeve-sticker';
        title.textContent = tracks[i].title;
        button.append(img,title);
        button.addEventListener('click', () => {
          if (performance.now() < suppressClickUntil) return;
          playRecord(i);
          sleeves.querySelector('.is-front')?.focus({preventScroll:true});
        });
        sleeves.appendChild(button);
      }
      if (focus) sleeves.querySelector('.is-front')?.focus({preventScroll:true});
    }
    $('.crate-back-record').addEventListener('click', () => choose(browse - 1));
    $('.crate-next-record').addEventListener('click', () => choose(browse + 1));
    scene.addEventListener('wheel', event => {
      if (tracks.length < 2) return;
      event.preventDefault();
      if (performance.now() - wheelAt < 155) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 2) return;
      wheelAt = performance.now();
      choose(browse + Math.sign(delta));
    }, {passive:false});
    scene.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      swipe = { x:event.clientX, y:event.clientY, id:event.pointerId };
    });
    scene.addEventListener('pointerup', event => {
      if (!swipe || swipe.id !== event.pointerId) return;
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      swipe = null;
      if (Math.max(Math.abs(dx),Math.abs(dy)) < 28) return;
      suppressClickUntil = performance.now() + 350;
      choose(browse + (Math.abs(dx) > Math.abs(dy) ? -Math.sign(dx) : -Math.sign(dy)));
    });
    scene.addEventListener('pointercancel', () => swipe = null);
    scene.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        choose(browse + (['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1), true);
      }
    });
    function syncTime() {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const pct = dur ? Math.min(1, audio.currentTime / dur) : 0;
      progress.disabled = !dur;
      progress.value = Math.round(pct * 1000);
      progress.style.setProperty('--fill', pct * 100 + '%');
      $('.crate-elapsed').textContent = fmt(audio.currentTime);
      $('.crate-duration').textContent = dur ? fmt(dur) : (tracks[api.currentIndex()]?.duration || '0:00');
    }
    function sync(force = false) {
      if (!dialog.open && !force) return;
      const i = api.currentIndex(), t = tracks[i];
      if (i !== lastIndex) {
        lastIndex = i;
        browse = i;
        renderSleeves();
      }
      if (t) setImage(art,t.art); else art.removeAttribute('src');
      art.hidden = !t;
      $('.crate-title').textContent = t?.title || 'The Vault';
      $('.crate-artist').textContent = t?.artist || 'No tracks available';
      const meta = $('.crate-meta');
      meta.replaceChildren();
      if (t) for (const [label,value] of [['BPM',t.bpm],['KEY',t.key],['VIBE',api.vibe(t)]]) {
        const item = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = value ?? '—';
        item.append(label+' ',strong);
        meta.appendChild(item);
      }
      dialog.classList.toggle('is-playing', !!t && !audio.paused && !audio.ended);
      $('.crate-download').disabled = !t;
      for (const [name,button] of controls) {
        const source = orig(name);
        // Strip the original SVG IDs so the two control sets never collide.
        const svg = name === 'play' ? source.querySelector('svg:not(.hidden)') : source.querySelector('svg');
        const html = svg?.outerHTML.replace(/ id="[^"]+"/g,'') || '';
        if (button.innerHTML !== html) button.innerHTML = html;
        button.setAttribute('aria-label', source.getAttribute('aria-label') || name);
        const pressed = source.getAttribute('aria-pressed');
        if (pressed !== null) button.setAttribute('aria-pressed',pressed);
        button.disabled = !t;
      }
      mute.innerHTML = orig('mute').innerHTML;
      mute.setAttribute('aria-label', orig('mute').getAttribute('aria-label') || 'Mute');
      volume.value = audio.muted ? 0 : audio.volume;
      volume.style.setProperty('--fill', Number(volume.value) * 100 + '%');
      syncTime();
    }
    // Listen after the original player to mirror its state, including track changes.
    for (const event of ['play','pause','ended','loadedmetadata','loadstart','emptied','volumechange','error']) {
      audio.addEventListener(event, () => sync());
    }
    audio.addEventListener('timeupdate', () => {if (dialog.open) syncTime();});
    for (const name of ['shuffle','repeat','mute','play','next','prev']) orig(name).addEventListener('click', () => sync());
    const observer = new MutationObserver(() => sync());
    observer.observe(document.querySelector('#np-title'), {childList:true,characterData:true,subtree:true});
    sync(true);
    launcher.disabled = false;
  }
  window.PhunkCrate = {mount};
})();

