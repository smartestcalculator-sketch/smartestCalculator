"use strict";
// 可調整設定：每題秒數、結局門檻、題庫。
const CONFIG = {
  seconds: 10,
  retakeSeconds: 60,
  passRate: 0.7,
  readingCharacterMs: 140,
  readingCuePauseMs: 1500,
  readingHoldMs: 1200,
  dialogueMs: 3000,
  gradingMs: 3200,
  soundBoost: 3.5,
};
const QUESTIONS = [
  { text: "18 + 24 ÷ 4 = ?", answer: 24, explain: "18 + 6 = 24。" },
  { text: "404 − 4 × 6 = ?", answer: 380, explain: "404 − 24 = 380。" },
  { text: "4x − 8 = 56，x = ?", answer: 16, explain: "64 ÷ 4 = 16。" },
  { text: "87 ÷ 29 + 12 = ?", answer: 15, explain: "3 + 12 = 15。" },
  { text: "直角三角形兩股是 9 和 12，斜邊長是多少？", answer: 15, explain: "√(9² + 12²) = 15。" },
  { text: "3 + 1/8 = ?（可輸入分數）", answer: 25 / 8, explain: "24/8 + 1/8 = 25/8。" },
  { text: "三角形兩內角是 48° 和 72°，第三角幾度？", answer: 60, explain: "180 − 48 − 72 = 60。" },
  { text: "67 + 28 − 6 = ?", answer: 89, explain: "95 − 6 = 89。" },
  { text: "長方形長 12、寬 8，周長是多少？", answer: 40, explain: "2 × (12 + 8) = 40。" },
  { text: "5x + 12 = 82，x = ?", answer: 14, explain: "70 ÷ 5 = 14。" },
];
// 補考單獨評分，不計入原本的十題。
const RETAKE_QUESTION = {
  text: "求 ∫₀¹ x⁴(ln x)⁴ dx 的值，請輸入分數。",
  answer: 24 / 3125,
  explain: "設 t = −ln x，原式化為 ∫₀^∞ t⁴e⁻⁵ᵗ dt。分部積分四次得 4! / 5⁵ = 24/3125。",
};
const $ = (id) => document.getElementById(id);
const ENGLISH_QUESTIONS = [
  { image: "lay.webp", word: "__y", answer: "la" },
  { image: "beach", word: "b__ch", answer: "ea" },
  { image: "apple.webp", word: "___le", answer: "app" },
  { image: "singer.webp", word: "___ger", answer: "sin" },
  { choices: ["marry christmas", "merry christmas"], answer: "merry christmas" },
];
let englishIndex = 0;
let takingEnglish = false;
let state = "welcome",
  index = 0,
  results = [],
  deadline = 0,
  frame = 0,
  transition = 0,
  dialogueTimeout = 0,
  impatient = false,
  takingRetake = false,
  soundOn = true,
  soundVolume = 1,
  visualEffectStrength = 1,
  audio,
  gameAudioOutput,
  masterVolume;
// 對話更新時重新計時，避免上一句的計時器清掉新台詞。
function speak(text, dialogue = $("dialogue")) {
  clearTimeout(dialogueTimeout);
  dialogue.textContent = text;
  if (text) {
    dialogueTimeout = setTimeout(() => {
      dialogue.textContent = "";
    }, CONFIG.dialogueMs);
  }
}

