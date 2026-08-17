// The model refers to leftovers by echoing the user's raw text (or a close
// paraphrase of it) in usedLeftoverNames / unplaceableLeftovers, rather
// than a stable id. This does a loose, order-independent word-overlap
// match against the leftover's original free text so "400g mince" still
// matches a model response of "mince" or "beef mince".
function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !/^\d+$/.test(w))
  );
}

export function matchesLeftover(modelText: string, leftoverRawText: string): boolean {
  const a = words(modelText);
  const b = words(leftoverRawText);
  if (!a.size || !b.size) return false;
  for (const word of a) {
    if (b.has(word)) return true;
  }
  return false;
}
