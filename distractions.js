"use strict";

const distractionAssets = new Map([
  ["67", { sound: "67.mp3", images: [], duration: 2300 }],
  ["87", {
    sound: "idiot.mp3",
    images: ["idiot_1.png", "idiot_2.png", "idiot_3.png"],
    duration: 2600,
    sequential: true,
  }],
  ["89", {
    sound: "89.mp3",
    images: ["89_1.png", "89_2.png"],
    quote: "兄弟不問對錯 只問挺不挺",
    duration: 4500,
  }],
  ["404", { sound: "404.mp3", images: ["404_1.jpg"], duration: 4000 }],
  ["3", {
    sound: "3.mp3",
    images: ["3_1.png", "3_2.png", "3_3.png"],
    duration: 5000,
  }],
  ["5", {
    sound: "5.mp3",
    images: ["5_1.png", "5_2.png", "5_3.png"],
    slogan: "市長讓你們喝ㄋㄟㄋㄟ～",
    duration: 5000,
  }],
]);
const distractionLayer = document.getElementById("distractions");
const activeDistractions = new Map();
let distractionVisualsPausedAt = null;
const soundFiles = new Map([
  ...Array.from(distractionAssets, ([number, { sound }]) => [number, sound]),
  ["click", "clickSound.mp3"],
  ["countdown", "countdownSound.mp3"],
  ["christmas", "merrryChristmas.mp3"],
]);
const soundRecordings = new Map();
const playingSounds = new Map();
const shownAnswerDistractions = new Set();
let pendingAnswerDistraction;
let questionReplays = [];
let error404Triggered = false;

for (const { images } of distractionAssets.values()) {
  for (const file of images) {
    const image = new Image();
    image.src = file;
  }
}

function measureRecordingGain(buffer) {
  // 用最響的 200 毫秒估算音量，避免片頭或片尾的靜音把整段音效推得太大。
  const windowSize = Math.round(buffer.sampleRate * 0.2);
  const windowEnergy = new Float64Array(Math.ceil(buffer.length / windowSize));
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let start = 0; start < samples.length; start += windowSize) {
      const end = Math.min(start + windowSize, samples.length);
      let energy = 0;
      for (let i = start; i < end; i++) {
        const sample = samples[i];
        energy += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      windowEnergy[start / windowSize] += energy / ((end - start) * buffer.numberOfChannels);
    }
  }
  const loudestRms = Math.sqrt(windowEnergy.reduce((max, energy) => Math.max(max, energy), 0));
  return Math.min(4, 0.2 / loudestRms, 0.85 / peak);
}

function prepareGameSounds(context) {
  if (location.protocol === "file:") return;
  for (const [key, sound] of soundFiles) {
    if (soundRecordings.has(key)) continue;
    const recording = fetch(sound)
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .then((data) => data && context.decodeAudioData(data))
      .then((buffer) => buffer && { buffer, volume: measureRecordingGain(buffer) })
      .catch(() => null);
    soundRecordings.set(key, recording);
  }
}

function stopGameSound(key) {
  const playback = playingSounds.get(key);
  playingSounds.delete(key);
  playback?.stop?.();
}

function playGameSound(key) {
  if (!soundOn) return;
  stopGameSound(key);
  const playback = {};
  playingSounds.set(key, playback);

  const clearPlayback = () => {
    if (playingSounds.get(key) === playback) {
      playingSounds.delete(key);
    }
  };

  async function startPlayback() {
    const recording = await soundRecordings.get(key);
    if (playingSounds.get(key) !== playback) return;
    if (!recording || !gameAudioOutput) {
      // 直接開啟 HTML 或解碼失敗時，仍可用瀏覽器的播放器讀同一個 MP3。
      const player = new Audio(soundFiles.get(key));
      player.volume = soundVolume;
      player.onended = clearPlayback;
      player.onerror = clearPlayback;
      playback.stop = () => player.pause();
      playback.setVolume = (volume) => { player.volume = volume; };
      await player.play();
      return;
    }

    const source = audio.createBufferSource();
    const gain = audio.createGain();
    gain.gain.value = recording.volume;
    source.buffer = recording.buffer;
    source.connect(gain).connect(gameAudioOutput);
    source.onended = clearPlayback;
    source.start();
    playback.stop = () => source.stop();
  }
  startPlayback().catch(clearPlayback);
}

