/* SingStage — Client-side YouTube Karaoke Camera */

const state = {
  mode: "idle", // "idle" | "youtube" | "demo"
  ytApiReady: false,
  ytPlayer: null,
  pendingVideoId: null,
  currentSongTitle: "",
  currentDuration: 0,

  // Lyrics
  lyrics: [], // Array of { time: number | null, text: string }
  isSynced: false,
  activeLineIndex: -1,
  syncOffset: 0,
  searchResults: [],
  selectedResultId: null,

  // Camera & Recording
  camStream: null,
  tabAudioStream: null,
  camEnabled: false,
  micEnabled: true,
  mirrored: true,
  filter: "none",
  lyricsPos: "bottom",
  lyricsSize: "md",

  // Recording
  isRecording: false,
  mediaRecorder: null,
  recordedChunks: [],
  recordStartTime: 0,
  recTimerInterval: null,
  recordAudioCtx: null,
  lastRecordingUrl: null,

  // Demo playback
  demoPlaying: false,
  demoElapsed: 0,
  demoDuration: 36,
  demoLastTick: 0,
  demoAudioCtx: null,
  demoInterval: null,

  rafId: null,
};

// DOM references
const el = {
  stageContainer: document.getElementById("stageContainer"),
  stageFullscreenBtn: document.getElementById("stageFullscreenBtn"),
  ytForm: document.getElementById("ytForm"),
  ytUrlInput: document.getElementById("ytUrlInput"),
  demoBtn: document.getElementById("demoBtn"),

  cameraVideo: document.getElementById("cameraVideo"),
  cameraPlaceholder: document.getElementById("cameraPlaceholder"),
  enableCameraBtn: document.getElementById("enableCameraBtn"),
  cameraErrorMsg: document.getElementById("cameraErrorMsg"),

  recBadge: document.getElementById("recBadge"),
  recTimer: document.getElementById("recTimer"),
  songBadge: document.getElementById("songBadge"),
  songBadgeText: document.getElementById("songBadgeText"),
  syncOffsetBadge: document.getElementById("syncOffsetBadge"),
  syncOffsetValue: document.getElementById("syncOffsetValue"),

  lyricsOverlay: document.getElementById("lyricsOverlay"),
  lyricPrev: document.getElementById("lyricPrev"),
  lyricCurrent: document.getElementById("lyricCurrent"),
  lyricNext: document.getElementById("lyricNext"),

  toggleCamBtn: document.getElementById("toggleCamBtn"),
  toggleCamLabel: document.getElementById("toggleCamLabel"),
  toggleMicBtn: document.getElementById("toggleMicBtn"),
  toggleMicLabel: document.getElementById("toggleMicLabel"),
  mirrorBtn: document.getElementById("mirrorBtn"),
  filterSelect: document.getElementById("filterSelect"),
  recordBtn: document.getElementById("recordBtn"),
  recordBtnLabel: document.getElementById("recordBtnLabel"),
  tabAudioBtn: document.getElementById("tabAudioBtn"),

  recordingPanel: document.getElementById("recordingPanel"),
  closeRecordingBtn: document.getElementById("closeRecordingBtn"),
  recordedPreview: document.getElementById("recordedPreview"),
  downloadRecordingLink: document.getElementById("downloadRecordingLink"),

  playerStatus: document.getElementById("playerStatus"),
  ytEmptyState: document.getElementById("ytEmptyState"),
  ytErrorBanner: document.getElementById("ytErrorBanner"),
  demoPlayerState: document.getElementById("demoPlayerState"),
  demoPlayPauseBtn: document.getElementById("demoPlayPauseBtn"),
  demoRestartBtn: document.getElementById("demoRestartBtn"),
  demoTimeDisplay: document.getElementById("demoTimeDisplay"),

  syncMinusBtn: document.getElementById("syncMinusBtn"),
  syncResetBtn: document.getElementById("syncResetBtn"),
  syncPlusBtn: document.getElementById("syncPlusBtn"),

  lyricsSearchForm: document.getElementById("lyricsSearchForm"),
  lyricsQueryInput: document.getElementById("lyricsQueryInput"),
  lyricsPosSelect: document.getElementById("lyricsPosSelect"),
  lyricsSizeSelect: document.getElementById("lyricsSizeSelect"),

  lyricsTimeline: document.getElementById("lyricsTimeline"),
  lyricsResultsList: document.getElementById("lyricsResultsList"),
  customLyricsInput: document.getElementById("customLyricsInput"),
  applyCustomLyricsBtn: document.getElementById("applyCustomLyricsBtn"),
  lrcFileInput: document.getElementById("lrcFileInput"),

  recordCanvas: document.getElementById("recordCanvas"),
};

