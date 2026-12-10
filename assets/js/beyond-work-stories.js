import { arrangeInRows, contactError, solveContacts } from "./stories-physics.js";

const D3_FORCE_URL = "https://cdn.jsdelivr.net/npm/d3-force@3.0.0/+esm";

const STORY_ASSETS = {
  "star-trek": "assets/img/beyond-work/stories/star-trek.jpg",
  rick: "assets/img/beyond-work/stories/rick-and-morty.jpg",
  family: "assets/img/beyond-work/stories/family-guy.jpg",
  "star-vs": "assets/img/beyond-work/stories/star-vs-the-forces-of-evil.jpg",
  orville: "assets/img/beyond-work/stories/the-orville.jpg",
  dad: "assets/img/beyond-work/stories/american-dad.jpg",
  "bad-guys": "assets/img/beyond-work/stories/the-bad-guys.jpg",
  pokemon: "assets/img/beyond-work/stories/pokemon.jpg",
  "star-wars": "assets/img/beyond-work/stories/marvel.jpg",
  kingsman: "assets/img/beyond-work/stories/kingsman.jpg",
  "transformers-prime": "assets/img/beyond-work/stories/transformers-prime.webp",
  futurama: "assets/img/beyond-work/stories/futurama.jpg"
};

const DESKTOP_SPECS = {
  "star-trek": { tier: "core", radius: 72 }, rick: { tier: "core", radius: 72 },
  orville: { tier: "secondary", radius: 56 }, futurama: { tier: "secondary", radius: 56 },
  family: { tier: "satellite", radius: 50 }, dad: { tier: "satellite", radius: 50 },
  "bad-guys": { tier: "satellite", radius: 50 }, kingsman: { tier: "satellite", radius: 50 },
  pokemon: { tier: "secondary", radius: 56 }, "star-vs": { tier: "long", radius: 54 },
  "star-wars": { tier: "secondary", radius: 56 },
  "transformers-prime": { tier: "secondary", radius: 56 }
};

const COMPOSITION_POINTS = {
  "star-trek": { x: .34, y: .43 }, rick: { x: .65, y: .48 }, futurama: { x: .50, y: .12 }, pokemon: { x: .23, y: .17 },
  family: { x: .76, y: .19 }, orville: { x: .12, y: .40 }, dad: { x: .89, y: .43 }, "star-vs": { x: .18, y: .66 },
  "bad-guys": { x: .85, y: .68 }, kingsman: { x: .40, y: .81 }, "star-wars": { x: .55, y: .87 },
  "transformers-prime": { x: .78, y: .87 }
};
const NARROW_POINTS = {
  "star-trek": { x: .32, y: .36 }, rick: { x: .68, y: .40 }, futurama: { x: .50, y: .11 }, pokemon: { x: .20, y: .14 },
  family: { x: .80, y: .17 }, orville: { x: .16, y: .60 }, dad: { x: .86, y: .58 }, "star-vs": { x: .50, y: .61 },
  "bad-guys": { x: .83, y: .82 }, kingsman: { x: .17, y: .83 }, "star-wars": { x: .43, y: .88 },
  "transformers-prime": { x: .70, y: .91 }
};

const MOBILE_RADII = { core: 49, secondary: 43, satellite: 39, long: 41 };
const NARROW_RADII = { core: 46, secondary: 40, satellite: 36, long: 39 };
const FORCE = { positionStrength: .055, collisionStrength: .95, collisionIterations: 3, collisionPadding: 2, desktopEdgePadding: 10, mobileEdgePadding: 8, velocityDecay: .45, activeScale: 1.25, expandDuration: 360, shrinkDuration: 420, hoverAlpha: .35, leaveAlpha: .28 };
const REST_LAYOUT = { desktopSpan: .57, mobileSpan: .68, narrowSpan: .80, gap: 5 };
const MOBILE_ROWS = [
  ["pokemon", "futurama", "family"], ["orville", "star-trek", "dad"],
  ["star-vs", "rick", "bad-guys"], ["kingsman", "star-wars", "transformers-prime"]
];
const WIDE_MOBILE_ROWS = [
  ["pokemon", "futurama", "family", "dad"], ["orville", "star-trek", "rick", "transformers-prime"],
  ["star-vs", "kingsman", "star-wars", "bad-guys"]
];
const STEP_MS = 1000 / 60;