function setGameSoundVolume(volume) {
  for (const playback of playingSounds.values()) playback.setVolume?.(volume);
}

function muteDistractionSounds() {
  for (const number of distractionAssets.keys()) stopGameSound(number);
}

function scheduleDistractionVisual(timers, timer) {
  timer.id = setTimeout(() => {
    timers.delete(timer);
    timer.callback();
  }, Math.max(0, timer.dueAt - performance.now()));
}

function pauseDistractionVisuals() {
  if (distractionVisualsPausedAt !== null) return;
  distractionVisualsPausedAt = performance.now();
  for (const { timers } of activeDistractions.values()) {
    for (const timer of timers) clearTimeout(timer.id);
  }
}

function resumeDistractionVisuals() {
  if (distractionVisualsPausedAt === null) return;
  const pausedFor = performance.now() - distractionVisualsPausedAt;
  distractionVisualsPausedAt = null;
  for (const { timers } of activeDistractions.values()) {
    for (const timer of timers) {
      timer.dueAt += pausedFor;
      scheduleDistractionVisual(timers, timer);
    }
  }
}

function showDistraction(number) {
  const effect = distractionAssets.get(number);
  if (!effect) return;
  if (number === "404") error404Triggered = true;
  // 音效的重播不受圖片是否還在畫面上影響。
  playGameSound(number);
  const existing = activeDistractions.get(number);
  if (existing) {
    activeDistractions.delete(number);
    activeDistractions.set(number, existing);
    window.dispatchEvent(new Event("distraction:change"));
    return;
  }

  const group = document.createElement("div");
  group.className = `distraction distraction-${number}`;
  group.setAttribute("aria-hidden", "true");
  // 67 用畫面晃動與符號取代圖片。
  if (number === "67") {
    for (const symbol of ["6", "7"]) {
      const label = document.createElement("span");
      label.textContent = symbol;
      group.append(label);
    }
  }
  const stages = effect.images.map((file) => {
    const image = document.createElement("img");
    image.alt = "";
    image.src = file;
    if (number === "3" || number === "5") {
      // 限制動畫的顯示範圍，讓三張圖各自留在自己的區域。
      const slot = document.createElement("div");
      slot.append(image);
      group.append(slot);
    } else {
      group.append(image);
    }
    return image;
  });
  if (effect.slogan) {
    const slogan = document.createElement("div");
    slogan.className = "distraction-slogan";
    slogan.textContent = effect.slogan;
    group.append(slogan);
  }
  const timers = new Set();
  const startedAt = distractionVisualsPausedAt ?? performance.now();
  function addVisualTimer(callback, delay) {
    const timer = { callback, dueAt: startedAt + delay };
    timers.add(timer);
    if (distractionVisualsPausedAt === null) scheduleDistractionVisual(timers, timer);
  }
  if (effect.quote) {
    const quote = document.createElement("blockquote");
    quote.textContent = effect.quote;
    group.append(quote);
    stages.push(quote);
  }

  if (effect.sequential || effect.quote) {
    // 先隱藏上一個項目，再顯示下一個項目。
    const interval = effect.duration / stages.length;
    stages.forEach((stage, index) => {
      if (index === 0) return;
      stage.hidden = true;
      addVisualTimer(() => {
        stages[index - 1].hidden = true;
        stage.hidden = false;
      }, interval * index);
    });
  }
  distractionLayer.append(group);
  const active = { timers };
  const hasDanceOutro = number === "3" || number === "5";
  if (hasDanceOutro) {
    addVisualTimer(() => {
      group.classList.add("distraction-dance-outro");
      window.dispatchEvent(new Event("distraction:change"));
    }, effect.duration);
  }
  addVisualTimer(() => {
    group.remove();
    activeDistractions.delete(number);
    window.dispatchEvent(new Event("distraction:change"));
  }, effect.duration + (hasDanceOutro ? 9 / 24 * 1000 : 0));
  activeDistractions.set(number, active);
  window.dispatchEvent(new Event("distraction:change"));
}

function activeDistractionNumber() {
  const key = Array.from(activeDistractions.keys()).at(-1);
  return key === "404-popups" ? "404" : key;
}

