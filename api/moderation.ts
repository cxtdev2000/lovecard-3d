/**
 * Keeps the public guest book polite: rude words, sexual words, links, phone numbers and betting or
 * loan ads are turned away with a gentle message, so the guest can reword and send again.
 *
 * Vietnamese is checked twice. Accented words match the text as typed, because many rude words lose
 * their meaning without accents ("lồn" vs "lớn", "buồi" vs "buổi"). Short slang and English words
 * match whole words in the text with accents removed, so "dm", "Đ.M" and "vcl" are all caught.
 */

/** Rude or sexual words, matched on the lowercased text with accents kept. */
const ACCENTED = [
  "địt", "đụ", "đéo", "đếch", "lồn", "buồi", "cặc", "dái", "đĩ", "điếm", "cave",
  "chó má", "chó chết", "óc chó", "thằng chó", "con chó cái", "đồ chó", "súc vật", "súc sinh",
  "mẹ mày", "bố mày", "cha mày", "khốn nạn", "mất dạy", "vô học", "đồ ngu", "thằng ngu", "con ngu",
  "ngu như", "chết mẹ", "vãi l", "bỏ mẹ", "đần độn", "rác rưởi",
];

/** Slang and English words, matched as whole words on the text without accents. */
const PLAIN = [
  "dit", "djt", "du ma", "dmm", "dm", "dcm", "dkm", "dmcs", "cmm", "clm", "cl", "vcl", "vkl", "vl", "vcc",
  "loz", "cc", "occho", "oc cho",
  "fuck", "fucking", "fck", "shit", "bitch", "dick", "pussy", "porn", "sex", "sexy", "nude", "slut", "asshole", "bastard",
];

/**
 * Betting, loan and money-making ads, matched on the text without accents. Only phrases that do not
 * also spell a normal wish ("ban ca" is "bạn cả", "lam giau" is a fine thing to wish).
 */
const ADS = [
  "nha cai", "ca cuoc", "casino", "tai xiu", "no hu", "ban ca doi thuong", "game bai", "soi cau", "baccarat",
  "vay tien", "giai ngan", "kiem tien online", "tien ao", "crypto", "bitcoin", "nap tien", "rut tien", "hoan tien",
  "dang ky ngay", "khuyen mai nap",
];

const LINK = /(https?:\/\/|www\.|t\.me\/|zalo\.me|fb\.com|bit\.ly|\b[a-z0-9-]{2,}\s?\.\s?(com|net|org|vn|xyz|top|site|online|club|info|io|me|bet|cc|ly|link|shop|store|app|win|vip|live)\b)/i;
/** Nine digits in a row once spaces, dots and dashes between them go: a phone or account number, not a date. */
const hasNumber = (text: string) => /\d{9,}/.test(text.replace(/(?<=\d)[\s.-]+(?=\d)/g, ""));

/** Lowercase without accents; "đ" becomes "d" and separators inside a word ("đ.m", "d*t") go. */
export const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/(?<=\b[a-z])[.*_\-]+(?=[a-z]\b)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const lower = (text: string) => text.normalize("NFC").toLowerCase().replace(/[.*_\-]+/g, "");

/** Whole-word match: the term may not sit inside a longer word ("cl" in "clip" is fine). */
const hasWord = (haystack: string, term: string) => ` ${haystack} `.includes(` ${term} `);

/** Word boundary for accented text: \b in JS only knows ASCII letters. */
const hasAccented = (text: string, term: string) =>
  new RegExp(`(^|[^\\p{L}])${term}($|[^\\p{L}])`, "u").test(text);

export type Verdict = { ok: true } | { ok: false; reason: "rude" | "spam"; message: string };

const RUDE: Verdict = {
  ok: false,
  reason: "rude",
  message: "Lời chúc có từ chưa phù hợp với ngày vui, bạn sửa lại giúp chúng mình nhé!",
};
const SPAM: Verdict = {
  ok: false,
  reason: "spam",
  message: "Sổ lưu bút không nhận đường link, số điện thoại hay quảng cáo đâu nhé!",
};

/** Checks one field (name or wish) the guest typed. */
export function moderate(text: string): Verdict {
  if (!text) return { ok: true };
  const typed = lower(text);
  const bare = plain(text);
  if (ACCENTED.some((w) => hasAccented(typed, w))) return RUDE;
  if (PLAIN.some((w) => hasWord(bare, w))) return RUDE;
  if (LINK.test(text) || hasNumber(text)) return SPAM;
  if (ADS.some((w) => hasWord(bare, w))) return SPAM;
  return { ok: true };
}