/* ============================================================================
 * Utilities
 * ========================================================================== */

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(s / 60)).padStart(2, "0");
  const secs = String(s % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function extractYouTubeId(input) {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live", "v"].includes(parts[0]) && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function cleanVideoTitle(rawTitle) {
  return rawTitle
    .replace(/\([^)]*(official|video|audio|lyrics|lyric|hd|4k|hq|visualizer|karaoke|instrumental|live)[^)]*\)/gi, "")
    .replace(/\[[^\]]*(official|video|audio|lyrics|lyric|hd|4k|hq|visualizer|karaoke|instrumental|live)[^\]]*\]/gi, "")
    .replace(/\b(official music video|official video|official audio|lyric video|karaoke version)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ============================================================================
 * LRC & Plain Lyrics Parsing
 * ========================================================================== */

function parseLrc(lrcText) {
  const lines = lrcText.split(/\r?\n/);
  const entries = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const timestamps = [];
    let match;
    timeRegex.lastIndex = 0;
    while ((match = timeRegex.exec(rawLine)) !== null) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const fracRaw = match[3] || "0";
      const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    const text = rawLine.replace(timeRegex, "").trim();
    if (timestamps.length > 0 && text) {
      for (const time of timestamps) {
        entries.push({ time, text });
      }
    }
  }

  entries.sort((a, b) => a.time - b.time);
  return entries;
}

function setLyricsFromText(rawText, forcePlain = false) {
  const parsed = forcePlain ? [] : parseLrc(rawText);
  if (parsed.length > 0) {
    state.lyrics = parsed;
    state.isSynced = true;
  } else {
    const plainLines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    state.lyrics = plainLines.map((text) => ({ time: null, text }));
    state.isSynced = false;
  }
  state.activeLineIndex = -1;
  renderLyricsTimeline();
  updateActiveLyricDisplay(getCurrentPlaybackTime(), true);
}

/* ============================================================================
 * LRCLIB Lyrics API
 * ========================================================================== */

async function searchLyrics(query, durationHint = 0) {
  const trimmed = query.trim();
  if (!trimmed) return;

  el.lyricsResultsList.innerHTML = `<p class="muted-center">Searching LRCLIB for "${escapeHtml(trimmed)}"...</p>`;

  try {
    const url = `https://lrclib.net/api/search?q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, {
      headers: {
        "Lrclib-Client": "SingStage/1.0 (https://singstage.local)",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = await res.json();

    // Prioritize synced lyrics and duration proximity
    const scored = (Array.isArray(items) ? items : [])
      .filter((item) => item.syncedLyrics || item.plainLyrics)
      .sort((a, b) => {
        const aSync = a.syncedLyrics ? 1 : 0;
        const bSync = b.syncedLyrics ? 1 : 0;
        if (aSync !== bSync) return bSync - aSync;
        if (durationHint > 0 && a.duration && b.duration) {
          return Math.abs(a.duration - durationHint) - Math.abs(b.duration - durationHint);
        }
        return 0;
      });

    state.searchResults = scored;
    renderSearchResults();

    if (scored.length > 0) {
      applySearchResult(scored[0]);
    } else {
      el.lyricPrev.textContent = "";
      el.lyricCurrent.textContent = "No lyrics found — try searching a shorter title or paste lyrics!";
      el.lyricNext.textContent = "";
    }
  } catch (err) {
    el.lyricsResultsList.innerHTML = `<p class="muted-center">Couldn't reach LRCLIB (${escapeHtml(err.message)}). You can paste lyrics in the "Paste Lyrics" tab.</p>`;
  }
}

function applySearchResult(item) {
  state.selectedResultId = item.id;
  if (item.syncedLyrics) {
    setLyricsFromText(item.syncedLyrics, false);
  } else if (item.plainLyrics) {
    setLyricsFromText(item.plainLyrics, true);
  }
  renderSearchResults();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSearchResults() {
  if (state.searchResults.length === 0) {
    el.lyricsResultsList.innerHTML = `<p class="muted-center">No matching lyrics found. Try editing the search box above.</p>`;
    return;
  }

  el.lyricsResultsList.innerHTML = "";
  for (const item of state.searchResults) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `result-item${item.id === state.selectedResultId ? " selected" : ""}`;
    const hasSync = Boolean(item.syncedLyrics);
    const dur = item.duration ? ` • ${formatTime(item.duration)}` : "";

    btn.innerHTML = `
      <div class="result-title-row">
        <span>${escapeHtml(item.trackName || "Unknown Track")}</span>
        <span class="${hasSync ? "tag-synced" : "tag-plain"}">${hasSync ? "SYNCED" : "PLAIN"}</span>
      </div>
      <div class="result-meta">${escapeHtml(item.artistName || "Unknown Artist")}${dur}</div>
    `;
    btn.addEventListener("click", () => {
      applySearchResult(item);
      switchTab("queue");
    });
    el.lyricsResultsList.appendChild(btn);
  }
}