function show(id) {
  if (id !== "game") speak("");
  for (const name of ["welcome", "game", "grading", "retake", "ending", "english-complete", "christmas"])
    $(name).hidden = name !== id;
  document.body.classList.remove("danger");
}
function enableGameAudio() {
  if (!soundOn) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (!gameAudioOutput) {
      // 多個聲音同時播放時，壓低疊加的音量峰值。
      const compressor = audio.createDynamicsCompressor();
      compressor.threshold.value = -3;
      compressor.knee.value = 0;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.003;
      masterVolume = audio.createGain();
      masterVolume.gain.value = soundVolume * CONFIG.soundBoost;
      masterVolume.connect(compressor).connect(audio.destination);
      gameAudioOutput = masterVolume;
    }
    audio.resume().catch(() => {});
    prepareGameSounds(audio);
  } catch {}
}
function tone(freq = 220, duration = 0.12, delay = 0) {
  if (!soundOn || !gameAudioOutput) return;
  try {
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    const start = audio.currentTime + delay;
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.38, start);
    gain.gain.exponentialRampToValueAtTime(0.006, start + duration);
    osc.connect(gain).connect(gameAudioOutput);
    osc.start(start);
    osc.stop(start + duration);
  } catch {}
}
function reaction(kind, animationKind = kind) {
  document.body.dataset.reaction = kind;
  window.robotReaction = kind;

  window.dispatchEvent(
    new CustomEvent("robot:reaction", {
      detail: { kind: animationKind },
    })
  );
}
function start() {
  clearTimeout(transition);
  resetDistractions();
  cancelAnimationFrame(frame);
  index = 0;
  results = [];
  takingRetake = false;
  takingEnglish = false;
  $("system").textContent = "CALCULATION IN PROGRESS";
  show("game");
  enableGameAudio();
  tone(260, 0.3);
  next();
}
function setPhase(phase) {
  if (document.body.classList.contains("thought-jumping")) {
    document.body.classList.remove("thought-jumping");
    resumeDistractionVisuals();
  }
  $("thought").hidden = phase !== "answering";
  // 補考讀題結束後才顯示圖片與標語。
  $("retake-art").hidden = !takingRetake || phase !== "answering";
  if (phase !== "answering") {
    cancelPendingAnswerDistraction();
    countdownEffect.reset();
    errorSignal.reset();
  }
  state = phase;
  document.body.dataset.phase = phase;
}

function setAnswerEnabled(enabled) {
  $("answer").disabled = !enabled;
  $("submit").disabled = !enabled;
  $("calculator-toggle").hidden = !enabled || takingEnglish;
  if (!enabled) setCalculatorOpen(false);
}

// 小羅不耐煩時優先顯示水滴，否則依答案欄是否含有數字切換。
function updateThought() {
  if (document.body.classList.contains("thought-jumping")) return;
  const thought = $("thought");
  const number = state === "reading" || state === "answering" ? activeDistractionNumber() : undefined;
  thought.hidden = state !== "answering" && number === undefined;
  if (number !== undefined) {
    $("insight-number").textContent = number;
    thought.dataset.mode = "insight";
    return;
  }
  thought.dataset.mode = impatient ? "impatient" :
    (takingEnglish ? /[a-z]/i : /[0-9]/).test($("answer").value) ? "typing" : "thinking";
}
window.addEventListener("distraction:change", updateThought);

function next() {
  $("answer-form").hidden = false;
  $("answer").inputMode = "decimal";
  $("answer").maxLength = 24;
  $("english-image").hidden = true;
  $("english-options").hidden = true;
  document.body.classList.remove("danger");
  setPhase("reading");
  impatient = false;
  reaction("idle");
  setAnswerEnabled(false);
  $("answer").value = "";
  $("answer-warning").textContent = "";
  $("progress-label").textContent = takingRetake ? "補考" : "HOMEWORK";
  $("progress").textContent =
    takingRetake ? "01 / 01" : `${String(index + 1).padStart(2, "0")} / ${QUESTIONS.length}`;
  $("time").textContent = "—";
  $("timer-bar").style.width = "100%";
  speak("");
  $("mood").textContent = "小羅：正在出題";

  const question = $("question");
  const { text } = takingRetake ? RETAKE_QUESTION : QUESTIONS[index];
  const distractionCues = beginDistractionRound(text);
  question.setAttribute("aria-label", text);
  const characters = Array.from(text, (character) => {
    const span = document.createElement("span");
    span.textContent = character;
    span.classList.add("question-character");
    span.setAttribute("aria-hidden", "true");
    return span;
  });
  const content = [];
  const cueGroups = new Map();
  let cursor = 0;
  for (const [end, number] of distractionCues) {
    const start = end - number.length;
    const group = document.createElement("span");
    group.classList.add("question-number");
    cueGroups.set(end, group);
    group.replaceChildren(...characters.slice(start, end));
    content.push(...characters.slice(cursor, start), group);
    cursor = end;
  }
  question.replaceChildren(...content, ...characters.slice(cursor));

  let read = 0;
  function revealNext() {
    characters[read++].classList.add("read-character");
    const number = distractionCues.get(read);
    // 完整顯示觸發數字後先停頓；67 保留原本事件，但照常逐字顯示。
    if (number && number !== "67") {
      const cue = cueGroups.get(read);
      cue.classList.add("question-number-emphasis");
      // 思考框在停頓期間完成跳躍，結束後播放事件並繼續出題。
      const thought = $("thought");
      $("insight-number").textContent = number;
      thought.style.setProperty("--thought-jump-duration", `${CONFIG.readingCuePauseMs}ms`);
      thought.dataset.mode = "insight";
      thought.hidden = false;
      document.body.classList.add("thought-jumping");
      pauseDistractionVisuals();
      transition = setTimeout(() => {
        cue.classList.remove("question-number-emphasis");
        document.body.classList.remove("thought-jumping");
        resumeDistractionVisuals();
        showDistraction(number);
        updateThought();
        if (read < characters.length) revealNext();
        else continueReading();
      }, CONFIG.readingCuePauseMs);
      return;
    }
    if (number) showDistraction(number);
    continueReading();
  }

  function continueReading() {
    transition = setTimeout(
      read < characters.length ? revealNext : beginAnswer,
      read < characters.length ? CONFIG.readingCharacterMs : CONFIG.readingHoldMs,
    );
  }

  revealNext();
}

