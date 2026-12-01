const SKIP = new Set([
  "A", "AH", "ALAS", "AN", "AND", "ATAU", "BOSS", "BRACKET", "BY", "CARD", "CAT", "CHANNEL", "CM",
  "CREDENTIAL", "CUSTOM", "CW", "DAN", "DARI", "DENGAN", "DI", "DIN", "DUTY", "EA", "ENROLLMENT",
  "FISCHER", "FOR", "FULLHEIGHT", "GANG", "GLUE", "HEAVY", "INCH", "INCI", "ISSUANCE", "JERRY",
  "KE", "LBS", "LCD", "LEMBAR", "LENOVO", "LOCAL", "METAL", "METER", "MINI", "MM", "MODULE",
  "MULTIPLE", "NO", "OF", "OFF", "ON", "OPTICAL", "OR", "OUTBOW", "PACK", "PASANG", "PCS", "PER",
  "PH", "PIN", "PLASTIC", "PLUS", "PORT", "PRE", "PRINT", "PROFESSIONAL", "RAIL", "REGISTER",
  "REGISTRATION", "REL", "RELAY", "ROLL", "ROOFING", "SEALANT", "SET", "SINGLE", "SMALL", "SMART",
  "SOFTWARE", "STROBE", "TERMINAL", "THE", "TO", "TOM", "UNIT", "UNTUK", "UP", "VAC", "VDC",
  "VISITOR", "WALLMOUNT", "WAY", "WHITE", "WITH", "WITHOUT", "WORKSTATION", "YANG", "BLACK", "PUTIH",
]);

const LEAD = new Set([
  "BARANG", "BOARD", "BOX", "BUTTON", "CONNECTOR", "CONDUIT", "CONTROLLER", "DOOR", "LOCK", "PIPE", "READER",
]);

const COLOR: Record<string, string> = {
  BLUE: "B", GRAY: "G", GREEN: "G", GREY: "G", HIJAU: "H", HITAM: "H", KUNING: "K", MERAH: "M", RED: "R",
};

const SHORT: Record<string, string> = {
  ACCESS: "ACS", BATERAI: "BAT", BATTERY: "BATT", BREAK: "BRK", CLAMP: "CLP", COAXIAL: "COAX",
  CONTACT: "CTC", COUPLING: "CPL", ELECTRO: "EL", ELEVATOR: "ELV", EMERGENCY: "EM",
  EXPANSION: "EXP", FINGERPRINT: "FP", FLEXIBLE: "FLEX", GALVANIS: "GIP", GALVANIZED: "GIP",
  GLASS: "GLS", INPUT: "IN", INTEGRATION: "INT", ISOLASI: "ISO", KABEL: "KBL", KERTAS: "KRT", KEYSWITCH: "KEYSW",
  LISTRIK: "LST", MAGNETIC: "MAG", MUSHROOM: "MSH", OUTPUT: "OUT", PANEL: "PNL", PASSIVE: "PAS",
  PLATFORM: "PLT", RESETABLE: "RST", SCREW: "SCR", SERVER: "SRV", SKRUP: "SCR",
  TRIPLEK: "PLY", TRUNKING: "TRUNK", TURNSTILE: "TRN",
};

function clip(word: string, max: number) {
  const known = SHORT[word];
  if (known) return known.length <= 6 ? known : known.slice(0, max);
  if (word.length <= max) return word;
  const consonants = word[0] + word.slice(1).replace(/[AEIOU]/g, "");
  return (consonants.length >= 3 ? consonants : word).slice(0, max);
}

function tokenize(name: string) {
  const prepared = name
    .toUpperCase()
    .replace(/&/g, " ")
    .replace(/\d+(?:[.,]\d+)?(?:\s*X\s*\d+(?:[.,]\d+)?)*/g, (match) => (match.includes("X") ? " " : match))
    .replace(/(\d+)\s*(LBS|LB)\b/g, " ")
    .replace(/\b([A-Z])-([A-Z]{2,})\b/g, "$1$2")
    .replace(/([A-Z]{1,4})-(\d{2,4})\b/g, "$1$2");
  const out: string[] = [];
  for (const word of prepared.split(/[^A-Z0-9]+/).filter(Boolean)) {
    if (word.length === 1 || /^\dP$/.test(word) || /^\d+M$/.test(word)) continue;
    if (/^\d{2,}[A-Z]/.test(word) && word.length >= 5) continue;
    const sized = /^(\d{1,3})(V|A|AH|MM|CM|W)$/.exec(word);
    out.push(sized ? sized[1] : word);
  }
  return out;
}

