const canvas = document.querySelector('#kitchen');
const paint = canvas.getContext('2d');
const buttons = [...document.querySelectorAll('[data-ingredient]')];
const selection = document.querySelector('#selection');
const ingredients = [];
const specialtyCount = 3;
const specialtyStirTarget = 30;
const ingredientSearch = document.querySelector('#ingredientSearch');
const selectedIngredients = document.querySelector('#selectedIngredients');
const ingredientImages = new Map(buttons.map(button => [
  button.dataset.ingredient,
  button.querySelector('img')
]));
const confirmButton = document.querySelector('#confirm');
const prep = document.querySelector('#prep');
const manual = document.querySelector('#manual');
const bowlContents = document.querySelector('#bowlContents');
const prepStep = document.querySelector('#prepStep');
const stirCounter = document.querySelector('#stirCounter');
const jar = { x: 300, top: 164, bottom: 280, radius: 72, rimDepth: 11 };
const bowlArea = { x: jar.x, y: jar.top, radiusX: jar.radius, radiusY: 28 };
// Heights are in canvas pixels. Add new flavor entries here.
const layersByIngredient = {
  egg: { height: 10, color: '#f8ce47', opacity: .3 },
  cream: { height: 15, color: '#fff1cf', opacity: .3 },
  chocolate: { height: 20, color: '#80513b' },
  strawberry: { height: 20, color: '#ef7892' },
  eggplant: { height: 20, color: '#8254a0' },
  caramel: { height: 20, color: '#c47b35' },
  sugar: { height: 20, color: '#ffffff', opacity: .3 },
  broccoli: { height: 20, color: '#4f873e' },
  beef: { height: 20, color: '#b94740' },
  vanilla: { height: 20, color: '#ffffff', opacity: .3 },
  ube: { height: 20, color: '#873bc2' }
};
const jarLayers = [];
const dropDuration = 220;
const riseDuration = 360;
let jarFrame = 0;
const layerParticles = new WeakMap();
function particleGroup(count, radius, color, opacity = .85) {
  return Array.from({ length: count }, () => ({ radius, color, opacity }));
}

const particleStyles = {
  egg: [
    { radius: 4.3, color: '#ffc421', opacity: .95 },
    { radius: 1.25, color: '#ffffff', opacity: .5 },
    { radius: 1.6, color: '#ffffff', opacity: .45 }
  ],
  cream: [0.7, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.2]
    .map(radius => ({ radius, color: '#777782', opacity: .34 })),
  chocolate: [
    ...particleGroup(2, 2, '#80513b'),
    ...particleGroup(2, 2, '#48261c'),
    ...particleGroup(2, 2, '#c99166')
  ],
  strawberry: particleGroup(6, 2, '#d8203e'),
  eggplant: [
    ...particleGroup(1, 1.3, '#6b9b4a'),
    ...particleGroup(3, 2, '#cfa3e5'),
    ...particleGroup(3, 2, '#62357d')
  ],
  caramel: particleGroup(15, .8, '#ffe070'),
  sugar: particleGroup(20, .5, '#ffffff'),
  broccoli: particleGroup(10, 1.7, '#3b722c'),
  beef: [
    ...particleGroup(1, 3.6, '#7a2429'),
    ...particleGroup(1, 3.6, '#bc4046'),
    ...particleGroup(1, 3.6, '#f18489')
  ],
  vanilla: particleGroup(8, 1.25, '#ffffff'),
  ube: particleGroup(2, 3.6, '#d7a8f4')
};
const idleParticleSpeed = .045;
const fullTurn = 2 * Math.PI;
let eggs = 0;
let creamAdded = false;
const flavorsAdded = [];
let stirs = 0;
let drag = null;
let shake;
const freezer = document.querySelector('#freezer');
const freezerDoor = document.querySelector('#freezerDoor');
const freezerPour = document.querySelector('#freezerPour').getContext('2d');
const freezeClock = document.querySelector('#freezeClock');
let freezeStart = null;
let freezerDragged = false;
let freezeTimer;
let retryTimer;
let frozen = false;
let pourFrame = 0;
let pouring = false;
const cone = document.querySelector('#cone');
let served = false;

function clearFreeze() {
  window.clearInterval(freezeTimer);
  freezeStart = null;
  freezeClock.hidden = true;
  freezeClock.classList.remove('ready');
  drawFreezerLiquid(0);
}


function retryFreeze() {
  clearFreeze();
  renderPrep();
  prepStep.textContent = 'Try again';
  retryTimer = window.setTimeout(updatePrep, 900);
}

function updateFreezeClock() {
  const elapsed = performance.now() - freezeStart;
  if (elapsed > 21000) {
    retryFreeze();
    return;
  }
  const seconds = Math.max(0, Math.ceil((20000 - elapsed) / 1000));
  if (freezeClock.textContent !== `${seconds}s`) freezeClock.textContent = `${seconds}s`;
  freezeClock.classList.toggle('ready', elapsed >= 15000);
}

function dropBowlOnFreezer(origin) {
  if (frozen || pouring || retryTimer !== undefined) return;
  if (recipeStep().item !== null || freezeStart !== null) {
    shakePrep();
    return;
  }
  animateFreezerPour(false, () => {
    freezeStart = performance.now();
    freezeClock.hidden = false;
    drawFreezerLiquid(1);
    updateFreezeClock();
    freezeTimer = window.setInterval(updateFreezeClock, 50);
  }, origin);
}

function dropFreezerOnBowl(origin) {
  if (frozen || pouring || retryTimer !== undefined) return;
  if (freezeStart === null) {
    shakePrep();
    return;
  }
  const elapsed = performance.now() - freezeStart;
  if (elapsed < 15000 || elapsed > 21000) {
    retryFreeze();
    return;
  }
  clearFreeze();
  animateFreezerPour(true, () => {
    frozen = true;
    updatePrep();
  }, origin);
}

