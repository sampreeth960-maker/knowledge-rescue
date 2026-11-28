/**
 * Local deterministic trade-specific vocabulary reference for assisting transcript review.
 *
 * IMPORTANT: Never auto-replaces recognized transcript text or alters original meaning.
 * Suggestions are strictly opt-in aids during review and correction.
 */

export interface TradeVocabularyEntry {
  term: string;
  aliases: readonly string[];
}

export const TRADE_VOCABULARY: Record<string, readonly TradeVocabularyEntry[]> = {
  "motorcycle-mechanics": [
    { term: "Carburettor", aliases: ["carburetor", "carburator", "carborator", "carbureter"] },
    { term: "crankshaft", aliases: ["crank shaft", "crankshot"] },
    { term: "clutch plate", aliases: ["clutch plates", "cluch plate", "clutchblade"] },
    { term: "spark plug", aliases: ["sparkplug", "sparks plug"] },
    { term: "piston", aliases: ["piston ring", "pistun"] },
    { term: "alternator", aliases: ["alternater", "altinator"] },
    { term: "fuel injector", aliases: ["fuel injecter", "injector"] },
    { term: "gearbox", aliases: ["gear box", "gears box"] },
  ],
  "electrical-work": [
    { term: "MCB", aliases: ["m c b", "emcee b", "miniature circuit breaker"] },
    { term: "RCCB", aliases: ["r c c b", "rcb", "rcb breaker"] },
    { term: "ELCB", aliases: ["e l c b", "elc b", "lcb"] },
    { term: "earthing", aliases: ["arthing", "earth wire", "grounding"] },
    { term: "insulation resistance", aliases: ["megger reading", "insulation test"] },
    { term: "distribution board", aliases: ["db box", "distribution panel", "main db"] },
    { term: "circuit breaker", aliases: ["circuit brake", "breaker"] },
  ],
  carpentry: [
    { term: "Mortise", aliases: ["mortis", "mortice"] },
    { term: "tenon", aliases: ["tennon", "tenant"] },
    { term: "dovetail joint", aliases: ["dove tail joint", "dovetail"] },
    { term: "plywood", aliases: ["ply wood", "plyboard"] },
    { term: "laminate", aliases: ["laminat", "mica"] },
    { term: "veneer", aliases: ["venear", "venier"] },
    { term: "wood planer", aliases: ["wood planner", "jack plane", "planer"] },
  ],
  plumbing: [
    { term: "PVC", aliases: ["p v c", "pvc pipe"] },
    { term: "CPVC", aliases: ["c p v c", "see pvc", "cpvc pipe"] },
    { term: "P-trap", aliases: ["p trap", "peetrap", "ptrap"] },
    { term: "ball valve", aliases: ["bowl valve", "ball wall"] },
    { term: "pressure valve", aliases: ["prv", "pressure relief valve"] },
    { term: "pipe fitting", aliases: ["pipe fittings", "fitting"] },
    { term: "drainage", aliases: ["drain age", "drain line"] },
  ],
  welding: [
    { term: "SMAW", aliases: ["s m a w", "stick welding", "smow"] },
    { term: "MIG", aliases: ["m i g", "mig weld"] },
    { term: "TIG", aliases: ["t i g", "tig weld"] },
    { term: "electrode", aliases: ["electrods", "welding rod", "electro"] },
    { term: "porosity", aliases: ["porasity", "pinholes"] },
    { term: "slag inclusion", aliases: ["slack inclusion", "slag inclusions", "slag"] },
    { term: "weld bead", aliases: ["weld bed", "welding bead"] },
    { term: "fabrication", aliases: ["fabriation", "fab work"] },
  ],
};

export interface VocabularySuggestion {
  matchedText: string;
  suggestedTerm: string;
  reason: string;
}

export function getTradeVocabularyTerms(tradeSlug?: string | null): string[] {
  if (!tradeSlug || !TRADE_VOCABULARY[tradeSlug]) return [];
  return TRADE_VOCABULARY[tradeSlug].map((entry) => entry.term);
}

/**
 * Identify non-destructive spelling/term suggestions from transcript text without
 * modifying the original transcript automatically.
 */
export function findTradeVocabularySuggestions(
  transcript: string,
  tradeSlug?: string | null
): VocabularySuggestion[] {
  if (!transcript.trim() || !tradeSlug || !TRADE_VOCABULARY[tradeSlug]) {
    return [];
  }

  const lowerTranscript = transcript.toLowerCase();
  const suggestions: VocabularySuggestion[] = [];
  const seenTerms = new Set<string>();

  for (const entry of TRADE_VOCABULARY[tradeSlug]) {
    const exactTermPresent = lowerTranscript.includes(entry.term.toLowerCase());
    if (exactTermPresent) continue;

    for (const alias of entry.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, "iu");
      const match = transcript.match(re);
      if (match?.[2] && !seenTerms.has(entry.term)) {
        seenTerms.add(entry.term);
        suggestions.push({
          matchedText: match[2],
          suggestedTerm: entry.term,
          reason: `Possible trade term match for "${match[2]}"`,
        });
        break;
      }
    }
  }

  return suggestions;
}

export function applyVocabularySuggestion(
  transcript: string,
  matchedText: string,
  suggestedTerm: string
): string {
  if (!matchedText || !transcript.includes(matchedText)) {
    return transcript;
  }
  return transcript.replace(matchedText, suggestedTerm);
}

/**
 * Feature-detect browser SpeechGrammarList support and apply trade-specific
 * JSGF phrase biasing when supported. Returns true only when applied.
 */
export function applySpeechGrammarBias(
  recognition: { grammars?: unknown },
  tradeSlug?: string | null
): boolean {
  if (typeof window === "undefined" || !tradeSlug || !TRADE_VOCABULARY[tradeSlug]) {
    return false;
  }
  const win = window as unknown as {
    SpeechGrammarList?: new () => { addFromString: (grammar: string, weight?: number) => void };
    webkitSpeechGrammarList?: new () => {
      addFromString: (grammar: string, weight?: number) => void;
    };
  };
  const GrammarListCtor = win.SpeechGrammarList ?? win.webkitSpeechGrammarList;
  if (!GrammarListCtor || !("grammars" in recognition)) {
    return false;
  }
  try {
    const terms = getTradeVocabularyTerms(tradeSlug)
      .map((t) => t.replace(/[;|/()<>[\]{}]/g, "").trim())
      .filter(Boolean);
    if (terms.length === 0) return false;
    const grammar = `#JSGF V1.0; grammar tradeTerms; public <term> = ${terms.join(" | ")};`;
    const list = new GrammarListCtor();
    list.addFromString(grammar, 1);
    recognition.grammars = list;
    return true;
  } catch {
    return false;
  }
}
