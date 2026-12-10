/* Beyond Work: photo selection and the shared runtime coordinator. */
(() => {
  const SPORT_COPY = {
    cn: ["\u7fbd\u6bdb\u7403", "\u6e38\u6cf3", "\u5339\u514b\u7403", "\u7f51\u7403", "\u8dd1\u6b65", "\u51b2\u6d6a", "Wargame"],
    en: ["Badminton", "Swimming", "Pickleball", "Tennis", "Running", "Surfing", "Wargame"]
  };

  const MOTION = {
    baseVelocity: 19.2,
    hoverMultiplier: 5,
    enterSeconds: 0.15,
    leaveSeconds: 0.28
  };

  let initialized = false;
  let storiesController = null;
  let travelController = null;
  let soundtrackController = null;

  function currentLanguage() {
    return localStorage.getItem("lang") === "cn" ? "cn" : "en";
  }

  function initCompanions() {
    const gallery = document.querySelector('#beyond-work .beyond-work__companions-media');
    if (!gallery) return;
    const photos = [...gallery.querySelectorAll('figure')];
    const rest = [{ angle: -3.2, scale: .924 }, { angle: 4.5, scale: .905 }, { angle: -5.2, scale: .893 }];
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    let pinned = -1, hovered = -1, focused = -1, suppressedHover = -1, lastPointer = null;
    const buttons = photos.map((photo, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'beyond-work__companion-button';
      button.setAttribute('aria-pressed', 'false');
      const image = photo.querySelector('img');
      photo.insertBefore(button, image); button.append(image);
      button.addEventListener('click', () => {
        pinned = pinned === index ? -1 : index;
        hovered = focused = -1;
        suppressedHover = pinned < 0 ? index : -1;
        render();
      });
      button.addEventListener('focus', () => {
        if (button.matches(':focus-visible')) { focused = index; render(); }
      });
      button.addEventListener('blur', () => { if (focused === index) { focused = -1; render(); } });
      return button;
    });
    function labels() {
      const cn = currentLanguage() === 'cn';
      const names = cn ? ['金毛', '孟加拉豹猫一家', '乐高旁的豹猫'] : ['Golden retriever', 'Bengal cat family', 'Bengal cat beside LEGO'];
      buttons.forEach((button, index) => {
        button.setAttribute('aria-label', cn
          ? `${pinned === index ? '还原' : '固定放大'}${names[index]}照片`
          : `${pinned === index ? 'Restore' : 'Pin enlarged'} ${names[index]} photo`);
      });
    }
    function render() {
      const selected = hovered >= 0 ? hovered : focused >= 0 ? focused : pinned;
      const width = gallery.clientWidth;
      // Geometry always starts from the unchanged layout, never a moving frame.
      const bounds = photos.map(photo => ({ x: photo.offsetLeft, y: photo.offsetTop, w: photo.offsetWidth, h: photo.offsetHeight }));
      const bottom = Math.max(gallery.clientHeight, ...bounds.map(box => box.y + box.h));
      gallery.dataset.companionSelected = selected < 0 ? 'none' : String(selected);
      gallery.dataset.companionPinned = pinned < 0 ? 'none' : String(pinned);
      photos.forEach((photo, index) => {
        const active = selected === index;
        const base = rest[index], box = bounds[index];
        let angle = base.angle, scale = base.scale, x = 0, y = 0;
        if (selected >= 0) {
          if (active) {
            angle = [-1.2, -2.4, 2.2][index];
            // Each image reaches a comparable visual footprint, including the
            // small LEGO cat; the dog no longer dominates every selected pose.
            const rad = Math.abs(angle) * Math.PI / 180;
            scale = Math.min(width * .67 / (box.w * Math.cos(rad) + box.h * Math.sin(rad)),
              bottom * .91 / (box.h * Math.cos(rad) + box.w * Math.sin(rad)));
            x = width * [.40, .57, .57][index] - box.x - box.w / 2;
            y = bottom * [.52, .43, .57][index] - box.y - box.h / 2;
          } else {
            scale *= .76;
            angle = [-7, 8, -9][index];
            x = (index === 0 ? -.055 : .045) * width;
            y = [0, -.025 * bottom, .025 * bottom][index];
          }
          const rad = Math.abs(angle) * Math.PI / 180;
          const halfW = (box.w * Math.cos(rad) + box.h * Math.sin(rad)) * scale / 2;
          const halfH = (box.h * Math.cos(rad) + box.w * Math.sin(rad)) * scale / 2;
          x = Math.max(4 + halfW - box.x - box.w / 2, Math.min(width - 4 - halfW - box.x - box.w / 2, x));
          y = Math.max(halfH - box.y - box.h / 2, Math.min(bottom - halfH - box.y - box.h / 2, y));
        }
        photo.style.setProperty('--companion-x', `${x}px`);
        photo.style.setProperty('--companion-y', `${y}px`);
        photo.style.setProperty('--companion-angle', `${angle}deg`);
        photo.style.setProperty('--companion-scale', scale);
        photo.style.zIndex = active ? '5' : String(index + 1);
        buttons[index].setAttribute('aria-pressed', String(pinned === index));
      });
      labels();
    }
    gallery.addEventListener('pointermove', event => {
      if (!finePointer.matches || event.pointerType === 'touch') return;
      // Transforming a card can fire pointerenter under a stationary pointer.
      // Only real pointer movement chooses another card, preventing hover churn.
      if (lastPointer && Math.hypot(event.clientX - lastPointer.x, event.clientY - lastPointer.y) < 1) return;
      lastPointer = { x: event.clientX, y: event.clientY };
      const index = buttons.indexOf(event.target.closest('.beyond-work__companion-button'));
      if (index < 0 || index === suppressedHover) return;
      suppressedHover = -1;
      if (hovered !== index) { hovered = index; focused = -1; render(); }
    });
    gallery.addEventListener('pointerleave', () => {
      hovered = suppressedHover = -1; lastPointer = null; render();
    });
    gallery.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      suppressedHover = hovered >= 0 ? hovered : buttons.indexOf(document.activeElement);
      pinned = hovered = focused = -1; render();
    });
    finePointer.addEventListener('change', () => { hovered = suppressedHover = -1; lastPointer = null; render(); });
    new ResizeObserver(render).observe(gallery);
    document.addEventListener('app:languagechange', labels);
    render();
  }

  function initStayMoving() {
    const sensor = document.querySelector("#beyond-work .beyond-work__ribbon");
    const canonicalGroup = sensor?.querySelector(".beyond-work__ribbon-items");
    if (!sensor || !canonicalGroup) return null;

    const track = document.createElement("div");
    track.className = "beyond-work__ribbon-track";
    sensor.insertBefore(track, canonicalGroup);
    track.append(canonicalGroup);

    canonicalGroup.querySelectorAll("[i18n]").forEach((item) => item.removeAttribute("i18n"));

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let groupWidth = 0;
    let offset = 0;
    let currentSpeed = MOTION.baseVelocity;
    let hovered = false;
    let reduced = reducedMotion.matches;
    let lastFrame = performance.now();
    let rafId = 0;
    let rebuildId = 0;
    let userPaused = false;
    let inViewport = false;
    const toggle = document.querySelector('[data-beyond-work-ribbon-toggle]');

    function updateToggle() {
      if (!toggle) return;
      toggle.hidden = reduced;
      toggle.textContent = currentLanguage() === 'cn' ? (userPaused ? '继续' : '暂停') : (userPaused ? 'Play' : 'Pause');
      toggle.setAttribute('aria-pressed', String(userPaused));
      toggle.setAttribute('aria-label', currentLanguage() === 'cn' ? (userPaused ? '继续滚动运动文字' : '暂停滚动运动文字') : (userPaused ? 'Play sports ribbon' : 'Pause sports ribbon'));
    }
    function syncMotion() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrame = performance.now();
      if (!reduced && !userPaused && inViewport && !document.hidden) rafId = requestAnimationFrame(tick);
      updateToggle();
    }

    function normalizedPhase() {
      if (!groupWidth) return 0;
      return ((-offset % groupWidth) + groupWidth) % groupWidth / groupWidth;
    }

    function applyTransform() {
      track.style.transform = `translate3d(${offset}px, 0, 0)`;
    }

    function renderLabels(language) {
      const labels = SPORT_COPY[language] || SPORT_COPY.en;
      [...canonicalGroup.children].forEach((item, index) => {
        item.textContent = labels[index] || "";
      });
    }

    function rebuildGeometry() {
      const phase = normalizedPhase();
      track.querySelectorAll("[data-beyond-work-ribbon-clone]").forEach((clone) => clone.remove());
      groupWidth = canonicalGroup.getBoundingClientRect().width;

      if (!groupWidth) return;

      if (!reduced) {
        const groupCount = Math.max(2, Math.ceil(sensor.clientWidth / groupWidth) + 2);
        for (let index = 1; index < groupCount; index += 1) {
          const clone = canonicalGroup.cloneNode(true);
          clone.dataset.beyondWorkRibbonClone = "";
          clone.setAttribute("aria-hidden", "true");
          track.append(clone);
        }
      }

      offset = reduced ? 0 : -phase * groupWidth;
      lastFrame = performance.now();
      applyTransform();
      syncMotion();
    }

    function scheduleGeometry() {
      cancelAnimationFrame(rebuildId);
      rebuildId = requestAnimationFrame(() => {
        rebuildId = requestAnimationFrame(rebuildGeometry);
      });
    }

    function tick(frameTime) {
      const deltaSeconds = Math.min((frameTime - lastFrame) / 1000, 0.1);
      lastFrame = frameTime;

      if (!reduced && groupWidth) {
        const targetSpeed = MOTION.baseVelocity * (hovered ? MOTION.hoverMultiplier : 1);
        const response = hovered ? MOTION.enterSeconds : MOTION.leaveSeconds;
        const smoothing = 1 - Math.exp(-deltaSeconds / response);
        currentSpeed += (targetSpeed - currentSpeed) * smoothing;
        offset += currentSpeed * deltaSeconds;
        while (offset >= 0) offset -= groupWidth;
        applyTransform();
      }

      rafId = requestAnimationFrame(tick);
    }

    sensor.addEventListener("pointerenter", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      hovered = true;
    });
    sensor.addEventListener("pointerleave", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      hovered = false;
    });

    reducedMotion.addEventListener("change", (event) => {
      reduced = event.matches;
      currentSpeed = MOTION.baseVelocity;
      syncMotion();
      scheduleGeometry();
    });

    toggle?.addEventListener('click', () => { userPaused = !userPaused; syncMotion(); });
    document.addEventListener('visibilitychange', syncMotion);
    const viewportObserver = new IntersectionObserver(entries => {
      inViewport = entries[0].isIntersecting;
      syncMotion();
    });
    viewportObserver.observe(sensor);

    new ResizeObserver(scheduleGeometry).observe(sensor);
    document.fonts.ready.then(scheduleGeometry);

    document.addEventListener("app:languagechange", (event) => {
      renderLabels(event.detail?.lang === "cn" ? "cn" : "en");
      updateToggle();
      scheduleGeometry();
    });

    renderLabels(currentLanguage());
    rebuildGeometry();
    syncMotion();

    return {
      destroy() {
        cancelAnimationFrame(rafId);
        cancelAnimationFrame(rebuildId);
        viewportObserver.disconnect();
      }
    };
  }

  function initBeyondWorkOnce() {
    if (initialized) return;
    initialized = true;
    initCompanions();
    initStayMoving();
    import("./beyond-work-stories.js?v=20261210-prime")
      .then(({ initStories }) => initStories())
      .then((controller) => { storiesController = controller; })
      .catch((error) => console.warn("Stories D3 runtime unavailable; retaining the static fallback.", error));
    document.addEventListener("app:languagechange", () => storiesController?.setLanguage());
    import("./beyond-work-travel.js")
      .then(({ initTravel }) => initTravel())
      .then((controller) => { travelController = controller; })
      .catch((error) => console.warn("Travel runtime unavailable; retaining the static fallback.", error));
    document.addEventListener("app:languagechange", (event) => travelController?.setLanguage(event.detail?.lang));
    import("./beyond-work-soundtrack.js")
      .then(({ initSoundtrack }) => initSoundtrack())
      .then((controller) => { soundtrackController = controller; })
      .catch((error) => console.warn("Soundtrack runtime unavailable; retaining the static soundtrack identity.", error));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBeyondWorkOnce, { once: true });
  } else {
    initBeyondWorkOnce();
  }
})();