function renderLyricsTimeline() {
  if (state.lyrics.length === 0) {
    el.lyricsTimeline.innerHTML = `<p class="muted-center">No lyrics loaded yet.</p>`;
    return;
  }

  el.lyricsTimeline.innerHTML = "";
  state.lyrics.forEach((line, idx) => {
    const row = document.createElement("div");
    row.className = `timeline-line${idx === state.activeLineIndex ? " active" : ""}`;
    row.dataset.index = String(idx);

    const timeSpan = document.createElement("span");
    timeSpan.className = "timeline-time";
    timeSpan.textContent = line.time !== null ? formatTime(line.time) : "•";

    const textSpan = document.createElement("span");
    textSpan.textContent = line.text;

    row.append(timeSpan, textSpan);
    row.addEventListener("click", () => {
      if (line.time !== null) {
        seekPlayback(Math.max(0, line.time - state.syncOffset));
      } else {
        state.activeLineIndex = idx;
        renderPlainLineAtIndex(idx);
      }
    });
    el.lyricsTimeline.appendChild(row);
  });
}

function renderPlainLineAtIndex(idx) {
  const prev = idx > 0 ? state.lyrics[idx - 1].text : "";
  const curr = state.lyrics[idx] ? state.lyrics[idx].text : "";
  const next = idx + 1 < state.lyrics.length ? state.lyrics[idx + 1].text : "";
  el.lyricPrev.textContent = prev;
  el.lyricCurrent.textContent = curr;
  el.lyricNext.textContent = next;
  highlightTimelineRow(idx);
}