function show404Popups() {
  error404Triggered = true;
  const key = "404-popups";
  const group = document.createElement("div");
  group.className = "distraction distraction-404-popups";
  const [file] = distractionAssets.get("404").images;
  const offsets = [[2, 0], [1, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [5, 9]];
  let topLayer = offsets.length;
  const timers = new Set();
  const startedAt = performance.now();
  activeDistractions.set(key, { timers });
  // 同一波視窗共用一次音效，每個視窗可獨立關閉。
  for (const [slot, [x, y]] of offsets.entries()) {
    const index = slot + 1;
    const popup = document.createElement("section");
    popup.className = "distraction-404-popup";
    popup.style.setProperty("--popup-x", x);
    popup.style.setProperty("--popup-y", y);
    popup.style.zIndex = index;
    popup.setAttribute("aria-label", `錯誤 404 視窗 ${index}`);
    const bar = document.createElement("div");
    bar.className = "distraction-404-title";
    bar.textContent = "ERROR 404";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", `關閉錯誤 404 視窗 ${index}`);
    let drag;
    bar.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target === close || drag) return;
      const bounds = popup.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      popup.style.zIndex = ++topLayer;
      bar.setPointerCapture(event.pointerId);
    });
    bar.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const maxX = Math.max(0, group.clientWidth - popup.offsetWidth);
      const maxY = Math.max(0, group.clientHeight - bar.offsetHeight);
      popup.style.left = `${Math.min(maxX, Math.max(0, event.clientX - drag.x))}px`;
      popup.style.top = `${Math.min(maxY, Math.max(0, event.clientY - drag.y))}px`;
    });
    bar.addEventListener("lostpointercapture", () => { drag = undefined; });
    close.addEventListener("click", () => {
      popup.remove();
      if (group.childElementCount || timers.size) return;
      group.remove();
      activeDistractions.delete(key);
      stopGameSound("404");
      window.dispatchEvent(new Event("distraction:change"));
    });
    const image = document.createElement("img");
    image.src = file;
    image.alt = "ERROR 404 NOT FOUND";
    bar.append(close);
    popup.append(bar, image);
    if (slot === 0) {
      group.append(popup);
    } else {
      // 共用事件計時器，交卷或超時時一併取消尚未出現的視窗。
      const timer = { dueAt: startedAt + slot * 200, callback: () => group.append(popup) };
      timers.add(timer);
      scheduleDistractionVisual(timers, timer);
    }
  }
  distractionLayer.append(group);
  playGameSound("404");
  window.dispatchEvent(new Event("distraction:change"));
}

function beginDistractionRound(text) {
  error404Triggered = false;
  muteDistractionSounds();
  shownAnswerDistractions.clear();
  const cues = new Map();
  const seen = new Set();
  for (const match of text.matchAll(/\d+/g)) {
    const [number] = match;
    if (!distractionAssets.has(number)) continue;
    seen.add(number);
    const charactersRead = Array.from(text.slice(0, match.index + number.length)).length;
    cues.set(charactersRead, number);
  }
  questionReplays = [...seen].flatMap((number) =>
    (number === "404" ? [9] : [7, 14]).map((elapsed) => ({ number, elapsed })),
  ).sort((a, b) => a.elapsed - b.elapsed);
  return cues;
}

function replayQuestionDistractions(elapsed, remaining) {
  while (questionReplays.length && questionReplays[0].elapsed <= elapsed) {
    const { number } = questionReplays.shift();
    if (remaining <= 0) continue;
    if (number === "404") show404Popups();
    else if (remaining * 1000 >= distractionAssets.get(number).duration) showDistraction(number);
  }
}

function cancelPendingAnswerDistraction() {
  clearTimeout(pendingAnswerDistraction);
}

function showAnswerDistractions(raw) {
  for (const number of new Set(raw.match(/\d+/g))) {
    if (!distractionAssets.has(number) || shownAnswerDistractions.has(number)) continue;
    shownAnswerDistractions.add(number);
    showDistraction(number);
  }
}

function queueAnswerDistractions(raw) {
  cancelPendingAnswerDistraction();
  pendingAnswerDistraction = setTimeout(() => showAnswerDistractions(raw), 350);
}

function resetDistractions() {
  error404Triggered = false;
  cancelPendingAnswerDistraction();
  muteDistractionSounds();
  questionReplays = [];
  for (const { timers } of activeDistractions.values()) {
    for (const timer of timers) clearTimeout(timer.id);
  }
  activeDistractions.clear();
  distractionLayer.replaceChildren();
  window.dispatchEvent(new Event("distraction:change"));
}