function animateFreezerPour(returning, complete, origin = { x: 0, y: 0 }) {
  const color = jarColors().at(-1);
  freezerDoor.style.setProperty('--freezer-color', color);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    complete();
    renderPrep();
    return;
  }

  pouring = true;
  drawFreezerLiquid(returning ? 1 : 0);
  cancelAnimationFrame(jarFrame);
  jarFrame = 0;
  const start = performance.now();
  const arrivalTime = 260;
  const tiltTime = 400;
  const settleTime = 450;
  const totalTime = 1750 + 1000 * flavorsAdded.length;
  const pourStart = arrivalTime + tiltTime;
  const streamTime = totalTime - pourStart - settleTime;
  const fullLiquidArea = areaBelow(jarProfile, jarSurfaceAt(Infinity) - jar.top);
  function frame(now) {
    freezerPour.clearRect(0, 0, canvas.width, canvas.height);
    const elapsed = now - start;
    const flow = Math.max(0, Math.min(1, (elapsed - pourStart) / streamTime));
    const ease = t => t * t * (3 - 2 * t);
    const arrival = ease(Math.min(1, elapsed / arrivalTime));
    const settle = ease(Math.max(0, Math.min(1, (totalTime - elapsed) / settleTime)));
    const tip = ease(Math.max(0, Math.min(1, (elapsed - arrivalTime) / tiltTime))) * settle;
    const movement = arrival * settle;
    const carry = 1 - arrival;
    const board = canvas.getBoundingClientRect();
    const target = freezer.getBoundingClientRect();
    const freezerX = (target.left + target.width / 2 - board.left) * canvas.width / board.width;
    const freezerY = (target.top + target.height / 2 - board.top) * canvas.height / board.height;
    const tilt = returning ? 0 : pourAngle(fullLiquidArea * (1 - flow)) * tip;
    const freezerSurfaceY = freezerY - 33 + freezerUprightSurface(flow);
    const bowlSurfaceY = jar.bottom + (jarSurfaceAt(now) - jar.bottom) * flow;
    const offsetX = returning ? 0 : (freezerX - jar.x - 105) * movement + origin.x * carry;
    const offsetY = returning ? 0 : -12 * movement + origin.y * carry;
    renderPrep(offsetX, offsetY, now, returning ? flow : 1 - flow, tilt);
    const freezerTilt = returning ? -pourAngle(freezerFullArea * (1 - flow), freezerProfile, 40) * tip : 0;
    drawFreezerLiquid(returning ? 1 - flow : flow, freezerTilt);
    // Track the lowered rim as the freezer rotates about its center.
    const lipOffsetX = -40 * Math.cos(freezerTilt) + 33 * Math.sin(freezerTilt);
    const lipOffsetY = -40 * Math.sin(freezerTilt) - 33 * Math.cos(freezerTilt);
    const freezerOffsetX = (jar.x + 25 - freezerX - lipOffsetX) * movement + origin.x * carry;
    const freezerOffsetY = (jar.top - 45 - freezerY - lipOffsetY) * movement + origin.y * carry;
    if (returning) {
      freezerDoor.style.transform = `translate(${freezerOffsetX * board.width / canvas.width}px, ${freezerOffsetY * board.height / canvas.height}px) rotate(${freezerTilt}rad)`;
    }

    if (flow > 0 && flow < 1) {
      const lipX = jar.x + offsetX + (returning ? 0 : jar.radius * Math.cos(tilt));
      const lipY = returning ? bowlSurfaceY : jar.top + offsetY + jar.radius * Math.sin(tilt);
      const doorX = freezerX + (returning ? freezerOffsetX + lipOffsetX : 0);
      const doorY = returning ? freezerY + freezerOffsetY + lipOffsetY : freezerSurfaceY;
      const [fromX, fromY, toX, toY] = returning
        ? [doorX, doorY, lipX, lipY]
        : [lipX, lipY, doorX, doorY];
      freezerPour.save();
      freezerPour.strokeStyle = color;
      freezerPour.lineWidth = 11 * Math.sin(Math.PI * flow) ** .4;
      freezerPour.lineCap = 'round';
      freezerPour.beginPath();
      freezerPour.moveTo(fromX, fromY);
      freezerPour.quadraticCurveTo(toX, fromY + 8, toX, toY);
      freezerPour.stroke();
      for (let i = 0; i < 6; i++) {
        const age = (flow * 3 + i / 6) % 1;
        const direction = i % 2 === 0 ? -1 : 1;
        freezerPour.globalAlpha = (1 - age) * Math.min(1, flow * 8, (1 - flow) * 8);
        const x = toX + direction * age * (16 + i * 2);
        const y = toY - Math.sin(age * Math.PI) * (15 + i * 2);
        ellipse(x, y, 2 + i % 3, 2.5 + i % 3, color, freezerPour);
      }
      freezerPour.restore();
    }
    if (elapsed < totalTime) {
      pourFrame = requestAnimationFrame(frame);
    } else {
      pourFrame = 0;
      pouring = false;
      freezerDoor.style.transform = '';
      complete();
      renderPrep();
    }
  }
  frame(start);
}

const granularFlavors = new Set(['sugar', 'caramel']);
const partialPortions = new WeakMap();

function flavorInstructions() {
  return ingredients.map(ingredient => granularFlavors.has(ingredient)
    ? `shake the ${ingredient} over the mixing bowl`
    : `put the knife on ${ingredient} and then put it in`)
    .join(', ').replace(/, ([^,]*)$/, ', and $1')
    .replace(/^./, letter => letter.toUpperCase()) + '.';
}

function recipeStep() {
  if (eggs < 2) return { item: 'egg', label: 'Step 1' };
  if (!creamAdded) return { item: 'cream', label: 'Step 2' };
  if (stirs < 10) return { item: 'spoon', label: 'Step 3', count: stirs, target: 10 };
  if (flavorsAdded.length < ingredients.length) return { item: 'flavor', label: 'Step 4' };
  const target = specialtyStirTarget;
  if (stirs - 10 < target) return { item: 'spoon', label: 'Step 5', count: stirs - 10, target };
  if (served) return { item: null, label: 'Enjoy!' };
  return frozen ? { item: 'cone', label: 'Step 7' } : { item: null, label: 'Step 6' };
}

function updatePrep() {
  retryTimer = undefined;
  const step = recipeStep();
  const eggLabel = eggs === 1 ? '1 egg' : `${eggs} eggs`;
  bowlContents.textContent = eggs && !served
    ? [eggLabel, ...(creamAdded ? ['Cream'] : []), ...flavorsAdded].join(' · ')
    : '';
  stirCounter.hidden = step.item !== 'spoon';
  stirCounter.textContent = stirCounter.hidden ? '' : `${step.count} / ${step.target} stirs`;
  prepStep.textContent = step.label;
}

function shakePrep() {
    shake?.cancel();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shake = prep.parentElement.animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-9px)' },
        { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' },
        { transform: 'translateX(0)' }
      ], { duration: 280 });
    }
}