let controllerPromise;

export function initStories() {
  if (!controllerPromise) controllerPromise = createStoriesController();
  return controllerPromise;
}

async function createStoriesController() {
  const cluster = document.querySelector("#beyond-work [data-beyond-work-stories-cluster]");
  const preview = document.querySelector("#beyond-work [data-beyond-work-stories-preview]");
  const buttons = cluster ? [...cluster.querySelectorAll("button[data-story]")] : [];
  if (!cluster || !preview || buttons.length !== Object.keys(STORY_ASSETS).length) throw new Error("Stories runtime requires a matching story selector and preview host.");

  const d3 = await import(D3_FORCE_URL);
  const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerMedia = window.matchMedia("(hover: hover) and (pointer: fine)");
  const cache = new Map();
  let selectedId = buttons.find((button) => button.getAttribute("aria-selected") === "true")?.dataset.story || buttons[0].dataset.story;
  let requestId = 0;
  let activePreviewElement = null;
  let activePreviewId = selectedId;
  let simulation;
  let collideForce;
  let xForce;
  let yForce;
  let width = 0;
  let height = 0;
  let layout = "desktop";
  let interaction = "hover";
  let hovered;
  let tapped;
  let frameId = 0;
  let lastTimestamp = 0;
  let accumulatedTime = 0;
  let blockedGrowthMs = 0;
  let mobileRestCache;

  const nodes = buttons.map((button) => {
    const spec = DESKTOP_SPECS[button.dataset.story];
    return { id: button.dataset.story, button, tier: spec.tier, isCore: spec.tier === "core", normalRadius: spec.radius, currentRadius: spec.radius, x: 0, y: 0, vx: 0, vy: 0, radiusAnimation: null, activeAnchor: null };
  });
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  function layoutMode() { return window.innerWidth < 900 ? "mobile" : "desktop"; }
  function interactionMode() { return finePointerMedia.matches ? "hover" : "tap"; }
  function edgePadding() { return layout === "mobile" ? FORCE.mobileEdgePadding : FORCE.desktopEdgePadding; }
  function radiusFor(node) {
    if (layout === "desktop") return DESKTOP_SPECS[node.id].radius * Math.min(1.1, width / 500);
    // Keep the longest unbreakable English word clear of the circle's edge.
    const scale = Math.min(1.28, Math.max(1, width / 390));
    if (node.id === "dad") return (width < 320 ? 39 : 41) * scale;
    return (width < 320 ? NARROW_RADII : MOBILE_RADII)[node.tier] * scale;
  }
  function pointFor(node) {
    return (layout === "mobile" && width < 320 ? NARROW_POINTS : COMPOSITION_POINTS)[node.id];
  }
  function restPositions() {
    const cacheKey = `${width}:${height}`;
    if (layout === "mobile" && mobileRestCache?.key === cacheKey) return mobileRestCache.targets.map(node => ({ ...node }));
    const centerX = width / 2; const centerY = height / 2;
    const spanX = layout === "desktop" ? REST_LAYOUT.desktopSpan : width < 320 ? REST_LAYOUT.narrowSpan : REST_LAYOUT.mobileSpan;
    const spanY = layout === "mobile" ? spanX * 360 / height : spanX;
    const rows = width < 420 ? MOBILE_ROWS : WIDE_MOBILE_ROWS;
    const scale = Math.min(1.28, Math.max(1, width / 390));
    const targets = nodes.map((node) => {
      const point = pointFor(node);
      if (layout === "mobile" && width >= 320) {
        const rowIndex = rows.findIndex(row => row.includes(node.id));
        const row = rows[rowIndex]; const column = row.indexOf(node.id);
        const offset = width < 420 ? 12 : -22;
        return { id: node.id, isCore: node.isCore, currentRadius: node.normalRadius, vx: 0, vy: 0,
          x: centerX + (column - (row.length - 1) / 2) * (width - 100 * scale) / (Math.max(...rows.map(row => row.length)) - 1) + (rowIndex % 2 ? offset : -offset),
          y: 60 * scale + rowIndex * (height - 120 * scale) / (rows.length - 1) };
      }
      return { id: node.id, isCore: node.isCore, currentRadius: node.normalRadius, vx: 0, vy: 0,
        x: centerX + (point.x * width - centerX) * spanX,
        y: centerY + (point.y * height - centerY) * spanY };
    });
    // Pack the resting targets themselves, at normal size. Springs can then
    // return to a feasible cluster without continuously fighting collisions.
    if (!solveContacts(targets, width, height, edgePadding(), REST_LAYOUT.gap, 480)) {
      solveContacts(targets, width, height, edgePadding(), FORCE.collisionPadding * 2, 480);
    }
    if (layout === "mobile") {
      // Compact the whole contact network, not only each circle's nearest pair.
      // The feasible result becomes the spring target, so the resting layout
      // stays still instead of continually pushing against collision forces.
      for (let pass = 0; pass < 140; pass += 1) {
        const previous = targets.map(node => ({ x: node.x, y: node.y }));
        targets.forEach(node => { node.x = centerX + (node.x - centerX) * .994; node.y = centerY + (node.y - centerY) * .988; });
        if (!solveContacts(targets, width, height, edgePadding(), REST_LAYOUT.gap, 80)) {
          targets.forEach((node, index) => Object.assign(node, previous[index]));
          break;
        }
      }
    }
    const left = Math.min(...targets.map((node) => node.x - node.currentRadius));
    const right = Math.max(...targets.map((node) => node.x + node.currentRadius));
    const top = Math.min(...targets.map((node) => node.y - node.currentRadius));
    const bottom = Math.max(...targets.map((node) => node.y + node.currentRadius));
    targets.forEach((node) => { node.x += centerX - (left + right) / 2; node.y += centerY - (top + bottom) / 2; });
    if (layout === "mobile") mobileRestCache = { key: cacheKey, targets: targets.map(node => ({ ...node })) };
    return targets;
  }
  function solve(iterations) { return solveContacts(nodes, width, height, edgePadding(), FORCE.collisionPadding * 2, iterations); }
  function snapshot() {
    return nodes.map((node) => ({ x: node.x, y: node.y, vx: node.vx, vy: node.vy, currentRadius: node.currentRadius,
      radiusAnimation: node.radiusAnimation ? { ...node.radiusAnimation } : null }));
  }
  function restore(saved) { nodes.forEach((node, index) => Object.assign(node, saved[index])); }
  function renderNodes() {
    nodes.forEach((node) => {
      const diameter = node.currentRadius * 2;
      node.button.style.width = `${diameter}px`; node.button.style.height = `${diameter}px`;
      node.button.style.transform = `translate3d(${node.x - node.currentRadius}px, ${node.y - node.currentRadius}px, 0)`;
    });
  }
  function refreshForces() {
    const strength = (node) => node.activeAnchor ? .12 : node.isCore ? .065 : FORCE.positionStrength;
    xForce.x((node) => node.activeAnchor?.x ?? node.preferredX).strength(strength);
    yForce.y((node) => node.activeAnchor?.y ?? node.preferredY).strength(strength);
    collideForce.radius((node) => node.currentRadius + FORCE.collisionPadding).strength(FORCE.collisionStrength).iterations(FORCE.collisionIterations);
  }
  function wake() {
    if (!frameId && !document.hidden) frameId = requestAnimationFrame(animate);
  }
  function stopFrames() {
    cancelAnimationFrame(frameId); frameId = 0; lastTimestamp = 0; accumulatedTime = 0;
  }
  function reheat(alpha) {
    if (motionMedia.matches) return;
    simulation.alpha(Math.max(simulation.alpha(), alpha)).alphaTarget(0);
    wake();
  }
  function resetInteractions() {
    hovered = null; tapped = null; blockedGrowthMs = 0;
    nodes.forEach((node) => {
      node.radiusAnimation = null; node.activeAnchor = null; node.currentRadius = node.normalRadius;
      node.vx = 0; node.vy = 0; delete node.button.dataset.physicalActive;
    });
  }
  function settle(iterations = 160) {
    simulation.alpha(1);
    for (let index = 0; index < iterations; index += 1) {
      const previous = snapshot(); simulation.tick();
      if (!solve()) { restore(previous); break; }
    }
    nodes.forEach((node) => { node.vx = 0; node.vy = 0; });
    simulation.alpha(0); renderNodes();
  }
  function easeOutCubic(progress) { return 1 - Math.pow(1 - progress, 3); }
  function advanceRadii(elapsed) {
    nodes.forEach((node) => {
      const animation = node.radiusAnimation;
      if (!animation) return;
      animation.elapsed = Math.min(animation.duration, animation.elapsed + elapsed);
      const progress = animation.elapsed / animation.duration;
      node.currentRadius = animation.from + (animation.to - animation.from) * easeOutCubic(progress);
      if (progress >= 1) node.radiusAnimation = null;
    });
  }
  function applyRadiusProposal(previous, proposed, growthFraction) {
    nodes.forEach((node, index) => {
      const before = previous[index]; const requested = proposed[index];
      const growing = requested.currentRadius > before.currentRadius;
      node.currentRadius = growing ? before.currentRadius + (requested.currentRadius - before.currentRadius) * growthFraction : requested.currentRadius;
      if (growing && growthFraction < 1 && before.radiusAnimation) {
        const animation = { ...before.radiusAnimation };
        const fraction = Math.max(0, Math.min(1, (node.currentRadius - animation.from) / (animation.to - animation.from)));
        // The animation clock follows the accepted radius, so a partial step
        // cannot quietly finish the timer before the circle reaches its size.
        animation.elapsed = animation.duration * (1 - Math.cbrt(1 - fraction));
        node.radiusAnimation = animation;
      } else node.radiusAnimation = requested.radiusAnimation ? { ...requested.radiusAnimation } : null;
    });
  }
  function advancePhysics(steps, allowExtraIterations) {
    const project = () => solve() || (allowExtraIterations && solve(360));
    for (let step = 0; step < steps; step += 1) {
      simulation.tick();
      if (!project()) return false;
    }
    // High-refresh displays also paint frames between the fixed physics steps.
    return steps > 0 || project();
  }
  function animate(timestamp) {
    frameId = 0;
    if (document.hidden || motionMedia.matches) { lastTimestamp = 0; accumulatedTime = 0; return; }
    const wallElapsed = lastTimestamp ? Math.max(0, timestamp - lastTimestamp) : STEP_MS;
    const elapsed = Math.min(50, wallElapsed);
    lastTimestamp = timestamp;
    const previous = snapshot();
    const hasRadiusAnimation = nodes.some((node) => node.radiusAnimation);
    advanceRadii(elapsed);
    const proposed = snapshot();
    const returning = !hasRadiusAnimation && nodes.every((node) => !node.activeAnchor);
    // Once interaction ends, give the home springs time to finish their job.
    // Cooling immediately would freeze displaced circles short of the cluster.
    if (returning) simulation.alpha(Math.max(.8, simulation.alpha()));
    else if (hasRadiusAnimation) simulation.alpha(Math.max(.12, simulation.alpha()));
    const alpha = simulation.alpha();
    accumulatedTime = Math.min(accumulatedTime + elapsed, STEP_MS * 3);
    const steps = Math.floor(accumulatedTime / STEP_MS);
    accumulatedTime -= steps * STEP_MS;
    for (const growthFraction of [1, .5, .25, .125, .0625, .015625, 0]) {
      restore(previous); applyRadiusProposal(previous, proposed, growthFraction);
      refreshForces(); simulation.alpha(alpha);
      const resting = growthFraction === 0 ? snapshot() : null;
      if (advancePhysics(steps, growthFraction === 1)) break;
      if (resting) {
        // Shrinking alone cannot violate the previously verified geometry.
        // Always keep that released space, even if all growth has to wait.
        restore(resting);
      }
    }
    const requestedGrowth = previous.some((node) => node.radiusAnimation && node.radiusAnimation.to > node.currentRadius);
    const madeProgress = nodes.some((node, index) => node.currentRadius > previous[index].currentRadius + .00001);
    blockedGrowthMs = requestedGrowth && !madeProgress ? blockedGrowthMs + wallElapsed : 0;
    // A truly immovable arrangement may decline further growth, but a fast
    // display must not turn a frame count into a premature animation cutoff.
    if (blockedGrowthMs >= 1800) {
      nodes.forEach((node) => {
        if (node.radiusAnimation?.to > node.currentRadius) node.radiusAnimation = null;
      });
      blockedGrowthMs = 0;
    }
    if (returning && nodes.every((node) => Math.hypot(node.x - node.preferredX, node.y - node.preferredY) < .12)) {
      nodes.forEach((node) => { node.vx = 0; node.vy = 0; });
      simulation.alpha(0);
    }
    renderNodes();
    if (nodes.some((node) => node.radiusAnimation) || simulation.alpha() > simulation.alphaMin()) wake();
    else { lastTimestamp = 0; accumulatedTime = 0; }
  }
  function start(preserve = false) {
    // CSS and the solver use the same compact bounds, including narrow sidebars.
    const availableWidth = cluster.getBoundingClientRect().width;
    const mobileHeight = availableWidth < 320 ? 370 : availableWidth < 390 ? 368 - (availableWidth - 320) * .5 : availableWidth < 420 ? 330 : 360 + (availableWidth - 420) * .2;
    const compactHeight = layoutMode() === "mobile" ? `${Math.ceil(mobileHeight + (availableWidth < 420 ? 30 : 12))}px` : "";
    if (cluster.style.height !== compactHeight) cluster.style.height = compactHeight;
    const rect = cluster.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const oldWidth = width; const oldHeight = height; const priorLayout = layout; const priorInteraction = interaction;
    width = rect.width; height = rect.height; layout = layoutMode(); interaction = interactionMode();
    cluster.style.setProperty('--story-mobile-scale', String(Math.min(1.18, Math.max(1, width / 390))));
    const mobileSizeChanged = oldWidth && (layout === "mobile" || priorLayout === "mobile") && (Math.abs(oldWidth - width) > .5 || Math.abs(oldHeight - height) > .5);
    const reset = motionMedia.matches || priorLayout !== layout || priorInteraction !== interaction || mobileSizeChanged;
    nodes.forEach((node) => {
      node.normalRadius = radiusFor(node);
      // Text keeps its resting measure while the surrounding circle expands.
      node.button.style.setProperty('--story-label-width', `${node.normalRadius * 1.68}px`);
    });
    if (reset) resetInteractions();
    const targets = restPositions();
    nodes.forEach((node, index) => {
      if (!node.radiusAnimation && !node.activeAnchor) node.currentRadius = node.normalRadius;
      node.preferredX = targets[index].x; node.preferredY = targets[index].y;
      if (preserve && oldWidth && oldHeight && !motionMedia.matches) {
        node.x = node.x / oldWidth * width; node.y = node.y / oldHeight * height;
        if (node.activeAnchor) { node.activeAnchor.x *= width / oldWidth; node.activeAnchor.y *= height / oldHeight; }
      } else { node.x = node.preferredX; node.y = node.preferredY; }
      node.vx = 0; node.vy = 0;
    });
    // A previous frame is only a valid fallback in its original container.
    // Re-establish feasibility synchronously on resize, before the browser paints.
    if (!solve(480)) {
      resetInteractions();
      if (!solve(480)) {
        const scale = arrangeInRows(nodes, width, height, edgePadding(), FORCE.collisionPadding * 2);
        if (scale === null) throw new Error("Stories container has no usable layout area.");
        nodes.forEach((node) => { node.normalRadius *= scale; });
      }
    }
    refreshForces(); stopFrames();
    if (motionMedia.matches) settle();
    else { renderNodes(); reheat(preserve ? .32 : 1); }
  }
  function transitionRadius(node, target, duration) {
    if (!node) return;
    node.radiusAnimation = { from: node.currentRadius, to: target, duration, elapsed: 0 };
    if (target > node.currentRadius) blockedGrowthMs = 0;
  }
  function release(node, reheatAfter = true) {
    if (!node) return;
    delete node.button.dataset.physicalActive; node.activeAnchor = null;
    transitionRadius(node, node.normalRadius, FORCE.shrinkDuration); refreshForces();
    if (reheatAfter) reheat(FORCE.leaveAlpha);
  }
  function activate(node, type) {
    if (!node || motionMedia.matches) return;
    const current = type === "hover" ? hovered : tapped; if (node === current) return;
    if (current) release(current, false); if (type === "hover") hovered = node; else tapped = node;
    node.activeAnchor = { x: node.x, y: node.y }; node.button.dataset.physicalActive = "true";
    transitionRadius(node, node.normalRadius * FORCE.activeScale, FORCE.expandDuration); reheat(FORCE.hoverAlpha);
  }
  function titleFor(id) {
    if (id === "transformers-prime" && document.documentElement.lang.startsWith("zh")) return "变形金刚：领袖之证";
    return nodeById.get(id)?.button.textContent.trim() || id;
  }
  function altFor(id) { const title = titleFor(id); return document.documentElement.lang.startsWith("zh") ? `${title} \u7684\u5c55\u793a\u56fe\u7247` : `Preview image for ${title}`; }
  function ensurePreviewMarkup() {
    if (preview.dataset.previewRenderer === "ready") return;
    preview.dataset.previewRenderer = "ready";
    activePreviewId = null;
    preview.innerHTML = [0, 1].map(index => `<div class="beyond-work__stories-preview-slot" data-preview-slot="${index}" aria-hidden="true"><img class="beyond-work__stories-preview-background" alt="" aria-hidden="true"><img class="beyond-work__stories-preview-foreground" alt=""></div>`).join('') + '<div class="beyond-work__stories-load-status" hidden><span role="status"></span><button type="button" hidden></button></div><figcaption></figcaption>';
    preview.querySelector('.beyond-work__stories-load-status button').addEventListener('click', () => select(selectedId));
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      let done = false;
      const finish = (error) => {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        image.onload = null; image.onerror = null;
        if (error) reject(error); else resolve(src);
      };
      const timeout = setTimeout(() => finish(new Error('Image timed out')), 15000);
      image.onload = async () => {
        try { if (image.decode) await image.decode(); finish(); }
        catch (error) { finish(error); }
      };
      image.onerror = () => finish(new Error('Image unavailable'));
      image.decoding = 'async';
      image.src = src;
    });
  }
  function preload(id) {
    const original = STORY_ASSETS[id];
    const src = window.SiteImages?.url(original, preview.clientWidth || 360) || original;
    if (cache.has(src)) return cache.get(src);
    const promise = loadImage(src).catch(async () => {
      await new Promise(resolve => setTimeout(resolve, 450));
      return loadImage(`${src}?retry=${Date.now()}`);
    }).catch(error => {
      // Failed requests must be evicted so a later selection can recover.
      cache.delete(src);
      throw error;
    });
    cache.set(src, promise);
    return promise;
  }
  let loadingTimer;
  function updatePreviewLanguage() {
    const caption = preview.querySelector('figcaption');
    const active = preview.querySelector('.is-active .beyond-work__stories-preview-foreground');
    if (caption) caption.textContent = activePreviewId ? titleFor(activePreviewId) : '';
    if (active && activePreviewId) active.alt = altFor(activePreviewId);
    const status = preview.querySelector('.beyond-work__stories-load-status');
    const cn = document.documentElement.lang.startsWith('zh');
    const failed = preview.dataset.previewState === 'error';
    status.querySelector('span').textContent = failed
      ? (cn ? `${titleFor(selectedId)}：图片暂未加载` : `${titleFor(selectedId)}: image unavailable`)
      : (cn ? `正在加载${titleFor(selectedId)}` : `Loading ${titleFor(selectedId)}`);
    const retry = status.querySelector('button');
    retry.hidden = !failed;
    retry.textContent = cn ? '重试' : 'Retry';
  }
  function previewState(state) {
    clearTimeout(loadingTimer);
    preview.dataset.previewState = state;
    preview.setAttribute('aria-busy', String(state === 'loading'));
    const status = preview.querySelector('.beyond-work__stories-load-status');
    status.hidden = state !== 'error';
    updatePreviewLanguage();
    if (state === 'loading') loadingTimer = setTimeout(() => { status.hidden = false; }, 350);
  }
  function renderPreview(id, src) {
    if (activePreviewId === id && activePreviewElement) { previewState('ready'); return; }
    const current = activePreviewElement;
    // Never replace pixels in a layer that is still fading out. Fast selections
    // may briefly use another layer; each departing layer removes itself.
    let next = preview.querySelector('.beyond-work__stories-preview-slot:not(.is-active):not(.is-leaving)');
    if (!next) {
      next = document.createElement('div');
      next.className = 'beyond-work__stories-preview-slot';
      next.innerHTML = '<img class="beyond-work__stories-preview-background" alt="" aria-hidden="true"><img class="beyond-work__stories-preview-foreground" alt="">';
    }
    preview.insertBefore(next, preview.querySelector('.beyond-work__stories-load-status'));
    next.querySelector('.beyond-work__stories-preview-background').src = src;
    const foreground = next.querySelector('.beyond-work__stories-preview-foreground');
    foreground.src = src; foreground.alt = altFor(id);
    next.setAttribute('aria-hidden', 'false');
    next.classList.add('is-active');
    const reduced = motionMedia.matches || document.body.classList.contains('motion-paused');
    const duration = reduced ? 100 : 460;
    const enter = next.animate([
      { opacity: 0, transform: reduced ? 'none' : 'translate3d(14px, 6px, 0) scale(.975)' },
      { opacity: 1, transform: 'none' }
    ], { duration: current ? duration : 0, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    enter.finished.then(() => enter.cancel()).catch(() => {});
    if (current) {
      const painted = getComputedStyle(current);
      const from = { opacity: painted.opacity, transform: painted.transform };
      current.getAnimations().forEach(animation => animation.cancel());
      current.classList.remove('is-active'); current.setAttribute('aria-hidden', 'true');
      current.classList.add('is-leaving');
      current.querySelector('.beyond-work__stories-preview-foreground').alt = '';
      current.animate([from, { opacity: 0, transform: reduced ? 'none' : 'translate3d(-10px, -3px, 0) scale(.985)' }],
        { duration, easing: 'cubic-bezier(.4, 0, .2, 1)' }).finished.then(() => current.remove()).catch(() => current.remove());
    }
    activePreviewElement = next; activePreviewId = id;
    preview.dataset.activePreview = id;
    previewState('ready');
  }
  function select(id) {
    if (!nodeById.has(id)) return;
    selectedId = id;
    buttons.forEach(button => {
      const selected = button.dataset.story === id;
      button.setAttribute('aria-selected', String(selected));
      button.classList.toggle('is-selected', selected); button.tabIndex = selected ? 0 : -1;
    });
    const nextRequest = ++requestId;
    previewState('loading');
    preload(id).then(src => {
      if (nextRequest === requestId && selectedId === id) renderPreview(id, src);
    }).catch(() => {
      if (nextRequest === requestId && selectedId === id) previewState('error');
    });
  }
  function refreshLayout() { start(true); }

  ensurePreviewMarkup();
  xForce = d3.forceX((node) => node.preferredX); yForce = d3.forceY((node) => node.preferredY); collideForce = d3.forceCollide((node) => node.currentRadius + FORCE.collisionPadding);
  // One clock owns radius changes, integration, contact resolution and painting.
  // Keep D3's internal timer stopped throughout the controller's lifetime.
  simulation = d3.forceSimulation(nodes).stop().force("x", xForce).force("y", yForce).force("collide", collideForce).velocityDecay(FORCE.velocityDecay).alphaDecay(.055);
  cluster.classList.add("is-stories-runtime"); cluster.dataset.forceStatus = "ready"; cluster.dataset.forceActive = "true";
  buttons.forEach((button) => {
    button.disabled = false;
    // Keyboard state must be ready before lazy preview loading is triggered.
    const selected = button.dataset.story === selectedId;
    button.tabIndex = selected ? 0 : -1;
    button.setAttribute('aria-selected', String(selected));
    button.classList.toggle('is-selected', selected);
    const node = nodeById.get(button.dataset.story);
    button.addEventListener("pointerenter", () => { if (interaction === "hover") { activate(node, "hover"); select(node.id); } });
    button.addEventListener("pointerleave", () => { if (interaction === "hover" && hovered === node) { release(hovered); hovered = null; } });
    button.addEventListener("focus", () => select(node.id));
    button.addEventListener("click", () => { select(node.id); if (interaction === "tap") activate(node, "tap"); });
    button.addEventListener("keydown", (event) => {
      const current = buttons.indexOf(button);
      let next = current;
      if (["ArrowRight", "ArrowDown"].includes(event.key)) next = (current + 1) % buttons.length;
      else if (["ArrowLeft", "ArrowUp"].includes(event.key)) next = (current - 1 + buttons.length) % buttons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else return;
      event.preventDefault(); select(buttons[next].dataset.story); buttons[next].focus();
    });
  });
  new ResizeObserver(refreshLayout).observe(cluster); window.addEventListener("resize", refreshLayout);
  motionMedia.addEventListener("change", () => {
    refreshLayout();
    if (motionMedia.matches) preview.getAnimations({ subtree: true }).forEach(animation => animation.finish());
  });
  finePointerMedia.addEventListener("change", refreshLayout);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopFrames();
    else if (!motionMedia.matches && (nodes.some((node) => node.radiusAnimation) || simulation.alpha() > simulation.alphaMin())) wake();
  });
  start(false);
  if ('IntersectionObserver' in window) {
    const approaching = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      select(selectedId);
      // Warm only the two adjacent choices, never the complete photo collection.
      const index = buttons.findIndex(button => button.dataset.story === selectedId);
      [1, -1].forEach(offset => preload(buttons[(index + offset + buttons.length) % buttons.length].dataset.story).catch(() => {}));
      approaching.disconnect();
    }, { rootMargin: '900px 0px' });
    approaching.observe(preview);
  } else select(selectedId);
  return { setLanguage() { updatePreviewLanguage(); if (motionMedia.matches) settle(180); else reheat(.12); }, getState() { return { nodeCount: nodes.length, selectedId, activePreviewId, previewCount: Object.keys(STORY_ASSETS).length, width, height, layout, simulation: 1, running: Boolean(frameId), contactError: contactError(nodes, width, height, edgePadding(), FORCE.collisionPadding * 2) }; } };
}
