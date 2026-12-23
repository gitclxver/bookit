export type TextKind =
  | "name"
  | "text"
  | "password"
  | "email"
  | "phone"
  | "username"
  | "currency";

const SYMBOLS = "‘’‚“”„–—…•·°×÷±²³½¼¾£€¥¢§";
const LETTER = /[\p{L}\p{Mn}\p{Mc}]/u;
const DIGIT = /\p{Nd}/u;
const HIDDEN = /[\u115f\u1160\u20d0-\u20ff\ufe00-\ufe0f]/;
const STACKED_MARKS = /\p{M}{3}/u;

function plainText(value: string, digits: boolean, lines: boolean) {
  if (STACKED_MARKS.test(value)) return false;
  return [...value].every((char) => {
    if (/[0-9]/.test(char)) return digits;
    if (/[ -~\u00a0]/.test(char) || SYMBOLS.includes(char)) return true;
    if (/[\t\r\n]/.test(char)) return lines;
    return (
      (LETTER.test(char) || (digits && DIGIT.test(char))) &&
      !HIDDEN.test(char) &&
      char.normalize("NFKC") === char.normalize("NFC")
    );
  });
}

const RULES: Record<TextKind, [(value: string) => boolean, string]> = {
  name: [
    (value) => plainText(value, false, false),
    "Use only letters and symbols, without numbers or emojis.",
  ],
  text: [
    (value) => plainText(value, true, true),
    "Use only letters, numbers and symbols, without emojis.",
  ],
  password: [
    (value) => plainText(value, true, false),
    "Use only letters, numbers and symbols, without emojis.",
  ],
  email: [
    (value) => /^[!-~]*$/.test(value),
    "Use only plain letters, numbers and symbols, without spaces or emojis.",
  ],
  phone: [
    (value) => /^[0-9 +()\-./,\u00a0\u2011\u202a-\u202e]*$/.test(value),
    "Use only numbers, spaces and symbols such as + and -.",
  ],
  username: [
    (value) => /^[A-Za-z0-9_]*$/.test(value),
    "Use only letters, numbers and underscores.",
  ],
  currency: [
    (value) => /^[A-Za-z]*$/.test(value),
    "Use only letters, such as NAD.",
  ],
};

export function textError(kind: TextKind, value: string) {
  const [allowed, message] = RULES[kind];
  return allowed(value) ? "" : message;
}
