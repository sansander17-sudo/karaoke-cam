(() => {
  'use strict';

  // -----------------------------
  // DOM References
  // -----------------------------
  const els = {
    ytForm: document.getElementById('ytForm'),
    ytUrlInput: document.getElementById('ytUrlInput'),
    demoBtn: document.getElementById('demoBtn'),

    stageContainer: document.getElementById('stageContainer'),
    cameraVideo: document.getElementById('cameraVideo'),
    cameraPlaceholder: document.getElementById('cameraPlaceholder'),
    enableCameraBtn: document.getElementById('enableCameraBtn'),
    cameraErrorMsg: document.getElementById('cameraErrorMsg'),

    recBadge: document.getElementById('recBadge'),
    recTimer: document.getElementById('recTimer'),
    songBadge: document.getElementById('songBadge'),
    songBadgeText: document.getElementById('songBadgeText'),
    syncOffsetBadge: document.getElementById('syncOffsetBadge'),
    syncOffsetValue: document.getElementById('syncOffsetValue'),
    stageFullscreenBtn: document.getElementById('stageFullscreenBtn'),

    lyricsOverlay: document.getElementById('lyricsOverlay'),
    lyricsCard: document.getElementById('lyricsCard'),
    lyricCurrent: document.getElementById('lyricCurrent'),
    lyricNext: document.getElementById('lyricNext'),

    toggleCamBtn: document.getElementById('toggleCamBtn'),
    toggleCamLabel: document.getElementById('toggleCamLabel'),
    toggleMicBtn: document.getElementById('toggleMicBtn'),
    toggleMicLabel: document.getElementById('toggleMicLabel'),
    mirrorBtn: document.getElementById('mirrorBtn'),
    filterSelect: document.getElementById('filterSelect'),
    recordBtn: document.getElementById('recordBtn'),
    recordBtnLabel: document.getElementById('recordBtnLabel'),
    tabAudioBtn: document.getElementById('tabAudioBtn'),

    recordingPanel: document.getElementById('recordingPanel'),
    closeRecordingBtn: document.getElementById('closeRecordingBtn'),
    recordedPreview: document.getElementById('recordedPreview'),
    downloadRecordingLink: document.getElementById('downloadRecordingLink'),

    playerStatus: document.getElementById('playerStatus'),
    ytPlayerMount: document.getElementById('ytPlayerMount'),
    ytEmptyState: document.getElementById('ytEmptyState'),
    demoPlayerState: document.getElementById('demoPlayerState'),
    demoPlayPauseBtn: document.getElementById('demoPlayPauseBtn'),
    demoRestartBtn: document.getElementById('demoRestartBtn'),
    demoTimeDisplay: document.getElementById('demoTimeDisplay'),
    demoVisualizer: document.querySelector('.demo-visualizer'),
    ytErrorBanner: document.getElementById('ytErrorBanner'),

    syncMinusBtn: document.getElementById('syncMinusBtn'),
    syncResetBtn: document.getElementById('syncResetBtn'),
    syncPlusBtn: document.getElementById('syncPlusBtn'),

    lyricsSearchForm: document.getElementById('lyricsSearchForm'),
    lyricsQueryInput: document.getElementById('lyricsQueryInput'),
    lyricsPosSelect: document.getElementById('lyricsPosSelect'),
    lyricsSizeSelect: document.getElementById('lyricsSizeSelect'),

    tabBtns: document.querySelectorAll('.tab-btn'),
    tabPanes: document.querySelectorAll('.tab-pane'),
    lyricsTimeline: document.getElementById('lyricsTimeline'),
    lyricsResultsList: document.getElementById('lyricsResultsList'),
    customLyricsInput: document.getElementById('customLyricsInput'),
    applyCustomLyricsBtn: document.getElementById('applyCustomLyricsBtn'),
    lrcFileInput: document.getElementById('lrcFileInput'),

    recordCanvas: document.getElementById('recordCanvas'),
  };

  // -----------------------------
  // Application State
  // -----------------------------
  const state = {
    ytPlayer: null,
    ytReady: false,
    pendingVideoId: null,
    mode: 'idle', // 'idle' | 'youtube' | 'demo'

    cameraStream: null,
    tabAudioStream: null,
    camEnabled: true,
    micEnabled: true,
    mirrored: true,
    filter: 'none',

    lyrics: [], // [{ time, endTime, text, words: [{ text, start, end }] }]
    activeLineIndex: -1,
    renderedLineIndex: -2,
    syncOffset: 0,

    // Built-in Demo Synth State
    demo: {
      duration: 36,
      playing: false,
      elapsed: 0,
      lastTick: 0,
      audioCtx: null,
      destNode: null,
      noteTimer: null,
      step: 0,
    },

    // Recording State
    recording: {
      active: false,
      mediaRecorder: null,
      chunks: [],
      startTime: 0,
      timerInterval: null,
      drawRaf: null,
      audioCtx: null,
      recordedUrl: null,
    },

    syncRaf: null,
  };

  const DEMO_LRC = `[00:00.50] <00:00.50> Neon <00:01.10> lights <00:01.70> on <00:02.10> the <00:02.50> midnight <00:03.40> floor
[00:04.50] <00:04.50> Turn <00:05.00> the <00:05.40> mic <00:06.00> up <00:06.60> a <00:07.00> little <00:07.60> more
[00:08.50] <00:08.50> Every <00:09.20> word <00:09.80> glowing <00:10.60> acid <00:11.40> lime
[00:12.50] <00:12.50> Singing <00:13.30> out <00:13.90> loud <00:14.60> right <00:15.20> on <00:15.80> time
[00:17.00] <00:17.00> Hold <00:17.70> that <00:18.30> note <00:19.00> till <00:19.60> the <00:20.10> chorus <00:21.00> drops
[00:22.00] <00:22.00> Camera <00:22.90> rolling <00:23.70> and <00:24.20> it <00:24.70> never <00:25.40> stops
[00:26.50] <00:26.50> Take <00:27.20> the <00:27.80> stage <00:28.60> like <00:29.20> a <00:29.70> headline <00:30.60> star
[00:31.50] <00:31.50> SingStage <00:32.50> live <00:33.20> right <00:33.90> where <00:34.60> you <00:35.20> are`;

  // -----------------------------
  // Helpers
  // -----------------------------
  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(sec || 0));
    const m = String(Math.floor(safe / 60)).padStart(2, '0');
    const s = String(safe % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function extractYouTubeId(input) {
    const trimmed = (input || '').trim();
    if (!trimmed) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      if (url.hostname.includes('youtu.be')) {
        const id = url.pathname.split('/').filter(Boolean)[0];
        return id && id.length === 11 ? id : null;
      }
      if (url.searchParams.has('v')) {
        const id = url.searchParams.get('v');
        return id && id.length === 11 ? id : null;
      }
      const parts = url.pathname.split('/').filter(Boolean);
      const marker = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (marker !== -1 && parts[marker + 1] && parts[marker + 1].length === 11) {
        return parts[marker + 1];
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function cleanSongTitleForSearch(rawTitle) {
    return (rawTitle || '')
      .replace(/\(official.*?\)/gi, '')
      .replace(/\[official.*?\]/gi, '')
      .replace(/\(lyrics.*?\)/gi, '')
      .replace(/\[lyrics.*?\]/gi, '')
      .replace(/\(lyric video.*?\)/gi, '')
      .replace(/\[lyric video.*?\]/gi, '')
      .replace(/\(audio.*?\)/gi, '')
      .replace(/\[audio.*?\]/gi, '')
      .replace(/\(music video.*?\)/gi, '')
      .replace(/\[music video.*?\]/gi, '')
      .replace(/\(karaoke.*?\)/gi, '')
      .replace(/\[karaoke.*?\]/gi, '')
      .replace(/\(instrumental.*?\)/gi, '')
      .replace(/\[instrumental.*?\]/gi, '')
      .replace(/\(hd\)|\(4k\)|\[hd\]|\[4k\]|\bft\.|\bfeat\./gi, '')
      .replace(/\|.*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function switchTab(tabName) {
    els.tabBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    els.tabPanes.forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab-${tabName}`);
    });
  }

  function setSongBadge(text) {
    if (!text) {
      els.songBadge.classList.add('hidden');
      return;
    }
    els.songBadgeText.textContent = text;
    els.songBadge.classList.remove('hidden');
  }

  function updateSyncBadge() {
    if (Math.abs(state.syncOffset) < 0.01) {
      els.syncOffsetBadge.classList.add('hidden');
    } else {
      const sign = state.syncOffset > 0 ? '+' : '';
      els.syncOffsetValue.textContent = `${sign}${state.syncOffset.toFixed(1)}s`;
      els.syncOffsetBadge.classList.remove('hidden');
    }
  }

  // -----------------------------
  // LRC & Word-Level Timing Parser
  // -----------------------------
  function parseTimestampTag(minStr, secStr) {
    return parseInt(minStr, 10) * 60 + parseFloat(secStr);
  }

  function computeProportionalWordTimings(text, startTime, endTime) {
    const rawWords = text.trim().split(/\s+/).filter(Boolean);
    if (!rawWords.length) return [];

    const span = Math.max(0.45, (endTime - startTime) * 0.92);
    const weights = rawWords.map((w) => {
      const cleanLen = Math.max(1, w.replace(/[^a-zA-Z0-9\u00C0-\u024F]/g, '').length);
      const pauseBonus = /[,;:.!?]$/.test(w) ? 1.8 : 0;
      return cleanLen + pauseBonus;
    });
    const totalWeight = weights.reduce((acc, v) => acc + v, 0) || rawWords.length;

    let cursor = startTime;
    return rawWords.map((word, idx) => {
      const wDur = (weights[idx] / totalWeight) * span;
      const wStart = cursor;
      const wEnd = wStart + wDur;
      cursor = wEnd;
      return { text: word, start: wStart, end: wEnd };
    });
  }

  function parseEnhancedLineWords(rawContent, lineStart, lineEnd) {
    const wordTagRegex = /<(\d{1,2}):(\d{2}(?:\.\d{1,3})?)>/g;
    const matches = [...rawContent.matchAll(wordTagRegex)];

    if (!matches.length) {
      const plain = rawContent.trim();
      return {
        text: plain,
        words: computeProportionalWordTimings(plain, lineStart, lineEnd),
      };
    }

    const segments = [];
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const wStart = parseTimestampTag(m[1], m[2]);
      const sliceStart = m.index + m[0].length;
      const sliceEnd = i + 1 < matches.length ? matches[i + 1].index : rawContent.length;
      const chunkText = rawContent.slice(sliceStart, sliceEnd).trim();
      if (!chunkText) continue;

      const nextStart =
        i + 1 < matches.length
          ? parseTimestampTag(matches[i + 1][1], matches[i + 1][2])
          : Math.max(wStart + 0.55, lineEnd);

      const subWords = chunkText.split(/\s+/).filter(Boolean);
      const subDur = Math.max(0.15, nextStart - wStart) / subWords.length;
      subWords.forEach((sw, sIdx) => {
        segments.push({
          text: sw,
          start: wStart + sIdx * subDur,
          end: wStart + (sIdx + 1) * subDur,
        });
      });
    }

    const cleanText = rawContent.replace(wordTagRegex, '').replace(/\s+/g, ' ').trim();
    return {
      text: cleanText,
      words: segments.length ? segments : computeProportionalWordTimings(cleanText, lineStart, lineEnd),
    };
  }

  function parseLyricsInput(raw) {
    const lines = (raw || '').split(/\r?\n/);
    const lineTagRegex = /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g;
    const parsed = [];

    for (const line of lines) {
      const tags = [...line.matchAll(lineTagRegex)];
      if (!tags.length) continue;

      const content = line.replace(lineTagRegex, '').trim();
      for (const tag of tags) {
        const time = parseTimestampTag(tag[1], tag[2]);
        parsed.push({ time, rawContent: content });
      }
    }

    if (parsed.length > 0) {
      parsed.sort((a, b) => a.time - b.time);
      return parsed.map((item, idx) => {
        const nextTime = idx + 1 < parsed.length ? parsed[idx + 1].time : item.time + 4.0;
        const endTime = Math.max(item.time + 0.6, nextTime);
        const { text, words } = parseEnhancedLineWords(item.rawContent, item.time, endTime);
        return {
          time: item.time,
          endTime,
          text: text || '♪ ♪ ♪',
          words: text ? words : [],
        };
      });
    }

    // Fallback: plain untimed lyrics spaced every 3.5 seconds
    const plainLines = lines.map((l) => l.trim()).filter(Boolean);
    return plainLines.map((text, idx) => {
      const time = idx * 3.5;
      const endTime = time + 3.4;
      return {
        time,
        endTime,
        text,
        words: computeProportionalWordTimings(text, time, endTime),
      };
    });
  }

  function applyLyrics(rawText, sourceLabel = 'Lyrics loaded') {
    state.lyrics = parseLyricsInput(rawText);
    state.activeLineIndex = -1;
    state.renderedLineIndex = -2;
    renderLyricsTimeline();

    if (state.lyrics.length) {
      renderCurrentLineDOM(-1);
      els.lyricNext.textContent = state.lyrics[0].text;
      els.playerStatus.textContent = sourceLabel;
    } else {
      renderCurrentLineDOM(-1);
      els.lyricNext.textContent = '';
    }
  }

  // -----------------------------
  // Live Lyrics DOM & Word Sweep
  // -----------------------------
  function renderLyricsTimeline() {
    els.lyricsTimeline.innerHTML = '';
    if (!state.lyrics.length) {
      els.lyricsTimeline.innerHTML = '<p class="muted-center">No lyrics loaded yet.</p>';
      return;
    }

    state.lyrics.forEach((line, idx) => {
      const row = document.createElement('div');
      row.className = 'timeline-row';
      row.dataset.index = String(idx);

      const timeEl = document.createElement('span');
      timeEl.className = 'timeline-time';
      timeEl.textContent = formatTime(line.time);

      const textEl = document.createElement('span');
      textEl.textContent = line.text;

      row.append(timeEl, textEl);
      row.addEventListener('click', () => seekPlaybackTo(line.time));
      els.lyricsTimeline.appendChild(row);
    });
  }

  function highlightTimelineRow(idx) {
    const rows = els.lyricsTimeline.querySelectorAll('.timeline-row');
    rows.forEach((row, i) => {
      const active = i === idx;
      row.classList.toggle('is-current', active);
      if (active) {
        row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  function renderCurrentLineDOM(lineIdx) {
    if (state.renderedLineIndex === lineIdx) return;
    state.renderedLineIndex = lineIdx;

    if (lineIdx < 0 || !state.lyrics[lineIdx]) {
      const idleMsg =
        state.lyrics.length > 0
          ? '♪ ♪ ♪'
          : 'PASTE A YOUTUBE LINK ABOVE OR CLICK TRY DEMO TO START SINGING!';
      els.lyricCurrent.innerHTML = '';
      const span = document.createElement('span');
      span.className = 'karaoke-word';
      span.style.setProperty('--p', '100%');
      span.textContent = idleMsg;
      els.lyricCurrent.appendChild(span);
      return;
    }

    const line = state.lyrics[lineIdx];
    els.lyricCurrent.innerHTML = '';

    if (!line.words || !line.words.length) {
      const span = document.createElement('span');
      span.className = 'karaoke-word';
      span.style.setProperty('--p', '100%');
      span.textContent = line.text;
      els.lyricCurrent.appendChild(span);
      return;
    }

    line.words.forEach((w, wIdx) => {
      if (wIdx > 0) {
        els.lyricCurrent.appendChild(document.createTextNode(' '));
      }
      const span = document.createElement('span');
      span.className = 'karaoke-word';
      span.dataset.wordIdx = String(wIdx);
      span.textContent = w.text;
      span.style.setProperty('--p', '0%');
      els.lyricCurrent.appendChild(span);
    });
  }

  function getWordFillRatios(line, currentTime) {
    if (!line || !line.words || !line.words.length) return [];
    return line.words.map((w) => {
      if (currentTime <= w.start) return 0;
      if (currentTime >= w.end) return 1;
      const dur = Math.max(0.05, w.end - w.start);
      return clamp((currentTime - w.start) / dur, 0, 1);
    });
  }

  function updateKaraokeWordSweep(lineIdx, currentTime) {
    const line = state.lyrics[lineIdx];
    if (!line || !line.words || !line.words.length) return;

    const ratios = getWordFillRatios(line, currentTime);
    const wordSpans = els.lyricCurrent.querySelectorAll('.karaoke-word');

    wordSpans.forEach((span, idx) => {
      const r = ratios[idx] ?? 0;
      span.style.setProperty('--p', `${(r * 100).toFixed(1)}%`);
      span.classList.toggle('is-active', r > 0 && r < 1);
    });
  }

  // -----------------------------
  // Playback Time & Sync Loop
  // -----------------------------
  function getCurrentPlaybackTime() {
    if (state.mode === 'youtube' && state.ytPlayer && state.ytReady) {
      try {
        return typeof state.ytPlayer.getCurrentTime === 'function'
          ? state.ytPlayer.getCurrentTime() || 0
          : 0;
      } catch (_) {
        return 0;
      }
    }
    if (state.mode === 'demo') {
      return state.demo.elapsed;
    }
    return 0;
  }

  function seekPlaybackTo(seconds) {
    const target = Math.max(0, seconds);
    if (state.mode === 'youtube' && state.ytPlayer && state.ytReady) {
      state.ytPlayer.seekTo(target, true);
      state.ytPlayer.playVideo();
    } else if (state.mode === 'demo') {
      state.demo.elapsed = Math.min(state.demo.duration, target);
      els.demoTimeDisplay.textContent = `${formatTime(state.demo.elapsed)} / ${formatTime(state.demo.duration)}`;
    }
  }

  function startSyncLoop() {
    if (state.syncRaf) cancelAnimationFrame(state.syncRaf);

    const tick = (now) => {
      // Advance demo clock if playing
      if (state.mode === 'demo' && state.demo.playing) {
        const dt = (now - state.demo.lastTick) / 1000;
        state.demo.lastTick = now;
        state.demo.elapsed += dt;
        if (state.demo.elapsed >= state.demo.duration) {
          state.demo.elapsed = 0;
        }
        els.demoTimeDisplay.textContent = `${formatTime(state.demo.elapsed)} / ${formatTime(state.demo.duration)}`;
      } else {
        state.demo.lastTick = now;
      }

      if (state.lyrics.length > 0 && state.mode !== 'idle') {
        const effectiveTime = getCurrentPlaybackTime() + state.syncOffset;

        let foundIdx = -1;
        for (let i = 0; i < state.lyrics.length; i++) {
          if (effectiveTime >= state.lyrics[i].time) {
            foundIdx = i;
          } else {
            break;
          }
        }

        if (foundIdx !== state.activeLineIndex) {
          state.activeLineIndex = foundIdx;
          renderCurrentLineDOM(foundIdx);
          const nextLine = state.lyrics[foundIdx + 1];
          els.lyricNext.textContent = nextLine ? nextLine.text : '';
          highlightTimelineRow(foundIdx);
        }

        if (foundIdx >= 0) {
          updateKaraokeWordSweep(foundIdx, effectiveTime);
        }
      }

      state.syncRaf = requestAnimationFrame(tick);
    };

    state.syncRaf = requestAnimationFrame(tick);
  }

  // -----------------------------
  // YouTube IFrame API (Race-Safe)
  // -----------------------------
  function initYouTubePlayer() {
    if (state.ytPlayer || !window.YT || !window.YT.Player) return;

    const playerVars = {
      autoplay: 1,
      controls: 1,
      rel: 0,
      modestbranding: 1,
    };
    if (window.location.protocol.startsWith('http')) {
      playerVars.origin = window.location.origin;
    }

    state.ytPlayer = new YT.Player('ytPlayerMount', {
      height: '100%',
      width: '100%',
      playerVars,
      events: {
        onReady: () => {
          state.ytReady = true;
          if (state.pendingVideoId) {
            const vid = state.pendingVideoId;
            state.pendingVideoId = null;
            state.ytPlayer.loadVideoById(vid);
          }
        },
        onStateChange: (event) => {
          if (event.data === YT.PlayerState.PLAYING) {
            els.playerStatus.textContent = 'Playing';
            const data = state.ytPlayer.getVideoData?.();
            if (data && data.title) {
              setSongBadge(data.title);
              if (!els.lyricsQueryInput.value.trim()) {
                const cleaned = cleanSongTitleForSearch(data.title);
                els.lyricsQueryInput.value = cleaned;
                if (!state.lyrics.length) {
                  searchLrclibLyrics(cleaned, true);
                }
              }
            }
          } else if (event.data === YT.PlayerState.PAUSED) {
            els.playerStatus.textContent = 'Paused';
          } else if (event.data === YT.PlayerState.ENDED) {
            els.playerStatus.textContent = 'Ended';
          }
        },
        onError: () => {
          els.ytErrorBanner.textContent =
            'This YouTube video cannot be embedded by its uploader. Try another karaoke/instrumental link or click TRY DEMO.';
          els.ytErrorBanner.classList.remove('hidden');
          els.playerStatus.textContent = 'Embed blocked';
        },
      },
    });
  }

  window.onYouTubeIframeAPIReady = initYouTubePlayer;
  if (window.YT && window.YT.Player) {
    initYouTubePlayer();
  }

  async function fetchYouTubeTitleAndLyrics(videoId) {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
      const res = await fetch(oembedUrl);
      if (!res.ok) return;
      const info = await res.json();
      if (info && info.title) {
        setSongBadge(info.title);
        const cleaned = cleanSongTitleForSearch(info.title);
        els.lyricsQueryInput.value = cleaned;
        await searchLrclibLyrics(cleaned, true);
      }
    } catch (_) {
      // Fallback handled in onStateChange or manual search
    }
  }

  function loadYouTubeVideo(videoId) {
    stopDemoSynth();
    state.mode = 'youtube';
    state.activeLineIndex = -1;
    state.renderedLineIndex = -2;
    els.ytEmptyState.classList.add('hidden');
    els.demoPlayerState.classList.add('hidden');
    els.ytErrorBanner.classList.add('hidden');
    els.playerStatus.textContent = 'Loading video...';
    setSongBadge('YouTube Track');

    if (state.ytReady && state.ytPlayer && typeof state.ytPlayer.loadVideoById === 'function') {
      state.ytPlayer.loadVideoById(videoId);
    } else {
      state.pendingVideoId = videoId;
      initYouTubePlayer();
    }

    fetchYouTubeTitleAndLyrics(videoId);
  }

  // -----------------------------
  // LRCLIB Lyrics Search
  // -----------------------------
  async function searchLrclibLyrics(query, autoApplyBest = false) {
    const q = (query || '').trim();
    if (!q) return;

    els.lyricsResultsList.innerHTML = '<p class="muted-center">Searching LRCLIB...</p>';
    if (!autoApplyBest) switchTab('results');

    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Search failed');
      const items = await res.json();

      if (!Array.isArray(items) || !items.length) {
        els.lyricsResultsList.innerHTML =
          '<p class="muted-center">No matches found on LRCLIB. Try a shorter title or paste lyrics manually.</p>';
        return;
      }

      els.lyricsResultsList.innerHTML = '';
      items.slice(0, 12).forEach((track) => {
        const hasSynced = Boolean(track.syncedLyrics);
        const raw = track.syncedLyrics || track.plainLyrics || '';
        if (!raw) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'result-card';

        const title = document.createElement('div');
        title.className = 'result-title';
        title.textContent = `${track.trackName} — ${track.artistName}`;

        const meta = document.createElement('div');
        meta.className = 'result-meta';
        meta.textContent = `${hasSynced ? 'SYNCED .LRC' : 'PLAIN TEXT'} • ${formatTime(track.duration)}`;

        btn.append(title, meta);
        btn.addEventListener('click', () => {
          applyLyrics(raw, hasSynced ? 'Synced lyrics loaded' : 'Plain lyrics loaded');
          setSongBadge(`${track.trackName} — ${track.artistName}`);
          switchTab('queue');
        });

        els.lyricsResultsList.appendChild(btn);
      });

      if (autoApplyBest) {
        const best = items.find((t) => t.syncedLyrics) || items.find((t) => t.plainLyrics);
        if (best) {
          applyLyrics(
            best.syncedLyrics || best.plainLyrics,
            best.syncedLyrics ? 'Synced lyrics auto-loaded' : 'Plain lyrics auto-loaded'
          );
          switchTab('queue');
        }
      }
    } catch (_) {
      els.lyricsResultsList.innerHTML =
        '<p class="muted-center">Could not reach LRCLIB right now. You can paste or load a .lrc file in PASTE LYRICS.</p>';
    }
  }

  // -----------------------------
  // Built-in Demo Synth Player
  // -----------------------------
  function initDemoAudio() {
    if (state.demo.audioCtx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    state.demo.audioCtx = ctx;
    state.demo.destNode = dest;
  }

  function playDemoStep() {
    if (!state.demo.playing || !state.demo.audioCtx) return;
    const ctx = state.demo.audioCtx;
    const now = ctx.currentTime;
    const chords = [261.63, 329.63, 392.0, 329.63, 220.0, 261.63, 349.23, 392.0];
    const freq = chords[state.demo.step % chords.length];
    state.demo.step++;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);
    if (state.demo.destNode) gain.connect(state.demo.destNode);

    osc.start(now);
    osc.stop(now + 0.48);
  }

  function startDemoMode() {
    if (state.ytPlayer && state.ytReady) {
      try {
        state.ytPlayer.stopVideo();
      } catch (_) {}
    }

    initDemoAudio();
    if (state.demo.audioCtx.state === 'suspended') {
      state.demo.audioCtx.resume();
    }

    state.mode = 'demo';
    state.demo.elapsed = 0;
    state.demo.playing = true;
    state.demo.lastTick = performance.now();

    els.ytEmptyState.classList.add('hidden');
    els.ytErrorBanner.classList.add('hidden');
    els.demoPlayerState.classList.remove('hidden');
    els.demoVisualizer?.classList.add('playing');
    els.demoPlayPauseBtn.textContent = '❚❚ Pause';
    setSongBadge('Synth Pop Karaoke Demo');

    applyLyrics(DEMO_LRC, 'Demo track playing');
    switchTab('queue');

    if (state.demo.noteTimer) clearInterval(state.demo.noteTimer);
    playDemoStep();
    state.demo.noteTimer = setInterval(playDemoStep, 500);
  }

  function stopDemoSynth() {
    state.demo.playing = false;
    if (state.demo.noteTimer) {
      clearInterval(state.demo.noteTimer);
      state.demo.noteTimer = null;
    }
    els.demoVisualizer?.classList.remove('playing');
    els.demoPlayPauseBtn.textContent = '▶ Play';
  }

  // -----------------------------
  // Camera, Mic & Stage Controls
  // -----------------------------
  async function enableCameraAndMic() {
    els.cameraErrorMsg.classList.add('hidden');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      state.cameraStream = stream;
      els.cameraVideo.srcObject = stream;
      await els.cameraVideo.play();
      els.cameraPlaceholder.classList.add('hidden');
      state.camEnabled = true;
      state.micEnabled = true;
      updateMediaButtons();
    } catch (err) {
      els.cameraErrorMsg.textContent =
        err?.name === 'NotAllowedError'
          ? 'Camera/mic permission was blocked. Allow access in your browser address bar and try again.'
          : 'Could not access your camera or microphone. Check that no other app is using it.';
      els.cameraErrorMsg.classList.remove('hidden');
    }
  }

  function updateMediaButtons() {
    els.toggleCamLabel.textContent = state.camEnabled ? 'Camera On' : 'Camera Off';
    els.toggleCamBtn.classList.toggle('is-off', !state.camEnabled);

    els.toggleMicLabel.textContent = state.micEnabled ? 'Mic On' : 'Mic Muted';
    els.toggleMicBtn.classList.toggle('is-off', !state.micEnabled);

    els.mirrorBtn.classList.toggle('active', state.mirrored);
    els.cameraVideo.classList.toggle('mirrored', state.mirrored);
  }

  function applyCameraFilter(filterKey) {
    state.filter = filterKey;
    els.cameraVideo.classList.remove(
      'filter-none',
      'filter-neon',
      'filter-warm',
      'filter-bw',
      'filter-vintage'
    );
    els.cameraVideo.classList.add(`filter-${filterKey}`);
  }

  function getCanvasFilterCss(filterKey) {
    switch (filterKey) {
      case 'neon':
        return 'contrast(1.22) saturate(1.65) hue-rotate(-12deg)';
      case 'warm':
        return 'sepia(0.28) saturate(1.45) contrast(1.08) brightness(1.04)';
      case 'bw':
        return 'grayscale(1) contrast(1.3)';
      case 'vintage':
        return 'sepia(0.42) contrast(0.95) brightness(1.06) saturate(1.2)';
      default:
        return 'none';
    }
  }

  async function toggleStageFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (els.stageContainer.requestFullscreen) {
          await els.stageContainer.requestFullscreen();
        } else {
          els.stageContainer.classList.toggle('is-fullscreen');
        }
      } else {
        await document.exitFullscreen();
      }
    } catch (_) {
      els.stageContainer.classList.toggle('is-fullscreen');
    }
  }

  // -----------------------------
  // Canvas Compositing & Recording
  // -----------------------------
  function drawStarburstCanvas(ctx, cx, cy, outerR, innerR, color) {
    ctx.save();
    ctx.beginPath();
    const spikes = 6;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawStageToCanvas() {
    const canvas = els.recordCanvas;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0D0D0D';
    ctx.fillRect(0, 0, W, H);

    // 1. Draw Camera Frame (cover fit + mirror + filter)
    const video = els.cameraVideo;
    if (state.cameraStream && state.camEnabled && video.readyState >= 2) {
      const vw = video.videoWidth || W;
      const vh = video.videoHeight || H;
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (W - dw) / 2;
      const dy = (H - dh) / 2;

      ctx.save();
      ctx.filter = getCanvasFilterCss(state.filter);
      if (state.mirrored) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, dx, dy, dw, dh);
      ctx.restore();
    }

    // 2. Top-left Zine Stamp Badge
    ctx.save();
    ctx.fillStyle = '#0D0D0D';
    ctx.fillRect(26, 26, 232, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(22, 22, 232, 34);
    ctx.strokeStyle = '#0D0D0D';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(22, 22, 232, 34);
    ctx.fillStyle = '#0D0D0D';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('SINGSTAGE • CAM_01', 36, 39);
    ctx.restore();

    // 3. Burned-in Neo-Brutalist Karaoke Lyrics (Current Banner + Next Line only)
    const activeLine = state.lyrics[state.activeLineIndex] || null;
    const nextLine =
      state.activeLineIndex >= 0
        ? state.lyrics[state.activeLineIndex + 1]
        : state.lyrics[0] || null;

    const currentText = activeLine
      ? activeLine.text
      : els.lyricCurrent.textContent.trim();
    const nextText = nextLine ? nextLine.text : '';

    if (currentText) {
      const pos = els.lyricsPosSelect.value;
      const size = els.lyricsSizeSelect.value;
      const fontSize = size === 'sm' ? 26 : size === 'lg' ? 40 : 32;

      let centerY = H - 108;
      if (pos === 'top') centerY = 115;
      else if (pos === 'center') centerY = H / 2;

      ctx.save();
      ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
      ctx.textBaseline = 'middle';

      const words = activeLine && activeLine.words && activeLine.words.length
        ? activeLine.words
        : [{ text: currentText, start: 0, end: 1 }];

      const effectiveTime = getCurrentPlaybackTime() + state.syncOffset;
      const ratios =
        activeLine && activeLine.words && activeLine.words.length
          ? getWordFillRatios(activeLine, effectiveTime)
          : [1];

      const spaceWidth = ctx.measureText(' ').width * 1.15;
      const wordWidths = words.map((w) => ctx.measureText(w.text).width);
      const textTotalWidth =
        wordWidths.reduce((sum, w) => sum + w, 0) + spaceWidth * Math.max(0, words.length - 1);

      const starSize = 11;
      const gap = 16;
      const padX = 26;
      const bannerW = Math.min(W - 80, textTotalWidth + padX * 2 + (starSize * 2 + gap) * 2);
      const bannerH = fontSize + 30;

      // Tilted Zine Banner
      ctx.translate(W / 2, centerY);
      ctx.rotate((-0.85 * Math.PI) / 180);

      // Hot coral offset shadow
      ctx.fillStyle = '#FF3B5C';
      ctx.fillRect(-bannerW / 2 + 6, -bannerH / 2 + 6, bannerW, bannerH);

      // Matte black banner fill + acid-lime border
      ctx.fillStyle = '#0D0D0D';
      ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH);
      ctx.strokeStyle = '#C8FF00';
      ctx.lineWidth = 3;
      ctx.strokeRect(-bannerW / 2, -bannerH / 2, bannerW, bannerH);

      // Left & right starbursts
      const leftStarX = -bannerW / 2 + padX + starSize;
      const rightStarX = bannerW / 2 - padX - starSize;
      drawStarburstCanvas(ctx, leftStarX, 0, starSize, starSize * 0.42, '#C8FF00');
      drawStarburstCanvas(ctx, rightStarX, 0, starSize, starSize * 0.42, '#C8FF00');

      // Draw each word with left-to-right acid-lime color sweep
      let cursorX = -textTotalWidth / 2;
      words.forEach((w, idx) => {
        const wWidth = wordWidths[idx];
        const fillRatio = ratios[idx] ?? 0;

        // Unsung dimmed base text
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.fillText(w.text, cursorX, 1);

        // Sung acid-lime swept portion
        if (fillRatio > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cursorX - 1, -bannerH / 2, wWidth * fillRatio + 2, bannerH);
          ctx.clip();
          ctx.fillStyle = '#C8FF00';
          ctx.fillText(w.text, cursorX, 1);
          ctx.restore();
        }

        cursorX += wWidth + spaceWidth;
      });

      ctx.restore();

      // Next Lyric Box below banner
      if (nextText) {
        ctx.save();
        ctx.font = '600 19px "Space Grotesk", sans-serif';
        ctx.textBaseline = 'middle';
        const nextW = Math.min(W - 120, ctx.measureText(nextText).width + 32);
        const nextH = 34;
        const nextY = centerY + bannerH / 2 + 28;

        ctx.fillStyle = '#0D0D0D';
        ctx.fillRect(W / 2 - nextW / 2 + 3, nextY - nextH / 2 + 3, nextW, nextH);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(W / 2 - nextW / 2, nextY - nextH / 2, nextW, nextH);
        ctx.strokeStyle = '#0D0D0D';
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - nextW / 2, nextY - nextH / 2, nextW, nextH);

        ctx.fillStyle = '#0D0D0D';
        ctx.textAlign = 'center';
        ctx.fillText(nextText, W / 2, nextY + 1);
        ctx.restore();
      }
    }
  }

  async function toggleRecording() {
    if (state.recording.active) {
      stopRecording();
      return;
    }

    if (!state.cameraStream) {
      await enableCameraAndMic();
      if (!state.cameraStream) return;
    }

    const canvasStream = els.recordCanvas.captureStream(30);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const mixCtx = new AudioCtx();
    const mixDest = mixCtx.createMediaStreamDestination();

    // Mix microphone audio
    const micTracks = state.cameraStream.getAudioTracks();
    if (micTracks.length) {
      const micSource = mixCtx.createMediaStreamSource(new MediaStream(micTracks));
      micSource.connect(mixDest);
    }

    // Mix optional tab audio
    if (state.tabAudioStream) {
      const tabTracks = state.tabAudioStream.getAudioTracks();
      if (tabTracks.length) {
        const tabSource = mixCtx.createMediaStreamSource(new MediaStream(tabTracks));
        tabSource.connect(mixDest);
      }
    }

    const combinedTracks = [
      ...canvasStream.getVideoTracks(),
      ...mixDest.stream.getAudioTracks(),
    ];
    const combinedStream = new MediaStream(combinedTracks);

    const mimeTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const chosenMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    const recorder = chosenMime
      ? new MediaRecorder(combinedStream, { mimeType: chosenMime })
      : new MediaRecorder(combinedStream);

    state.recording.chunks = [];
    state.recording.mediaRecorder = recorder;
    state.recording.audioCtx = mixCtx;
    state.recording.active = true;
    state.recording.startTime = Date.now();

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        state.recording.chunks.push(e.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(state.recording.chunks, {
        type: chosenMime || 'video/webm',
      });
      if (state.recording.recordedUrl) {
        URL.revokeObjectURL(state.recording.recordedUrl);
      }
      const url = URL.createObjectURL(blob);
      state.recording.recordedUrl = url;
      els.recordedPreview.src = url;
      els.downloadRecordingLink.href = url;
      els.recordingPanel.classList.remove('hidden');
    };

    const renderFrame = () => {
      if (!state.recording.active) return;
      drawStageToCanvas();
      state.recording.drawRaf = requestAnimationFrame(renderFrame);
    };
    renderFrame();

    recorder.start(250);

    els.recordBtn.classList.add('recording');
    els.recordBtnLabel.textContent = 'Stop Recording';
    els.recBadge.classList.remove('hidden');
    els.recTimer.textContent = '00:00';

    state.recording.timerInterval = setInterval(() => {
      const elapsedSec = (Date.now() - state.recording.startTime) / 1000;
      els.recTimer.textContent = formatTime(elapsedSec);
    }, 500);
  }

  function stopRecording() {
    state.recording.active = false;
    if (state.recording.drawRaf) cancelAnimationFrame(state.recording.drawRaf);
    if (state.recording.timerInterval) clearInterval(state.recording.timerInterval);

    if (
      state.recording.mediaRecorder &&
      state.recording.mediaRecorder.state !== 'inactive'
    ) {
      state.recording.mediaRecorder.stop();
    }

    if (state.recording.audioCtx) {
      state.recording.audioCtx.close().catch(() => {});
      state.recording.audioCtx = null;
    }

    els.recordBtn.classList.remove('recording');
    els.recordBtnLabel.textContent = 'Start Recording';
    els.recBadge.classList.add('hidden');
  }

  async function captureTabAudio() {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      // Stop the unneeded screen video track; keep only the tab audio track
      displayStream.getVideoTracks().forEach((t) => t.stop());
      if (!displayStream.getAudioTracks().length) {
        alert('No tab audio was shared. Make sure "Share tab audio" is checked in the browser prompt.');
        return;
      }
      state.tabAudioStream = displayStream;
      els.tabAudioBtn.textContent = '✓ Tab Audio Ready';
      els.tabAudioBtn.classList.add('btn-lime');
    } catch (_) {
      // User cancelled share dialog
    }
  }

  // -----------------------------
  // Event Listeners
  // -----------------------------
  els.ytForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const videoId = extractYouTubeId(els.ytUrlInput.value);
    if (!videoId) {
      els.ytErrorBanner.textContent =
        'Please paste a valid YouTube or YouTube Music URL (e.g. https://www.youtube.com/watch?v=...).';
      els.ytErrorBanner.classList.remove('hidden');
      return;
    }
    loadYouTubeVideo(videoId);
  });

  els.demoBtn.addEventListener('click', startDemoMode);

  els.demoPlayPauseBtn.addEventListener('click', () => {
    if (state.demo.playing) {
      stopDemoSynth();
    } else {
      if (state.demo.audioCtx?.state === 'suspended') {
        state.demo.audioCtx.resume();
      }
      state.demo.playing = true;
      state.demo.lastTick = performance.now();
      els.demoVisualizer?.classList.add('playing');
      els.demoPlayPauseBtn.textContent = '❚❚ Pause';
      playDemoStep();
      state.demo.noteTimer = setInterval(playDemoStep, 500);
    }
  });

  els.demoRestartBtn.addEventListener('click', () => {
    state.demo.elapsed = 0;
    state.activeLineIndex = -1;
    els.demoTimeDisplay.textContent = `00:00 / ${formatTime(state.demo.duration)}`;
  });

  els.enableCameraBtn.addEventListener('click', enableCameraAndMic);

  els.toggleCamBtn.addEventListener('click', () => {
    if (!state.cameraStream) {
      enableCameraAndMic();
      return;
    }
    state.camEnabled = !state.camEnabled;
    state.cameraStream.getVideoTracks().forEach((t) => {
      t.enabled = state.camEnabled;
    });
    updateMediaButtons();
  });

  els.toggleMicBtn.addEventListener('click', () => {
    if (!state.cameraStream) return;
    state.micEnabled = !state.micEnabled;
    state.cameraStream.getAudioTracks().forEach((t) => {
      t.enabled = state.micEnabled;
    });
    updateMediaButtons();
  });

  els.mirrorBtn.addEventListener('click', () => {
    state.mirrored = !state.mirrored;
    updateMediaButtons();
  });

  els.filterSelect.addEventListener('change', (e) => {
    applyCameraFilter(e.target.value);
  });

  els.stageFullscreenBtn.addEventListener('click', toggleStageFullscreen);

  els.recordBtn.addEventListener('click', toggleRecording);
  els.tabAudioBtn.addEventListener('click', captureTabAudio);

  els.closeRecordingBtn.addEventListener('click', () => {
    els.recordingPanel.classList.add('hidden');
  });

  els.syncMinusBtn.addEventListener('click', () => {
    state.syncOffset = Number((state.syncOffset - 0.5).toFixed(1));
    updateSyncBadge();
  });

  els.syncResetBtn.addEventListener('click', () => {
    state.syncOffset = 0;
    updateSyncBadge();
  });

  els.syncPlusBtn.addEventListener('click', () => {
    state.syncOffset = Number((state.syncOffset + 0.5).toFixed(1));
    updateSyncBadge();
  });

  els.lyricsSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    searchLrclibLyrics(els.lyricsQueryInput.value, false);
  });

  els.lyricsPosSelect.addEventListener('change', (e) => {
    els.lyricsOverlay.classList.remove('pos-bottom', 'pos-center', 'pos-top');
    els.lyricsOverlay.classList.add(`pos-${e.target.value}`);
  });

  els.lyricsSizeSelect.addEventListener('change', (e) => {
    els.lyricsOverlay.classList.remove('size-sm', 'size-md', 'size-lg');
    els.lyricsOverlay.classList.add(`size-${e.target.value}`);
  });

  els.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  els.applyCustomLyricsBtn.addEventListener('click', () => {
    const raw = els.customLyricsInput.value;
    if (!raw.trim()) return;
    applyLyrics(raw, 'Custom lyrics applied');
    switchTab('queue');
  });

  els.lrcFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      els.customLyricsInput.value = content;
      applyLyrics(content, `Loaded ${file.name}`);
      switchTab('queue');
    };
    reader.readAsText(file);
  });

  // Boot
  renderCurrentLineDOM(-1);
  startSyncLoop();
})();