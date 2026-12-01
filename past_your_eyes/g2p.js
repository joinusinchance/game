(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  /**
   * Pre-compiled regex rules for rule-based Grapheme-to-Phoneme (G2P) conversion.
   */
  const G2P_RULES = [
    [/^tion$/, "SH AH N"], [/^sion$/, "ZH AH N"], [/^ight/, "AY T"],
    [/^ough/, "AO"], [/^ph/, "F"], [/^sh/, "SH"], [/^ch/, "CH"],
    [/^th/, "TH"], [/^qu/, "K W"], [/^ck/, "K"], [/^ee/, "IY"],
    [/^ea/, "IY"], [/^oo/, "UW"], [/^(?:ai|ay)/, "EY"], [/^(?:oa|ow)/, "OW"],
    [/^ou/, "AW"], [/^(?:oi|oy)/, "OY"], [/^ar/, "AA R"], [/^or/, "AO R"],
    [/^(?:er|ir|ur)/, "ER"], [/^e$/, ""], [/^a/, "AE"], [/^e/, "EH"],
    [/^i/, "IH"], [/^o/, "AA"], [/^u/, "AH"], [/^b/, "B"], [/^c/, "K"],
    [/^d/, "D"], [/^f/, "F"], [/^g/, "G"], [/^h/, "HH"], [/^j/, "JH"],
    [/^k/, "K"], [/^l/, "L"], [/^m/, "M"], [/^n/, "N"], [/^p/, "P"],
    [/^r/, "R"], [/^s/, "S"], [/^t/, "T"], [/^v/, "V"], [/^w/, "W"],
    [/^x/, "K S"], [/^y/, "Y"], [/^z/, "Z"]
  ];

  /**
   * Approximates an ARPAbet phoneme sequence for out-of-vocabulary words.
   *
   * @param {string} word
   * @returns {string[]}
   */
  function fallbackG2P(word) {
    const cleanWord = word.toLowerCase().replace(/[^a-z]/g, "");
    if (!cleanWord) return [];

    const phonemes = [];
    let i = 0;

    while (i < cleanWord.length) {
      let matched = false;
      const slice = cleanWord.slice(i);

      for (const [regex, out] of G2P_RULES) {
        const match = slice.match(regex);
        if (match) {
          if (out) phonemes.push(...out.split(" "));
          i += match[0].length;
          matched = true;
          break;
        }
      }

      if (!matched) i++;
    }

    return phonemes.length ? phonemes : ["AH"];
  }

  /**
   * Returns all known pronunciation variants (as an array of phoneme arrays)
   * for a word, falling back to rule-based G2P if out-of-vocabulary.
   *
   * @param {string} word
   * @returns {string[][]}
   */
  function getWordPronunciations(word) {
    const { LEXICON } = window.Mondegreen;
    const clean = word.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
    if (!clean) return [];

    const entry = LEXICON[clean];
    if (!entry) return [fallbackG2P(clean)];

    // Support both single pronunciation ["AY", "S"] and multiple variants [["..."], ["..."]]
    return Array.isArray(entry[0]) ? entry : [entry];
  }

  /**
   * Returns the primary phoneme sequence for a word.
   *
   * @param {string} word
   * @returns {string[]}
   */
  function getWordPhonemes(word) {
    return getWordPronunciations(word)[0] || [];
  }

  window.Mondegreen.fallbackG2P = fallbackG2P;
  window.Mondegreen.getWordPronunciations = getWordPronunciations;
  window.Mondegreen.getWordPhonemes = getWordPhonemes;
})();