(() => {
  const settings = window.PHUNK_SUPABASE;
  const { createClient } = window.supabase || {};
  if (!settings || !createClient) return;
  const client = createClient(settings.url, settings.key);
  const loginSection = document.getElementById("admin-login");
  const dashboard = document.getElementById("admin-dashboard");
  const loginForm = document.getElementById("login-form");
  const loginStatus = document.getElementById("login-status");
  const trackForm = document.getElementById("track-form");
  const uploadStatus = document.getElementById("upload-status");
  const trackList = document.getElementById("admin-track-list");
  const saveButton = document.getElementById("save-track");
  const cancelButton = document.getElementById("cancel-edit");
  const vibeSelect = document.getElementById("vibe-select");
  const newVibeInput = document.getElementById("new-vibe");
  let catalogue = [];
  let sessionCheck = 0;

  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[char]));
  const displayGenre = (genre) => {
    const value = String(genre || "").trim().toUpperCase();
    return value === "FUNK" ? "PHUNK" : value;
  };
  const slug = (value) => String(value || "track").normalize("NFKD").replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").toLowerCase();
  const publicUrl = (bucket, path) => client.storage.from(bucket).getPublicUrl(path).data.publicUrl;

  async function refreshSession() {
    const check = ++sessionCheck;
    dashboard.hidden = true;
    loginSection.hidden = false;
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (check !== sessionCheck || !session || sessionError) return;
      const { data: allowed, error } = await client.rpc("is_phunk_admin");
      if (check !== sessionCheck) return;
      if (error || allowed !== true) {
        await client.auth.signOut();
        loginStatus.textContent = "Administrator access required.";
        return;
      }
      loginSection.hidden = true;
      dashboard.hidden = false;
      window.mountPageEditor?.(client,session.user.id);
      await loadCatalogue();
    } catch {
      if (check === sessionCheck) loginStatus.textContent = "Unable to verify administrator access.";
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginStatus.textContent = "Signing in…";
    const form = new FormData(loginForm);
    const { error } = await client.auth.signInWithPassword({
      email: form.get("email"), password: form.get("password")
    });
    loginStatus.textContent = error ? error.message : "Signed in.";
    if (!error) await refreshSession();
  });

  document.getElementById("logout-button").addEventListener("click", async () => {
    if(!discard())return;
    await client.auth.signOut();
    trackForm.reset();
    await refreshSession();
  });

  function confirmTrackDelete(title) {
    const dialog = document.getElementById("delete-dialog");
    if (dialog.open) return Promise.resolve(false);
    document.getElementById("delete-track-name").textContent = title;
    dialog.returnValue = "cancel";
    return new Promise(resolve => {
      dialog.addEventListener("close", () => resolve(dialog.returnValue === "delete"), { once: true });
      dialog.showModal();
    });
  }

  async function r2Request(body) {
    const { data: { session }, error } = await client.auth.getSession();
    if (error || !session) throw new Error("Please sign in again.");
    const response = await fetch(settings.url + "/functions/v1/r2-storage", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || "R2 request failed.");
    return result;
  }

  async function uploadR2(file, kind) {
    const signed = await r2Request({ action: "upload", kind, size: file.size, extension: file.name.split(".").pop().toLowerCase() });
    await new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();
      xhr.open('PUT',signed.uploadUrl);
      xhr.setRequestHeader('Content-Type',signed.contentType);
      xhr.upload.onprogress=e=>{
        if(!e.lengthComputable)return;
        meter.value=Math.round(100*e.loaded/e.total);
        uploadStatus.textContent='Uploading audio… '+meter.value+'%';
      };
      xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error('Upload failed (HTTP '+xhr.status+').'));
      xhr.onerror=xhr.onabort=()=>reject(new Error('Audio upload interrupted. Please try again.'));
      xhr.send(file);
    });
    meter.removeAttribute('value');
    uploadStatus.textContent='Verifying audio…';
    const verified = await r2Request({ action: "verify", kind, key: signed.key });
    if (!verified.verified || verified.size !== file.size) throw new Error("Uploaded file verification failed.");
    return signed.key;
  }

  async function loadCatalogue() {
    trackList.innerHTML = "<p>Loading tracks…</p>";
    const { data, error } = await client.from("tracks").select("*")
      .order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    if (error) {
      trackList.innerHTML = '<p class="admin-empty">Could not load catalogue: ' + safe(error.message) + "</p>";
      return;
    }
    catalogue = data || [];
    artistOptions();
    if(!dirty)populateVibes(vibeSelect.value === "__add_new__" ? "WEST COAST" : vibeSelect.value);
    document.getElementById("track-count").textContent = catalogue.length + " TRACKS";
    trackList.innerHTML = catalogue.length ? catalogue.map((track, position) => {
      const art = track.artwork_path ? publicUrl("artwork", track.artwork_path) : "assets/album-art/tha-slime.jpg";
      return '<article class="admin-track" draggable="true" data-track-id="' + track.id + '">' +
        '<button class="admin-drag-handle" type="button" data-action="drag-handle" aria-label="Drag to reorder ' + safe(track.title) + '" title="Drag to reorder">⠿</button>' +
        '<img src="' + safe(art) + '" alt="">' +
        '<div class="admin-track-main"><strong>' + safe(track.title) + '</strong><span>' +
        safe(displayGenre(track.genre)) + ' · ' + safe(track.bpm || "—") + ' BPM · ' + (track.is_published ? "PUBLISHED" : "DRAFT") +
        '</span></div><div class="admin-track-actions">' +
        '<button data-action="up" data-id="' + track.id + '" aria-label="Move ' + safe(track.title) + ' up" ' + (position === 0 ? "disabled" : "") + '>↑</button>' +
        '<button data-action="down" data-id="' + track.id + '" aria-label="Move ' + safe(track.title) + ' down" ' + (position === catalogue.length - 1 ? "disabled" : "") + '>↓</button>' +
        '<button data-action="edit" data-id="' + track.id + '">EDIT</button>' +
        '<button data-action="publish" data-id="' + track.id + '">' + (track.is_published ? "UNPUBLISH" : "PUBLISH") + '</button>' +
        '<button class="danger" data-action="delete" data-id="' + track.id + '">DELETE</button>' +
        '</div></article>';
    }).join("") : '<p class="admin-empty">Your vault is empty. Upload your first track above.</p>';
  }

  let draggedTrackId = null;
  async function saveTrackOrder() {
    uploadStatus.textContent = "Saving track order…";
    const updates = await Promise.all(catalogue.map((track, position) =>
      client.from("tracks").update({ sort_order: (position + 1) * 10 }).eq("id", track.id)
    ));
    const failed = updates.find(result => result.error);
    if (failed) {
      uploadStatus.textContent = "Couldn't save the new order: " + failed.error.message;
      await loadCatalogue();
      return;
    }
    catalogue.forEach((track, position) => { track.sort_order = (position + 1) * 10; });
    uploadStatus.textContent = "Track order saved — the public vault will use this order.";
  }

  async function moveTrack(trackId, offset) {
    const from = catalogue.findIndex(track => track.id === trackId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= catalogue.length) return;
    const [track] = catalogue.splice(from, 1);
    catalogue.splice(to, 0, track);
    renderCatalogue();
    await saveTrackOrder();
  }

  function renderCatalogue() {
    document.getElementById("track-count").textContent = catalogue.length + " TRACKS";
    trackList.innerHTML = catalogue.length ? catalogue.map((track, position) => {
      const art = track.artwork_path ? publicUrl("artwork", track.artwork_path) : "assets/album-art/tha-slime.jpg";
      return '<article class="admin-track" draggable="true" data-track-id="' + track.id + '">' +
        '<button class="admin-drag-handle" type="button" tabindex="-1" aria-hidden="true" title="Drag to reorder">⠿</button>' +
        '<img src="' + safe(art) + '" alt="">' +
        '<div class="admin-track-main"><strong>' + safe(track.title) + '</strong><span>' +
        safe(displayGenre(track.genre)) + ' · ' + safe(track.bpm || "—") + ' BPM · ' + (track.is_published ? "PUBLISHED" : "DRAFT") +
        '</span></div><div class="admin-track-actions">' +
        '<button data-action="up" data-id="' + track.id + '" aria-label="Move ' + safe(track.title) + ' up" ' + (position === 0 ? "disabled" : "") + '>↑</button>' +
        '<button data-action="down" data-id="' + track.id + '" aria-label="Move ' + safe(track.title) + ' down" ' + (position === catalogue.length - 1 ? "disabled" : "") + '>↓</button>' +
        '<button data-action="edit" data-id="' + track.id + '">EDIT</button>' +
        '<button data-action="publish" data-id="' + track.id + '">' + (track.is_published ? "UNPUBLISH" : "PUBLISH") + '</button>' +
        '<button class="danger" data-action="delete" data-id="' + track.id + '">DELETE</button>' +
        '</div></article>';
    }).join("") : '<p class="admin-empty">Your vault is empty. Upload your first track above.</p>';
  }

  trackList.addEventListener("dragstart", event => {
    const row = event.target.closest(".admin-track");
    if (!row) return;
    draggedTrackId = row.dataset.trackId;
    row.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedTrackId);
  });
  trackList.addEventListener("dragover", event => {
    const row = event.target.closest(".admin-track");
    if (!row || !draggedTrackId || row.dataset.trackId === draggedTrackId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    trackList.querySelectorAll(".admin-track").forEach(item => item.classList.remove("drag-before","drag-after"));
    const after = event.clientY > row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2;
    row.classList.add(after ? "drag-after" : "drag-before");
  });
  trackList.addEventListener("drop", async event => {
    const row = event.target.closest(".admin-track");
    if (!row || !draggedTrackId || row.dataset.trackId === draggedTrackId) return;
    event.preventDefault();
    const from = catalogue.findIndex(track => track.id === draggedTrackId);
    let to = catalogue.findIndex(track => track.id === row.dataset.trackId);
    const after = event.clientY > row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2;
    const [track] = catalogue.splice(from, 1);
    if (from < to && !after) to--;
    if (after) to++;
    catalogue.splice(Math.max(0, Math.min(to, catalogue.length)), 0, track);
    draggedTrackId = null;
    renderCatalogue();
    await saveTrackOrder();
  });
  trackList.addEventListener("dragend", () => {
    draggedTrackId = null;
    trackList.querySelectorAll(".admin-track").forEach(row => row.classList.remove("is-dragging","drag-before","drag-after"));
  });

  function populateVibes(selectedValue = "WEST COAST") {
    const currentVibes = [...new Set(catalogue
      .map(track => displayGenre(track.genre))
      .filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const selected = displayGenre(selectedValue || "WEST COAST");
    if (!currentVibes.includes(selected)) currentVibes.push(selected);
    currentVibes.sort((a, b) => a.localeCompare(b));
    vibeSelect.innerHTML = currentVibes
      .map(vibe => '<option value="' + safe(vibe) + '">' + safe(vibe) + '</option>')
      .join("") + '<option value="__add_new__">＋ ADD A NEW VIBE</option>';
    vibeSelect.value = selected;
    newVibeInput.hidden = true;
    newVibeInput.required = false;
    newVibeInput.value = "";
  }

  vibeSelect.addEventListener("change", () => {
    const adding = vibeSelect.value === "__add_new__";
    newVibeInput.hidden = !adding;
    newVibeInput.required = adding;
    if (adding) newVibeInput.focus();
  });

  function resetEditor() {
    trackForm.reset();
    trackForm.elements.id.value = "";
    trackForm.elements.artist.value = "Strange Soul";
    populateVibes("WEST COAST");
    trackForm.elements.audio.required = true;
    trackForm.elements.audio.disabled = false;
    document.getElementById("editor-heading").textContent = "ADD A NEW TRACK";
    saveButton.textContent = "SAVE TRACK";
    cancelButton.hidden = true;
    uploadStatus.textContent = "";
  }
  cancelButton.addEventListener("click", ()=>{if(discard())resetEditor()});

  trackList.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const track = catalogue.find((item) => item.id === button.dataset.id);
    if (!track) return;
    if (button.dataset.action === "up") { await moveTrack(track.id, -1); return; }
    if (button.dataset.action === "down") { await moveTrack(track.id, 1); return; }
    if (button.dataset.action === "edit") {
      if(!discard())return;
      resetEditor();
      trackForm.elements.id.value = track.id;
      trackForm.elements.title.value = track.title;
      trackForm.elements.artist.value = track.artist;
      trackForm.elements.bpm.value = track.bpm ?? "";
      trackForm.elements.musical_key.value = track.musical_key || "";
      populateVibes(displayGenre(track.genre));
      trackForm.elements.is_published.checked = track.is_published;
      trackForm.elements.audio.required = false;
      trackForm.elements.audio.disabled = true;
      document.getElementById("editor-heading").textContent = "EDIT TRACK";
      saveButton.textContent = "UPDATE TRACK";
      cancelButton.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (button.dataset.action === "publish") {
      button.disabled = true;
      const { error } = await client.from("tracks").update({ is_published: !track.is_published }).eq("id", track.id);
      if (error) uploadStatus.textContent = error.message;
      await loadCatalogue();
      return;
    }
    if (button.dataset.action === "delete") {
      if (!(await confirmTrackDelete(track.title))) return;
      button.disabled = true;
      if (track.r2_preview_key) {
        uploadStatus.textContent = "Deleting track from Cloudflare…";
        try {
          const result = await r2Request({ action: "delete", trackId: track.id });
          if (!result.deleted) throw new Error("Deletion was not confirmed.");
          if (trackForm.elements.id.value === track.id) resetEditor();
          uploadStatus.textContent = "Track deleted.";
        } catch (error) {
          uploadStatus.textContent = "Deletion failed: " + error.message + ". Check the catalogue before retrying.";
        } finally {
          button.disabled = false;
          await loadCatalogue();
        }
        return;
      }
      const removals = [];
      if (track.audio_path && !track.r2_preview_key) removals.push(client.storage.from("music").remove([track.audio_path]));
      if (track.artwork_path) removals.push(client.storage.from("artwork").remove([track.artwork_path]));
      const results = await Promise.all(removals);
      const failed = results.find((result) => result.error);
      if (failed) { uploadStatus.textContent = failed.error.message; button.disabled = false; return; }
      const { error } = await client.from("tracks").delete().eq("id", track.id);
      uploadStatus.textContent = error ? error.message : "Track deleted.";
      await loadCatalogue();
    }
  });

  const audioInput = trackForm.elements.audio;
  const artworkInput = trackForm.elements.artwork;

  const meter=document.getElementById('meter');
  const previews=[document.getElementById('soundCheck'),document.getElementById('artCheck')];
  const fields=trackForm.elements;
  let dirty=false,generated='';
  function clearPreview(node){
    if(node.src)URL.revokeObjectURL(node.src);
    node.removeAttribute('src');node.hidden=true;
    if(node.tagName==='AUDIO')node.load()
  }
  [audioInput,artworkInput].forEach((input,n)=>input.addEventListener('change',()=>{
    const file=input.files[0],node=previews[n];
    clearPreview(node);
    if(!file)return;
    node.src=URL.createObjectURL(file);node.hidden=false;
    if(!n&&(!fields.title.value.trim()||fields.title.value===generated)){
      generated=file.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ').trim().slice(0,100);
      fields.title.value=generated
    }
  }));
  function warn(e){e.preventDefault();e.returnValue=''}
  function setDirty(value){
    dirty=value;
    if(value)window.addEventListener('beforeunload',warn);
    else window.removeEventListener('beforeunload',warn)
  }
  function discard(){return !dirty||confirm('Discard your unsaved changes?')}
  for(const type of ['input','change'])trackForm.addEventListener(type,()=>setDirty(true));
  trackForm.addEventListener('reset',()=>{
    setDirty(false);generated='';analysisRun++;
    previews.forEach(clearPreview);
    analysisStatus.textContent='BPM and key will be detected automatically after upload.';
    fileDropZones.forEach(zone=>zone.querySelector('.admin-file-name').textContent=zone.querySelector('input')===audioInput?'Drop an MP3 or WAV here, or click to browse.':'Drop cover art here, or click to browse.')
  });
  function artistOptions(){
    const counts=new Map();
    catalogue.forEach(({artist})=>{if(artist)counts.set(artist,(counts.get(artist)||0)+1)});
    document.getElementById('artists').replaceChildren(...[...counts].sort((a,b)=>b[1]-a[1]).map(([name])=>new Option(name,name)))
  }

  // Let the native file input receive drops directly. This avoids cancelling
  // browser drag/drop defaults and works consistently across desktop browsers.
  const fileDropZones = [...trackForm.querySelectorAll("[data-file-drop]")];
  fileDropZones.forEach((zone) => {
    const input = zone.querySelector('input[type="file"]');
    const hint = zone.querySelector(".admin-file-name");
    const updateFileName = () => {
      const file = input.files && input.files[0];
      hint.textContent = file
        ? "Selected: " + file.name
        : (input === audioInput ? "Drop an MP3 or WAV here, or click to browse." : "Drop cover art here, or click to browse.");
      zone.classList.remove("is-drag-over");
    };
    input.addEventListener("change", updateFileName);
    ["dragenter", "dragover"].forEach(type => zone.addEventListener(type, event => {
      event.preventDefault();
      zone.classList.add("is-drag-over");
    }));
    ["dragleave", "drop"].forEach(type => zone.addEventListener(type, () => {
      zone.classList.remove("is-drag-over");
    }));
  });

  const analysisStatus = document.getElementById("analysis-status");
  let analysisRun = 0;

  function fft(real, imag) {
    const n = real.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [real[i], real[j]] = [real[j], real[i]];
        [imag[i], imag[j]] = [imag[j], imag[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const angle = -2 * Math.PI / len;
      const wLenR = Math.cos(angle), wLenI = Math.sin(angle);
      for (let i = 0; i < n; i += len) {
        let wr = 1, wi = 0;
        for (let j = 0; j < len / 2; j++) {
          const u = i + j, v = u + len / 2;
          const vr = real[v] * wr - imag[v] * wi;
          const vi = real[v] * wi + imag[v] * wr;
          real[v] = real[u] - vr; imag[v] = imag[u] - vi;
          real[u] += vr; imag[u] += vi;
          const nextWr = wr * wLenR - wi * wLenI;
          wi = wr * wLenI + wi * wLenR; wr = nextWr;
        }
      }
    }
  }

  function analyseDecodedAudio(buffer) {
    const targetRate = buffer.sampleRate > 26000 ? 22050 : buffer.sampleRate;
    const stride = Math.max(1, Math.round(buffer.sampleRate / targetRate));
    const sampleRate = buffer.sampleRate / stride;
    const source = buffer.getChannelData(0);
    const sampleCount = Math.min(Math.floor(source.length / stride), Math.floor(sampleRate * 90));
    const samples = new Float32Array(sampleCount);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    for (let i = 0; i < sampleCount; i++) {
      const p = i * stride;
      samples[i] = right ? (source[p] + right[p]) * 0.5 : source[p];
    }

    const size = 2048, hop = 1024;
    const real = new Float64Array(size), imag = new Float64Array(size);
    const previous = new Float64Array(size / 2 + 1);
    const novelty = [], chroma = new Float64Array(12);
    const frames = Math.floor((sampleCount - size) / hop);
    if (frames < 10) throw new Error("This audio file is too short to analyse.");

    for (let frame = 0; frame < frames; frame++) {
      const offset = frame * hop;
      for (let i = 0; i < size; i++) {
        real[i] = samples[offset + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
        imag[i] = 0;
      }
      fft(real, imag);
      let flux = 0;
      for (let bin = 1; bin <= size / 2; bin++) {
        const magnitude = Math.hypot(real[bin], imag[bin]);
        flux += Math.max(0, magnitude - previous[bin]);
        previous[bin] = magnitude;
        const hz = bin * sampleRate / size;
        if (hz >= 55 && hz <= 2000) {
          const midi = Math.round(69 + 12 * Math.log2(hz / 440));
          chroma[((midi % 12) + 12) % 12] += magnitude;
        }
      }
      novelty.push(flux);
    }

    const mean = novelty.reduce((sum, value) => sum + value, 0) / novelty.length;
    const onset = novelty.map(value => Math.max(0, value - mean));
    const minLag = Math.max(1, Math.round(sampleRate / hop * 60 / 200));
    const maxLag = Math.min(onset.length - 2, Math.round(sampleRate / hop * 60 / 60));
    let bestLag = 0, bestScore = -Infinity;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let score = 0, normA = 0, normB = 0;
      for (let i = lag; i < onset.length; i++) {
        score += onset[i] * onset[i - lag];
        normA += onset[i] * onset[i];
        normB += onset[i - lag] * onset[i - lag];
      }
      score /= Math.sqrt(normA * normB) || 1;
      if (score > bestScore) { bestScore = score; bestLag = lag; }
    }
    let bpm = bestLag ? Math.round(60 * sampleRate / (hop * bestLag)) : null;
    if (bpm && bpm < 75) bpm *= 2;
    else if (bpm && bpm > 150) bpm = Math.round(bpm / 2);

    const major = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
    const minor = [6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
    const names = ["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];
    let bestKey = "", bestCorrelation = -Infinity;
    const chromaMean = chroma.reduce((a,b) => a+b, 0) / 12;
    const centered = Array.from(chroma, value => value - chromaMean);
    for (let root = 0; root < 12; root++) {
      for (const [mode, profile] of [["Major",major],["Minor",minor]]) {
        const pMean = profile.reduce((a,b) => a+b, 0) / 12;
        const p = profile.map(value => value - pMean);
        let dot = 0, a2 = 0, b2 = 0;
        for (let i = 0; i < 12; i++) {
          dot += centered[(i + root) % 12] * p[i];
          a2 += centered[(i + root) % 12] ** 2;
          b2 += p[i] ** 2;
        }
        const correlation = dot / (Math.sqrt(a2 * b2) || 1);
        if (correlation > bestCorrelation) {
          bestCorrelation = correlation; bestKey = names[root] + " " + mode;
        }
      }
    }
    return { bpm, key: bestKey };
  }

  audioInput.addEventListener("change", async () => {
    const file = audioInput.files && audioInput.files[0];
    if (!file) return;
    const run = ++analysisRun;
    analysisStatus.textContent = "Analysing BPM and key…";
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Audio analysis isn't supported in this browser.");
      const context = new AudioContextClass();
      try {
        const decoded = await context.decodeAudioData(await file.arrayBuffer());
        const result = analyseDecodedAudio(decoded);
        if (run !== analysisRun) return;
        if (result.bpm) trackForm.elements.bpm.value = result.bpm;
        if (result.key) trackForm.elements.musical_key.value = result.key;
        analysisStatus.textContent = "Analysis complete — check the suggested BPM and key before saving.";
      } finally {
        await context.close();
      }
    } catch (error) {
      if (run === analysisRun) analysisStatus.textContent = "Couldn't analyse this file automatically. You can enter BPM and key manually.";
      console.warn("PHUNK CULT audio analysis failed:", error);
    }
  });

  function readAudioDuration(file) {
    return new Promise((resolve) => {
      const audio = document.createElement("audio");
      const url = URL.createObjectURL(file);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => { const duration = Math.round(audio.duration || 0); URL.revokeObjectURL(url); resolve(duration); };
      audio.onerror = () => { URL.revokeObjectURL(url); resolve(0); };
      audio.src = url;
    });
  }

  trackForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if(saveButton.disabled)return;
    saveButton.disabled = true;
    const form = new FormData(trackForm);
    const id = String(form.get("id") || "");
    const existing = catalogue.find((item) => item.id === id);
    const audioFile = form.get("audio");
    const artFile = form.get("artwork");
    const hasAudio = audioFile instanceof File && audioFile.size > 0;
    const hasArt = artFile instanceof File && artFile.size > 0;
    if (!existing && (!hasAudio || !/\.(mp3|wav)$/i.test(audioFile.name))) { uploadStatus.textContent = "Choose an MP3 or WAV audio file."; saveButton.disabled = false; return; }
    meter.hidden=false;meter.removeAttribute('value');
    trackForm.inert=true;trackList.inert=true;document.getElementById('logout-button').disabled=true;setDirty(true);
    let draftId = null;
    let saved = false;
    let uploadedArtPath = null;
    try {
      uploadStatus.textContent = "Preparing your track…";
      const chosenVibe = String(form.get("genre") === "__add_new__" ? newVibeInput.value : form.get("genre") || "").trim();
      if (!chosenVibe) throw new Error("Choose a vibe or enter a name for your new vibe.");
      const record = {
        title: String(form.get("title") || "").trim(),
        artist: String(form.get("artist") || "Strange Soul").trim(),
        bpm: form.get("bpm") ? Number(form.get("bpm")) : null,
        musical_key: String(form.get("musical_key") || "").trim() || null,
        genre: displayGenre(String(form.get("genre") === "__add_new__" ? newVibeInput.value : form.get("genre") || "WEST COAST").trim()),
        is_published: form.get("is_published") === "on",
      };
      if (!existing) {
        const duration = await readAudioDuration(audioFile);
        if (!duration) throw new Error("Could not read audio duration.");
        uploadStatus.textContent = "Uploading audio to Cloudflare…";
        record.r2_preview_key = await uploadR2(audioFile, "audio");
        record.audio_path = record.r2_preview_key;
        record.duration_seconds = duration;
      }
      if (hasArt) {
        const extension = artFile.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = Date.now() + "-" + slug(record.title) + "." + extension;
        uploadStatus.textContent = "Uploading artwork…";
        const { error } = await client.storage.from("artwork").upload(path, artFile, { contentType: artFile.type, upsert: false });
        if (error) throw error;
        uploadedArtPath = path;
        record.artwork_path = path;
      } else if (existing) {
        record.artwork_path = existing.artwork_path;
      }
      uploadStatus.textContent = "Saving track details…";
      if (existing) {
        const result = await client.from("tracks").update(record).eq("id", existing.id);
        if (result.error) throw result.error;
      } else {
        const result = await client.from("tracks").insert({ ...record, is_published: false }).select("id").single();
        if (result.error) throw result.error;
        draftId = result.data.id;
        if (record.is_published) {
          const published = await client.from("tracks").update({ is_published: true }).eq("id", draftId);
          if (published.error) throw published.error;
        }
      }
      saved = true;
      resetEditor();
      uploadStatus.textContent = record.is_published ? "Saved — your track is published in the public vault." : "Saved as a draft. Publish it whenever you're ready.";
      await loadCatalogue();
    } catch (error) {
      if (!saved && draftId) { await client.from("tracks").delete().eq("id", draftId); }
      if (!saved && !draftId && uploadedArtPath) await client.storage.from("artwork").remove([uploadedArtPath]);
      uploadStatus.textContent = error.message || "Upload failed. Please try again.";
    } finally {
      meter.hidden=true;trackForm.inert=false;trackList.inert=false;document.getElementById('logout-button').disabled=false;saveButton.disabled = false;
    }
  });

  client.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      ++sessionCheck;
      dashboard.hidden = true;
      loginSection.hidden = false;
      window.closePageEditor?.();
      catalogue = [];
      trackList.textContent = "";
    } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
      setTimeout(() => { refreshSession(); }, 0);
    }
  });
  refreshSession();
})();