function highlightTimelineRow(idx) {
  const prevActive = el.lyricsTimeline.querySelector(".timeline-line.active");
  if (prevActive) prevActive.classList.remove("active");
  if (idx >= 0) {
    const row = el.lyricsTimeline.querySelector(`.timeline-line[data-index="${idx}"]`);
    if (row) {
      row.classList.add("active");
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
}

/* ============================================================================
 * Lyric Synchronization Loop
 * ========================================================================== */

function getCurrentPlaybackTime() {
  if (state.mode === "youtube" && state.ytPlayer && typeof state.ytPlayer.getCurrentTime === "function") {
    return state.ytPlayer.getCurrentTime();
  }
  if (state.mode === "demo") {
    return state.demoElapsed;
  }
  return 0;
}

function seekPlayback(seconds) {
  if (state.mode === "youtube" && state.ytPlayer && typeof state.ytPlayer.seekTo === "function") {
    state.ytPlayer.seekTo(seconds, true);
  } else if (state.mode === "demo") {
    state.demoElapsed = Math.max(0, Math.min(state.demoDuration, seconds));
    updateDemoTimeUI();
    updateActiveLyricDisplay(state.demoElapsed, true);
  }
}

function updateActiveLyricDisplay(playbackTime, forceUpdate = false) {
  if (state.lyrics.length === 0) return;

  if (!state.isSynced) {
    if (forceUpdate && state.activeLineIndex < 0) {
      state.activeLineIndex = 0;
      renderPlainLineAtIndex(0);
    }
    return;
  }

  const effectiveTime = playbackTime + state.syncOffset;
  let newIndex = -1;
  for (let i = 0; i < state.lyrics.length; i++) {
    if (state.lyrics[i].time <= effectiveTime) {
      newIndex = i;
    } else {
      break;
    }
  }

  if (newIndex !== state.activeLineIndex || forceUpdate) {
    state.activeLineIndex = newIndex;
    if (newIndex < 0) {
      el.lyricPrev.textContent = "";
      el.lyricCurrent.textContent = "♪ Instrumental / Get ready... ♪";
      el.lyricNext.textContent = state.lyrics[0] ? state.lyrics[0].text : "";
    } else {
      el.lyricPrev.textContent = newIndex > 0 ? state.lyrics[newIndex - 1].text : "";
      el.lyricCurrent.textContent = state.lyrics[newIndex].text;
      el.lyricNext.textContent =
        newIndex + 1 < state.lyrics.length ? state.lyrics[newIndex + 1].text : "♪ End of song ♪";
    }
    highlightTimelineRow(newIndex);
  }
}

function startSyncLoop() {
  stopSyncLoop();
  const tick = (now) => {
    if (state.mode === "demo" && state.demoPlaying) {
      if (state.demoLastTick) {
        state.demoElapsed += (now - state.demoLastTick) / 1000;
      }
      state.demoLastTick = now;
      if (state.demoElapsed >= state.demoDuration) {
        state.demoElapsed = state.demoDuration;
        pauseDemo();
      }
      updateDemoTimeUI();
    }

    updateActiveLyricDisplay(getCurrentPlaybackTime());
    state.rafId = requestAnimationFrame(tick);
  };
  state.demoLastTick = performance.now();
  state.rafId = requestAnimationFrame(tick);
}

function stopSyncLoop() {
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
}

/* ============================================================================
 * YouTube IFrame Player Integration
 * ========================================================================== */

window.onYouTubeIframeAPIReady = function () {
  state.ytApiReady = true;
  if (state.pendingVideoId) {
    const id = state.pendingVideoId;
    state.pendingVideoId = null;
    loadYouTubeVideo(id);
  }
};

function loadYouTubeVideo(videoId) {
  stopDemo();
  state.mode = "youtube";
  el.ytEmptyState.classList.add("hidden");
  el.demoPlayerState.classList.add("hidden");
  el.ytErrorBanner.classList.add("hidden");
  el.playerStatus.textContent = "Loading...";

  if (!state.ytApiReady || typeof YT === "undefined" || !YT.Player) {
    state.pendingVideoId = videoId;
    el.playerStatus.textContent = "Waiting for YouTube API...";
    return;
  }

  if (state.ytPlayer) {
    lastFetchedVideoKey = "";
    state.ytPlayer.loadVideoById(videoId);
    return;
  }

  const playerVars = {
    autoplay: 1,
    playsinline: 1,
    rel: 0,
    modestbranding: 1,
  };
  if (window.location.protocol.startsWith("http")) {
    playerVars.origin = window.location.origin;
  }

  state.ytPlayer = new YT.Player("ytPlayerMount", {
    videoId,
    playerVars,
    events: {
      onReady: () => {
        onTrackLoadedFromYouTube();
      },
      onStateChange: (event) => {
        if (event.data === YT.PlayerState.PLAYING) {
          el.playerStatus.textContent = "Playing";
          onTrackLoadedFromYouTube();
          startSyncLoop();
        } else if (event.data === YT.PlayerState.PAUSED) {
          el.playerStatus.textContent = "Paused";
        } else if (event.data === YT.PlayerState.ENDED) {
          el.playerStatus.textContent = "Ended";
        } else if (event.data === YT.PlayerState.BUFFERING) {
          el.playerStatus.textContent = "Buffering...";
        }
      },
      onError: (event) => {
        const code = event.data;
        let msg = "Could not play this YouTube video.";
        if (code === 101 || code === 150) {
          msg = "The uploader disabled embedding for this video. Try another upload or a Karaoke version of the song!";
        } else if (code === 100) {
          msg = "Video not found or private.";
        }
        el.ytErrorBanner.textContent = msg;
        el.ytErrorBanner.classList.remove("hidden");
        el.playerStatus.textContent = "Embed Error";
      },
    },
  });
}

let lastFetchedVideoKey = "";
function onTrackLoadedFromYouTube() {
  if (!state.ytPlayer || typeof state.ytPlayer.getVideoData !== "function") return;
  const data = state.ytPlayer.getVideoData();
  if (!data || !data.title) return;

  const key = `${data.video_id}:${data.title}`;
  if (key === lastFetchedVideoKey) return;
  lastFetchedVideoKey = key;

  const cleaned = cleanVideoTitle(data.title);
  state.currentSongTitle = cleaned || data.title;
  state.currentDuration = typeof state.ytPlayer.getDuration === "function" ? state.ytPlayer.getDuration() : 0;

  el.songBadgeText.textContent = state.currentSongTitle;
  el.songBadge.classList.remove("hidden");
  el.lyricsQueryInput.value = state.currentSongTitle;

  searchLyrics(state.currentSongTitle, state.currentDuration);
}

/* ============================================================================
 * Built-in Demo Mode (Synth Beat + Synced Lyrics, works with zero setup)
 * ========================================================================== */

const DEMO_LYRICS = `[00:00.50] Welcome to SingStage!
[00:03.50] Your camera is rolling, the spotlight is bright
[00:07.50] Paste any YouTube link up above anytime
[00:11.50] Lyrics pop up right here while you sing!
[00:15.50] Hit Start Recording to save your performance
[00:19.50] Switch filters, mirror the cam, or shift the sync
[00:23.50] Sing your heart out like nobody's watching
[00:27.50] Or share your karaoke video with the whole world!
[00:31.50] ♪ Three, two, one — let's make some music! ♪`;

function startDemoMode() {
  if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === "function") {
    state.ytPlayer.pauseVideo();
  }
  lastFetchedVideoKey = "";
  state.mode = "demo";
  state.demoElapsed = 0;
  state.currentSongTitle = "SingStage Karaoke Demo";
  el.ytEmptyState.classList.add("hidden");
  el.ytErrorBanner.classList.add("hidden");
  el.demoPlayerState.classList.remove("hidden");
  el.songBadgeText.textContent = state.currentSongTitle;
  el.songBadge.classList.remove("hidden");
  el.playerStatus.textContent = "Demo Ready";

  setLyricsFromText(DEMO_LYRICS, false);
  playDemo();
}

function playDemo() {
  if (state.demoElapsed >= state.demoDuration) {
    state.demoElapsed = 0;
  }
  state.demoPlaying = true;
  el.demoPlayPauseBtn.textContent = "⏸ Pause";
  el.playerStatus.textContent = "Playing Demo";
  el.demoPlayerState.querySelector(".demo-visualizer").classList.add("playing");

  startDemoSynth();
  startSyncLoop();
}

function pauseDemo() {
  state.demoPlaying = false;
  el.demoPlayPauseBtn.textContent = "▶ Play";
  el.playerStatus.textContent = "Demo Paused";
  el.demoPlayerState.querySelector(".demo-visualizer").classList.remove("playing");
  stopDemoSynth();
}

function stopDemo() {
  pauseDemo();
  el.demoPlayerState.classList.add("hidden");
}

function updateDemoTimeUI() {
  el.demoTimeDisplay.textContent = `${formatTime(state.demoElapsed)} / ${formatTime(state.demoDuration)}`;
}

function startDemoSynth() {
  stopDemoSynth();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  state.demoAudioCtx = ctx;

  const chords = [
    [261.63, 329.63, 392.0], // C
    [196.0, 246.94, 293.66], // G
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
  ];
  let step = 0;

  const triggerBeat = () => {
    if (!state.demoPlaying || !state.demoAudioCtx) return;
    const now = ctx.currentTime;
    const chord = chords[Math.floor(step / 4) % chords.length];

    // Soft kick/bass pulse
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = "triangle";
    bass.frequency.setValueAtTime(chord[0] / 2, now);
    bassGain.gain.setValueAtTime(0.14, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bass.connect(bassGain).connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.4);

    // Arpeggio synth note
    const note = ctx.createOscillator();
    const noteGain = ctx.createGain();
    note.type = "sine";
    note.frequency.setValueAtTime(chord[step % chord.length] * 2, now);
    noteGain.gain.setValueAtTime(0.06, now);
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    note.connect(noteGain).connect(ctx.destination);
    note.start(now);
    note.stop(now + 0.32);

    step++;
  };

  triggerBeat();
  state.demoInterval = setInterval(triggerBeat, 500);
}

function stopDemoSynth() {
  if (state.demoInterval) {
    clearInterval(state.demoInterval);
    state.demoInterval = null;
  }
  if (state.demoAudioCtx) {
    state.demoAudioCtx.close().catch(() => {});
    state.demoAudioCtx = null;
  }
}

/* ============================================================================
 * Camera, Mic, Filters & Composited Canvas Recording
 * ========================================================================== */

async function enableCameraAndMic() {
  el.cameraErrorMsg.classList.add("hidden");

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showCameraError("Camera access requires HTTPS or localhost in this browser.");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    attachCameraStream(stream);
  } catch (err) {
    // Fallback: try video-only if mic failed or isn't attached
    try {
      const videoOnly = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      attachCameraStream(videoOnly);
      state.micEnabled = false;
      updateCameraControlButtons();
    } catch {
      showCameraError(`Could not access camera (${err.name || err.message}). Check browser permissions.`);
    }
  }
}

