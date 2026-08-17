// A handful of US/UK -> AU grocery naming synonyms, as a defensive backstop
// in case the recipe generator slips (it's instructed to use AU naming in
// the prompt already — see src/lib/llm/generatePlan.ts).
const SYNONYMS: Record<string, string> = {
  "bell pepper": "capsicum",
  "bell peppers": "capsicum",
  cilantro: "coriander",
  scallion: "spring onion",
  scallions: "spring onion",
  "garbanzo bean": "chickpea",
  "garbanzo beans": "chickpea",
  eggplant: "eggplant", // AU already uses "eggplant"; kept explicit for clarity
  arugula: "rocket",
  zucchini: "zucchini",
  "confectioners sugar": "icing sugar",
  "powdered sugar": "icing sugar",
  "heavy cream": "thickened cream",
  "green onion": "spring onion",
  "green onions": "spring onion",
};

// Words that end in "s" but are already singular — don't strip.
const SINGULAR_S_WORDS = new Set([
  "couscous",
  "hummus",
  "houmous",
  "asparagus",
  "molasses",
  "swiss cheese",
  "brussels sprouts", // handled specially: keep as-is
]);

export function normalizeIngredientName(rawName: string): string {
  let name = rawName.trim().toLowerCase().replace(/\s+/g, " ");

  // Strip a small set of leading quantity words that sometimes leak into
  // free-text ingredient names ("some", "a", "an").
  name = name.replace(/^(some|a|an)\s+/, "");

  if (SYNONYMS[name]) {
    name = SYNONYMS[name];
  }

  if (!SINGULAR_S_WORDS.has(name) && name.endsWith("s") && !name.endsWith("ss")) {
    const singular = name.slice(0, -1);
    // Re-check the synonym map / stoplist against the singular form too,
    // e.g. "capsicums" -> "capsicum".
    name = SINGULAR_S_WORDS.has(singular) ? name : singular;
  }

  return name;
}

/** A display-friendly version: Title Case of the normalized name. */
export function toDisplayName(normalizedName: string): string {
  return normalizedName
    .split(" ")
    .map((word) => (word.length ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}