function usePrepItem(source, drop, existingLayer) {
  const item = source.dataset.prepItem;
  if (pouring) return;
  if (item === 'bowl') {
    if (recipeStep().item === 'cone') serveCone();
    else dropBowlOnFreezer();
    return;
  }
  if (item !== recipeStep().item) {
    shakePrep();
    return;
  }
  if (item === 'flavor' && !existingLayer) {
    if (granularFlavors.has(source.dataset.flavor)) {
      if (drop) returnIngredient(source, drop.ghost);
      return;
    }
    if (source.dataset.cut !== 'true') {
      if (drop) returnIngredient(source, drop.ghost);
      shakePrep();
      return;
    }
  }
  if (item === 'egg') eggs++;
  else if (item === 'cream') creamAdded = true;
  else if (item === 'flavor') flavorsAdded.push(source.dataset.flavor);
  else if (item === 'spoon') {
    stirs++;
    mergeStirredLayers();
    renderPrep();
  }
  if (item !== 'spoon') {
    const ingredient = item === 'flavor' ? source.dataset.flavor : item;
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const impact = animate
      ? Math.max(performance.now() + (drop ? dropDuration : 0), jarLayers.at(-1)?.impact ?? 0)
      : null;
    const surfaceAtImpact = jarSurfaceAt(impact ?? performance.now());
    const rect = canvas.getBoundingClientRect();
    const impactX = drop ? (drop.event.clientX - rect.left) * canvas.width / rect.width : jar.x;
    if (!existingLayer) jarLayers.push({ ingredient, impact, impactX, surfaceAtImpact });
    if (item === 'flavor') {
      source.disabled = true;
    } else {
      source.disabled = true;
    }
    if (animate && drop) animateDrop(drop, surfaceAtImpact);
    if (animate && !jarFrame) jarFrame = requestAnimationFrame(animateJar);
    else if (!animate) renderPrep();
  }
  updatePrep();
}

function serveCone() {
  const color = jarColors().at(-1);
  const volume = jarLayers.reduce((total, layer) => total + layerProperties(layer).height, 0);
  const recipeWithOneFlavor = 2 * layersByIngredient.egg.height + layersByIngredient.cream.height + 20;
  const scoopScale = Math.sqrt(volume / recipeWithOneFlavor);
  cone.style.setProperty('--scoop-color', color);
  cone.style.setProperty('--scoop-height', `${34 * scoopScale}%`);
  cone.style.setProperty('--scoop-width', `${Math.min(82, 72 * scoopScale)}%`);
  function complete() {
    pouring = false;
    pourFrame = 0;
    served = true;
    cone.classList.add('served');
    const toppings = flavorsAdded.map(ingredient => {
      const image = ingredientImages.get(ingredient).cloneNode();
      image.classList.add('cone-topping');
      return image;
    });
    const sprinkleColors = flavorsAdded.flatMap(ingredient => particleStyles[ingredient] ?? []);
    const sprinkles = [[24, 71], [36, 56], [45, 80], [56, 66], [68, 79], [76, 68], [51, 42]]
      .map(([x, y], index) => {
        const sprinkle = document.createElement('span');
        sprinkle.className = 'cone-sprinkle';
        sprinkle.style.left = `${x}%`;
        sprinkle.style.top = `${y}%`;
        sprinkle.style.backgroundColor = sprinkleColors[Math.floor(index * sprinkleColors.length / 7)]?.color ?? '#fff9ed';
        sprinkle.style.rotate = `${-40 + (index * 53) % 85}deg`;
        return sprinkle;
      });
    cone.querySelector('.cone-scoop').replaceChildren(...toppings, ...sprinkles);
    prep.querySelector('.bowl-handle').hidden = true;
    cone.style.setProperty('--scoop-fill', '1');
    updatePrep();
    renderPrep();
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    complete();
    return;
  }

  pouring = true;
  const start = performance.now();
  const totalTime = 1750 + 1000 * flavorsAdded.length;
  const fullLiquidArea = areaBelow(jarProfile, jarSurfaceAt(Infinity) - jar.top);
  function frame(now) {
    const elapsed = now - start;
    if (elapsed >= totalTime) {
      complete();
      return;
    }
    const flow = Math.max(0, Math.min(1, (elapsed - 400) / (totalTime - 850)));
    const movement = Math.min(1, elapsed / 400, (totalTime - elapsed) / 450);
    const board = canvas.getBoundingClientRect();
    const target = cone.getBoundingClientRect();
    const tipX = (target.left + target.width / 2 - board.left) * canvas.width / board.width;
    const topY = (target.top + target.height * .15 - board.top) * canvas.height / board.height;
    const offsetX = (tipX - jar.x + 110) * movement;
    const offsetY = (topY - jar.top - 75) * movement;
    const tilt = -pourAngle(fullLiquidArea * (1 - flow)) * movement;
    renderPrep(offsetX, offsetY, now, 1 - flow, tilt);
    cone.style.setProperty('--scoop-fill', flow);
    if (flow > 0 && flow < 1) {
      paint.strokeStyle = color;
      paint.lineWidth = 10 * Math.sin(Math.PI * flow) ** .4;
      paint.beginPath();
      paint.moveTo(jar.x + offsetX - jar.radius * Math.cos(tilt),
        jar.top + offsetY - jar.radius * Math.sin(tilt));
      paint.quadraticCurveTo(tipX, topY - 22, tipX, topY);
      paint.stroke();
    }
    pourFrame = requestAnimationFrame(frame);
  }
  pourFrame = requestAnimationFrame(frame);
}

function layerProgress(impact, now) {
  return impact === null ? 1 : Math.max(0, Math.min(1, (now - impact) / riseDuration));
}

function layerAmount(layer, now) {
  return layer.amount ?? (1 - (1 - layerProgress(layer.impact, now)) ** 3);
}

function jarSurfaceAt(now) {
  return jarLayers.reduce((level, layer) => {
    return level - layerProperties(layer).height * layerAmount(layer, now);
  }, jar.bottom);
}

function animateDrop({ ghost, event }, surface) {
  positionGhost(ghost, event);
  const rect = canvas.getBoundingClientRect();
  const contactY = rect.top + surface * rect.height / canvas.height;
  const dy = Math.max(0, contactY - event.clientY - ghost.getBoundingClientRect().height / 2);
  ghost.removeAttribute('data-prep-item');
  ghost.classList.add('falling-ingredient');
  const fall = ghost.animate([
    { transform: 'translate(-50%, -50%)' },
    { transform: `translate(-50%, calc(-50% + ${dy}px))` }
  ], { duration: dropDuration, easing: 'ease-in', fill: 'forwards' });
  fall.onfinish = () => ghost.remove();
}

