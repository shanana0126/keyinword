const practice = document.querySelector('.practice');
const noelFlurries = document.querySelector('.noel-flurries');

function updateSnowMask() {
  if (!noelFlurries || document.documentElement.dataset.theme !== 'snow-noel') return;
  const { top, right, bottom, left } = practice.getBoundingClientRect();
  const fade = 38;
  for (const [edge, inner, outer] of [
    ['top', top, top - fade], ['right', right, right + fade],
    ['bottom', bottom, bottom + fade], ['left', left, left - fade],
  ]) {
    noelFlurries.style.setProperty('--snow-' + edge, inner + 'px');
    noelFlurries.style.setProperty('--snow-out-' + edge, outer + 'px');
  }
}
const passage = document.querySelector('#passage');
const source = document.querySelector('.source');
const next = document.querySelector('#next');
const restart = document.querySelector('#restart');
const results = document.querySelector('#results');
const hint = document.querySelector('#input-hint');
const focusOverlay = document.querySelector('.focus-overlay');
const controls = Array.from(document.querySelectorAll('.settings select'));
const themePicker = document.querySelector('.theme-picker');
const themeButtons = Array.from(themePicker.querySelectorAll('[data-theme]'));
const motionPicker = document.querySelector('.motion-picker');
const motionButtons = Array.from(motionPicker.querySelectorAll('[data-effect]'));
const motionDemo = motionPicker.querySelector('.motion-demo');
const motionHelp = motionPicker.querySelector('.motion-help');
const motionDescriptions = {
  none: '只显示光标，当前字母保持原大小。',
  inline: '当前字母在原位略向上放大，视线留在拼音行。',
  bubble: '当前字母在上方的气泡里放大，方便快速定位。',
  window: '上方同时显示当前字母和相邻字母，方便看清音节内的位置。',
};
const sourceQuery = document.querySelector('#source-query');
const sourceOptions = document.querySelector('#source-options');
const sourceNames = [...new Set(bank.map(item => sourceName(item.source)))].sort(new Intl.Collator('zh-u-co-pinyin', { sensitivity: 'base' }).compare);
const options = { theme: 'charcoal', length: 'medium', font: 'song', size: 'medium', motion: 'none', source: '' };
try {
  const saved = JSON.parse(localStorage.getItem('keyinword:settings')) ?? {};
  for (const control of controls) {
    if (Array.from(control.options).some(option => option.value === saved[control.id])) {
      options[control.id] = saved[control.id];
    }
  }
  if (themeButtons.some(button => button.dataset.theme === saved.theme)) options.theme = saved.theme;
  if (sourceNames.includes(saved.source)) options.source = saved.source;
} catch {
  // Defaults also work when browser storage is unavailable.
}
const device = deviceKind(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
const tabletInput = document.querySelector('.tablet-input');
const screenKeyboard = document.querySelector('#open-screen-keyboard');
const inputSeed = ' ';
document.documentElement.dataset.device = device;
tabletInput.hidden = device !== 'tablet';
screenKeyboard.hidden = device !== 'tablet';

function resetTabletInput() {
  tabletInput.value = inputSeed;
  tabletInput.setSelectionRange(1, 1);
}
const sessionScores = new Map();
const format = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
let question;
let round;
let letters;
let caretRow;
let motionLetter;
let keyboardFrame = 0;
const visualViewport = window.visualViewport;
const motionPreview = document.createElement('span');
motionPreview.className = 'motion-preview';
motionPreview.setAttribute('aria-hidden', 'true');
const caret = document.createElement('span');
caret.className = 'caret';
caret.setAttribute('aria-hidden', 'true');

function keepTabletTextVisible() {
  if (document.activeElement !== tabletInput || keyboardFrame) return;
  keyboardFrame = requestAnimationFrame(() => {
    keyboardFrame = 0;
    if (document.activeElement !== tabletInput) return;
    const height = visualViewport?.height ?? window.innerHeight;
    const top = visualViewport?.offsetTop ?? 0;
    const clearance = Math.max(0, document.documentElement.clientHeight - height);
    document.body.style.setProperty('--keyboard-clearance', clearance + 'px');

    const letter = round && letters[round.typed.length];
    const pair = letter?.closest('.pair');
    if (!pair) return;
    const bounds = pair.getBoundingClientRect();
    const floatTop = motionPreview.isConnected ? motionPreview.getBoundingClientRect().top : bounds.top;
    const textTop = Math.min(bounds.top, floatTop);
    const visibleTop = top + 12;
    const visibleBottom = top + height - 18;
    const delta = bounds.bottom > visibleBottom ? bounds.bottom - visibleBottom
      : textTop < visibleTop ? textTop - visibleTop : 0;
    if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: 'instant' });
  });
}

