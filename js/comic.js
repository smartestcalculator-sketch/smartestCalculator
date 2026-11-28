"use strict";

function playComic(comic, label, pageCount, pageSource, onFinish) {
  const image = comic.querySelector("img");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let cancelled = false;
  let animation;
  let timer;

  function stop() {
    cancelled = true;
    clearTimeout(timer);
    animation?.cancel();
    comic.hidden = true;
  }

  async function fade(from, to) {
    if (!reducedMotion.matches) {
      animation = image.animate([{ opacity: from }, { opacity: to }], {
        duration: 450,
        easing: "ease-in-out",
        fill: "forwards",
      });
      await animation.finished.catch(() => {});
    }
    if (cancelled) return;
    image.style.opacity = to;
    animation?.cancel();
    animation = undefined;
  }

  async function showPage(page) {
    image.style.opacity = "0";
    image.src = pageSource(page);
    image.alt = `${label}，第 ${page} 張，共 ${pageCount} 張`;
    // 顯示目前這張時，先載入下一張以縮短翻頁等待。
    if (page < pageCount) new Image().src = pageSource(page + 1);
    await image.decode().catch(() => {});
    if (cancelled) return;
    await fade(0, 1);
    if (cancelled) return;

    // 每張完整顯示三秒，最後一張淡出後再進入下一個畫面。
    timer = setTimeout(async () => {
      await fade(1, 0);
      if (cancelled) return;
      if (page < pageCount) showPage(page + 1);
      else {
        stop();
        onFinish();
      }
    }, 3000);
  }

  comic.hidden = false;
  showPage(1);
  return stop;
}