function returnIngredient(source, ghost) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    source.classList.remove('dragging');
    ghost.remove();
    return;
  }
  const from = ghost.getBoundingClientRect();
  const to = source.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const motion = ghost.animate([
    { transform: 'translate(-50%, -50%)' },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` }
  ], { duration: 260, easing: 'cubic-bezier(.2,.75,.3,1)', fill: 'forwards' });
  motion.onfinish = () => {
    source.classList.remove('dragging');
    ghost.remove();
  };
}

function animateJar(now) {
  if (drag?.grainPoint && now >= drag.grainVisibleUntil) drag.grainPoint = null;
  renderPrep(drag?.offsetX, drag?.offsetY, now);
  const moving = freezeStart === null && !served && jarLayers.some(layer =>
    layerParticles.get(layer)?.dots.length);
  jarFrame = drag?.grainPoint || moving || jarLayers.some(({ impact }) => impact !== null && now < impact + riseDuration)
    ? requestAnimationFrame(animateJar)
    : 0;
}

function pourGrains(amount) {
  const { source, ghost } = drag;
  let layer = partialPortions.get(source);
  if (!layer) {
    layer = { ingredient: source.dataset.flavor, impact: null, amount: 0 };
    partialPortions.set(source, layer);
    jarLayers.push(layer);
  }
  layer.amount = Math.min(1, layer.amount + amount);
  const scale = String(Math.sqrt(1 - layer.amount));
  ghost.querySelector('.flavor-piece').style.scale = scale;
  source.querySelector('.flavor-piece').style.scale = scale;
  if (layer.amount === 1) {
    partialPortions.delete(source);
    drag.grainPoint = null;
    drag.grainDone = true;
    ghost.hidden = true;
    usePrepItem(source, undefined, layer);
  }
}

function particlesFor(layer) {
  let particles = layerParticles.get(layer);
  if (!particles) {
    particles = {
      now: null,
      dots: (particleStyles[layer.ingredient] ?? []).map(style => ({
        ...style,
        x: .1 + Math.random() * .8,
        y: .15 + Math.random() * .7,
        vx: Math.random() < .5 ? -idleParticleSpeed : idleParticleSpeed,
        vy: Math.random() < .5 ? -idleParticleSpeed : idleParticleSpeed
      }))
    };
    layerParticles.set(layer, particles);
  }
  return particles;
}

function agitateMixture(dx, dy) {
  if (freezeStart !== null || served || pouring || !jarLayers.length || (!dx && !dy)
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const layer of jarLayers) {
    const particles = particlesFor(layer);
    for (const dot of particles.dots) {
      const spin = (dot.y - .5) * dx;
      dot.vx = Math.max(-1.5, Math.min(1.5, dot.vx + (dx * .8 + spin) * .025));
      dot.vy = Math.max(-2, Math.min(2, dot.vy + (dy + (dot.x - .5) * dx) * .045));
    }
  }
  if (!jarFrame) jarFrame = requestAnimationFrame(animateJar);
}

function drawLayerParticles(layer, now, top, bottom, profile) {
  if (bottom - top < 3) return;
  const particles = particlesFor(layer);
  const dt = particles.now === null ? 0 : Math.max(0, Math.min(.04, (now - particles.now) / 1000));
  particles.now = now;
  const damping = Math.exp(-1.2 * dt);
  const positions = [];
  const visibleCount = Math.floor(particles.dots.length * (layer.amount ?? 1));
  for (const dot of particles.dots.slice(0, visibleCount)) {
    for (const [axis, velocity] of [['x', 'vx'], ['y', 'vy']]) {
      dot[axis] += dot[velocity] * dt;
      if (dot[axis] < .035 || dot[axis] > .965) {
        dot[axis] = Math.max(.035, Math.min(.965, dot[axis]));
        dot[velocity] *= -.82;
      }
      dot[velocity] *= damping;
      if (Math.abs(dot[velocity]) < idleParticleSpeed) {
        dot[velocity] = (Math.sign(dot[velocity]) || 1) * idleParticleSpeed;
      }
    }
    const ry = Math.min(dot.radius, (bottom - top) * .44);
    const y = top + ry + (bottom - top - 2 * ry) * dot.y;
    const edges = profile.flatMap((from, index) => {
      const to = profile[(index + 1) % profile.length];
      if ((from.y < y) === (to.y < y)) return [];
      return [from.x + (to.x - from.x) * (y - from.y) / (to.y - from.y)];
    });
    if (edges.length < 2) continue;
    const left = Math.min(...edges) + dot.radius;
    const right = Math.max(...edges) - dot.radius;
    if (right > left) positions.push({ dot, left, right, x: left + (right - left) * dot.x, y, ry });
  }

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < positions.length; i++) {
      const a = positions[i];
      for (let j = i + 1; j < positions.length; j++) {
        const b = positions[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const overlap = a.dot.radius + b.dot.radius - distance;
        if (overlap <= 0) continue;
        const nx = distance ? dx / distance : 1;
        const ny = distance ? dy / distance : 0;
        const force = overlap / 2;
        a.x = Math.max(a.left, Math.min(a.right, a.x - nx * force));
        b.x = Math.max(b.left, Math.min(b.right, b.x + nx * force));
        a.y = Math.max(top + a.ry, Math.min(bottom - a.ry, a.y - ny * force));
        b.y = Math.max(top + b.ry, Math.min(bottom - b.ry, b.y + ny * force));
        if (pass !== 0) continue;
        const width = 2 * jar.radius;
        const height = bottom - top;
        const closingSpeed = (a.dot.vx - b.dot.vx) * width * nx + (a.dot.vy - b.dot.vy) * height * ny;
        if (closingSpeed <= 0) continue;
        a.dot.vx -= closingSpeed * nx / width;
        b.dot.vx += closingSpeed * nx / width;
        a.dot.vy -= closingSpeed * ny / height;
        b.dot.vy += closingSpeed * ny / height;
      }
    }
  }

  const drawn = [];
  for (const { dot, x, y, left, right, ry } of positions) {
    dot.x = (x - left) / (right - left);
    dot.y = (y - top - ry) / (bottom - top - 2 * ry);
    if (drawn.some(other => Math.hypot(x - other.x, y - other.y) < dot.radius + other.radius - .05)) continue;
    paint.globalAlpha = dot.opacity;
    ellipse(x, y, dot.radius, ry, dot.color);
    drawn.push({ x, y, radius: dot.radius });
  }
}

function bowlPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width - bowlArea.x;
  const y = (event.clientY - rect.top) * canvas.height / rect.height - bowlArea.y;
  return { x: x / bowlArea.radiusX, y: y / bowlArea.radiusY };
}

function positionGhost(ghost, event) {
  const rect = prep.getBoundingClientRect();
  ghost.style.left = `${event.clientX - rect.left}px`;
  ghost.style.top = `${event.clientY - rect.top}px`;
}

function jiggleCream(event) {
  const blob = drag.ghost.querySelector('.cream-drop');
  if (!blob || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const dx = event.clientX - drag.lastJiggleX;
  const dy = event.clientY - drag.lastJiggleY;
  if (Math.hypot(dx, dy) < 5 || drag.jiggle?.playState === 'running') return;

  drag.lastJiggleX = event.clientX;
  drag.lastJiggleY = event.clientY;
  const angle = Math.atan2(dy, dx);
  const squash = (x, y) => `rotate(${angle}rad) scale(${x}, ${y}) rotate(${-angle}rad)`;
  drag.jiggle = blob.animate([
    { transform: squash(1, 1) },
    { transform: squash(1.15, .88) },
    { transform: squash(.94, 1.06) },
    { transform: squash(1, 1) }
  ], { duration: 240, easing: 'ease-out' });
}

prep.addEventListener('pointerdown', event => {
  const source = event.target.closest('[data-prep-item]');
  if (!source || source.disabled || source.classList.contains('dragging') || drag || pouring || event.button !== 0) return;
  if (source === freezerDoor) {
    freezerDragged = false;
    if (freezeStart === null) return;
    source.setPointerCapture(event.pointerId);
    drag = { source, id: event.pointerId, startX: event.clientX, startY: event.clientY };
    return;
  }
  if (source.dataset.prepItem === 'bowl') {
    if (served) return;
    source.setPointerCapture(event.pointerId);
    drag = { source, id: event.pointerId, startX: event.clientX, startY: event.clientY };
    return;
  }
  const ghost = source.cloneNode(true);
  ghost.querySelector('.cream-cup')?.classList.replace('cream-cup', 'cream-drop');
  ghost.classList.add('prep-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  prep.append(ghost);
  source.setPointerCapture(event.pointerId);
  source.classList.add('dragging');
  drag = { source, ghost, id: event.pointerId, stirSide: 0, stirred: false };
  drag.grainSample = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  drag.lastJiggleX = event.clientX;
  drag.lastJiggleY = event.clientY;
  positionGhost(ghost, event);
});

prep.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  if (drag.source === freezerDoor) {
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) freezerDragged = true;
    if (freezerDragged) freezerDoor.style.transform = `translate(${dx}px, ${dy}px)`;
    return;
  }
  if (drag.source.dataset.prepItem === 'bowl') {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - drag.startX) * canvas.width / rect.width;
    const y = (event.clientY - drag.startY) * canvas.height / rect.height;
    agitateMixture(x - (drag.offsetX ?? 0), y - (drag.offsetY ?? 0));
    drag.offsetX = x;
    drag.offsetY = y;
    renderPrep(drag.offsetX, drag.offsetY);
    return;
  }
  positionGhost(drag.ghost, event);
  const ingredient = drag.source.dataset.flavor;
  if (granularFlavors.has(ingredient) && !drag.grainDone && recipeStep().item === 'flavor') {
    const { x, y } = bowlPoint(event);
    const previous = drag.grainSample;
    drag.grainSample = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const elapsed = Math.max(8, event.timeStamp - previous.time);
    const distance = Math.hypot(event.clientX - previous.x, event.clientY - previous.y)
      * canvas.width / canvas.getBoundingClientRect().width;
    const excessDistance = distance - .65 * elapsed;
    if (Math.abs(x) <= 1 && y >= -2.5 && y <= .5 && excessDistance > 0) {
      drag.grainPoint = { x: jar.x + x * jar.radius, y: jar.top + y * bowlArea.radiusY };
      drag.grainVisibleUntil = performance.now() + 110;
      pourGrains(Math.min(excessDistance, 40) / 500);
      if (!jarFrame) jarFrame = requestAnimationFrame(animateJar);
    }
  }
  if (drag.source.dataset.prepItem === 'cream') jiggleCream(event);
  if (drag.source.dataset.prepItem !== 'spoon') return;

  const { x, y } = bowlPoint(event);
  const inJar = Math.abs(x) <= 1 && y >= -1 && y * bowlArea.radiusY <= jar.bottom - jar.top;
  if (inJar && drag.spoonPoint) {
    agitateMixture((x - drag.spoonPoint.x) * jar.radius, (y - drag.spoonPoint.y) * bowlArea.radiusY);
  }
  drag.spoonPoint = inJar ? { x, y } : null;
  if (!inJar || Math.abs(x) < .6 || recipeStep().item !== 'spoon') return;
  const side = Math.sign(x);
  if (drag.stirSide === -side) {
    usePrepItem(drag.source);
    drag.stirred = true;
    drag.stirSide = 0;
  } else {
    drag.stirSide = side;
  }
});

function finishDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { source, ghost, stirred, startX, startY, grainDone } = drag;
  drag = null;
  if (source === freezerDoor) {
    freezerDoor.style.transform = '';
    if (event.type !== 'pointerup' || !freezerDragged) return;
    const { x, y } = bowlPoint(event);
    if (Math.abs(x) <= 1 && y >= -1 && y * bowlArea.radiusY <= jar.bottom - jar.top + jar.rimDepth) {
      const rect = canvas.getBoundingClientRect();
      dropFreezerOnBowl({
        x: (event.clientX - startX) * canvas.width / rect.width,
        y: (event.clientY - startY) * canvas.height / rect.height
      });
    }
    return;
  }
  if (source.dataset.prepItem === 'bowl') {
    renderPrep();
    if (event.type !== 'pointerup') return;
    const serving = recipeStep().item === 'cone';
    const rect = (serving ? cone : freezer).getBoundingClientRect();
    if (event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom) {
      if (serving) serveCone();
      else {
        const board = canvas.getBoundingClientRect();
        dropBowlOnFreezer({
          x: (event.clientX - startX) * canvas.width / board.width,
          y: (event.clientY - startY) * canvas.height / board.height
        });
      }
    }
    return;
  }
  const { x, y } = bowlPoint(event);
  const item = source.dataset.prepItem;
  if (grainDone) {
    source.classList.remove('dragging');
    ghost.remove();
    return;
  }
  if (item === 'knife' && event.type === 'pointerup' && recipeStep().item === 'flavor') {
    for (const bowl of prep.querySelectorAll('[data-prep-item="flavor"]:not(:disabled)')) {
      const rect = bowl.getBoundingClientRect();
      if (!granularFlavors.has(bowl.dataset.flavor) && event.clientX >= rect.left && event.clientX <= rect.right
          && event.clientY >= rect.top && event.clientY <= rect.bottom) {
        bowl.dataset.cut = 'true';
        bowl.querySelector('.flavor-piece img').src = `${bowl.dataset.flavor}-cut.png`;
        break;
      }
    }
  }
  const overJar = event.type === 'pointerup' && Math.hypot(x, y) <= 1;
  if (overJar && item !== 'spoon' && item === recipeStep().item) {
    source.classList.remove('dragging');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ghost.remove();
      usePrepItem(source);
    } else {
      usePrepItem(source, { ghost, event });
    }
    return;
  }
  returnIngredient(source, ghost);
  if (overJar && !(item === 'spoon' && (stirred || recipeStep().item === 'spoon'))) shakePrep();
}

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  prep.addEventListener(type, finishDrag);
}

prep.addEventListener('click', event => {
  const source = event.target.closest('[data-prep-item]');
  if (source === freezerDoor) {
    if (event.detail === 0 && freezeStart !== null) dropFreezerOnBowl();
    freezerDragged = false;
    return;
  }
  if (source && !source.disabled && event.detail === 0) usePrepItem(source);
});
prep.addEventListener('dragstart', event => event.preventDefault());

function ellipse(x, y, radiusX, radiusY, color, context = paint) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.fill();
}

function label(text, y, font, color) {
  paint.fillStyle = color;
  paint.textAlign = 'center';
  paint.font = font;
  paint.fillText(text, 300, y);
}

function render() {
  paint.fillStyle = '#ffeadb';
  paint.fillRect(0, 0, 600, 400);
  paint.fillStyle = '#edb0aa';
  paint.fillRect(0, 268, 600, 132);
  label('Ice Cream Maker', 62, 'bold 42px Georgia, serif', '#42273b');
  label('Choose 3 specialty ingredients', 100, '20px system-ui', '#634655');

  paint.fillStyle = '#357e83';
  paint.beginPath();
  paint.moveTo(191, 286);
  paint.bezierCurveTo(199, 369, 401, 369, 409, 286);
  paint.closePath();
  paint.fill();
  ellipse(300, 285, 109, 25, '#174f57');
  ellipse(300, 286, 97, 18, '#78b9ae');
  [...ingredients].forEach((ingredient, index) => {
    const image = ingredientImages.get(ingredient);
    if (!image.complete || !image.naturalWidth) return;

    const scale = 60 / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = 300 + (index - (ingredients.length - 1) / 2) * 54;
    paint.drawImage(image, x - width / 2, 298 - height, width, height);
  });
  label(`${ingredients.length} of 3 selected`, 388, 'bold 16px system-ui', '#42273b');
}

function updateSelection() {
  selectedIngredients.replaceChildren();
  ingredients.forEach((ingredient, index) => {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = `${ingredient} ×`;
    remove.setAttribute('aria-label', `Remove ${ingredient} in slot ${index + 1}`);
    remove.addEventListener('click', () => {
      ingredients.splice(index, 1);
      updateSelection();
      (selectedIngredients.children[index] ?? selectedIngredients.lastElementChild ?? ingredientSearch).focus();
    });
    selectedIngredients.append(remove);
  });
  buttons.forEach(button => { button.disabled = ingredients.length >= specialtyCount; });
  confirmButton.disabled = ingredients.length !== specialtyCount;
  selection.textContent = ingredients.length
    ? `Selected: ${ingredients.join(', ')}.`
    : 'No ingredients selected.';
  render();
}

ingredientSearch.addEventListener('input', () => {
  const query = ingredientSearch.value.trim().toLowerCase();
  let matches = 0;
  buttons.forEach(button => {
    const match = button.dataset.ingredient.includes(query);
    button.closest('li').hidden = !match;
    if (match) matches++;
  });
  document.querySelector('#noIngredients').hidden = matches > 0;
});

buttons.forEach(button => {
  button.querySelector('img').addEventListener('load', () => {
    if (prep.hidden && ingredients.includes(button.dataset.ingredient)) render();
  });

  button.addEventListener('click', () => {
    if (ingredients.length >= specialtyCount) return;
    ingredients.push(button.dataset.ingredient);
    updateSelection();
    if (button.disabled && document.activeElement === button) confirmButton.focus();
  });
});

function prepareLocalTestStep() {
  if (window.location.host !== 'localhost:63342') return;
  const requestedStep = new URLSearchParams(window.location.search).get('test-step');
  if (!/^[1-7]$/.test(requestedStep ?? '')) return;
  const step = Number(requestedStep);

  if (step > 1) {
    eggs = 2;
    jarLayers.push({ ingredient: 'egg', impact: null }, { ingredient: 'egg', impact: null });
  }
  if (step > 2) {
    creamAdded = true;
    jarLayers.push({ ingredient: 'cream', impact: null });
  }
  if (step > 3) {
    stirs = 10;
    mergeStirredLayers();
  }
  if (step > 4) {
    for (const ingredient of ingredients) {
      flavorsAdded.push(ingredient);
      jarLayers.push({ ingredient, impact: null });
    }
    prep.querySelectorAll('[data-prep-item="flavor"]').forEach(portion => { portion.disabled = true; });
  }
  if (step > 5) {
    stirs += specialtyStirTarget;
    mergeStirredLayers();
  }
  frozen = step > 6;
  prep.querySelectorAll('[data-prep-item="egg"]').forEach(egg => { egg.disabled = eggs === 2; });
  prep.querySelector('[data-prep-item="cream"]').disabled = creamAdded;
  updatePrep();
}

confirmButton.addEventListener('click', () => {
  if (ingredients.length !== specialtyCount) return;
  document.querySelector('.ingredients').hidden = true;
  confirmButton.hidden = true;
  prep.hidden = false;
  document.querySelector('#manualFlavors').textContent = flavorInstructions();

  const flavors = document.querySelector('#flavors');
  for (const ingredient of new Set(ingredients)) {
    const contents = document.createElement('span');
    contents.className = 'ingredient-bowl';
    const portions = ingredients.filter(choice => choice === ingredient).length;
    contents.style.setProperty('--portions', portions);
    for (let index = 0; index < portions; index++) {
      const portion = document.createElement('button');
      portion.type = 'button';
      portion.className = 'prep-item flavor-portion';
      portion.dataset.prepItem = 'flavor';
      portion.dataset.flavor = ingredient;
      portion.setAttribute('aria-label', `${ingredient} ${index + 1} of ${portions}`);
      const piece = document.createElement('span');
      piece.classList.add('flavor-piece');
      piece.append(ingredientImages.get(ingredient).cloneNode());
      portion.append(piece);
      contents.append(portion);
    }
    flavors.append(contents);
  }

  prepareLocalTestStep();
  renderPrep();
  document.querySelector('#openManual').focus();
});

function renderPrep(offsetX = 0, offsetY = 0, now = performance.now(), fill = freezeStart === null && !served ? 1 : 0, tilt = 0) {
  paint.fillStyle = '#f4c6b7';
  paint.fillRect(0, 0, 600, 400);
  paint.strokeStyle = '#dca197';
  paint.lineWidth = 2;
  paint.strokeRect(8, 8, 584, 384);
  label('Ice Cream Maker', 51, 'bold 36px Georgia, serif', '#42273b');
  if (served) return;
  paint.save();
  paint.translate(offsetX, offsetY);
  paint.translate(jar.x, jar.top);
  paint.rotate(tilt);
  paint.translate(-jar.x, -jar.top);
  drawJar(now, fill, tilt);
  paint.restore();
  if (drag?.grainPoint) {
    const { x, y } = drag.grainPoint;
    const surface = jarSurfaceAt(now);
    const { color } = layersByIngredient[drag.source.dataset.flavor];
    for (let index = 0; index < 9; index++) {
      const progress = (now / 420 + index / 9) % 1;
      ellipse(x + Math.sin(index * 7) * 6 * progress, y + (surface - y) * progress ** 2,
        1.2, 1.2, color);
    }
  }
  if (!jarFrame && !pouring && fill > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      && jarLayers.some(layer => layerParticles.get(layer)?.dots.length)) {
    jarFrame = requestAnimationFrame(animateJar);
  }
}

function mixColor(from, to, amount) {
  return from.map((channel, i) => channel + (to[i] - channel) * amount);
}

function specialtyMixProgress() {
  return Math.min(1, Math.max(0, stirs - 10) / specialtyStirTarget);
}

function layerProperties(layer) {
  return layer.mixture ?? layersByIngredient[layer.ingredient];
}

function mergeStirredLayers() {
  const baseReady = stirs === 10;
  if (jarLayers.length < 2 || (!baseReady && specialtyMixProgress() < 1)) return;
  const color = jarColors().at(-1);
  const hex = color.match(/\d+/g).map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
  let height = 0;
  let weight = 0;
  for (const layer of jarLayers) {
    const properties = layerProperties(layer);
    height += properties.height;
    weight += properties.height * (properties.opacity ?? 1);
  }
  const dots = jarLayers.flatMap(layer => particlesFor(layer).dots);
  const mixture = {
    ingredient: baseReady ? 'base' : 'mixed',
    mixture: { color: `#${hex}`, height, opacity: baseReady ? weight / height : 1 },
    impact: null
  };
  layerParticles.set(mixture, { now: null, dots });
  jarLayers.splice(0, jarLayers.length, mixture);
}