function ratingNumber(name: string) {
  const upper = name.toUpperCase();
  if (/\d\s*X\s*\d/.test(upper)) return "";
  const vdc = /(\d{1,3})\s*VDC\b/.exec(upper);
  if (vdc) return vdc[1];
  const volts = [...upper.matchAll(/(\d{1,3})\s*V(?:AC)?\b/g)].map((match) => match[1]);
  const smallVolt = volts.find((value) => value.length <= 2);
  if (smallVolt) return smallVolt;
  const amp = /(\d{1,3})\s*A(?:H)?\b/.exec(upper);
  if (amp) return amp[1];
  const mm = /(\d{1,3})\s*MM\b/.exec(upper);
  if (mm) return mm[1];
  return "";
}

function countNumber(name: string) {
  return /\d\s*(PORT|GANG|PACK|PCS|PIN|CHANNEL|READER|OUT|INPUT|WAY)\b/i.test(name);
}

function cleanCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 16);
}

function codeParts(name: string) {
  const tokens = tokenize(name);
  const color = tokens.map((token) => COLOR[token]).find(Boolean) ?? "";
  const words = tokens.filter((token) => !SKIP.has(token) && !COLOR[token] && !/^\d+$/.test(token));
  if ((words[0] === "CABLE" || words[0] === "KABEL") && words.length > 1) words.shift();
  const numbers = tokens.filter((token) => /^\d{1,3}$/.test(token));
  const models = words.filter((word) => /[A-Z]/.test(word) && /\d/.test(word));
  const plain = words.filter((word) => !( /[A-Z]/.test(word) && /\d/.test(word)));
  const specific = plain.filter((word) => !LEAD.has(word));
  let baseWords = specific.length > 0 ? specific : models.length > 0 ? [] : plain;
  if (baseWords.length === 1 && baseWords[0].length <= 3) {
    const lead = plain.find((word) => LEAD.has(word));
    if (lead) baseWords = [lead, baseWords[0]];
  }

  let parts: string[] = [];
  if (models.length > 0 && baseWords.length > 0) {
    const model = models[0].slice(0, 8);
    const split = /^([A-Z]{2})(\d{1,4})$/.exec(model);
    const word = clip(baseWords[0], 8);
    if (split && word.length > 2) parts = [(word + split[2]).slice(0, 8)];
    else parts = [clip(baseWords[0], 4), model];
  } else if (models.length > 0) {
    parts = [models[0].slice(0, 8)];
  } else if (baseWords.length === 1) {
    parts = [clip(baseWords[0], 8)];
  } else if (baseWords.length >= 2) {
    parts = [clip(baseWords[0], 4), clip(baseWords[1], 4)];
  }

  if (parts.length === 2 && parts[0].length === 1) parts = [parts[0] + parts[1]];

  if (parts.length === 1 && !/\d/.test(parts[0]) && color && parts[0].length <= 4) {
    parts = [parts[0], color];
  } else if (parts.length === 1 && !/\d/.test(parts[0])) {
    const num = ratingNumber(name) || (numbers.length === 1 && numbers[0].length <= 2 && !countNumber(name) ? numbers[0] : "");
    if (num) parts = num.length === 1 ? [parts[0], num] : [parts[0] + num];
  }
  return parts.map((part) => cleanCode(part)).filter(Boolean);
}

export function suggestItemCode(name: string, taken: Iterable<string> = []) {
  const used = new Set(Array.from(taken, (code) => code.toUpperCase()));
  const root = cleanCode(codeParts(name).join("-")) || "BRG";
  if (!used.has(root)) return root;
  for (let n = 2; n < 100; n += 1) {
    const candidate = cleanCode(`${root}-${n}`);
    if (!used.has(candidate)) return candidate;
  }
  return cleanCode(`${root}-${used.size + 1}`);
}
