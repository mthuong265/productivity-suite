/**
 * Lightweight, zero-dependency inline Vietnamese Telex engine for WebKit2GTK.
 * Commits every keystroke immediately into the textarea (no IBus preedit popup,
 * no waiting for Space), with proper tone placement and double-key escape.
 */

const VOWEL_TABLE = {
  a: ["a", "á", "à", "ả", "ã", "ạ"],
  ă: ["ă", "ắ", "ằ", "ẳ", "ẵ", "ặ"],
  â: ["â", "ấ", "ầ", "ẩ", "ẫ", "ậ"],
  e: ["e", "é", "è", "ẻ", "ẽ", "ẹ"],
  ê: ["ê", "ế", "ề", "ể", "ễ", "ệ"],
  i: ["i", "í", "ì", "ỉ", "ĩ", "ị"],
  o: ["o", "ó", "ò", "ỏ", "õ", "ọ"],
  ô: ["ô", "ố", "ồ", "ổ", "ỗ", "ộ"],
  ơ: ["ơ", "ớ", "ờ", "ở", "ỡ", "ợ"],
  u: ["u", "ú", "ù", "ủ", "ũ", "ụ"],
  ư: ["ư", "ứ", "ừ", "ử", "ữ", "ự"],
  y: ["y", "ý", "ỳ", "ỷ", "ỹ", "ỵ"],
};

const TONE_KEYS = { s: 1, f: 2, r: 3, x: 4, j: 5 };

const CHAR_INFO = new Map();
for (const [base, forms] of Object.entries(VOWEL_TABLE)) {
  forms.forEach((ch, tone) => {
    CHAR_INFO.set(ch, { base, tone, upper: false });
    CHAR_INFO.set(ch.toUpperCase(), { base, tone, upper: true });
  });
}

function makeVowel(base, tone, upper) {
  const ch = VOWEL_TABLE[base]?.[tone] || base;
  return upper ? ch.toUpperCase() : ch;
}

function isVowelChar(ch) {
  return CHAR_INFO.has(ch);
}

function findToneTargetIndex(chars) {
  const vowelIndices = [];
  for (let i = 0; i < chars.length; i++) {
    if (isVowelChar(chars[i])) vowelIndices.push(i);
  }
  if (vowelIndices.length === 0) return -1;

  // Exclude 'u' in "qu" and 'i' in "gi" when followed by another vowel
  const filtered = vowelIndices.filter((idx) => {
    if (vowelIndices.length === 1) return true;
    const prev = idx > 0 ? chars[idx - 1].toLowerCase() : "";
    const cur = CHAR_INFO.get(chars[idx]).base;
    if (prev === "q" && cur === "u") return false;
    if (prev === "g" && cur === "i") return false;
    return true;
  });

  const list = filtered.length > 0 ? filtered : vowelIndices;
  if (list.length === 1) return list[0];

  // Prefer main nucleus diacritics (ê, ô, ơ) first so "ươ" always places tone on "ơ"
  for (const idx of list) {
    const b = CHAR_INFO.get(chars[idx]).base;
    if (b === "ê" || b === "ô" || b === "ơ") {
      return idx;
    }
  }
  for (const idx of list) {
    const b = CHAR_INFO.get(chars[idx]).base;
    if (b === "â" || b === "ă" || b === "ư") {
      return idx;
    }
  }

  // If there is a trailing consonant after the last vowel, place tone on the 2nd vowel
  const lastVowelIdx = list[list.length - 1];
  const hasCoda = lastVowelIdx < chars.length - 1;
  if (list.length >= 3) return list[1];
  if (hasCoda) return list[1];

  // Open two-vowel syllable: oa/oe/uy -> 2nd vowel; others (ai/ao/au/ay/eo/ia/iu/oi/ua/ui/uu) -> 1st vowel
  const b0 = CHAR_INFO.get(chars[list[0]]).base;
  const b1 = CHAR_INFO.get(chars[list[1]]).base;
  if ((b0 === "o" && (b1 === "a" || b1 === "e")) || (b0 === "u" && b1 === "y")) {
    return list[1];
  }
  return list[0];
}

function getWordTone(chars) {
  for (let i = 0; i < chars.length; i++) {
    const info = CHAR_INFO.get(chars[i]);
    if (info && info.tone > 0) return { idx: i, tone: info.tone };
  }
  return { idx: -1, tone: 0 };
}

function applyToneToWord(chars, newTone) {
  const out = [...chars];
  for (let i = 0; i < out.length; i++) {
    const info = CHAR_INFO.get(out[i]);
    if (info && info.tone > 0) {
      out[i] = makeVowel(info.base, 0, info.upper);
    }
  }
  if (newTone === 0) return out;
  const target = findToneTargetIndex(out);
  if (target < 0) return null;
  const info = CHAR_INFO.get(out[target]);
  out[target] = makeVowel(info.base, newTone, info.upper);
  return out;
}

