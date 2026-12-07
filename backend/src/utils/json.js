// Robust JSON extraction from LLM output (handles code fences, prose before/after, trailing text).

function firstBalanced(text) {
  const start = text.search(/[{[]/);
  if (start === -1) return null;
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function extractJson(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Empty AI response');
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  try {
    return JSON.parse(text);
  } catch {
    /* fall through */
  }
  const chunk = firstBalanced(text);
  if (!chunk) throw new Error('No JSON found in AI response');
  try {
    return JSON.parse(chunk);
  } catch {
    // common LLM glitch: trailing commas
    return JSON.parse(chunk.replace(/,\s*([}\]])/g, '$1'));
  }
}