function attachCameraStream(stream) {
  state.camStream = stream;
  state.camEnabled = true;
  el.cameraVideo.srcObject = stream;
  el.cameraPlaceholder.classList.add("hidden");
  updateCameraControlButtons();
}

function showCameraError(msg) {
  el.cameraErrorMsg.textContent = msg;
  el.cameraErrorMsg.classList.remove("hidden");
}

function updateCameraControlButtons() {
  const videoTracks = state.camStream ? state.camStream.getVideoTracks() : [];
  const hasActiveVideo = state.camEnabled && videoTracks.some((t) => t.enabled);

  el.toggleCamBtn.classList.toggle("active", hasActiveVideo);
  el.toggleCamBtn.classList.toggle("muted", !hasActiveVideo);
  el.toggleCamLabel.textContent = hasActiveVideo ? "Camera On" : "Camera Off";

  const audioTracks = state.camStream ? state.camStream.getAudioTracks() : [];
  const hasActiveMic = state.micEnabled && audioTracks.some((t) => t.enabled);
  el.toggleMicBtn.classList.toggle("active", hasActiveMic);
  el.toggleMicBtn.classList.toggle("muted", !hasActiveMic);
  el.toggleMicLabel.textContent = hasActiveMic ? "Mic On" : "Mic Muted";

  el.mirrorBtn.classList.toggle("active", state.mirrored);
  el.cameraVideo.classList.toggle("mirrored", state.mirrored);
}