function beginAnswer() {
  speak("");
  setPhase("answering");
  updateThought();
  setAnswerEnabled(true);
  $("mood").textContent = takingEnglish ? "小羅：等待作答" : "小羅：等待運算";
  deadline = performance.now() + (takingRetake ? CONFIG.retakeSeconds : CONFIG.seconds) * 1000;
  if ($("answer-form").hidden) $("english-options").firstElementChild.focus();
  else $("answer").focus();
  tick();
}
function tick() {
  if (state !== "answering") return;
  const remaining = Math.max(0, (deadline - performance.now()) / 1000);
  const seconds = takingRetake ? CONFIG.retakeSeconds : CONFIG.seconds;
  if (!takingEnglish) replayQuestionDistractions(seconds - remaining, remaining);
  updateAnswerTimer(remaining, seconds, $("time"), $("timer-bar"));
  if (remaining <= 0) {
    if (takingEnglish) checkEnglishAnswer("", true);
    else finishAnswer(true);
    return;
  }
  countdownEffect.update(remaining, visualEffectStrength);
  if (error404Triggered) errorSignal.update(remaining, visualEffectStrength);
  frame = requestAnimationFrame(tick);
}
// 數學和英文作業共用倒數顯示與小羅的不耐煩反應。
function updateAnswerTimer(remaining, seconds, time, bar) {
  // 剩餘時間大於零時，避免四捨五入提前顯示 0.0。
  time.textContent = `${(Math.ceil(remaining * 10) / 10).toFixed(1)} 秒`;
  bar.style.width = `${(remaining / seconds) * 100}%`;
  if (remaining <= 7 && !impatient) {
    impatient = true;
    if (state === "answering") updateThought();
    reaction("angry");
    $("mood").textContent = "小羅：開始不耐煩";
    document.body.classList.add("danger");
    // 三聲逐漸升高的短音，最後一聲拉長，提示玩家時間快到了。
    if (remaining > 0) {
      tone(220, 0.12);
      tone(262, 0.12, 0.14);
      tone(370, 0.28, 0.28);
    }
  }
}
function parseAnswer(raw) {
  const s = raw.trim().replaceAll("−", "-").replaceAll("／", "/");
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return Number(s);
  const match = s.match(
    /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\/\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/,
  );
  return match && Number(match[2]) !== 0
    ? Number(match[1]) / Number(match[2])
    : NaN;
}
function finishAnswer(timeout = false) {
  if (state !== "answering") return;
  if (!timeout && performance.now() >= deadline) {
    finishAnswer(true);
    return;
  }
  const raw = $("answer").value;
  const value = parseAnswer(raw);
  if (!timeout && !Number.isFinite(value)) {
    $("answer-warning").textContent = "請輸入數字，或像 1/2 這樣的分數。";
    return;
  }
  setPhase("reaction");
  resetDistractions();
  if (timeout) {
    $("time").textContent = "0.0 秒";
    $("timer-bar").style.width = "0%";
  }
  cancelAnimationFrame(frame);
  setAnswerEnabled(false);
  document.body.classList.remove("danger");
  if (takingRetake) {
    const correct = !timeout && Math.abs(value - RETAKE_QUESTION.answer) < 0.000001;
    grade({ raw: timeout ? "逾時未作答" : raw, correct, timeout });
    return;
  }
  const correct =
    !timeout && Math.abs(value - QUESTIONS[index].answer) < 0.0001;
  results.push({ raw: timeout ? "逾時未作答" : raw, correct, timeout });
  playAnswerReaction(correct, timeout);
  transition = setTimeout(() => {
    index++;
    if (index >= QUESTIONS.length) grade();
    else next();
  }, CONFIG.dialogueMs);
}
function playAnswerReaction(correct, timeout, dialogue = $("dialogue")) {
  if (timeout) {
    reaction("timeout");
    speak("太慢了！連這個也要想這麼久？我自己填！", dialogue);
    $("mood").textContent = "小羅：生氣";
    tone(65, 0.5);
  } else if (correct) {
    reaction("idle", "correct");
    speak("……", dialogue);
    $("mood").textContent = "小羅：繼續抄寫";
    tone(300);
  } else {
    reaction("wrong");
    speak("嗯？……是這樣算的嗎？算了，下一題。", dialogue);
    $("mood").textContent = "小羅：摸頭，感到疑惑";
    tone(155, 0.25);
  }
}
function grade(retakeResult) {
  muteDistractionSounds();
  setPhase("grading");
  reaction("away");
  show("grading");
  $("system").textContent = "HOMEWORK SUBMITTED";
  transition = setTimeout(() => {
    // 補考沿用老師批改畫面，批改完直接播放結局二。
    if (retakeResult) {
      playEndingComic(2, retakeResult);
      return;
    }
    const correct = results.filter((result) => result.correct).length;
    if (correct / QUESTIONS.length >= CONFIG.passRate) {
      playEndingComic(1);
      return;
    }
    setPhase("retake");
    show("retake");
    reaction("idle");
    $("system").textContent = "RETAKE AVAILABLE";
    $("start-retake").focus();
  }, CONFIG.gradingMs);
}
// 批改或補考結束後，先播放漫畫，再顯示原本的結局結果。
function playEndingComic(number, retakeResult) {
  setPhase("ending-comic");
  show("ending-comic");
  const pageCount = number === 1 ? 3 : 4;
  playComic($("ending-comic"), `結局 ${number} 漫畫`, pageCount, (page) => `end${number}_${page}.PNG`,
    () => end(retakeResult));
}
function end(retakeResult) {
  setPhase("ending");
  show("ending");
  const correct = results.filter((r) => r.correct).length;
  const passed = !retakeResult;
  reaction(passed ? "idle" : "discarded");
  $("ending-tag").textContent = passed
    ? "ENGLISH HOMEWORK"
    : "ENDING 02 / DISPOSED";
  $("ending-title").textContent = passed ? "小羅還有英文作業呢" : "你是個沒用的東西。";
  $("ending-story").hidden = passed;
  $("ending-story").textContent = passed
    ? ""
    : "小羅瞥了一眼你的補考卷，丟下這句話，然後闔上垃圾桶蓋。世界只剩下一片黑。";
  $("restart").textContent = passed ? "繼續幫小羅完成英文作業" : "重新啟動";
  $("restart").onclick = passed ? startEnglish : start;
  $("score").textContent =
    `批改結果：${correct} / ${QUESTIONS.length} 題正確 · 正確率 ${Math.round((correct / QUESTIONS.length) * 100)}%`;
  $("review").replaceChildren(
    ...results.map((r, i) => {
      const li = document.createElement("li");
      li.textContent = `${r.correct ? "✓" : "✕"} ${QUESTIONS[i].text} 你的答案：${r.raw}。${QUESTIONS[i].explain}`;
      return li;
    }),
  );
  if (retakeResult) {
    const item = document.createElement("li");
    const verdict = retakeResult.timeout ? "逾時" : retakeResult.correct ? "正確" : "錯誤";
    item.textContent = `補考（${verdict}）｜${RETAKE_QUESTION.text} 你的答案：${retakeResult.raw}。${RETAKE_QUESTION.explain}`;
    $("review").append(item);
  }
  $("system").textContent = passed
    ? "MATH HOMEWORK COMPLETE"
    : "CONNECTION LOST";
  tone(passed ? 440 : 55, 0.8);
}
// 用同一個監聽器處理遊戲按鈕，也支援鍵盤觸發的點擊。
document.addEventListener("click", (event) => {
  if (!event.target.closest("button:not(:disabled)")) return;
  enableGameAudio();
  playGameSound("click");
}, true);
$("start").onclick = start;
// 英文題沿用遊戲畫面，依題型切換輸入欄或選項。
function showEnglishQuestion() {
  const { image, word, answer, choices } = ENGLISH_QUESTIONS[englishIndex];
  const input = $("answer");
  const options = $("english-options");
  const art = $("english-image");
  impatient = false;
  reaction("idle");
  $("progress-label").textContent = "英文作業";
  $("progress").textContent = `${String(englishIndex + 1).padStart(2, "0")} / ${ENGLISH_QUESTIONS.length}`;
  $("question").textContent = choices ? "選出「聖誕快樂」的正確英文拼法" : word;
  $("answer-warning").textContent = "";
  $("answer-form").hidden = Boolean(choices);
  input.value = "";
  input.inputMode = "text";
  input.maxLength = answer.length;
  art.hidden = !image;
  if (image) art.src = image;
  options.hidden = !choices;
  options.replaceChildren();
  if (choices) {
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice;
      button.onclick = () => checkEnglishAnswer(choice);
      options.append(button);
    }
  }
  beginAnswer();
}