function updateMotion(letter) {
  const active = letter?.classList.contains('key') ? letter : undefined;
  if (motionLetter === active) return;
  motionLetter?.classList.remove('motion-current');
  motionPreview.remove();
  motionLetter = active;
  if (!active || options.motion === 'none') return;
  active.classList.add('motion-current');
  if (options.motion === 'inline') return;

  motionPreview.textContent = active.firstChild.textContent;
  if (options.motion === 'window') {
    for (const [neighbor, before] of [[active.previousElementSibling, true], [active.nextElementSibling, false]]) {
      if (!neighbor) continue;
      const preview = document.createElement('span');
      preview.className = 'neighbor';
      if (neighbor.classList.contains('correct')) preview.classList.add('correct');
      if (neighbor.classList.contains('error')) preview.classList.add('error');
      preview.textContent = neighbor.firstChild.textContent;
      if (before) motionPreview.prepend(preview);
      else motionPreview.append(preview);
    }
  }
  active.append(motionPreview);
}

function moveCaret(animate = false, follow = false) {
  if (!round) return;
  const letter = letters[round.typed.length];
  updateMotion(letter);
  caret.hidden = !letter;
  if (!letter) return;

  const bounds = letter.getBoundingClientRect();
  const origin = passage.getBoundingClientRect();
  const row = bounds.top - origin.top;
  caret.classList.toggle('slide', animate && row === caretRow);
  caret.style.transform = 'translate(' + (bounds.left - origin.left - 3) + 'px, ' + (row + 1) + 'px)';
  caretRow = row;
  if (document.activeElement === tabletInput) {
    keepTabletTextVisible();
  } else if (follow && (bounds.top < 12 || bounds.bottom > window.innerHeight - 12)) {
    letter.scrollIntoView({ block: 'nearest' });
  }
}

let endCorrectionTimer;

function openQuestion(item) {
  clearTimeout(endCorrectionTimer);
  question = item;
  next.disabled = restart.disabled = !item;
  if (!item) {
    round = null;
    updateMotion();
    passage.replaceChildren();
    source.textContent = '';
    results.hidden = true;
    hint.textContent = '此来源在当前段落长度下没有题目，请调整段落长度或内容来源。';
    updateFocusOverlay();
    return;
  }
  const syllables = item.pinyin.split(' ');
  const toned = item.tones.split(' ');
  const target = [];
  letters = [];
  passage.replaceChildren();
  let index = 0;
  let punctuationCount = 0;
  let correctionStart = 0;

  for (const character of item.text) {
    if (!/\p{Script=Han}/u.test(character)) {
      const punctuation = document.createElement('span');
      punctuation.className = 'punct';
      punctuation.textContent = character;
      const reference = document.createElement('span');
      reference.className = 'punct-reference';
      reference.setAttribute('aria-hidden', 'true');
      const glyph = document.createElement('span');
      glyph.textContent = character;
      reference.append(glyph);
      punctuation.style.setProperty('--punct-index', punctuationCount);
      reference.style.setProperty('--punct-index', punctuationCount);
      punctuationCount += 1;
      const pair = passage.lastElementChild;
      pair.classList.add('with-punct');
      pair.style.setProperty('--punct-count', punctuationCount);
      pair.append(punctuation, reference);
      letters.push(punctuation);
      target.push(normalizeKey(character));
      continue;
    }
    const pair = document.createElement('span');
    punctuationCount = 0;
    const pinyin = document.createElement('span');
    const hanzi = document.createElement('span');
    const glyph = document.createElement('span');
    pair.className = 'pair';
    hanzi.className = 'han';
    glyph.className = 'glyph';
    glyph.textContent = character;
    hanzi.append(glyph);
    correctionStart = target.length;
    target.push(...syllables[index]);
    for (const value of toned[index++]) {
      const letter = document.createElement('span');
      letter.className = 'key';
      const display = document.createElement('span');
      display.className = 'key-glyph';
      display.textContent = value;
      letter.append(display);
      pinyin.append(letter);
      letters.push(letter);
    }
    pair.append(pinyin, hanzi);
    passage.append(pair);
  }

  round = new Round(target.join(''), correctionStart);
  source.textContent = item.source;
  results.hidden = true;
  hint.textContent = '';
  passage.append(caret);
  moveCaret();
  if (device === 'desktop') practice.focus({ preventScroll: true });
  if (device === 'tablet') resetTabletInput();
  practice.scrollIntoView({ block: 'nearest' });
}