function jarColors() {
  const layers = jarLayers.map(layer => {
    const { color, height, opacity = 1 } = layerProperties(layer);
    return { ingredient: layer.ingredient, weight: height * opacity, rgb: color.match(/\w\w/g).map(hex => parseInt(hex, 16)) };
  });
  const average = entries => {
    const weight = entries.reduce((total, layer) => total + layer.weight, 0);
    return [0, 1, 2].map(i => entries.reduce((total, layer) => total + layer.rgb[i] * layer.weight, 0) / weight);
  };
  const isBase = layer => ['egg', 'cream', 'base'].includes(layer.ingredient);
  const base = average(layers.filter(isBase));
  const all = average(layers);
  const firstMix = Math.min(1, stirs / 10);
  const finalMix = specialtyMixProgress();
  return layers.map(layer => {
    const start = isBase(layer) ? mixColor(layer.rgb, base, firstMix) : layer.rgb;
    return `rgb(${mixColor(start, all, finalMix).map(Math.round).join(',')})`;
  });
}

// Sample the same jar silhouette used by the canvas mask.
const jarProfile = [0, Math.PI].flatMap((start, index) => {
  const centerY = index === 0 ? jar.bottom : jar.top;
  return Array.from({ length: 33 }, (_, point) => {
    const angle = start + Math.PI * point / 32;
    return { x: jar.radius * Math.cos(angle), y: centerY - jar.top + jar.rimDepth * Math.sin(angle) };
  });
});