/**
 * Transform a single word + newly typed ASCII key using Vietnamese Telex rules.
 * Returns the transformed word string if Telex applied, or null to insert the key literally.
 */
export function applyTelexKey(word, key) {
  if (!word || key.length !== 1) return null;
  const k = key.toLowerCase();
  const chars = Array.from(word);

  // 1. dd -> đ (and đ + d -> dd escape)
  if (k === "d") {
    for (let i = chars.length - 1; i >= 0; i--) {
      if (chars[i] === "d" || chars[i] === "D") {
        chars[i] = chars[i] === "D" ? "Đ" : "đ";
        return chars.join("");
      }
      if (chars[i] === "đ" || chars[i] === "Đ") {
        chars[i] = chars[i] === "Đ" ? "D" : "d";
        return chars.join("") + key;
      }
    }
    return null;
  }

  // 2. Circumflex: aa -> â, ee -> ê, oo -> ô (repeat to escape)
  const circumflexMap = { a: "â", e: "ê", o: "ô" };
  if (circumflexMap[k]) {
    const targetBase = circumflexMap[k];
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_INFO.get(chars[i]);
      if (!info) continue;
      if (info.base === k) {
        chars[i] = makeVowel(targetBase, info.tone, info.upper);
        const existing = getWordTone(chars);
        if (existing.tone > 0) {
          return applyToneToWord(chars, existing.tone).join("");
        }
        return chars.join("");
      }
      if (info.base === targetBase) {
        chars[i] = makeVowel(k, info.tone, info.upper);
        return chars.join("") + key;
      }
    }
    return null;
  }

  // 3. Horn/Breve: w -> ă / ơ / ư (and uo + w -> ươ)
  if (k === "w") {
    let changed = false;
    // Handle "uo" -> "ươ" together
    for (let i = chars.length - 2; i >= 0; i--) {
      const i0 = CHAR_INFO.get(chars[i]);
      const i1 = CHAR_INFO.get(chars[i + 1]);
      if (i0?.base === "u" && i1?.base === "o") {
        chars[i] = makeVowel("ư", i0.tone, i0.upper);
        chars[i + 1] = makeVowel("ơ", i1.tone, i1.upper);
        changed = true;
        break;
      }
    }
    if (!changed) {
      const wMap = { a: "ă", o: "ơ", u: "ư" };
      const wRev = { ă: "a", ơ: "o", ư: "u" };
      for (let i = chars.length - 1; i >= 0; i--) {
        const info = CHAR_INFO.get(chars[i]);
        if (!info) continue;
        if (wMap[info.base]) {
          chars[i] = makeVowel(wMap[info.base], info.tone, info.upper);
          changed = true;
          break;
        }
        if (wRev[info.base]) {
          chars[i] = makeVowel(wRev[info.base], info.tone, info.upper);
          return chars.join("") + key;
        }
      }
    }
    if (changed) {
      const existing = getWordTone(chars);
      if (existing.tone > 0) {
        return applyToneToWord(chars, existing.tone).join("");
      }
      return chars.join("");
    }
    return null;
  }

  // 4. Tone marks: s, f, r, x, j (repeat same tone key to escape to literal)
  if (TONE_KEYS[k]) {
    const tone = TONE_KEYS[k];
    const existing = getWordTone(chars);
    if (existing.tone === tone) {
      const stripped = applyToneToWord(chars, 0);
      return stripped.join("") + key;
    }
    const next = applyToneToWord(chars, tone);
    return next ? next.join("") : null;
  }

  // 5. Remove tone: z
  if (k === "z") {
    const existing = getWordTone(chars);
    if (existing.tone > 0) {
      return applyToneToWord(chars, 0).join("");
    }
    return null;
  }

  return null;
}

/**
 * Transform a single word + newly typed digit using Vietnamese VNI rules.
 * 1=sắc, 2=huyền, 3=hỏi, 4=ngã, 5=nặng, 6=â/ê/ô, 7=ơ/ư/ươ, 8=ă, 9=đ, 0=remove tone.
 */
