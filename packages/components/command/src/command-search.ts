interface CommandSearchCandidate {
  label: string
  value: string
  keywords: string
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

const wordCharacter = /[\p{L}\p{N}]/u

/** Prefer exact text, prefixes and whole-word starts over loose in-order matches. */
function matchScore(text: string, token: string): number {
  if (text === token) return 100
  const index = text.indexOf(token)
  if (index === 0) return 85
  if (index > 0) {
    for (let occurrence = index; occurrence >= 0; occurrence = text.indexOf(token, occurrence + 1)) {
      if (!wordCharacter.test(text[occurrence - 1])) return 75
    }
    return 60
  }

  // Commands are often known by their initials ("os" for Open Settings).
  const initials = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => Array.from(word)[0])
    .join('')
  if (initials.startsWith(token)) return 50

  let start = -1
  let next = 0
  for (const character of token) {
    const found = text.indexOf(character, next)
    if (found < 0) return 0
    if (start < 0) start = found
    next = found + character.length
  }
  // Favor a small span of matched characters over a match scattered through a long label.
  const gap = next - start - token.length
  return 20 + Math.max(0, 20 - gap)
}

/** A positive relevance score when every query word matches a label, value or keyword. */
export function fuzzyCommandScore(query: string, candidate: CommandSearchCandidate): number {
  const normalized = normalize(query)
  if (!normalized) return 1
  const label = normalize(candidate.label)
  const value = normalize(candidate.value)
  const keywords = normalize(candidate.keywords.replace(/,/g, ' '))
  let score = 0
  for (const token of normalized.split(' ')) {
    const relevance = Math.max(matchScore(label, token), matchScore(value, token) * 0.8, matchScore(keywords, token) * 0.65)
    if (!relevance) return 0
    score += relevance
  }
  // The full label is the most useful match for a multi-word query.
  if (label === normalized) score += 100
  else if (label.startsWith(normalized)) score += 25
  return score
}