function showScore() {
  const result = round.result;
  const key = 'keyinword:punctuation:' + question.id + ':' + question.version;
  let previous = sessionScores.get(key);
  try {
    previous ??= JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify(result));
  } catch {
    // The current session can still compare scores when storage is unavailable.
  }
  sessionScores.set(key, result);
  const stats = {
    speed: format.format(result.speed),
    accuracy: format.format(result.accuracy) + '%',
    seconds: format.format(result.seconds),
    correct: result.correct,
    hanzi: question.pinyin.split(' ').length,
  };
  for (const [name, value] of Object.entries(stats)) {
    results.querySelector('[data-score="' + name + '"]').textContent = value;
  }
  results.querySelector('.comparison').textContent = previous
    ? '较上次本题：速度 ' + signed.format(result.speed - previous.speed) +
      ' 字母/分钟，准确率 ' + signed.format(result.accuracy - previous.accuracy) + ' 个百分点'
    : '首次完成本题';
  results.hidden = false;
  results.scrollIntoView({ block: 'nearest' });
}

function paintPosition(index) {
  const letter = letters[index];
  if (!letter) return;
  const syllable = letter.parentElement;
  const typed = round.typed[index];
  letter.classList.toggle('correct', typed === round.target[index]);
  letter.classList.toggle('error', typed !== undefined && typed !== round.target[index]);

  if (letter.classList.contains('punct')) return;
  const pair = syllable.parentElement;
  if (syllable.querySelector('.error')) {
    pair.dataset.state = 'error';
  } else if (syllable.querySelectorAll('.correct').length === syllable.childElementCount) {
    pair.dataset.state = 'complete';
  } else {
    delete pair.dataset.state;
  }
}

function handlePracticeKey(key) {
  if (!round) return;
  const index = round.typed.length;
  if (key === 'Backspace') {
    if (round.result || !index) return;
    round.backspace();
    paintPosition(index);
    paintPosition(index - 1);
  } else {
    if (!round.type(key)) return;
    hint.textContent = '';
    paintPosition(index);
    paintPosition(index + 1);
  }

  moveCaret(true, true);
  clearTimeout(endCorrectionTimer);
  if (round.result) {
    showScore();
  } else if (round.correctingEnd) {
    hint.textContent = '退格修改，5 秒无操作后自动计分。';
    const activeRound = round;
    endCorrectionTimer = setTimeout(() => {
      if (round !== activeRound || !round.correctingEnd) return;
      round.finish();
      hint.textContent = '';
      moveCaret();
      showScore();
    }, 5000);
  }
}

practice.addEventListener('keydown', event => {
  if (device === 'phone' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.isComposing || event.key === 'Process' || event.keyCode === 229) {
    if (device === 'desktop') hint.textContent = '请切换到英文输入。';
    return;
  }
  if (event.key === 'Tab' && event.target === tabletInput && !event.shiftKey) {
    event.preventDefault();
    next.focus();
    return;
  }
  if (event.key !== 'Backspace' && event.key !== ' ' && normalizeKey(event.key) === null) return;
  event.preventDefault();
  if (!event.repeat || event.key === 'Backspace') handlePracticeKey(event.key);
});

tabletInput.addEventListener('beforeinput', event => {
  if (!event.cancelable || event.isComposing) return;
  event.preventDefault();
  if (event.inputType === 'deleteContentBackward') handlePracticeKey('Backspace');
  if (event.inputType === 'insertText' && event.data?.length === 1) handlePracticeKey(event.data);
});
tabletInput.addEventListener('input', event => {
  if (event.isComposing) return;
  if (!event.cancelable && event.inputType === 'deleteContentBackward') handlePracticeKey('Backspace');
  if (event.inputType === 'insertText' && event.data?.length === 1) handlePracticeKey(event.data);
  resetTabletInput();
});
tabletInput.addEventListener('compositionend', resetTabletInput);
tabletInput.addEventListener('focus', keepTabletTextVisible);
tabletInput.addEventListener('blur', () => {
  document.body.style.removeProperty('--keyboard-clearance');
});
if (device === 'tablet') {
  const keyboardViewport = visualViewport ?? window;
  keyboardViewport.addEventListener('resize', keepTabletTextVisible);
  keyboardViewport.addEventListener('scroll', keepTabletTextVisible);
}

