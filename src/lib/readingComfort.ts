// Advisory, deliberately limited screening for reading comfort. This is not
// a moderation decision and does not diagnose the author.
const DISTRESS = /\b(?:suicid\w*|self[ -]?harm|kill myself|want to die|end my life|don't want to live|sexual assault|sexual abuse|domestic violence)\b/i;
const DISTRESS_HINDI = /(?:आत्महत्या|खुदकुशी|जीना नहीं चाहता|जीना नहीं चाहती)/u;
const FIRST_PERSON_DISTRESS = /\b(?:i (?:want to die|feel suicidal|want to end my life|don't want to live)|i (?:am|feel) hopeless|kill myself|hurt myself|end my life)\b/i;
const HINDI_FIRST_PERSON = /(?:मैं\s+(?:अब\s+)?(?:जीना नहीं चाह(?:ता|ती)|मरना चाह(?:ता|ती))|मुझे\s+(?:अब\s+)?जीना नहीं है)/u;
const HINGLISH_FIRST_PERSON = /\b(?:main|mai|mujhe)\s+(?:ab\s+)?(?:jeena nahi (?:hai|chahta|chahti)|marna chahta|marna chahti)\b/i;

export function mayExpressPersonalDistress(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  return FIRST_PERSON_DISTRESS.test(normalized) || HINDI_FIRST_PERSON.test(normalized) || HINGLISH_FIRST_PERSON.test(normalized);
}

export function mayDiscussSensitiveTopics(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/[‘’]/g, "'");
  return DISTRESS.test(normalized) || DISTRESS_HINDI.test(normalized) || mayExpressPersonalDistress(normalized);
}

export function thoughtPreview(text: string, limit = 900): { content: string; truncated: boolean } {
  const chars = Array.from(text);
  if (chars.length <= limit) return { content: text, truncated: false };
  const prefix = chars.slice(0, limit).join("");
  const boundary = Math.max(prefix.lastIndexOf(" "), prefix.lastIndexOf("\n"));
  // Preserve a whole word when reasonably close to the length target.
  const excerpt = boundary > prefix.length * 0.85 ? prefix.slice(0, boundary) : prefix;
  return { content: excerpt.trimEnd(), truncated: true };
}
