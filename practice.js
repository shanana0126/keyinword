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

function pickNext(current, length = 'medium') {
  const choices = bank.filter(item => {
    const count = item.pinyin.split(' ').length;
    const group = count <= 20 ? 'short' : count <= 50 ? 'medium' : 'long';
    return item !== current && group === length;
  });
  return choices[Math.floor(Math.random() * choices.length)];
}

class Round {
  constructor(target) {
    this.target = target;
    this.typed = [];
    this.startedAt = null;
    this.attempts = 0;
    this.correctAttempts = 0;
    this.result = null;
  }

  type(key, now = performance.now()) {
    const letter = normalizeKey(key);
    if (this.result || letter === null) return false;
    this.startedAt ??= now;
    if (letter === this.target[this.typed.length]) this.correctAttempts += 1;
    this.attempts += 1;
    this.typed.push(letter);

    if (this.typed.length === this.target.length) {
      const seconds = Math.max((now - this.startedAt) / 1000, 0.001);
      const correct = this.typed.filter((value, index) => /^[a-z]$/.test(value) && value === this.target[index]).length;
      this.result = {
        correct,
        seconds,
        speed: correct * 60 / seconds,
        accuracy: 100 * this.correctAttempts / this.attempts,
      };
    }
    return true;
  }

  backspace() {
    if (!this.result) this.typed.pop();
  }
}

if (typeof module !== 'undefined') module.exports = { Round, bank, pickNext, normalizeKey, deviceKind };

