(() => {
  const crt = document.querySelector(".crt");
  const grain = document.createElement("canvas");
  grain.width = grain.height = 64;
  const context = grain.getContext("2d");
  if (!context) return;

  // 一次產生靜態顆粒，疊在 CRT 圓點下方，避免每幀重繪或閃爍。
  const tile = context.createImageData(grain.width, grain.height);
  for (let i = 3; i < tile.data.length; i += 4) {
    tile.data[i] = Math.floor(Math.random() * 96);
  }
  context.putImageData(tile, 0, 0);
  crt.style.setProperty("--crt-grain", `url("${grain.toDataURL()}")`);
})();

const countdownEffect = (() => {
  const body = document.body;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 3;
  const soundStart = 6;
  let countdownStarted = false;

  function reset() {
    stopGameSound("countdown");
    countdownStarted = false;
    body.classList.remove("countdown-pressure");
    body.style.removeProperty("--countdown-shade");
    body.style.removeProperty("--countdown-scale");
    body.style.removeProperty("--countdown-tilt");
  }

  function update(remaining, visualEffectStrength) {
    if (remaining <= 0) {
      reset();
      return;
    }
    // 音檔從剩六秒開始播放，畫面仍在最後三秒加強。
    if (!countdownStarted && remaining <= soundStart) {
      countdownStarted = true;
      playGameSound("countdown");
    }
    if (remaining > duration) return;

    const elapsed = duration - remaining;
    const progress = elapsed / duration;
    const pressure = progress * progress * (3 - 2 * progress);
    const cycle = elapsed * (1.15 + 0.65 * progress);
    const phase = cycle % 1;
    const angle = 2 * Math.PI * phase;
    const pulse = ((1 + Math.cos(angle)) / 2) ** 10 +
      0.45 * ((1 + Math.cos(angle - Math.PI / 2)) / 2) ** 18;

    const visualPressure = pressure * visualEffectStrength;
    const zoom = visualPressure * (0.056 + 0.022 * pulse);
    body.classList.add("countdown-pressure");
    body.style.setProperty("--countdown-shade", visualPressure * 0.86);
    body.style.setProperty("--countdown-scale", reducedMotion.matches ? 1 : 1 + zoom);
    body.style.setProperty("--countdown-tilt", `${reducedMotion.matches ? 0 : -3 * visualPressure}deg`);
  }

  return { update, reset };
})();

const errorSignal = (() => {
  const canvas = document.getElementById("error-noise");
  const context = canvas.getContext("2d", { alpha: false });
  const pixels = context?.createImageData(canvas.width, canvas.height);
  const red = document.getElementById("error-red-offset");
  const blue = document.getElementById("error-blue-offset");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let nextFrame = 0;

  function drawNoise() {
    // 每幀重新產生灰階雜點，並隨機改變橫條的位置、厚度和亮度。
    const rows = new Float32Array(canvas.height);
    for (let band = 0; band < 6; band++) {
      const start = Math.floor(Math.random() * canvas.height);
      const end = Math.min(canvas.height, start + 1 + Math.floor(Math.random() * 12));
      rows.fill((Math.random() - 0.4) * 140, start, end);
    }
    const data = pixels.data;
    for (let y = 0, i = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++, i += 4) {
        const gray = Math.random() * 255 + rows[y];
        data[i] = data[i + 1] = data[i + 2] = gray;
        data[i + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
  }

  function reset() {
    canvas.hidden = true;
    document.body.classList.remove("error-rgb");
    nextFrame = 0;
  }

  function update(remaining, strength) {
    const final = remaining > 0 && remaining <= 5;
    const burst = [15, 9].some((second) => remaining <= second && remaining > second - 0.75);
    if ((!final && !burst) || strength <= 0) {
      reset();
      return;
    }

    const pressure = final ? 1 - remaining / 5 : 0;
    if (pixels) {
      const now = performance.now();
      if (canvas.hidden || (!reducedMotion.matches && now >= nextFrame)) {
        drawNoise();
        nextFrame = now + 80;
      }
      canvas.hidden = false;
      canvas.style.opacity = (final ? 0.16 + 0.32 * pressure : 0.26) * strength;
    }
    document.body.classList.toggle("error-rgb", final);
    if (final) {
      const offset = (1 + 9 * pressure) * strength;
      red.setAttribute("dx", offset);
      blue.setAttribute("dx", -offset);
    }
  }

  return { update, reset };
})();