export function applyVniKey(word, key) {
  if (!word || key.length !== 1 || !/[0-9]/.test(key)) return null;
  const chars = Array.from(word);

  // 1. 9 -> d -> đ (repeat to escape)
  if (key === "9") {
    for (let i = chars.length - 1; i >= 0; i--) {
      if (chars[i] === "d" || chars[i] === "D") {
        chars[i] = chars[i] === "D" ? "Đ" : "đ";
        return chars.join("");
      }
      if (chars[i] === "đ" || chars[i] === "Đ") {
        chars[i] = chars[i] === "Đ" ? "D" : "d";
        return chars.join("") + key;
      }
    }
    return null;
  }

  // 2. 6 -> circumflex (a->â, e->ê, o->ô)
  if (key === "6") {
    const map = { a: "â", e: "ê", o: "ô" };
    const rev = { â: "a", ê: "e", ô: "o" };
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_INFO.get(chars[i]);
      if (!info) continue;
      if (map[info.base]) {
        chars[i] = makeVowel(map[info.base], info.tone, info.upper);
        const existing = getWordTone(chars);
        return existing.tone > 0 ? applyToneToWord(chars, existing.tone).join("") : chars.join("");
      }
      if (rev[info.base]) {
        chars[i] = makeVowel(rev[info.base], info.tone, info.upper);
        return chars.join("") + key;
      }
    }
    return null;
  }

  // 3. 7 -> horn (uo->ươ, o->ơ, u->ư)
  if (key === "7") {
    let changed = false;
    for (let i = chars.length - 2; i >= 0; i--) {
      const i0 = CHAR_INFO.get(chars[i]);
      const i1 = CHAR_INFO.get(chars[i + 1]);
      if (i0?.base === "u" && i1?.base === "o") {
        chars[i] = makeVowel("ư", i0.tone, i0.upper);
        chars[i + 1] = makeVowel("ơ", i1.tone, i1.upper);
        changed = true;
        break;
      }
    }
    if (!changed) {
      const map = { o: "ơ", u: "ư" };
      const rev = { ơ: "o", ư: "u" };
      for (let i = chars.length - 1; i >= 0; i--) {
        const info = CHAR_INFO.get(chars[i]);
        if (!info) continue;
        if (map[info.base]) {
          chars[i] = makeVowel(map[info.base], info.tone, info.upper);
          changed = true;
          break;
        }
        if (rev[info.base]) {
          chars[i] = makeVowel(rev[info.base], info.tone, info.upper);
          return chars.join("") + key;
        }
      }
    }
    if (changed) {
      const existing = getWordTone(chars);
      return existing.tone > 0 ? applyToneToWord(chars, existing.tone).join("") : chars.join("");
    }
    return null;
  }

  // 4. 8 -> breve (a->ă)
  if (key === "8") {
    for (let i = chars.length - 1; i >= 0; i--) {
      const info = CHAR_INFO.get(chars[i]);
      if (!info) continue;
      if (info.base === "a") {
        chars[i] = makeVowel("ă", info.tone, info.upper);
        const existing = getWordTone(chars);
        return existing.tone > 0 ? applyToneToWord(chars, existing.tone).join("") : chars.join("");
      }
      if (info.base === "ă") {
        chars[i] = makeVowel("a", info.tone, info.upper);
        return chars.join("") + key;
      }
    }
    return null;
  }

  // 5. 1..5 -> tones (repeat same digit to escape)
  const vniTones = { "1": 1, "2": 2, "3": 3, "4": 4, "5": 5 };
  if (vniTones[key]) {
    const tone = vniTones[key];
    const existing = getWordTone(chars);
    if (existing.tone === tone) {
      return applyToneToWord(chars, 0).join("") + key;
    }
    const next = applyToneToWord(chars, tone);
    return next ? next.join("") : null;
  }

  // 6. 0 -> remove tone
  if (key === "0") {
    const existing = getWordTone(chars);
    if (existing.tone > 0) {
      return applyToneToWord(chars, 0).join("");
    }
    return null;
  }

  return null;
}

/**
 * Attach inline Vietnamese typing (Telex or VNI) to an <input> or <textarea>.
 * `getModeFn()` may return:
 *   - "telex" or true -> Telex mode
 *   - "vni"           -> VNI mode
 *   - "en" or false   -> Disabled (English)
 */
export function attachInlineTelex(el, getModeFn) {
  el.addEventListener("keydown", (event) => {
    const rawMode = getModeFn();
    const mode = rawMode === true ? "telex" : rawMode === false || !rawMode ? "en" : rawMode;
    if (mode === "en") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.length !== 1) return;
    if (mode === "telex" && !/[a-zA-Z]/.test(event.key)) return;
    if (mode === "vni" && !/[0-9]/.test(event.key)) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start !== end || start === null || start === 0) return;

    const before = el.value.slice(0, start);
    const match = before.match(/([A-Za-zÀ-ỹđĐ]+)$/);
    if (!match) return;

    const word = match[1];
    const transformed = mode === "vni" ? applyVniKey(word, event.key) : applyTelexKey(word, event.key);
    if (transformed === null) return;

    event.preventDefault();
    const wordStart = start - word.length;
    el.value = el.value.slice(0, wordStart) + transformed + el.value.slice(end);
    const nextPos = wordStart + transformed.length;
    el.setSelectionRange(nextPos, nextPos);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