practice.addEventListener('compositionstart', () => {
  hint.textContent = '请切换到英文输入。';
});
for (const name of ['copy', 'cut', 'paste', 'drop']) {
  practice.addEventListener(name, event => event.preventDefault());
}
function updateFocusOverlay() {
  focusOverlay.hidden = !question || device === 'phone' || practice.contains(document.activeElement);
}

practice.addEventListener('focusin', updateFocusOverlay);
practice.addEventListener('focusout', () => queueMicrotask(updateFocusOverlay));
practice.addEventListener('click', () => {
  if (device !== 'phone') practice.focus({ preventScroll: true });
});
screenKeyboard.addEventListener('click', () => tabletInput.focus({ preventScroll: true }));
document.addEventListener('pointerdown', event => {
  if (!practice.contains(event.target) && practice.contains(document.activeElement)) document.activeElement.blur();
});
next.addEventListener('click', () => openQuestion(pickNext(question, options.length, options.source)));
restart.addEventListener('click', () => openQuestion(question));
window.addEventListener('resize', () => moveCaret());

function applySettings() {
  for (const key of ['theme', 'font', 'size', 'motion']) document.documentElement.dataset[key] = options[key];
  updateSnowMask();
  for (const control of controls) control.value = options[control.id];
  for (const button of themeButtons) {
    const selected = button.dataset.theme === options.theme;
    button.setAttribute('aria-pressed', selected);
    if (selected) document.querySelector('#theme-name').textContent = button.textContent.trim();
  }
  for (const button of motionButtons) {
    const selected = button.dataset.effect === options.motion;
    button.setAttribute('aria-pressed', selected);
    if (selected) {
      motionPicker.querySelector('#motion-name').textContent = button.lastChild.textContent;
    }
  }
}

function showMotionDemo(effect) {
  motionHelp.hidden = false;
  motionHelp.querySelector('p').textContent = motionDescriptions[effect];
  motionDemo.dataset.motion = effect;
  motionDemo.innerHTML = '<span class="pair"><span class="correct">chē</span><span class="han">车</span></span>' +
    '<span class="pair"><span><span class="correct">z</span><span class="key demo-active motion-current">' +
    '<span class="key-glyph">ǎ</span></span>o</span><span class="han">早</span></span>' +
    '<span class="pair"><span>yǒu</span><span class="han">有</span></span>';
  if (effect === 'bubble' || effect === 'window') {
    const example = document.createElement('span');
    example.className = 'motion-preview';
    if (effect === 'window') example.innerHTML = '<span class="neighbor correct">z</span>ǎ<span class="neighbor">o</span>';
    else example.textContent = 'ǎ';
    motionDemo.querySelector('.demo-active').append(example);
  }
}

function saveSettings() {
  try {
    localStorage.setItem('keyinword:settings', JSON.stringify(options));
  } catch {
    // Changes still apply for the current visit.
  }
}

for (const control of controls) {
  control.addEventListener('change', () => {
    options[control.id] = control.value;
    applySettings();
    saveSettings();
    if (control.id === 'length') openQuestion(pickNext(question, options.length, options.source));
    else {
      if (control.id === 'motion') updateMotion(undefined);
      moveCaret();
    }
  });
}
for (const button of themeButtons) {
  button.addEventListener('click', () => {
    options.theme = button.dataset.theme;
    applySettings();
    saveSettings();
    themePicker.open = false;
    themePicker.querySelector('summary').focus();
  });
}
for (const button of motionButtons) {
  const effect = button.dataset.effect;
  button.addEventListener('pointerenter', () => showMotionDemo(effect));
  button.addEventListener('pointerleave', () => { motionHelp.hidden = true; });
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) showMotionDemo(effect);
  });
  button.addEventListener('blur', () => { motionHelp.hidden = true; });
  button.addEventListener('click', () => {
    const control = document.querySelector('#motion');
    control.value = effect;
    control.dispatchEvent(new Event('change'));
    motionHelp.hidden = true;
    motionPicker.open = false;
    motionPicker.querySelector('summary').focus();
  });
}
function positionMotionMenu() {
  if (!motionPicker.open) return;
  const menu = motionPicker.querySelector('.motion-menu');
  menu.style.removeProperty('--motion-menu-shift');
  const bounds = menu.getBoundingClientRect();
  const previewWidth = parseFloat(getComputedStyle(motionHelp).width);
  const overflow = bounds.right + previewWidth + 14 - document.documentElement.clientWidth;
  const shift = Math.max(0, Math.min(bounds.left - 8, overflow));
  menu.style.setProperty('--motion-menu-shift', shift + 'px');
}

