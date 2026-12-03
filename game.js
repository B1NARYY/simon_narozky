(() => {
  "use strict";

  const TARGET_SCORE = 21;
  const BEST_SCORE_KEY = "simon21-best-score";
  // The supplied artwork has transparent margins; crop them to match the visible vape pen.
  const PIPE_SOURCE = { x: 369, y: 63, width: 64, height: 783 };
  const canvas = document.querySelector("#game-canvas");
  const context = canvas.getContext("2d");
  const stage = document.querySelector("#game-stage");
  const screenLayer = document.querySelector("#screen-layer");
  const scoreLabel = document.querySelector("#score-label");
  const progressBar = document.querySelector(".progress-track");
  const progressFill = document.querySelector("#progress-fill");
  const finalScoreLabel = document.querySelector("#final-score");
  const bestScoreLabel = document.querySelector("#best-score");
  const calendarStatus = document.querySelector("#calendar-status");
  const confettiLayer = document.querySelector("#confetti-layer");

  const playerImage = new Image();
  playerImage.src = "assets/player.png";
  const pipeImage = new Image();
  pipeImage.src = "assets/pipe.png";

  const game = {
    width: 0,
    height: 0,
    dpr: 1,
    state: "start",
    score: 0,
    best: loadBestScore(),
    bird: { x: 0, y: 0, velocity: 0, radius: 16 },
    pipes: [],
    particles: [],
    scenery: [],
    elapsed: 0,
    lastFrame: 0,
    animationId: 0
  };

  function loadBestScore() {
    try {
      return Number.parseInt(localStorage.getItem(BEST_SCORE_KEY) || "0", 10) || 0;
    } catch (error) {
      console.warn("Nejlepší skóre se nepodařilo načíst.", error);
      return 0;
    }
  }

  function saveBestScore() {
    try {
      localStorage.setItem(BEST_SCORE_KEY, String(game.best));
    } catch (error) {
      console.warn("Nejlepší skóre se nepodařilo uložit.", error);
    }
  }

  function setScreen(name) {
    stage.classList.toggle("gift-open", name === "gift");
    for (const panel of screenLayer.querySelectorAll("[data-screen]")) {
      panel.hidden = panel.dataset.screen !== name;
    }
  }

  function updateHud() {
    scoreLabel.textContent = `${game.score} / ${TARGET_SCORE}`;
    progressBar.setAttribute("aria-valuenow", String(game.score));
    progressFill.style.width = `${(game.score / TARGET_SCORE) * 100}%`;
  }

  function resizeCanvas() {
    const bounds = stage.getBoundingClientRect();
    const newWidth = bounds.width;
    const newHeight = bounds.height;
    if (!newWidth || !newHeight || (newWidth === game.width && newHeight === game.height)) return;

    const oldWidth = game.width;
    const oldHeight = game.height;
    game.width = newWidth;
    game.height = newHeight;
    game.dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(game.width * game.dpr);
    canvas.height = Math.round(game.height * game.dpr);
    context.setTransform(game.dpr, 0, 0, game.dpr, 0, 0);

    if (oldWidth && oldHeight) {
      const scaleX = game.width / oldWidth;
      const scaleY = game.height / oldHeight;
      game.bird.x *= scaleX;
      game.bird.y *= scaleY;
      game.bird.radius = game.height * 0.028;
      game.bird.velocity *= scaleY;
      for (const pipe of game.pipes) {
        pipe.x *= scaleX;
        pipe.gapY *= scaleY;
        pipe.gap *= scaleY;
      }
      for (const particle of game.particles) {
        particle.x *= scaleX;
        particle.y *= scaleY;
        particle.velocityX *= scaleX;
        particle.velocityY *= scaleY;
        particle.radius *= scaleY;
      }
    } else {
      game.bird.radius = game.height * 0.028;
      resetBird();
    }
    createScenery();
  }

  function createScenery() {
    const count = Math.ceil(game.width / 38) + 2;
    game.scenery = Array.from({ length: count }, (_, index) => ({
      x: index * 38,
      width: 20 + Math.random() * 22,
      height: game.height * (0.07 + Math.random() * 0.12),
      light: Math.random() > 0.56
    }));
  }

  function resetBird() {
    game.bird.x = game.width * 0.27;
    game.bird.y = game.height * 0.48;
    game.bird.velocity = 0;
  }

  function pipeGap() {
    return game.height * 0.42;
  }

  function pipeSpacing() {
    return game.height * 0.47;
  }

  function addPipe(x) {
    const gap = pipeGap();
    const margin = game.height * 0.09;
    const minTop = margin;
    const maxTop = game.height - margin - gap;
    const available = Math.max(0, maxTop - minTop);
    game.pipes.push({
      x,
      gapY: minTop + Math.random() * available,
      gap,
      passed: false
    });
  }

  function resetGame() {
    game.score = 0;
    game.pipes = [];
    game.particles = [];
    game.elapsed = 0;
    resetBird();
    addPipe(game.width + game.height * 0.2);
    updateHud();
  }

  function startGame() {
    resetGame();
    game.state = "playing";
    setScreen(null);
    game.lastFrame = performance.now();
    if (!game.animationId) game.animationId = requestAnimationFrame(gameLoop);
    flap();
  }

  function flap() {
    if (game.state !== "playing") return;
    game.bird.velocity = -game.height * 0.0083;
    spawnJumpParticles();
    vibrate(15);
  }

  function vibrate(pattern) {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  }

  function spawnJumpParticles() {
    for (let index = 0; index < 5; index += 1) {
      const lifetime = 18 + Math.random() * 12;
      game.particles.push({
        x: game.bird.x - game.bird.radius * 0.6,
        y: game.bird.y + game.bird.radius * 0.35,
        velocityX: -game.width * (0.001 + Math.random() * 0.001),
        velocityY: game.height * (Math.random() * 0.002),
        radius: game.height * (0.0025 + Math.random() * 0.002),
        lifetime,
        remaining: lifetime,
        color: index % 2 === 0 ? "#FFE600" : "#FFF4A3"
      });
    }
  }

  function updateParticles(deltaFrames) {
    for (const particle of game.particles) {
      particle.x += particle.velocityX * deltaFrames;
      particle.y += particle.velocityY * deltaFrames;
      particle.velocityY += game.height * 0.000025 * deltaFrames;
      particle.remaining -= deltaFrames;
    }
    game.particles = game.particles.filter((particle) => particle.remaining > 0);
  }

  function drawParticles() {
    context.save();
    for (const particle of game.particles) {
      context.globalAlpha = particle.remaining / particle.lifetime;
      context.fillStyle = particle.color;
      context.shadowColor = particle.color;
      context.shadowBlur = 7;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function endGame() {
    if (game.state !== "playing") return;
    game.state = "gameover";
    vibrate([100, 50, 200]);
    finalScoreLabel.textContent = String(game.score);
    bestScoreLabel.textContent = String(game.best);
    setScreen("gameover");
  }

  function winGame() {
    if (game.state !== "playing") return;
    game.state = "victory";
    vibrate([100, 50, 200]);
    setScreen("victory");
    celebrate(["#FFE600", "#FFF4A3", "#D7A900", "#FFFFFF"]);
  }

  function revealGift() {
    game.state = "gift";
    setScreen("gift");
    celebrate(["#FFE600", "#FFD447", "#FFF4A3", "#C99B00"]);
  }

  function escapeCalendarText(value) {
    return value
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }

  function downloadCalendarEvent() {
    let downloadUrl;
    try {
      const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const event = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Simonova 21 mise//CZ",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:simonova-21-${Date.now()}@local`,
        `DTSTAMP:${timestamp}`,
        "DTSTART:20270423T170000Z",
        "DTEND:20270423T220000Z",
        `SUMMARY:${escapeCalendarText("DANZ HUN – BIZI TOUR 2027 PRAHA")}`,
        `LOCATION:${escapeCalendarText("ROXY, Praha")}`,
        `DESCRIPTION:${escapeCalendarText("Koncert v ROXY Praha. 2 vstupenky.")}`,
        "END:VEVENT",
        "END:VCALENDAR",
        ""
      ].join("\r\n");
      const blob = new Blob([event], { type: "text/calendar;charset=utf-8" });
      downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "danz-hun-bizi-tour-2027-praha.ics";
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      calendarStatus.textContent = "Stahování události do kalendáře bylo zahájeno.";
    } catch (error) {
      console.error("Soubor kalendáře se nepodařilo vytvořit.", error);
      calendarStatus.textContent = "Soubor se nepodařilo vytvořit. Zkus to prosím znovu.";
    } finally {
      if (downloadUrl) {
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
      }
    }
  }

  function celebrate(colors) {
    if (typeof window.confetti === "function") {
      window.confetti({
        particleCount: 150,
        spread: 90,
        origin: { y: 0.62 },
        colors,
        scalar: 1.05
      });
      window.confetti({
        particleCount: 80,
        spread: 120,
        startVelocity: 35,
        origin: { y: 0.68 },
        colors
      });
      return;
    }

    for (let index = 0; index < 85; index += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[index % colors.length];
      piece.style.setProperty("--drift", `${Math.random() * 180 - 90}px`);
      piece.style.setProperty("--fall-duration", `${2.4 + Math.random() * 2.4}s`);
      confettiLayer.append(piece);
      window.setTimeout(() => piece.remove(), 5000);
    }
  }

  function pipeSize(height) {
    if (!pipeImage.complete || !pipeImage.naturalWidth || !pipeImage.naturalHeight) {
      return { width: game.height * 0.08, height };
    }
    const scaleX = pipeImage.naturalWidth / 800;
    const scaleY = pipeImage.naturalHeight / 900;
    const ratio = (PIPE_SOURCE.width * scaleX) / (PIPE_SOURCE.height * scaleY);
    return { width: height * ratio, height };
  }

  function drawFallbackPipe(x, y, width, height, top) {
    const gradient = context.createLinearGradient(x, 0, x + width, 0);
    gradient.addColorStop(0, "#208d54");
    gradient.addColorStop(0.45, "#69ed8d");
    gradient.addColorStop(1, "#176740");
    context.fillStyle = gradient;
    context.fillRect(x, y, width, height);
    const capHeight = Math.min(18, height * 0.16);
    context.fillStyle = "#83ff9f";
    context.fillRect(x - 5, top ? 0 : y, width + 10, capHeight);
    context.fillStyle = "rgba(0, 0, 0, 0.22)";
    context.fillRect(x + width * 0.72, y, Math.max(2, width * 0.1), height);
  }

  function drawPipe(pipe, top) {
    const topHeight = Math.max(0, pipe.gapY);
    const bottomY = pipe.gapY + pipe.gap;
    const height = top ? topHeight : Math.max(0, game.height - bottomY);
    const size = pipeSize(height);
    const x = pipe.x;
    const y = top ? 0 : bottomY;

    if (pipeImage.complete && pipeImage.naturalWidth) {
      const sourceX = PIPE_SOURCE.x * (pipeImage.naturalWidth / 800);
      const sourceY = PIPE_SOURCE.y * (pipeImage.naturalHeight / 900);
      const sourceWidth = PIPE_SOURCE.width * (pipeImage.naturalWidth / 800);
      const sourceHeight = PIPE_SOURCE.height * (pipeImage.naturalHeight / 900);
      context.save();
      if (top) {
        context.translate(x + size.width / 2, height / 2);
        context.rotate(Math.PI);
        context.drawImage(
          pipeImage,
          sourceX,
          sourceY,
          sourceWidth,
          sourceHeight,
          -size.width / 2,
          -height / 2,
          size.width,
          height
        );
      } else {
        context.drawImage(
          pipeImage,
          sourceX,
          sourceY,
          sourceWidth,
          sourceHeight,
          x,
          y,
          size.width,
          height
        );
      }
      context.restore();
    } else {
      drawFallbackPipe(x, y, size.width, height, top);
    }
    return { x, y, width: size.width, height };
  }

  function drawBackground(deltaFrames) {
    const gradient = context.createLinearGradient(0, 0, 0, game.height);
    gradient.addColorStop(0, "#10121f");
    gradient.addColorStop(0.6, "#171523");
    gradient.addColorStop(1, "#101014");
    context.fillStyle = gradient;
    context.fillRect(0, 0, game.width, game.height);

    const glow = context.createRadialGradient(
      game.width * 0.5,
      game.height * 0.72,
      4,
      game.width * 0.5,
      game.height * 0.72,
      game.width * 0.78
    );
    glow.addColorStop(0, "rgba(100, 52, 94, 0.17)");
    glow.addColorStop(1, "rgba(12, 12, 18, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, game.width, game.height);

    game.elapsed += deltaFrames;
    for (let index = 0; index < game.scenery.length; index += 1) {
      const building = game.scenery[index];
      const y = game.height - building.height;
      context.fillStyle = index % 2 ? "rgba(8, 9, 15, 0.55)" : "rgba(12, 11, 18, 0.8)";
      context.fillRect(building.x, y, building.width, building.height);
      if (building.light) {
        const flicker = 0.24 + (Math.sin(game.elapsed * 0.035 + index) + 1) * 0.12;
        context.fillStyle = `rgba(255, 230, 0, ${flicker})`;
        context.fillRect(building.x + 7, y + 12, 3, 3);
        context.fillRect(building.x + 16, y + 25, 2, 2);
      }
    }

    for (let index = 0; index < 22; index += 1) {
      const x = (index * 97 + game.elapsed * (0.18 + (index % 4) * 0.05)) % game.width;
      const y = (index * 67 + Math.sin(game.elapsed * 0.018 + index) * 12) % (game.height * 0.82);
      const alpha = 0.18 + (Math.sin(game.elapsed * 0.04 + index) + 1) * 0.18;
      context.fillStyle = index % 3 === 0
        ? `rgba(255, 230, 0, ${alpha})`
        : `rgba(172, 129, 255, ${alpha * 0.7})`;
      context.beginPath();
      context.arc(x, y, index % 5 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBird() {
    const { x, y, radius } = game.bird;
    const angle = Math.max(-0.45, Math.min(0.65, game.bird.velocity * 0.055));
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    if (playerImage.complete && playerImage.naturalWidth) {
      const aspect = playerImage.naturalWidth / playerImage.naturalHeight;
      const width = radius * 2.5;
      const height = width / aspect;
      context.shadowColor = "rgba(255, 230, 0, 0.55)";
      context.shadowBlur = 14;
      context.drawImage(playerImage, -width / 2, -height / 2, width, height);
    } else {
      context.shadowColor = "rgba(255, 230, 0, 0.65)";
      context.shadowBlur = 18;
      context.fillStyle = "#ffe600";
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = "#15151a";
      context.beginPath();
      context.arc(radius * 0.35, -radius * 0.18, radius * 0.16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#ff8b38";
      context.beginPath();
      context.moveTo(radius * 0.72, radius * 0.04);
      context.lineTo(radius * 1.3, radius * 0.22);
      context.lineTo(radius * 0.72, radius * 0.4);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function hitTest(rect) {
    if (rect.height <= 0 || rect.width <= 0) return false;
    const insetX = rect.width * 0.075;
    const insetY = rect.height * 0.075;
    const left = rect.x + insetX;
    const right = rect.x + rect.width - insetX;
    const top = rect.y + insetY;
    const bottom = rect.y + rect.height - insetY;
    const closestX = Math.max(left, Math.min(game.bird.x, right));
    const closestY = Math.max(top, Math.min(game.bird.y, bottom));
    const dx = game.bird.x - closestX;
    const dy = game.bird.y - closestY;
    return dx * dx + dy * dy < (game.bird.radius * 0.82) ** 2;
  }

  function update(deltaFrames) {
    updateParticles(deltaFrames);
    const gravity = game.height * 0.00043;
    const speed = game.height * 0.0031;
    game.bird.velocity += gravity * deltaFrames;
    game.bird.y += game.bird.velocity * deltaFrames;

    const lastPipe = game.pipes[game.pipes.length - 1];
    if (!lastPipe) {
      addPipe(game.width + game.height * 0.2);
    } else if (lastPipe.x < game.width + pipeSpacing()) {
      addPipe(lastPipe.x + pipeSpacing());
    }

    for (const pipe of game.pipes) {
      pipe.x -= speed * deltaFrames;
      const topRect = drawPipe(pipe, true);
      const bottomRect = drawPipe(pipe, false);
      if (hitTest(topRect) || hitTest(bottomRect)) {
        endGame();
        return;
      }
      if (!pipe.passed && pipe.x + Math.max(topRect.width, bottomRect.width) < game.bird.x) {
        pipe.passed = true;
        game.score += 1;
        if (game.score > game.best) {
          game.best = game.score;
          saveBestScore();
        }
        updateHud();
        if (game.score >= TARGET_SCORE) {
          winGame();
          return;
        }
      }
    }
    game.pipes = game.pipes.filter((pipe) => pipe.x + game.height * 0.1 > 0);

    if (game.bird.y - game.bird.radius < 0 || game.bird.y + game.bird.radius > game.height) {
      endGame();
    }
  }

  function render(deltaFrames) {
    drawBackground(deltaFrames);
    for (const pipe of game.pipes) {
      drawPipe(pipe, true);
      drawPipe(pipe, false);
    }
    drawParticles();
    drawBird();
  }

  function gameLoop(timestamp) {
    game.animationId = 0;
    const delta = Math.min((timestamp - game.lastFrame) / 1000, 0.05);
    game.lastFrame = timestamp;
    const deltaFrames = delta * 60;

    if (game.state === "playing") {
      update(deltaFrames);
    } else if (game.state === "start") {
      game.elapsed += deltaFrames;
      game.bird.y = game.height * 0.48 + Math.sin(game.elapsed * 0.04) * game.height * 0.009;
    }
    render(deltaFrames);

    if (game.state === "playing" || game.state === "start") {
      game.animationId = requestAnimationFrame(gameLoop);
    }
  }

  function handleCanvasPointer(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    if (game.state === "playing") flap();
    else if (game.state === "start") startGame();
  }

  document.querySelector("#start-button").addEventListener("click", startGame);
  document.querySelector("#restart-button").addEventListener("click", startGame);
  document.querySelector("#gift-button").addEventListener("click", revealGift);
  document.querySelector("#calendar-button").addEventListener("click", downloadCalendarEvent);
  canvas.addEventListener("pointerdown", handleCanvasPointer, { passive: false });
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Space" && event.code !== "ArrowUp") return;
    if (event.target instanceof HTMLElement && event.target.closest("button, a, input, textarea, select")) return;
    event.preventDefault();
    if (game.state === "start") startGame();
    else flap();
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(resizeCanvas).observe(stage);
  }
  window.addEventListener("resize", resizeCanvas);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  bestScoreLabel.textContent = String(game.best);
  updateHud();
  game.animationId = requestAnimationFrame(gameLoop);
})();