function areaBelow(points, level) {
  const clipped = [];
  for (let i = 0; i < points.length; i++) {
    const from = points[i];
    const to = points[(i + 1) % points.length];
    if (from.y >= level) clipped.push(from);
    if ((from.y >= level) !== (to.y >= level)) {
      const fraction = (level - from.y) / (to.y - from.y);
      clipped.push({ x: from.x + (to.x - from.x) * fraction, y: level });
    }
  }
  let area = 0;
  clipped.forEach((point, index) => {
    const next = clipped[(index + 1) % clipped.length];
    area += point.x * next.y - next.x * point.y;
  });
  return Math.abs(area) / 2;
}

function levelForArea(points, area, minY, maxY) {
  let low = minY;
  let high = maxY;
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (areaBelow(points, mid) > area) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

function rotateJarProfile(angle, profile = jarProfile) {
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  return profile.map(({ x, y }) => ({
    x: x * cosine - y * sine,
    y: x * sine + y * cosine
  }));
}

function pourAngle(remainingArea, profile = jarProfile, radius = jar.radius) {
  if (remainingArea <= 0) return Math.PI / 2;
  let low = 0;
  let high = Math.PI / 2;
  for (let i = 0; i < 16; i++) {
    const angle = (low + high) / 2;
    const lipY = radius * Math.sin(angle);
    const capacity = areaBelow(rotateJarProfile(angle, profile), lipY);
    if (capacity > remainingArea) low = angle;
    else high = angle;
  }
  return (low + high) / 2;
}

const freezerProfile = [0, Math.PI].flatMap((start, index) =>
  Array.from({ length: 33 }, (_, point) => {
    const angle = start + Math.PI * point / 32;
    return { x: 40 * Math.cos(angle), y: (index === 0 ? 72 : 0) + 10 * Math.sin(angle) };
  })
);
const freezerFullArea = areaBelow(freezerProfile, 8);
const freezerLiquid = freezerDoor.querySelector('.freezer-compartment');
const [freezerLiquidBody, ...freezerLiquidCaps] = freezerLiquid.children;

function freezerUprightSurface(fill) {
  return 72 - 64 * fill;
}

function drawFreezerLiquid(fill, tilt = 0) {
  freezerLiquid.style.visibility = fill > 0 ? 'visible' : 'hidden';
  if (fill <= 0) return;
  const profile = rotateJarProfile(tilt, freezerProfile);
  const heights = profile.map(point => point.y);
  const surface = tilt === 0 ? freezerUprightSurface(fill)
    : levelForArea(profile, fill * freezerFullArea, Math.min(...heights), Math.max(...heights));
  const edges = profile.flatMap((from, index) => {
    const to = profile[(index + 1) % profile.length];
    if ((from.y < surface) === (to.y < surface)) return [];
    return [from.x + (to.x - from.x) * (surface - from.y) / (to.y - from.y)];
  });
  const left = Math.min(...edges);
  const right = Math.max(...edges);
  freezerLiquid.setAttribute('transform', `translate(55 20) rotate(${-tilt * 180 / Math.PI}) translate(-55 -20)`);
  freezerLiquidBody.setAttribute('y', 20 + surface);
  for (const cap of freezerLiquidCaps) {
    cap.setAttribute('cx', 55 + (left + right) / 2);
    cap.setAttribute('cy', 20 + surface);
    cap.setAttribute('rx', (right - left) / 2);
  }
}

function drawJar(now, fill, tilt) {
  const { x, top, bottom, radius, rimDepth } = jar;
  function rim(y, front) {
    paint.beginPath();
    paint.ellipse(x, y, radius, rimDepth, 0, front ? 0 : Math.PI, front ? Math.PI : fullTurn);
    paint.stroke();
  }

  paint.lineWidth = 2;
  paint.strokeStyle = '#507c87aa';
  rim(top, false);
  rim(bottom, false);

  let level = bottom;
  const splashes = [];
  const colors = jarColors();
  const finalMix = specialtyMixProgress();
  const rotatedProfile = rotateJarProfile(tilt);
  const minY = Math.min(...rotatedProfile.map(point => point.y));
  const maxY = Math.max(...rotatedProfile.map(point => point.y));
  const extent = bottom - top + radius + rimDepth + 2;
  let previousY = maxY;
  let unscaledLevel = bottom;
  let topLayer;
  paint.save();
  paint.beginPath();
  paint.moveTo(x - radius, top);
  paint.ellipse(x, top, radius, rimDepth, 0, Math.PI, fullTurn);
  paint.lineTo(x + radius, bottom);
  paint.ellipse(x, bottom, radius, rimDepth, 0, 0, Math.PI);
  paint.closePath();
  paint.clip();
  // The clip rotates with the jar. The liquid is drawn in screen-aligned axes.
  paint.translate(x, top);
  paint.rotate(-tilt);
  for (const [index, layer] of jarLayers.entries()) {
    const { impact, impactX, surfaceAtImpact } = layer;
    if (fill === 0) break;
    const { height, opacity = 1 } = layerProperties(layer);
    const mixedOpacity = opacity + (1 - opacity) * finalMix;
    const color = colors[index];
    if (impact !== null && now < impact) break;
    const progress = layerProgress(impact, now);
    const amount = layerAmount(layer, now);
    const surface = level - height * fill * amount;
    if (progress < 1) splashes.push({ surface: surfaceAtImpact, impactX, color, progress, opacity: mixedOpacity });
    if (surface === level) continue;
    unscaledLevel -= height * amount;
    const surfaceY = tilt === 0 ? surface - top
      : levelForArea(rotatedProfile, fill * areaBelow(jarProfile, unscaledLevel - top), minY, maxY);
    paint.globalAlpha = mixedOpacity;
    paint.fillStyle = color;
    // Match the front curve of the liquid surface at each layer boundary.
    paint.beginPath();
    paint.moveTo(-extent, surfaceY);
    paint.lineTo(-radius, surfaceY);
    paint.ellipse(0, surfaceY, radius, rimDepth, 0, Math.PI, 0, true);
    paint.lineTo(extent, surfaceY);
    paint.lineTo(extent, previousY);
    paint.lineTo(radius, previousY);
    paint.ellipse(0, previousY, radius, rimDepth, 0, 0, Math.PI);
    paint.lineTo(-extent, previousY);
    paint.closePath();
    paint.fill();
    paint.save();
    paint.clip();
    drawLayerParticles(layer, now, surfaceY, previousY, rotatedProfile);
    paint.restore();
    topLayer = { color, opacity: mixedOpacity };
    previousY = surfaceY;
    level = surface;
  }
  if (topLayer) {
    const intersections = [];
    for (let index = 0; index < rotatedProfile.length; index++) {
      const from = rotatedProfile[index];
      const to = rotatedProfile[(index + 1) % rotatedProfile.length];
      if ((from.y < previousY) === (to.y < previousY)) continue;
      const fraction = (previousY - from.y) / (to.y - from.y);
      intersections.push(from.x + fraction * (to.x - from.x));
    }
    if (intersections.length >= 2) {
      const left = Math.min(...intersections);
      const right = Math.max(...intersections);
      const capRadius = (right - left) / 2;
      const capCenter = (left + right) / 2;
      paint.globalAlpha = topLayer.opacity;
      ellipse(capCenter, previousY, capRadius, rimDepth, topLayer.color);
      ellipse(capCenter, previousY, capRadius, rimDepth, '#ffffff25');
    }
  }
  paint.restore();

  paint.strokeStyle = '#507c87';
  paint.beginPath();
  paint.moveTo(x - radius, top);
  paint.lineTo(x - radius, bottom);
  paint.moveTo(x + radius, top);
  paint.lineTo(x + radius, bottom);
  paint.stroke();
  rim(top, true);
  rim(bottom, true);

  paint.save();
  paint.beginPath();
  paint.rect(x - radius, -canvas.height, radius * 2, canvas.height * 3);
  paint.clip();
  for (const { surface, impactX, color, progress, opacity } of splashes) {
    paint.globalAlpha = (1 - progress) * opacity;
    for (const direction of [-1, 1]) {
      for (let i = 1; i <= 3; i++) {
        const distance = direction * (8 + progress * (12 + i * 10));
        const arc = Math.sin(Math.PI * progress) * (12 + i * 9);
        ellipse(impactX + distance, surface - arc, 2 + i / 2, 3 + i / 2, color);
      }
    }
  }
  paint.restore();
}

document.querySelector('#openManual').addEventListener('click', () => manual.showModal());

document.querySelector('#cancelPrep').addEventListener('click', () => {
  if (drag) finishDrag({ type: 'pointercancel', pointerId: drag.id });
  shake?.cancel();
  clearFreeze();
  cancelAnimationFrame(pourFrame);
  freezerPour.clearRect(0, 0, canvas.width, canvas.height);
  pourFrame = 0;
  pouring = false;
  freezerDoor.style.transform = '';
  freezerDragged = false;
  window.clearTimeout(retryTimer);
  frozen = false;
  served = false;
  cone.classList.remove('served');
  cone.querySelector('.cone-scoop').replaceChildren();
  prep.querySelector('.bowl-handle').hidden = false;
  cone.style.removeProperty('--scoop-fill');
  cone.style.removeProperty('--scoop-color');
  cone.style.removeProperty('--scoop-height');
  cone.style.removeProperty('--scoop-width');
  eggs = 0;
  creamAdded = false;
  stirs = 0;
  flavorsAdded.length = 0;
  jarLayers.length = 0;
  cancelAnimationFrame(jarFrame);
  jarFrame = 0;
  prep.querySelectorAll('.prep-ghost').forEach(ghost => ghost.remove());
  prep.querySelectorAll('.dragging').forEach(source => source.classList.remove('dragging'));
  updatePrep();
  prep.querySelectorAll('.supplies [data-prep-item]').forEach(item => {
    item.disabled = false;
  });
  document.querySelector('#flavors').replaceChildren();
  prep.hidden = true;
  document.querySelector('.ingredients').hidden = false;
  confirmButton.hidden = false;
  render();
  confirmButton.focus();
});

render();
