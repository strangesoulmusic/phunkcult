(() => {
  let tracks = Array.isArray(window.ROOTS_TRACKS) ? [...window.ROOTS_TRACKS] : [];
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const safeUrl = (value) => {
    try {
      const url = new URL(String(value), document.baseURI);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  };
  const defaultSocials = [
    { icon: "twitch", label: "Twitch", href: "https://www.twitch.tv/strangesoul_" },
    { icon: "instagram", label: "Instagram", href: "https://www.instagram.com/strangesoulmusic/" },
    { icon: "bandcamp", label: "Bandcamp", href: "https://strangesoulmusic.bandcamp.com/" },
    { icon: "spotify", label: "Spotify", href: "https://open.spotify.com/playlist/6MjalpkReEJVIc2rivrljc?si=uGwMq9KOTImWAMr7NxyCFg" },
    { icon: "soundcloud", label: "SoundCloud", href: "https://soundcloud.com/strgsl" },
    { icon: "youtube", label: "YouTube", href: "https://www.youtube.com/@strangesoulmusic" },
  ];
  const config = window.ROOTS_CONFIG || { socials: defaultSocials, contactEmail: "" };

  const audio = document.getElementById("audio");
  const trackList = document.getElementById("track-list");
  const vibeFilter = document.getElementById("vibe-filter");
  const npArt = document.getElementById("np-art");
  const npTitle = document.getElementById("np-title");
  const npArtist = document.getElementById("np-artist");
  const timeCurrent = document.getElementById("time-current");
  const timeTotal = document.getElementById("time-total");
  const seek = document.getElementById("seek");
  const volume = document.getElementById("volume");
  const btnPlay = document.getElementById("btn-play");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnShuffle = document.getElementById("btn-shuffle");
  const btnRepeat = document.getElementById("btn-repeat");
  const btnMute = document.getElementById("btn-mute");
  const iconPlay = document.getElementById("icon-play");
  const iconPause = document.getElementById("icon-pause");
  const contactForm = document.getElementById("contact-form");
  const socialLinks = document.getElementById("social-links");
  const waveform = document.getElementById("logo-waveform");
  const waveformTooltip = document.getElementById("waveform-tooltip");
  const shareToggle = document.getElementById("share-toggle");
  const shareMenu = document.getElementById("share-menu");
  const shareCopy = document.getElementById("share-copy");
  const discordLink = document.getElementById("discord-link");
  const joinFlyout = document.getElementById("join-flyout");
  const joinToggle = joinFlyout?.querySelector(".join-eye-toggle");
  const joinFlyer = document.getElementById("join-flyer");
  const joinClose = joinFlyout?.querySelector(".join-flyer-close");
  const setJoinOpen = (open) => {
    if (!joinFlyout || !joinToggle || !joinFlyer) return;
    joinFlyout.classList.toggle("is-open", open);
    joinToggle.setAttribute("aria-expanded", String(open));
    joinFlyer.setAttribute("aria-hidden", String(!open));
  };
  joinToggle?.addEventListener("click", () => setJoinOpen(!joinFlyout.classList.contains("is-open")));
  joinClose?.addEventListener("click", () => setJoinOpen(false));

  const waveformContext = waveform ? waveform.getContext("2d") : null;

  let audioContext = null;
  let analyser = null;
  let waveformFrame = null;

  let index = 0;
  let selectedVibe = "all";
  let shuffle = false;
  let repeat = false;
  let seeking = false;

  const socialIcons = {
    twitch: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M4 2 1.5 6v14h5v3h3l3-3h4l6-6V2H4zm16 11-3 3h-5l-3 3v-3H5V4h15v9zM10 7v5h2V7h-2zm5 0v5h2V7h-2z"/></svg>`,
    instagram: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 0 1 12 7.5zm0 2A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5zM17.5 6.75a1 1 0 1 1-1 1 1 1 0 0 1 1-1z"/></svg>`,
    bandcamp: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M9.2 5h12L14.8 19h-12L9.2 5z"/></svg>`,
    soundcloud: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M17.5 10a3.5 3.5 0 0 1 0 7H7.2A4.2 4.2 0 0 1 7.05 8.6 5.4 5.4 0 0 1 17.4 9.1 3.48 3.48 0 0 1 17.5 10zM3 11v6h1.2V11zm2.2-1.5v7.5h1.2V9.5zm2.2.8v6.7h1.2v-6.7z"/></svg>`,
    spotify: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M6.8 9.2c4.1-1.15 8.8-.65 11.5 1.05"/><path d="M7.5 12.1c3.4-.9 7.1-.45 9.6 1.05"/><path d="M8.2 14.8c2.7-.65 5.4-.3 7.5.9"/></svg>`,
    youtube: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M23 12.2s0-3.1-.4-4.5a2.9 2.9 0 0 0-2-2C18.9 5.3 12 5.3 12 5.3s-6.9 0-8.6.4a2.9 2.9 0 0 0-2 2C1 9.1 1 12.2 1 12.2s0 3.1.4 4.5a2.9 2.9 0 0 0 2 2c1.7.4 8.6.4 8.6.4s6.9 0 8.6-.4a2.9 2.9 0 0 0 2-2c.4-1.4.4-4.5.4-4.5zM9.8 15.5v-6.6l5.8 3.3z"/></svg>`,
  };


  function setupShare() {
    const pageUrl = window.location.href.split("#")[0];
    const encodedUrl = encodeURIComponent(pageUrl);
    const shareText = encodeURIComponent("Check out PHUNK CULT - The Vault");
    const shareTargets = {
      "share-facebook": `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      "share-x": `https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}`,
      "share-whatsapp": `https://wa.me/?text=${shareText}%20${encodedUrl}`,
      "share-telegram": `https://t.me/share/url?url=${encodedUrl}&text=${shareText}`,
      "share-reddit": `https://www.reddit.com/submit?url=${encodedUrl}&title=${shareText}`,
      "share-linkedin": `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    };
    Object.entries(shareTargets).forEach(([id, href]) => {
      const link = document.getElementById(id);
      if (link) link.href = href;
    });

    shareToggle?.addEventListener("click", () => {
      const isOpening = shareMenu.classList.contains("hidden");
      shareMenu.classList.toggle("hidden", !isOpening);
      shareToggle.setAttribute("aria-expanded", String(isOpening));
    });

    shareCopy?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(pageUrl);
        shareCopy.textContent = "Link copied!";
      } catch (error) {
        const field = document.createElement("textarea");
        field.value = pageUrl;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        shareCopy.textContent = copied ? "Link copied!" : "Copy unavailable";
      }
    });

    document.addEventListener("click", (event) => {
      if (!event.target.closest(".share-widget")) {
        shareMenu.classList.add("hidden");
        shareToggle.setAttribute("aria-expanded", "false");
      }
    });

    if (config.discordInvite && discordLink) {
      discordLink.href = config.discordInvite;
    }
  }

  function setupWaveform() {
    if (!waveform || !waveformContext || analyser) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      audioContext = new AudioContextClass();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      const source = audioContext.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(audioContext.destination);
    } catch (error) {
      analyser = null;
    }
  }

  function drawWaveform() {
    if (!waveform || !waveformContext) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(waveform.clientWidth * dpr));
    const height = Math.max(1, Math.floor(waveform.clientHeight * dpr));
    if (waveform.width !== width || waveform.height !== height) {
      waveform.width = width;
      waveform.height = height;
    }
    const ctx = waveformContext;
    ctx.clearRect(0, 0, width, height);
    const bars = Math.max(72, Math.floor(waveform.clientWidth / 4));
    const gap = Math.max(1.5 * dpr, width / (bars * 5));
    const barWidth = Math.max(1, (width - gap * (bars - 1)) / bars);
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    if (data) analyser.getByteFrequencyData(data);
    const mid = height / 2;
    const maxBar = height * 0.46;
    const time = performance.now() * 0.001;
    for (let i = 0; i < bars; i++) {
      const position = i / Math.max(1, bars - 1);
      const envelope = 0.18 + 0.82 * Math.pow(Math.sin(Math.PI * position), 0.72);
      const organic = 0.22
        + Math.abs(Math.sin(i * 1.71)) * 0.34
        + Math.abs(Math.sin(i * 0.43 + 1.2)) * 0.24
        + Math.abs(Math.sin(i * 0.13 + 2.1)) * 0.12;
      const sample = data ? data[Math.floor(i * data.length / bars)] / 255 : 0;
      const pulse = analyser ? sample * 0.48 : 0.025 * Math.sin(time * 1.4 + i * 0.22);
      const amplitude = Math.min(1, (organic + pulse) * envelope);
      const barHeight = Math.max(2 * dpr, amplitude * maxBar);
      const x = i * (barWidth + gap);
      const y = mid - barHeight;
      const radius = Math.min(barWidth / 2, 3 * dpr);
      const progress = audio.duration ? audio.currentTime / audio.duration : 0;
      ctx.fillStyle = position <= progress ? "#fdb515" : "rgba(253, 181, 21, 0.28)";
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, barWidth, barHeight * 2, radius);
      } else {
        ctx.rect(x, y, barWidth, barHeight * 2);
      }
      ctx.fill();
    }
    waveformFrame = window.requestAnimationFrame(drawWaveform);
  }

  function seekFromWaveform(event) {
    if (!waveform || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const bounds = waveform.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    audio.currentTime = ratio * audio.duration;
    waveform.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    if (audio.paused) drawWaveform();
  }

  if (waveform) {
    waveform.setAttribute("role", "slider");
    waveform.setAttribute("aria-label", "Seek through the currently playing track");
    waveform.setAttribute("aria-valuemin", "0");
    waveform.setAttribute("aria-valuemax", "100");
    waveform.setAttribute("aria-valuenow", "0");
    waveform.setAttribute("tabindex", "0");
    waveform.addEventListener("pointerdown", (event) => {
      if (!audio.duration) return;
      waveform.setPointerCapture(event.pointerId);
      seekFromWaveform(event);
    });
    waveform.addEventListener("pointermove", (event) => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        const bounds = waveform.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
        if (waveformTooltip) {
          waveformTooltip.textContent = formatTime(ratio * audio.duration);
          waveformTooltip.style.left = `${ratio * 100}%`;
          waveformTooltip.classList.add("is-visible");
        }
        if (event.buttons === 1) seekFromWaveform(event);
      }
    });
    waveform.addEventListener("pointerleave", () => {
      if (waveformTooltip) waveformTooltip.classList.remove("is-visible");
    });
    waveform.addEventListener("keydown", (event) => {
      if (!audio.duration) return;
      const step = event.shiftKey ? 10 : 5;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        audio.currentTime = Math.max(0, Math.min(audio.duration,
          audio.currentTime + (event.key === "ArrowRight" ? step : -step)));
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        audio.currentTime = event.key === "Home" ? 0 : audio.duration;
      }
    });
  }

  function startWaveform() {
    setupWaveform();
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
    if (waveformFrame === null) drawWaveform();
  }

  function stopWaveform() {
    // Keep the waveform animation running while paused so its idle shape stays visible.
    // With no audio playing, the renderer naturally falls back to its subtle idle motion.
    if (waveformFrame === null) drawWaveform();
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function displayGenre(genre) {
    const value = String(genre || "WEST COAST").trim().toUpperCase();
    return value === "FUNK" ? "PHUNK" : value;
  }

  function trackVibe(track) {
    return displayGenre(track.genre);
  }

  function setupVibeFilter() {
    if (!vibeFilter) return;
    const vibes = [...new Set(tracks.map(trackVibe))].sort();
    vibeFilter.innerHTML = '<option value="all">ALL VIBES</option>' +
      vibes.map(vibe => `<option value="${escapeHtml(vibe)}">${escapeHtml(vibe)}</option>`).join("");
    vibeFilter.addEventListener("change", () => {
      selectedVibe = vibeFilter.value;
      renderTracks();
    });
  }

  function renderTracks() {
    const visibleTracks = tracks
      .map((track, i) => ({ track, i }))
      .filter(({ track }) => selectedVibe === "all" || trackVibe(track) === selectedVibe);

    trackList.innerHTML = visibleTracks.length ? visibleTracks
      .map(({ track, i }) => {
        return `
          <div
            class="track-row${i === index ? " is-active" : ""}"
            role="row"
            tabindex="0"
            data-index="${i}"
            aria-label="${escapeHtml(track.title)} by ${escapeHtml(track.artist)}"
          >
            <div class="col-play play-cell" role="cell">
              <button type="button" class="row-play" data-play-index="${i}" aria-label="Play ${escapeHtml(track.title)}">
                <img class="row-art" src="${escapeHtml(safeUrl(track.art))}" alt="" loading="lazy" />
                <span class="row-play-icon" aria-hidden="true">
                  <svg class="i-play" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>
                  <svg class="i-pause" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>
                </span>
              </button>
            </div>
            <div class="col-title" role="cell">
              <div class="track-title">${escapeHtml(track.title)}</div>
              <div class="track-artist">${escapeHtml(track.artist)}</div>
            </div>
            <div class="col-duration" role="cell">${escapeHtml(track.duration)}</div>
            <div class="col-genre" role="cell">${escapeHtml(displayGenre(track.genre))}</div>
            <div class="col-bpm" role="cell">${escapeHtml(track.bpm)}</div>
            <div class="col-key" role="cell">${escapeHtml(track.key)}</div>
            <div class="col-download" role="cell">
              <a class="track-download" href="${escapeHtml(safeUrl(track.src))}" download="${String(track.title || "track").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "track"} - ${String(track.artist || "artist").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "artist"}.mp3" aria-label="Download ${escapeHtml(track.title)} by ${escapeHtml(track.artist)}" title="Download track">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <path d="m7 10 5 5 5-5M12 15V3"/>
                </svg>
              </a>
            </div>
          </div>
        `;
      })
      .join("") : '<p class="track-empty">NO TRACKS IN THIS VIBE YET.</p>';
  }

  function renderSocials() {
    const socials = config.socials && config.socials.length ? config.socials : defaultSocials;
    socialLinks.innerHTML = socials
      .map((item) => {
        const icon = socialIcons[item.icon] || socialIcons.instagram;
        return `
          <li>
            <a href="${escapeHtml(safeUrl(item.href))}" data-social="${escapeHtml(item.icon)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}">
              <span class="social-icon">${icon}</span>
            </a>
          </li>
        `;
      })
      .join("");
  }

  function setPlayingUI(isPlaying) {
    iconPlay.classList.toggle("hidden", isPlaying);
    iconPause.classList.toggle("hidden", !isPlaying);
    btnPlay.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
    document.querySelectorAll(".track-row").forEach((row) => {
      row.classList.toggle("is-playing", isPlaying && Number(row.dataset.index) === index);
    });
  }

  function updateNowPlaying() {
    const track = tracks[index];
    if (!track) return;
    npArt.src = track.art;
    npArt.alt = `${track.title} cover art`;
    npTitle.textContent = track.title;
    npArtist.textContent = track.artist;
    document.querySelectorAll(".track-row").forEach((row) => {
      row.classList.toggle("is-active", Number(row.dataset.index) === index);
    });
  }

  function loadTrack(i, { autoplay = false } = {}) {
    if (!tracks.length) return;
    trackList.querySelectorAll(".track-row").forEach((row) => row.style.setProperty("--track-progress", "0%"));
    index = ((i % tracks.length) + tracks.length) % tracks.length;
    const track = tracks[index];
    // Supabase audio is cross-origin. Allow it through Web Audio so the analyser
    // does not turn cross-origin media into silence.
    audio.crossOrigin = "anonymous";
    audio.src = track.src;
    updateNowPlaying();
    timeCurrent.textContent = "0:00";
    seek.value = 0;
    seek.style.setProperty("--progress", "0%");
    if (autoplay) {
      audio.play().then(() => setPlayingUI(true)).catch(() => setPlayingUI(false));
    } else {
      setPlayingUI(false);
    }
  }

  function nextIndex() {
    if (shuffle && tracks.length > 1) {
      let next = index;
      while (next === index) next = Math.floor(Math.random() * tracks.length);
      return next;
    }
    return index + 1;
  }

  function playPause() {
    if (!audio.src) loadTrack(index);
    if (audio.paused) {
      audio.play().then(() => setPlayingUI(true)).catch(() => setPlayingUI(false));
    } else {
      audio.pause();
      setPlayingUI(false);
    }
  }

  function toggleTrack(i) {
    if (i === index && audio.src) {
      playPause();
    } else {
      loadTrack(i, { autoplay: true });
    }
  }

  let pendingDownload = null;
  const downloadModal = document.createElement("div");
  downloadModal.className = "download-modal";
  downloadModal.hidden = true;
  downloadModal.innerHTML = `
    <div class="download-modal__backdrop" data-download-close></div>
    <section class="download-modal__panel" role="dialog" aria-modal="true" aria-labelledby="download-modal-title" aria-describedby="download-modal-copy">
      <button class="download-modal__close" type="button" aria-label="Close" data-download-close>&times;</button>
      <div class="download-modal__mark" aria-hidden="true">
        <span class="join-eye-mark" aria-hidden="true">
          <img src="assets/eye-single.svg" alt="" />
          <img src="assets/eye-single.svg" alt="" />
          <img src="assets/eye-single.svg" alt="" />
          <img src="assets/eye-single.svg" alt="" />
        </span>
      </div>
      <p class="download-modal__eyebrow">PHUNK CULT // THE VAULT</p>
      <h2 id="download-modal-title">Access Required</h2>
      <p id="download-modal-copy" class="download-modal__copy">This download is locked. Enter the vault password to continue.</p>
      <form class="download-modal__form">
        <label for="download-password">VAULT PASSWORD</label>
        <input id="download-password" name="password" type="password" autocomplete="current-password" placeholder="Enter password" required />
        <p class="download-modal__error" role="alert" aria-live="polite"></p>
        <button class="download-modal__submit" type="submit">UNLOCK DOWNLOAD <span aria-hidden="true">↗</span></button>
      </form>
      <p class="download-modal__foot">GOOD MUSIC. NO SHORTCUTS.</p>
    </section>
  `;
  document.body.appendChild(downloadModal);
  const downloadForm = downloadModal.querySelector(".download-modal__form");
  const downloadInput = downloadModal.querySelector("#download-password");
  const downloadError = downloadModal.querySelector(".download-modal__error");
  const downloadPanel = downloadModal.querySelector(".download-modal__panel");

  function playDownloadMotion(className) {
    downloadPanel.classList.remove("is-opening", "is-shaking");
    void downloadPanel.offsetWidth;
    downloadPanel.classList.add(className);
  }
  downloadPanel.addEventListener("animationend", (event) => {
    if (event.animationName === "download-no-no") {
      downloadPanel.classList.remove("is-opening", "is-shaking");
    }
  });

  function closeDownloadModal() {
    downloadModal.hidden = true;
    pendingDownload = null;
    downloadForm.reset();
    downloadError.textContent = "";
  }

  function openDownloadModal(link) {
    pendingDownload = link;
    downloadModal.hidden = false;
    downloadError.textContent = "";
    playDownloadMotion("is-opening");
    window.requestAnimationFrame(() => downloadInput.focus());
  }

  downloadModal.addEventListener("click", (event) => {
    if (event.target.closest("[data-download-close]")) closeDownloadModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !downloadModal.hidden) closeDownloadModal();
  });
  downloadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (downloadInput.value === String(config.downloadPassword || "")) {
      const link = pendingDownload;
      closeDownloadModal();
      if (link) {
        try {
          const response = await fetch(link.href);
          if (!response.ok) throw new Error("Download failed");
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          const save = document.createElement("a");
          save.href = objectUrl;
          const extension = new URL(link.href).pathname.match(/\.(wav|mp3|flac|m4a|ogg|aiff?)$/i)?.[0] || (blob.type.includes("wav") ? ".wav" : ".mp3");
          save.download = (link.download || "track.mp3").replace(/\.mp3$/i, extension);
          document.body.appendChild(save);
          save.click();
          save.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        } catch (error) {
          console.error("Track download failed", error);
          openDownloadModal(link);
          downloadError.textContent = "Download failed. Please try again.";
        }
      }
    } else {
      downloadError.textContent = "That password doesn't open this vault. Try again.";
      playDownloadMotion("is-shaking");
      downloadInput.select();
    }
  });

  trackList.addEventListener("click", (event) => {
    const downloadLink = event.target.closest(".track-download");
    if (downloadLink) {
      event.preventDefault();
      openDownloadModal(downloadLink);
      return;
    }
    const playBtn = event.target.closest("[data-play-index]");
    const row = event.target.closest(".track-row");
    if (playBtn) {
      toggleTrack(Number(playBtn.dataset.playIndex));
      return;
    }
    if (row) {
      toggleTrack(Number(row.dataset.index));
    }
  });

  trackList.addEventListener("keydown", (event) => {
    if (event.target.closest(".track-download, button")) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest(".track-row");
    if (!row) return;
    event.preventDefault();
    toggleTrack(Number(row.dataset.index));
  });

  btnPlay.addEventListener("click", playPause);
  btnPrev.addEventListener("click", () => {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    loadTrack(index - 1, { autoplay: true });
  });
  btnNext.addEventListener("click", () => loadTrack(nextIndex(), { autoplay: true }));

  btnShuffle.addEventListener("click", () => {
    shuffle = !shuffle;
    btnShuffle.classList.toggle("is-on", shuffle);
    btnShuffle.setAttribute("aria-pressed", String(shuffle));
  });

  btnRepeat.addEventListener("click", () => {
    repeat = !repeat;
    audio.loop = repeat;
    btnRepeat.classList.toggle("is-on", repeat);
    btnRepeat.setAttribute("aria-pressed", String(repeat));
  });

  function updateMuteButton() {
    const muted = audio.muted || audio.volume === 0;
    btnMute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    btnMute.setAttribute("title", muted ? "Unmute" : "Mute");
    btnMute.innerHTML = muted
      ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="m16 9 5 6m0-6-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1-3.29-2.5-4.03v8.05c1.5-.74 2.5-2.26 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
  }

  btnMute.addEventListener("click", () => {
    audio.muted = !audio.muted;
    updateMuteButton();
  });

  volume.addEventListener("input", () => {
    audio.volume = Number(volume.value);
    audio.muted = audio.volume === 0;
    updateMuteButton();
  });

  seek.addEventListener("pointerdown", () => {
    seeking = true;
  });
  seek.addEventListener("pointerup", () => {
    seeking = false;
    if (audio.duration) {
      audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    }
  });
  seek.addEventListener("change", () => {
    if (audio.duration) {
      audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    }
  });

  audio.addEventListener("timeupdate", () => {
    if (!audio.duration || seeking) return;
    seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    const progress = Math.max(0, Math.min(100, (audio.currentTime / audio.duration) * 100));
    seek.style.setProperty("--progress", `${progress}%`);
    const playingRow = trackList.querySelector(`.track-row[data-index="${index}"]`);
    if (playingRow) playingRow.style.setProperty("--track-progress", `${progress}%`);
    if (waveform) waveform.setAttribute("aria-valuenow", String(Math.round(progress)));
    timeCurrent.textContent = formatTime(audio.currentTime);
  });

  audio.addEventListener("loadedmetadata", () => {
    timeTotal.textContent = formatTime(audio.duration);
  });

  audio.addEventListener("play", () => {
    setPlayingUI(true);
    startWaveform();
  });
  audio.addEventListener("pause", () => {
    setPlayingUI(false);
    stopWaveform();
  });
  audio.addEventListener("ended", () => {
    if (repeat) return;
    if (shuffle || index < tracks.length - 1) {
      loadTrack(nextIndex(), { autoplay: true });
    } else {
      setPlayingUI(false);
      seek.value = 0;
    seek.style.setProperty("--progress", "0%");
      timeCurrent.textContent = "0:00";
    }
  });

  if (contactForm) {
    const status = contactForm.querySelector(".form-status");
    const button = contactForm.querySelector('button[type="submit"]');
    contactForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      const label = button.textContent;
      button.disabled = true;
      button.textContent = "Sending...";
      status.textContent = "Sending your message...";
      try {
        const settings = window.PHUNK_SUPABASE;
        const data = Object.fromEntries(new FormData(contactForm));
        if (!data["cf-turnstile-response"]) {
          status.textContent = "Please complete the security check and try again.";
          return;
        }
        const response = await fetch(settings.url + "/functions/v1/send-contact", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: settings.key },
          body: JSON.stringify({ name: data.name, email: data.email, message: data.message, _honey: data._honey, token: data["cf-turnstile-response"] })
        });
        if (response.status === 429) {
          status.textContent = "Too many messages. Please try again in 15 minutes.";
          return;
        }
        const result = await response.json();
        if (!response.ok || result.success !== true) throw new Error(result.error || "Unable to send message.");
        contactForm.reset();
        status.textContent = "Message sent — thanks for getting in touch!";
      } catch (error) {
        status.textContent = "Unable to send your message. Please try again.";
        console.error("Contact submission failed", error);
      } finally {
        if (window.turnstile) window.turnstile.reset();
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  async function loadPublishedTracks() {
    const settings = window.PHUNK_SUPABASE;
    if (!settings || !window.supabase) return;
    try {
      const client = window.supabase.createClient(settings.url, settings.key);
      const { data, error } = await client.from("tracks")
        .select("id,title,artist,duration_seconds,bpm,musical_key,genre,audio_path,artwork_path,r2_preview_key")
        .eq("is_published", true).order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      tracks = data.map((item) => ({
        id: item.id, title: item.title, artist: item.artist || "Strange Soul",
        duration: formatTime(Number(item.duration_seconds) || 0),
        bpm: item.bpm ?? "—", key: item.musical_key || "—",
        genre: item.genre || "WEST COAST",
        src: item.r2_preview_key ? "https://pub-4daf879ada6d492f86a551bb08a39981.r2.dev/" + item.r2_preview_key.split("/").map(encodeURIComponent).join("/") : client.storage.from("music").getPublicUrl(item.audio_path).data.publicUrl,
        art: item.artwork_path ? client.storage.from("artwork").getPublicUrl(item.artwork_path).data.publicUrl : "assets/album-art/tha-slime.jpg",
      }));
    } catch (error) {
      console.warn("PHUNK CULT couldn't load the online vault; using the local catalogue.", error);
    }
  }

  async function initializeVault() {
    await loadPublishedTracks();
    setupShare();
    setupVibeFilter();
    renderTracks();
    renderSocials();
    drawWaveform();
    audio.volume = Number(volume.value);
    updateMuteButton();
    if (tracks.length) loadTrack(0);
    // The crate is another view of the same Vault catalogue and media element.
    // It never creates another audio stream or bypasses the download prompt.
    window.PhunkCrate?.mount({
      tracks,
      currentIndex: () => index,
      audio,
      vibe: trackVibe,
      play: (i) => {
        if (i === index && audio.src) {
          if (audio.paused) playPause();
        } else loadTrack(i, { autoplay: true });
      },
      download: (i) => {
        const track = tracks[i];
        if (!track || !safeUrl(track.src)) return;
        const link = document.createElement("a");
        link.href = safeUrl(track.src);
        const slug = (value, fallback) => String(value || fallback).replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || fallback;
        link.download = slug(track.title, "track") + " - " + slug(track.artist, "artist") + ".mp3";
        openDownloadModal(link);
      }
    });
  }
  initializeVault();
})();