function startEnglish() {
  englishIndex = 0;
  takingEnglish = true;
  takingRetake = false;
  show("game");
  $("system").textContent = "ENGLISH HOMEWORK";
  showEnglishQuestion();
}

function checkEnglishAnswer(answer, timeout = false) {
  if (state !== "answering" || !takingEnglish) return;
  timeout ||= performance.now() >= deadline;
  const correct = !timeout && answer === ENGLISH_QUESTIONS[englishIndex].answer;
  cancelAnimationFrame(frame);
  setPhase("reaction");
  document.body.classList.remove("danger");
  setAnswerEnabled(false);
  for (const button of $("english-options").children) button.disabled = true;
  if (timeout) {
    $("time").textContent = "0.0 秒";
    $("timer-bar").style.width = "0%";
  }
  playAnswerReaction(correct, timeout);
  transition = setTimeout(() => {
    englishIndex++;
    if (englishIndex < ENGLISH_QUESTIONS.length) {
      showEnglishQuestion();
      return;
    }
    setPhase("english-complete");
    show(correct ? "christmas" : "english-complete");
    if (correct) {
      $("christmas-tree").src = "christmas-tree/index.html";
      playGameSound("christmas");
    }
    $("system").textContent = "ENGLISH HOMEWORK COMPLETE";
  }, CONFIG.dialogueMs);
}
$("start-retake").onclick = () => {
  if (state !== "retake") return;
  takingRetake = true;
  show("game");
  $("system").textContent = "RETAKE IN PROGRESS";
  enableGameAudio();
  next();
};
$("answer-form").onsubmit = (e) => {
  e.preventDefault();
  if (takingEnglish) {
    const answer = $("answer").value.trim().normalize("NFKC").toLowerCase();
    if (answer && !$("answer-form").hidden) checkEnglishAnswer(answer);
    return;
  }
  finishAnswer();
};
$("answer").oninput = (event) => {
  if (event.isComposing || state !== "answering") return;
  updateThought();
  if (takingEnglish) return;
  const value = $("answer").value;
  if (!takingRetake) queueAnswerDistractions(value);
  const unexpectedCharacters = /[^0-9+−.\s/／-]/.test(value);
  const repeatedSymbols = /[.]{2,}|[+−-]{2,}|[/／]{2,}/.test(value.replace(/\s/g, ""));
  $("answer-warning").textContent =
    unexpectedCharacters || repeatedSymbols ? "請確認輸入內容，答案應為數字。" : "";
};
// 同步更新旋鈕上的百分比和外圈刻度。
function updateDial(input) {
  const percent = `${input.value}%`;
  input.parentElement.style.setProperty("--dial-fill", percent);
  input.previousElementSibling.textContent = percent;
  input.setAttribute("aria-valuetext", percent);
  return input.valueAsNumber / 100;
}

$("fx").oninput = (event) => {
  visualEffectStrength = updateDial(event.currentTarget);
  document.documentElement.style.setProperty("--effect-strength", visualEffectStrength);
};
$("sound").oninput = (event) => {
  soundVolume = updateDial(event.currentTarget);
  const wasMuted = !soundOn;
  soundOn = soundVolume > 0;
  if (masterVolume) {
    masterVolume.gain.setTargetAtTime(soundVolume * CONFIG.soundBoost, audio.currentTime, 0.01);
  }
  setGameSoundVolume(soundVolume);
  if (!soundOn) {
    muteDistractionSounds();
    stopGameSound("click");
    stopGameSound("countdown");
    stopGameSound("christmas");
  } else if (wasMuted || audio?.state !== "running") {
    enableGameAudio();
  }
};
updateDial($("fx"));
soundVolume = updateDial($("sound"));
soundOn = soundVolume > 0;