function toggleCamera() {
  if (!state.camStream) {
    enableCameraAndMic();
    return;
  }
  state.camEnabled = !state.camEnabled;
  state.camStream.getVideoTracks().forEach((t) => {
    t.enabled = state.camEnabled;
  });
  el.cameraPlaceholder.classList.toggle("hidden", state.camEnabled);
  updateCameraControlButtons();
}

function toggleMic() {
  if (!state.camStream) {
    enableCameraAndMic();
    return;
  }
  state.micEnabled = !state.micEnabled;
  state.camStream.getAudioTracks().forEach((t) => {
    t.enabled = state.micEnabled;
  });
  updateCameraControlButtons();
}

function getCanvasFilterString(filterName) {
  switch (filterName) {
    case "neon":
      return "contrast(1.14) saturate(1.45) brightness(1.05)";
    case "warm":
      return "sepia(0.24) saturate(1.35) contrast(1.06) brightness(1.04)";
    case "bw":
      return "grayscale(1) contrast(1.22)";
    case "vintage":
      return "sepia(0.42) contrast(0.95) brightness(0.96) saturate(1.15)";
    default:
      return "none";
  }
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawStageToCanvas() {
  const canvas = el.recordCanvas;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  // Background
  ctx.save();
  ctx.filter = "none";
  ctx.fillStyle = "#080912";
  ctx.fillRect(0, 0, W, H);

  // Draw webcam video with cover crop & mirror
  const video = el.cameraVideo;
  if (state.camEnabled && video.readyState >= 2 && video.videoWidth > 0) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const scale = Math.max(W / vw, H / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (W - dw) / 2;
    const dy = (H - dh) / 2;

    ctx.filter = getCanvasFilterString(state.filter);
    if (state.mirrored) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.restore();
  }

  // Draw lyrics overlay onto canvas
  const prevText = el.lyricPrev.textContent.trim();
  const currText = el.lyricCurrent.textContent.trim();
  const nextText = el.lyricNext.textContent.trim();

  const fontScale = state.lyricsSize === "sm" ? 0.8 : state.lyricsSize === "lg" ? 1.22 : 1;
  const currSize = Math.round(40 * fontScale);
  const subSize = Math.round(23 * fontScale);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Gradient scrim
  let baseY = H - 105;
  if (state.lyricsPos === "top") {
    baseY = 125;
    const grad = ctx.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0, "rgba(4, 5, 11, 0.82)");
    grad.addColorStop(1, "rgba(4, 5, 11, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 260);
  } else if (state.lyricsPos === "center") {
    baseY = H / 2;
    ctx.fillStyle = "rgba(6, 8, 18, 0.56)";
    ctx.fillRect(W * 0.08, baseY - 95, W * 0.84, 190);
  } else {
    const grad = ctx.createLinearGradient(0, H - 260, 0, H);
    grad.addColorStop(0, "rgba(4, 5, 11, 0)");
    grad.addColorStop(1, "rgba(4, 5, 11, 0.88)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, H - 260, W, 260);
  }

  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 12;

  if (prevText) {
    ctx.font = `500 ${subSize}px Outfit, sans-serif`;
    ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
    ctx.fillText(prevText, W / 2, baseY - currSize * 1.15, W - 120);
  }

  if (currText) {
    ctx.font = `800 ${currSize}px Outfit, sans-serif`;
    ctx.fillStyle = "#fff176";

    const wrapped = wrapCanvasText(ctx, currText, W - 140);
    wrapped.slice(0, 2).forEach((line, idx) => {
      const offset = wrapped.length > 1 ? (idx - 0.5) * (currSize * 1.05) : 0;
      ctx.fillText(line, W / 2, baseY + offset, W - 120);
    });
  }

  if (nextText) {
    ctx.font = `500 ${subSize}px Outfit, sans-serif`;
    ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
    ctx.fillText(nextText, W / 2, baseY + currSize * 1.18, W - 120);
  }

  ctx.restore();
}

async function toggleTabAudioCapture() {
  if (state.tabAudioStream) {
    state.tabAudioStream.getTracks().forEach((t) => t.stop());
    state.tabAudioStream = null;
    el.tabAudioBtn.classList.remove("active");
    el.tabAudioBtn.textContent = "🎧 + Tab Audio";
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    alert("Your browser doesn't support tab audio capture. Play music via speakers so your mic picks it up!");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, // required by most browsers to allow audio selection
      audio: true,
    });
    // Stop the extra screen video track; we only want its audio
    stream.getVideoTracks().forEach((t) => t.stop());
    if (stream.getAudioTracks().length === 0) {
      alert("No audio track was shared. Make sure to check 'Share tab audio' in the prompt.");
      return;
    }
    state.tabAudioStream = stream;
    el.tabAudioBtn.classList.add("active");
    el.tabAudioBtn.textContent = "🎧 Tab Audio Ready";
  } catch {
    // User cancelled prompt
  }
}

