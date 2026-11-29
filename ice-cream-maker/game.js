const canvas = document.querySelector('#kitchen');
const paint = canvas.getContext('2d');
const buttons = [...document.querySelectorAll('[data-ingredient]')];
const selection = document.querySelector('#selection');
const ingredients = new Set();
const ingredientImages = new Map(buttons.map(button => [
  button.dataset.ingredient,
  button.querySelector('img')
]));
const confirmButton = document.querySelector('#confirm');
const prep = document.querySelector('#prep');
const manual = document.querySelector('#manual');
const bowlContents = document.querySelector('#bowlContents');
const prepStep = document.querySelector('#prepStep');
const bowlArea = { x: 300, y: 201, radiusX: 98, radiusY: 34 };
const fullTurn = 2 * Math.PI;
let eggs = 0;
let creamAdded = false;
const flavorsAdded = new Set();
let stirs = 0;
let drag = null;
let shake;

function recipeStep() {
  if (eggs < 2) return { item: 'egg', label: eggs ? 'Add 1 more egg.' : 'Add 2 eggs.' };
  if (!creamAdded) return { item: 'cream', label: 'Add the cream.' };
  if (stirs < 10) return { item: 'spoon', label: 'Drag the spoon in circles.', count: stirs, target: 10 };
  if (flavorsAdded.size < ingredients.size) return { item: 'flavor', label: 'Add your chosen ingredients.' };
  const target = 10 * ingredients.size;
  if (stirs - 10 < target) return { item: 'spoon', label: 'Stir again.', count: stirs - 10, target };
  return { item: null, label: 'Ready for the freezer!' };
}

function updatePrep() {
  const step = recipeStep();
  const eggLabel = eggs === 1 ? '1 egg' : `${eggs} eggs`;
  bowlContents.textContent = step.item === 'spoon'
    ? `${step.count} / ${step.target} stirs`
    : [eggLabel, ...(creamAdded ? ['Cream'] : []), ...flavorsAdded].join(' · ');
  bowlContents.classList.toggle('stir-counter', step.item === 'spoon');
  prepStep.textContent = step.label;
}

function usePrepItem(source) {
  const item = source.dataset.prepItem;
  if (item !== recipeStep().item) {
    shake?.cancel();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shake = prep.parentElement.animate([
        { transform: 'translateX(0)' }, { transform: 'translateX(-9px)' },
        { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' },
        { transform: 'translateX(0)' }
      ], { duration: 280 });
    }
    prepStep.textContent = `Try again! ${recipeStep().label}`;
    return;
  }
  if (item === 'egg') eggs++;
  else if (item === 'cream') creamAdded = true;
  else if (item === 'flavor') flavorsAdded.add(source.dataset.flavor);
  else if (item === 'spoon') stirs++;
  if (item !== 'spoon') source.hidden = true;
  updatePrep();
}

function bowlPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width - bowlArea.x;
  const y = (event.clientY - rect.top) * canvas.height / rect.height - bowlArea.y;
  return { x: x / bowlArea.radiusX, y: y / bowlArea.radiusY };
}

prep.addEventListener('pointerdown', event => {
  const source = event.target.closest('[data-prep-item]');
  if (!source || drag || event.button !== 0) return;
  const ghost = source.cloneNode(true);
  ghost.classList.add('prep-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.tabIndex = -1;
  document.body.append(ghost);
  source.setPointerCapture(event.pointerId);
  source.classList.add('dragging');
  drag = { source, ghost, id: event.pointerId, angle: null, turn: 0, stirred: false };
  ghost.style.left = `${event.clientX}px`;
  ghost.style.top = `${event.clientY}px`;
});

prep.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  drag.ghost.style.left = `${event.clientX}px`;
  drag.ghost.style.top = `${event.clientY}px`;
  if (drag.source.dataset.prepItem !== 'spoon' || recipeStep().item !== 'spoon') return;

  const point = bowlPoint(event);
  // Give the spoon a taller stirring area than the ingredient drop target.
  const x = point.x;
  const y = point.y * 0.48;
  const distance = Math.hypot(x, y);
  if (distance < 0.1 || distance > 1.15) {
    drag.angle = null;
    return;
  }
  const angle = Math.atan2(y, x);
  if (drag.angle !== null) {
    const delta = angle - drag.angle;
    drag.turn += Math.atan2(Math.sin(delta), Math.cos(delta));
    // A little tolerance on entry lets the first circle count even if the
    // pointer entered partway through it. Subsequent circles count once each.
    const target = drag.stirred ? fullTurn : fullTurn * (5 / 6);
    if (Math.abs(drag.turn) >= target) {
      drag.turn -= Math.sign(drag.turn) * target;
      usePrepItem(drag.source);
      drag.stirred = true;
    }
  }
  drag.angle = angle;
});

function finishDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { source, ghost, stirred } = drag;
  drag = null;
  source.classList.remove('dragging');
  ghost.remove();
  if (event.type !== 'pointerup') return;

  const { x, y } = bowlPoint(event);
  if (Math.hypot(x, y) > 1) return;
  if (source.dataset.prepItem === 'spoon' && (stirred || recipeStep().item === 'spoon')) return;
  usePrepItem(source);
}

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  prep.addEventListener(type, finishDrag);
}

prep.addEventListener('click', event => {
  const source = event.target.closest('[data-prep-item]');
  if (source && !source.hidden && event.detail === 0) usePrepItem(source);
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
  label('Choose up to 3 ingredients', 100, '20px system-ui', '#634655');

  ellipse(300, 351, 127, 14, '#ce8b92');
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
    const x = 300 + (index - (ingredients.size - 1) / 2) * 54;
    paint.drawImage(image, x - width / 2, 298 - height, width, height);
  });
  label(`${ingredients.size} of 3 selected`, 381, 'bold 16px system-ui', '#42273b');
}

buttons.forEach(button => {
  button.querySelector('img').addEventListener('load', () => {
    if (prep.hidden && ingredients.has(button.dataset.ingredient)) render();
  });

  button.addEventListener('click', () => {
    const ingredient = button.dataset.ingredient;
    if (ingredients.has(ingredient)) ingredients.delete(ingredient);
    else if (ingredients.size < 3) ingredients.add(ingredient);

    button.setAttribute('aria-pressed', String(ingredients.has(ingredient)));
    confirmButton.disabled = ingredients.size === 0;
    selection.textContent = ingredients.size
      ? `Selected: ${[...ingredients].join(', ')}.`
      : 'No ingredients selected.';
    render();
  });
});

confirmButton.addEventListener('click', () => {
  if (ingredients.size === 0) return;
  document.querySelector('#specialtyStirs').textContent = String(10 * ingredients.size);
  document.querySelector('.ingredients').hidden = true;
  confirmButton.hidden = true;
  prep.hidden = false;

  const flavors = document.querySelector('#flavors');
  for (const ingredient of ingredients) {
    const bowl = document.createElement('button');
    bowl.type = 'button';
    bowl.className = 'prep-item';
    bowl.dataset.prepItem = 'flavor';
    bowl.dataset.flavor = ingredient;
    const name = document.createElement('small');
    name.textContent = ingredient[0].toUpperCase() + ingredient.slice(1);
    const contents = document.createElement('span');
    contents.className = 'ingredient-bowl';
    contents.append(ingredientImages.get(ingredient).cloneNode());
    bowl.append(contents, name);
    flavors.append(bowl);
  }

  paint.fillStyle = '#ffeadb';
  paint.fillRect(0, 0, 600, 210);
  paint.fillStyle = '#edb0aa';
  paint.fillRect(0, 210, 600, 190);
  label('Ice Cream Maker', 51, 'bold 36px Georgia, serif', '#42273b');
  ellipse(300, 283, 107, 14, '#ce8b92');
  paint.fillStyle = '#357e83';
  paint.beginPath();
  paint.moveTo(202, 201);
  paint.bezierCurveTo(209, 304, 391, 304, 398, 201);
  paint.closePath();
  paint.fill();
  ellipse(300, 201, 98, 25, '#174f57');
  ellipse(300, 206, 86, 16, '#78b9ae');
  label('Mixing bowl', 315, 'bold 16px system-ui', '#42273b');
  document.querySelector('#openManual').focus();
});

document.querySelector('#openManual').addEventListener('click', () => manual.showModal());

document.querySelector('#cancelPrep').addEventListener('click', () => {
  if (drag) finishDrag({ type: 'pointercancel', pointerId: drag.id });
  shake?.cancel();
  eggs = 0;
  creamAdded = false;
  stirs = 0;
  flavorsAdded.clear();
  bowlContents.textContent = '';
  bowlContents.classList.remove('stir-counter');
  prepStep.textContent = recipeStep().label;
  prep.querySelectorAll('.supplies [data-prep-item]').forEach(item => {
    item.hidden = false;
  });
  document.querySelector('#flavors').replaceChildren();
  prep.hidden = true;
  document.querySelector('.ingredients').hidden = false;
  confirmButton.hidden = false;
  render();
  confirmButton.focus();
});

render();
