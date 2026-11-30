const canvas = document.querySelector('#kitchen');
const paint = canvas.getContext('2d');
const buttons = [...document.querySelectorAll('[data-ingredient]')];
const selection = document.querySelector('#selection');
const ingredients = [];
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
  egg: { height: 10, color: '#f8ce47' },
  cream: { height: 15, color: '#fff1cf' },
  chocolate: { height: 20, color: '#80513b' },
  strawberry: { height: 20, color: '#ef7892' },
  eggplant: { height: 20, color: '#8254a0' }
};
const jarLayers = [];
const dropDuration = 220;
const riseDuration = 360;
let jarFrame = 0;
const fullTurn = 2 * Math.PI;
let eggs = 0;
let creamAdded = false;
const flavorsAdded = [];
let stirs = 0;
let drag = null;
let shake;
const freezer = document.querySelector('#freezer');
const freezeClock = document.querySelector('#freezeClock');
let freezeStart = null;
let freezeTimer;
let retryTimer;
let frozen = false;
let pourFrame = 0;
let pouring = false;
const freezerImage = freezer.querySelector('img');

function clearFreeze() {
  window.clearInterval(freezeTimer);
  freezeStart = null;
  freezeClock.hidden = true;
  freezeClock.classList.remove('ready');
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

function dropBowlOnFreezer() {
  if (frozen || pouring || retryTimer !== undefined) return;
  if (recipeStep().item !== null) {
    shakePrep();
    return;
  }
  if (freezeStart === null) {
    animateFreezerPour(false, () => {
      freezeStart = performance.now();
      freezeClock.hidden = false;
      updateFreezeClock();
      freezeTimer = window.setInterval(updateFreezeClock, 50);
    });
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
  });
}

function animateFreezerPour(returning, complete) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    complete();
    renderPrep();
    return;
  }

  pouring = true;
  cancelAnimationFrame(jarFrame);
  jarFrame = 0;
  const start = performance.now();
  const color = jarColors().at(-1);
  const tiltTime = 400;
  const settleTime = 450;
  const totalTime = 1750 + 1000 * flavorsAdded.length;
  const streamTime = totalTime - tiltTime - settleTime;
  function frame(now) {
    const elapsed = now - start;
    const flow = Math.max(0, Math.min(1, (elapsed - tiltTime) / streamTime));
    const approach = Math.max(0, Math.min(1, elapsed / tiltTime, (totalTime - elapsed) / settleTime));
    const movement = approach * approach * (3 - 2 * approach);
    const board = canvas.getBoundingClientRect();
    const target = freezer.getBoundingClientRect();
    const freezerX = (target.left + target.width / 2 - board.left) * canvas.width / board.width;
    const freezerY = (target.top + target.height / 2 - board.top) * canvas.height / board.height;
    const offsetX = (freezerX - jar.x - 105) * movement;
    const offsetY = (returning ? 64 : -12) * movement;
    const tilt = returning ? 0 : .62 * movement;
    renderPrep(offsetX, offsetY, now, returning ? flow : 1 - flow, tilt);
    if (returning) freezerImage.style.transform = `translateY(${-95 * board.height / canvas.height * movement}px) rotate(${-25 * movement}deg)`;

    if (flow > 0 && flow < 1) {
      const lipX = jar.x + offsetX + (returning ? 0 : jar.radius * Math.cos(tilt));
      const lipY = jar.top + offsetY + (returning ? 0 : jar.radius * Math.sin(tilt));
      const doorX = freezerX - 22;
      const doorY = freezerY - (returning ? 113 : 4);
      const [fromX, fromY, toX, toY] = returning
        ? [doorX, doorY, lipX, lipY]
        : [lipX, lipY, doorX, doorY];
      paint.save();
      paint.strokeStyle = color;
      paint.lineWidth = 11 * Math.sin(Math.PI * flow) ** .4;
      paint.lineCap = 'round';
      paint.beginPath();
      paint.moveTo(fromX, fromY);
      paint.quadraticCurveTo(toX, fromY + 8, toX, toY);
      paint.stroke();
      for (let i = 0; i < 6; i++) {
        const age = (flow * 3 + i / 6) % 1;
        const direction = i % 2 === 0 ? -1 : 1;
        paint.globalAlpha = (1 - age) * Math.min(1, flow * 8, (1 - flow) * 8);
        const x = toX + direction * age * (16 + i * 2);
        const y = toY - Math.sin(age * Math.PI) * (15 + i * 2);
        ellipse(x, y, 2 + i % 3, 2.5 + i % 3, color);
      }
      paint.restore();
    }
    if (elapsed < totalTime) {
      pourFrame = requestAnimationFrame(frame);
    } else {
      pourFrame = 0;
      pouring = false;
      freezerImage.style.transform = '';
      complete();
      renderPrep();
    }
  }
  pourFrame = requestAnimationFrame(frame);
}