function startRecording() {
  if (typeof MediaRecorder === "undefined") {
    alert("Recording is not supported in this browser. Try Chrome, Edge, or Firefox.");
    return;
  }
  if (!state.camStream && !confirm("Camera is currently off. Record lyrics stage anyway?")) {
    return;
  }

  const canvasStream = el.recordCanvas.captureStream(30);
  const combinedTracks = [...canvasStream.getVideoTracks()];

  // Mix mic and optional tab audio cleanly
  const micTracks = state.camStream ? state.camStream.getAudioTracks().filter((t) => t.enabled) : [];
  const tabTracks = state.tabAudioStream ? state.tabAudioStream.getAudioTracks() : [];

  if (micTracks.length > 0 && tabTracks.length > 0) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    state.recordAudioCtx = ctx;
    const dest = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(new MediaStream(micTracks)).connect(dest);
    ctx.createMediaStreamSource(new MediaStream(tabTracks)).connect(dest);
    dest.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
  } else if (micTracks.length > 0) {
    micTracks.forEach((t) => combinedTracks.push(t));
  } else if (tabTracks.length > 0) {
    tabTracks.forEach((t) => combinedTracks.push(t));
  }

  const finalStream = new MediaStream(combinedTracks);
  const mimeTypes = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  const selectedMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || "";

  state.recordedChunks = [];
  state.mediaRecorder = selectedMime
    ? new MediaRecorder(finalStream, { mimeType: selectedMime })
    : new MediaRecorder(finalStream);

  state.mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      state.recordedChunks.push(e.data);
    }
  };

  state.mediaRecorder.onstop = () => {
    const blobType = state.mediaRecorder.mimeType || "video/webm";
    const blob = new Blob(state.recordedChunks, { type: blobType });
    if (state.lastRecordingUrl) {
      URL.revokeObjectURL(state.lastRecordingUrl);
    }
    const url = URL.createObjectURL(blob);
    state.lastRecordingUrl = url;

    const ext = blobType.includes("mp4") ? "mp4" : "webm";
    el.recordedPreview.src = url;
    el.downloadRecordingLink.href = url;
    el.downloadRecordingLink.download = `singstage-karaoke-${Date.now()}.${ext}`;
    el.recordingPanel.classList.remove("hidden");
    el.recordingPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });

    if (state.recordAudioCtx) {
      state.recordAudioCtx.close().catch(() => {});
      state.recordAudioCtx = null;
    }
  };

  state.isRecording = true;
  state.recordStartTime = Date.now();
  el.recordBtn.classList.add("recording");
  el.recordBtnLabel.textContent = "Stop Recording";
  el.recBadge.classList.remove("hidden");
  el.recTimer.textContent = "00:00";

  // Draw loop at ~30fps while recording
  const drawLoop = () => {
    if (!state.isRecording) return;
    drawStageToCanvas();
    setTimeout(() => requestAnimationFrame(drawLoop), 33);
  };
  drawStageToCanvas();
  requestAnimationFrame(drawLoop);

  state.recTimerInterval = setInterval(() => {
    const secs = (Date.now() - state.recordStartTime) / 1000;
    el.recTimer.textContent = formatTime(secs);
  }, 500);

  state.mediaRecorder.start(250);
}

function stopRecording() {
  state.isRecording = false;
  clearInterval(state.recTimerInterval);
  el.recordBtn.classList.remove("recording");
  el.recordBtnLabel.textContent = "Start Recording";
  el.recBadge.classList.add("hidden");

  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
    state.mediaRecorder.stop();
  }
}

/* ============================================================================
 * UI Wiring & Events
 * ========================================================================== */

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-pane").forEach((pane) => {
    pane.classList.toggle("active", pane.id === `tab-${tabName}`);
  });
}

