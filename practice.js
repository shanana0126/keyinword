const bank = typeof module === 'undefined' ? questionBank : require('./question-bank.js');

function deviceKind(userAgent, platform, touchPoints) {
  if (/iPad|Tablet|Kindle|Silk/i.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1)) return 'tablet';
  if (/iPhone|iPod|Mobile|Windows Phone/i.test(userAgent)) return 'phone';
  return /Android/i.test(userAgent) ? 'tablet' : 'desktop';
}

const punctuationKeys = {
  '，': ',', '。': '.', '！': '!', '？': '?', '；': ';', '：': ':', '、': '/',
  '・': '/', '·': '/', '\\': '/', '|': '/',
};

function normalizeKey(key) {
  if (key.length !== 1) return null;
  const folded = key.normalize('NFKC').toLowerCase();
  const normalized = punctuationKeys[key] ?? punctuationKeys[folded] ?? folded;
  return /^[a-z,.!?;:/]$/.test(normalized) ? normalized : null;
}

function sourceName(source) {
  return source.match(/^《([^》]+)》/)?.[1].split('：')[0] ?? source;
}

function pickNext(current, length = 'medium', source = '') {
  const choices = bank.filter(item => {
    const count = item.pinyin.split(' ').length;
    const group = count <= 20 ? 'short' : count <= 50 ? 'medium' : 'long';
    return (length === 'any' || group === length) && (!source || sourceName(item.source) === source);
  });
  const alternatives = choices.filter(item => item !== current);
  const pool = alternatives.length ? alternatives : choices;
  return pool[Math.floor(Math.random() * pool.length)];
}

class Round {
  constructor(target, correctionStart = null) {
    this.target = target;
    this.correctionStart = correctionStart;
    this.correctingEnd = false;
    this.typed = [];
    this.startedAt = null;
    this.attempts = 0;
    this.correctAttempts = 0;
    this.result = null;
  }

  type(key, now = performance.now()) {
    const letter = normalizeKey(key);
    if (this.result || this.typed.length >= this.target.length || letter === null) return false;
    this.startedAt ??= now;
    if (letter === this.target[this.typed.length]) this.correctAttempts += 1;
    this.attempts += 1;
    this.typed.push(letter);

    if (this.typed.length === this.target.length) {
      this.correctingEnd = this.correctionStart !== null &&
        this.typed.slice(this.correctionStart).join('') !== this.target.slice(this.correctionStart);
      if (!this.correctingEnd) this.finish(now);
    }
    return true;
  }

  finish(now = performance.now()) {
    if (this.result || this.startedAt === null) return;
    this.correctingEnd = false;
    const seconds = Math.max((now - this.startedAt) / 1000, 0.001);
    const correct = this.typed.filter((value, index) => /^[a-z]$/.test(value) && value === this.target[index]).length;
    this.result = {
      correct,
      seconds,
      speed: correct * 60 / seconds,
      accuracy: 100 * this.correctAttempts / this.attempts,
    };
  }

  backspace() {
    if (!this.result) this.typed.pop();
  }
}

if (typeof module !== 'undefined') module.exports = { Round, bank, pickNext, normalizeKey, deviceKind, sourceName };