motionPicker.addEventListener('toggle', () => {
  if (motionPicker.open) positionMotionMenu();
  else motionHelp.hidden = true;
});
window.addEventListener('resize', positionMotionMenu);
document.addEventListener('pointerdown', event => {
  if (!themePicker.contains(event.target)) themePicker.open = false;
  if (!motionPicker.contains(event.target)) motionPicker.open = false;
});
motionPicker.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !motionPicker.open) return;
  motionPicker.open = false;
  motionPicker.querySelector('summary').focus();
});
themePicker.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !themePicker.open) return;
  themePicker.open = false;
  themePicker.querySelector('summary').focus();
});

let activeSource = -1;
function closeSourceOptions() {
  sourceOptions.hidden = true;
  sourceQuery.setAttribute('aria-expanded', 'false');
  sourceQuery.removeAttribute('aria-activedescendant');
  sourceQuery.value = options.source;
}

function renderSourceOptions(query = '') {
  const filtered = ['', ...sourceNames].filter(name => (name || '全部来源').toLowerCase().includes(query.trim().toLowerCase()));
  sourceOptions.replaceChildren();
  activeSource = -1;
  sourceQuery.removeAttribute('aria-activedescendant');
  for (const [index, name] of filtered.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.id = 'source-choice-' + index;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', name === options.source);
    button.textContent = button.title = name || '全部来源';
    button.addEventListener('pointerdown', event => event.preventDefault());
    button.addEventListener('click', () => {
      const changed = options.source !== name;
      options.source = name;
      closeSourceOptions();
      saveSettings();
      if (changed) openQuestion(pickNext(question, options.length, options.source));
    });
    sourceOptions.append(button);
  }
  if (!filtered.length) {
    const message = document.createElement('p');
    message.textContent = '没有匹配的来源';
    sourceOptions.append(message);
  }
  sourceOptions.hidden = false;
  sourceQuery.setAttribute('aria-expanded', 'true');
}

sourceQuery.addEventListener('focus', () => {
  sourceQuery.select();
  renderSourceOptions();
});
sourceQuery.addEventListener('click', () => {
  if (sourceOptions.hidden) renderSourceOptions();
});
sourceQuery.addEventListener('input', () => renderSourceOptions(sourceQuery.value));
sourceQuery.addEventListener('blur', closeSourceOptions);
sourceQuery.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') closeSourceOptions();
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (sourceOptions.hidden) renderSourceOptions();
    const choices = [...sourceOptions.querySelectorAll('button')];
    if (!choices.length) return;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    activeSource = activeSource < 0 ? (direction > 0 ? 0 : choices.length - 1)
      : (activeSource + direction + choices.length) % choices.length;
    sourceQuery.setAttribute('aria-activedescendant', choices[activeSource].id);
    choices.forEach((choice, index) => choice.setAttribute('aria-selected', index === activeSource));
    choices[activeSource].scrollIntoView({ block: 'nearest' });
  }
  if (event.key === 'Enter' && !sourceOptions.hidden) {
    event.preventDefault();
    sourceOptions.querySelectorAll('button')[Math.max(0, activeSource)]?.click();
  }
});

applySettings();
closeSourceOptions();
openQuestion(pickNext(undefined, options.length, options.source));
updateFocusOverlay();
if (noelFlurries) {
  const snowResize = new ResizeObserver(updateSnowMask);
  snowResize.observe(practice);
  snowResize.observe(document.querySelector('.settings'));
  window.addEventListener('resize', updateSnowMask);
  window.addEventListener('scroll', updateSnowMask, { passive: true });
}