function updateSyncOffset(delta) {
  if (delta === 0) {
    state.syncOffset = 0;
  } else {
    state.syncOffset = Math.round((state.syncOffset + delta) * 10) / 10;
  }
  el.syncOffsetValue.textContent = `${state.syncOffset >= 0 ? "+" : ""}${state.syncOffset.toFixed(1)}s`;
  el.syncOffsetBadge.classList.toggle("hidden", state.syncOffset === 0);
  updateActiveLyricDisplay(getCurrentPlaybackTime(), true);
}

function updateStageFullscreenButton() {
  const isFullscreen = document.fullscreenElement === el.stageContainer;
  const label = isFullscreen ? "⤢ Exit Fullscreen" : "⛶ Fullscreen";
  const description = isFullscreen ? "Exit fullscreen" : "View camera stage fullscreen";
  el.stageFullscreenBtn.textContent = label;
  el.stageFullscreenBtn.setAttribute("aria-label", description);
  el.stageFullscreenBtn.title = description;
}

async function toggleStageFullscreen() {
  try {
    if (document.fullscreenElement === el.stageContainer) {
      await document.exitFullscreen();
    } else {
      await el.stageContainer.requestFullscreen();
    }
  } catch (error) {
    console.error("Unable to change camera stage fullscreen state:", error);
    alert("Fullscreen mode couldn't be started. Please check your browser permissions and try again.");
  }
}

function initEventListeners() {
  el.ytForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const videoId = extractYouTubeId(el.ytUrlInput.value);
    if (!videoId) {
      el.ytErrorBanner.textContent = "That doesn't look like a valid YouTube or YouTube Music link.";
      el.ytErrorBanner.classList.remove("hidden");
      return;
    }
    loadYouTubeVideo(videoId);
  });

  el.demoBtn.addEventListener("click", startDemoMode);
  el.demoPlayPauseBtn.addEventListener("click", () => {
    if (state.demoPlaying) pauseDemo();
    else playDemo();
  });
  el.demoRestartBtn.addEventListener("click", () => {
    state.demoElapsed = 0;
    updateDemoTimeUI();
    updateActiveLyricDisplay(0, true);
    if (!state.demoPlaying) playDemo();
  });

  el.enableCameraBtn.addEventListener("click", enableCameraAndMic);
  el.toggleCamBtn.addEventListener("click", toggleCamera);
  el.toggleMicBtn.addEventListener("click", toggleMic);
  el.stageFullscreenBtn.addEventListener("click", toggleStageFullscreen);
  document.addEventListener("fullscreenchange", updateStageFullscreenButton);

  el.mirrorBtn.addEventListener("click", () => {
    state.mirrored = !state.mirrored;
    updateCameraControlButtons();
  });

  el.filterSelect.addEventListener("change", (e) => {
    state.filter = e.target.value;
    el.cameraVideo.classList.remove("filter-neon", "filter-warm", "filter-bw", "filter-vintage");
    if (state.filter !== "none") {
      el.cameraVideo.classList.add(`filter-${state.filter}`);
    }
  });

  el.recordBtn.addEventListener("click", () => {
    if (state.isRecording) stopRecording();
    else startRecording();
  });

  el.tabAudioBtn.addEventListener("click", toggleTabAudioCapture);
  el.closeRecordingBtn.addEventListener("click", () => {
    el.recordingPanel.classList.add("hidden");
  });

  el.syncMinusBtn.addEventListener("click", () => updateSyncOffset(-0.5));
  el.syncResetBtn.addEventListener("click", () => updateSyncOffset(0));
  el.syncPlusBtn.addEventListener("click", () => updateSyncOffset(0.5));

  el.lyricsSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    searchLyrics(el.lyricsQueryInput.value, state.currentDuration);
    switchTab("results");
  });

  el.lyricsPosSelect.addEventListener("change", (e) => {
    state.lyricsPos = e.target.value;
    el.lyricsOverlay.classList.remove("pos-bottom", "pos-center", "pos-top");
    el.lyricsOverlay.classList.add(`pos-${state.lyricsPos}`);
  });

  el.lyricsSizeSelect.addEventListener("change", (e) => {
    state.lyricsSize = e.target.value;
    el.lyricsOverlay.classList.remove("size-sm", "size-md", "size-lg");
    el.lyricsOverlay.classList.add(`size-${state.lyricsSize}`);
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.applyCustomLyricsBtn.addEventListener("click", () => {
    const text = el.customLyricsInput.value.trim();
    if (!text) return;
    setLyricsFromText(text, false);
    switchTab("queue");
  });

  el.lrcFileInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      el.customLyricsInput.value = content;
      setLyricsFromText(content, false);
      switchTab("queue");
    };
    reader.readAsText(file);
  });
}

initEventListeners();
updateStageFullscreenButton();
updateCameraControlButtons();
updateDemoTimeUI();