function recipeStep() {
  if (eggs < 2) return { item: 'egg', label: 'Step 1' };
  if (!creamAdded) return { item: 'cream', label: 'Step 2' };
  if (stirs < 10) return { item: 'spoon', label: 'Step 3', count: stirs, target: 10 };
  if (flavorsAdded.length < ingredients.length) return { item: 'flavor', label: 'Step 4' };
  const target = 10 * ingredients.length;
  if (stirs - 10 < target) return { item: 'spoon', label: 'Step 5', count: stirs - 10, target };
  return { item: null, label: frozen ? 'Step 7' : 'Step 6' };
}

function updatePrep() {
  retryTimer = undefined;
  const step = recipeStep();
  const eggLabel = eggs === 1 ? '1 egg' : `${eggs} eggs`;
  bowlContents.textContent = eggs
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

function usePrepItem(source, drop) {
  const item = source.dataset.prepItem;
  if (item === 'bowl') {
    dropBowlOnFreezer();
    return;
  }
  if (item !== recipeStep().item) {
    shakePrep();
    return;
  }
  if (item === 'egg') eggs++;
  else if (item === 'cream') creamAdded = true;
  else if (item === 'flavor') flavorsAdded.push(source.dataset.flavor);
  else if (item === 'spoon') {
    stirs++;
    renderPrep();
  }
  if (item !== 'spoon') {
    const ingredient = item === 'flavor' ? source.dataset.flavor : item;
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const impact = animate ? performance.now() + (drop ? dropDuration : 0) : null;
    jarLayers.push({ ingredient, impact });
    if (item === 'flavor') {
      updateFlavorBowl(source, Number(source.dataset.remaining) - 1);
    } else {
      source.disabled = true;
    }
    if (animate && drop) animateDrop(drop);
    if (animate && !jarFrame) jarFrame = requestAnimationFrame(animateJar);
    else if (!animate) renderPrep();
  }
  updatePrep();
}

function animateDrop({ ghost, event }) {
  positionGhost(ghost, event);
  const rect = canvas.getBoundingClientRect();
  const dx = rect.left + jar.x * rect.width / canvas.width - event.clientX;
  const dy = rect.top + (jar.top + 30) * rect.height / canvas.height - event.clientY;
  ghost.removeAttribute('data-prep-item');
  ghost.classList.add('falling-ingredient');
  const fall = ghost.animate([
    { transform: 'translate(-50%, -50%)', opacity: 1 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.55)`, opacity: 0 }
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
  renderPrep(drag?.offsetX, drag?.offsetY, now);
  jarFrame = jarLayers.some(({ impact }) => impact !== null && now < impact + riseDuration)
    ? requestAnimationFrame(animateJar)
    : 0;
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
  if (source.dataset.prepItem === 'bowl') {
    if (frozen) return;
    source.setPointerCapture(event.pointerId);
    drag = { source, id: event.pointerId, startX: event.clientX, startY: event.clientY };
    return;
  }
  const ghost = source.cloneNode(true);
  ghost.querySelectorAll('.flavor-piece').forEach((piece, index) => {
    if (index > 0) piece.remove();
  });
  ghost.querySelector('.ingredient-bowl')?.classList.remove('ingredient-bowl');
  ghost.querySelector('.cream-cup')?.classList.replace('cream-cup', 'cream-drop');
  ghost.classList.add('prep-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  prep.append(ghost);
  source.setPointerCapture(event.pointerId);
  source.classList.add('dragging');
  drag = { source, ghost, id: event.pointerId, stirSide: 0, stirred: false };
  drag.lastJiggleX = event.clientX;
  drag.lastJiggleY = event.clientY;
  positionGhost(ghost, event);
});

prep.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  if (drag.source.dataset.prepItem === 'bowl') {
    const rect = canvas.getBoundingClientRect();
    drag.offsetX = (event.clientX - drag.startX) * canvas.width / rect.width;
    drag.offsetY = (event.clientY - drag.startY) * canvas.height / rect.height;
    renderPrep(drag.offsetX, drag.offsetY);
    return;
  }
  positionGhost(drag.ghost, event);
  if (drag.source.dataset.prepItem === 'cream') jiggleCream(event);
  if (drag.source.dataset.prepItem !== 'spoon' || recipeStep().item !== 'spoon') return;

  const { x, y } = bowlPoint(event);
  if (Math.abs(x) < .6 || Math.abs(x) > 1 || y < -1 || y * bowlArea.radiusY > jar.bottom - jar.top) return;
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
  const { source, ghost, stirred } = drag;
  drag = null;
  if (source.dataset.prepItem === 'bowl') {
    renderPrep();
    const rect = freezer.getBoundingClientRect();
    if (event.type === 'pointerup' && event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom) dropBowlOnFreezer();
    return;
  }
  const { x, y } = bowlPoint(event);
  const overJar = event.type === 'pointerup' && Math.hypot(x, y) <= 1;
  const item = source.dataset.prepItem;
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
  if (source && !source.disabled && event.detail === 0) usePrepItem(source);
});
prep.addEventListener('dragstart', event => event.preventDefault());

function ellipse(x, y, radiusX, radiusY, color) {
  paint.fillStyle = color;
  paint.beginPath();
  paint.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  paint.fill();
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
  label('Choose 1 to 3 ingredients', 100, '20px system-ui', '#634655');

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
  buttons.forEach(button => { button.disabled = ingredients.length === 3; });
  confirmButton.disabled = ingredients.length === 0;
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
    if (ingredients.length >= 3) return;
    ingredients.push(button.dataset.ingredient);
    updateSelection();
    if (button.disabled && document.activeElement === button) confirmButton.focus();
  });
});

function updateFlavorBowl(bowl, remaining) {
  bowl.dataset.remaining = String(remaining);
  bowl.disabled = remaining === 0;
  bowl.setAttribute('aria-label', `${bowl.dataset.flavor}, ${remaining} portions remaining`);
  bowl.querySelectorAll('.flavor-piece').forEach((piece, index) => {
    piece.hidden = index >= remaining;
  });
}

confirmButton.addEventListener('click', () => {
  if (ingredients.length === 0) return;
  document.querySelector('#specialtyStirs').textContent = String(10 * ingredients.length);
  document.querySelector('.ingredients').hidden = true;
  confirmButton.hidden = true;
  prep.hidden = false;

  const flavors = document.querySelector('#flavors');
  for (const ingredient of new Set(ingredients)) {
    const bowl = document.createElement('button');
    bowl.type = 'button';
    bowl.className = 'prep-item';
    bowl.dataset.prepItem = 'flavor';
    bowl.dataset.flavor = ingredient;
    const contents = document.createElement('span');
    contents.className = 'ingredient-bowl';
    const portions = ingredients.filter(choice => choice === ingredient).length;
    contents.style.setProperty('--portions', portions);
    for (let index = 0; index < portions; index++) {
      const piece = ingredientImages.get(ingredient).cloneNode();
      piece.classList.add('flavor-piece');
      contents.append(piece);
    }
    bowl.append(contents);
    updateFlavorBowl(bowl, portions);
    flavors.append(bowl);
  }

  renderPrep();
  document.querySelector('#openManual').focus();
});

function renderPrep(offsetX = 0, offsetY = 0, now = performance.now(), fill = freezeStart === null ? 1 : 0, tilt = 0) {
  paint.fillStyle = '#f4c6b7';
  paint.fillRect(0, 0, 600, 400);
  paint.strokeStyle = '#dca197';
  paint.lineWidth = 2;
  paint.strokeRect(8, 8, 584, 384);
  label('Ice Cream Maker', 51, 'bold 36px Georgia, serif', '#42273b');
  paint.save();
  paint.translate(offsetX, offsetY);
  paint.translate(jar.x, jar.top);
  paint.rotate(tilt);
  paint.translate(-jar.x, -jar.top);
  drawJar(now, fill);
  paint.restore();
}

function mixColor(from, to, amount) {
  return from.map((channel, i) => channel + (to[i] - channel) * amount);
}

function jarColors() {
  const layers = jarLayers.map(({ ingredient }) => {
    const { color, height } = layersByIngredient[ingredient];
    return { ingredient, height, rgb: color.match(/\w\w/g).map(hex => parseInt(hex, 16)) };
  });
  const average = entries => {
    const height = entries.reduce((total, layer) => total + layer.height, 0);
    return [0, 1, 2].map(i => entries.reduce((total, layer) => total + layer.rgb[i] * layer.height, 0) / height);
  };
  const isBase = layer => layer.ingredient === 'egg' || layer.ingredient === 'cream';
  const base = average(layers.filter(isBase));
  const all = average(layers);
  const firstMix = Math.min(1, stirs / 10);
  const finalMix = ingredients.length ? Math.min(1, Math.max(0, stirs - 10) / (10 * ingredients.length)) : 0;
  return layers.map(layer => {
    const start = isBase(layer) ? mixColor(layer.rgb, base, firstMix) : layer.rgb;
    return `rgb(${mixColor(start, all, finalMix).map(Math.round).join(',')})`;
  });
}

function drawJar(now, fill) {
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
  let surfaceColor;
  for (const [index, { ingredient, impact }] of jarLayers.entries()) {
    if (fill === 0) break;
    const height = layersByIngredient[ingredient].height * fill;
    const color = colors[index];
    if (impact !== null && now < impact) break;
    const progress = impact === null ? 1 : Math.min(1, (now - impact) / riseDuration);
    const surface = level - height * (1 - (1 - progress) ** 3);
    if (progress < 1) splashes.push({ surface, color, progress });
    paint.fillStyle = color;
    paint.beginPath();
    paint.moveTo(x - radius, surface);
    paint.lineTo(x - radius, level);
    paint.ellipse(x, level, radius, rimDepth, 0, Math.PI, 0, true);
    paint.lineTo(x + radius, surface);
    paint.closePath();
    paint.fill();
    ellipse(x, surface, radius, rimDepth, color);
    surfaceColor = color;
    level = surface;
  }
  if (surfaceColor) ellipse(x, level, radius, rimDepth, '#ffffff25');

  paint.strokeStyle = '#507c87';
  paint.beginPath();
  paint.moveTo(x - radius, top);
  paint.lineTo(x - radius, bottom);
  paint.moveTo(x + radius, top);
  paint.lineTo(x + radius, bottom);
  paint.stroke();
  rim(top, true);
  rim(bottom, true);

  for (const { surface, color, progress } of splashes) {
    paint.globalAlpha = 1 - progress;
    for (const direction of [-1, 1]) {
      for (let i = 1; i <= 3; i++) {
        const distance = direction * (8 + progress * (12 + i * 10));
        const arc = Math.sin(Math.PI * progress) * (12 + i * 9);
        ellipse(x + distance, surface - arc, 2 + i / 2, 3 + i / 2, color);
      }
    }
  }
  paint.globalAlpha = 1;
}

document.querySelector('#openManual').addEventListener('click', () => manual.showModal());

document.querySelector('#cancelPrep').addEventListener('click', () => {
  if (drag) finishDrag({ type: 'pointercancel', pointerId: drag.id });
  shake?.cancel();
  clearFreeze();
  cancelAnimationFrame(pourFrame);
  pourFrame = 0;
  pouring = false;
  freezerImage.style.transform = '';
  window.clearTimeout(retryTimer);
  frozen = false;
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
