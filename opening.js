"use strict";

{
  const opening = document.getElementById("opening");
  const comic = document.getElementById("intro-comic");
  const percent = document.getElementById("opening-percent");
  const welcome = document.getElementById("welcome");
  const skip = document.getElementById("skip-opening");
  const startButton = document.getElementById("start");
  const lines = Array.from(welcome.querySelectorAll("[data-type-line]"), (element) => ({
    element,
    characters: Array.from(element.textContent),
    text: element.textContent,
  }));
  let introTimer;
  let progressFrame;
  let lineIndex = 0;
  let characterIndex = 0;
  let cancelComic;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // 首頁文字顯示完畢後，開放開始遊戲。
  function finishOpening() {
    for (const { element, text } of lines) {
      element.textContent = text;
      element.classList.remove("typing-cursor");
    }
    startButton.hidden = false;
    startButton.focus({ preventScroll: true });
  }

  // 結束開機與漫畫，接著顯示首頁文字。
  function showWelcome(animateTyping) {
    clearTimeout(introTimer);
    cancelAnimationFrame(progressFrame);
    opening.hidden = true;
    cancelComic?.();
    skip.hidden = true;
    welcome.classList.remove("welcome-opening");
    if (animateTyping) typeNextCharacter();
    else finishOpening();
  }

  function typeNextCharacter() {
    const { element, characters } = lines[lineIndex];
    element.classList.add("typing-cursor");
    element.textContent = characters.slice(0, ++characterIndex).join("");
    if (characterIndex < characters.length) {
      introTimer = setTimeout(typeNextCharacter, 48);
      return;
    }
    introTimer = setTimeout(() => {
      element.classList.remove("typing-cursor");
      characterIndex = 0;
      lineIndex++;
      if (lineIndex === lines.length) finishOpening();
      else typeNextCharacter();
    }, 340);
  }

  // 開機畫面結束後才顯示漫畫。
  function startOpening() {
    if (reducedMotion.matches) {
      showComic();
      return;
    }
    const progressMs = 5000;
    const openingMs = progressMs + 450;
    const startedAt = performance.now();

    function updateProgress(now) {
      const progress = Math.min(100, Math.floor((now - startedAt) / progressMs * 100));
      const label = `${progress}%`;
      if (percent.textContent !== label) percent.textContent = label;
      if (progress < 100) progressFrame = requestAnimationFrame(updateProgress);
    }

    progressFrame = requestAnimationFrame(updateProgress);
    opening.style.setProperty("--opening-duration", `${openingMs}ms`);
    opening.hidden = false;
    skip.focus({ preventScroll: true });
    introTimer = setTimeout(() => {
      cancelAnimationFrame(progressFrame);
      opening.hidden = true;
      showComic();
    }, openingMs);
  }

  skip.onclick = () => {
    showWelcome(true);
  };

  function showComic() {
    cancelComic = playComic(comic, "開場漫畫", 7, (page) => `intro_${page}.png`,
      () => showWelcome(!reducedMotion.matches));
    skip.focus({ preventScroll: true });
  }

  startButton.hidden = true;
  welcome.classList.add("welcome-opening");
  for (const { element } of lines) element.textContent = "";
  skip.hidden = false;
  startOpening();
}
