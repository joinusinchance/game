(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  const { LEXICON, scoreBigramFit } = window.Mondegreen;

  /**
   * Builds a prefix trie indexed by ARPAbet phonemes from the lexicon.
   *
   * @param {Object.<string, string[]>} lexicon
   * @returns {Object}
   */
  function buildTrie(lexicon) {
    const root = {};
    for (const [word, phonemes] of Object.entries(lexicon)) {
      let node = root;
      for (const p of phonemes) {
        if (!node[p]) node[p] = {};
        node = node[p];
      }
      if (!node.words) node.words = [];
      node.words.push(word);
    }
    return root;
  }

  const TRIE = buildTrie(LEXICON);

  /**
   * Phonetic similarity substitution rules: [targetPhonemeSequence, acousticPenalty].
   * Lower penalty indicates a closer perceptual sound match.
   */
  const FUZZY_MAP = {
    "CH": [[["T", "Y"], 0.25], [["T", "S"], 0.6]],
    "JH": [[["D", "Y"], 0.25], [["D", "ZH"], 0.4]],
    "Z": [[["S"], 0.2]],
    "S": [[["Z"], 0.2]],
    "B": [[["P"], 0.45]],
    "P": [[["B"], 0.45]],
    "D": [[["T"], 0.35]],
    "T": [[["D"], 0.35]],
    "DH": [[["D"], 0.35], [["TH"], 0.3]],
    "TH": [[["DH"], 0.3], [["F"], 0.55]],
    "AH": [[["IH"], 0.25], [["EH"], 0.3], [["ER"], 0.35]],
    "IH": [[["AH"], 0.25], [["IY"], 0.4], [["EH"], 0.35]],
    "EH": [[["AE"], 0.35], [["IH"], 0.35], [["AH"], 0.3]],
    "AE": [[["EH"], 0.35]],
    "AA": [[["AO"], 0.25], [["AH"], 0.3]],
    "AO": [[["AA"], 0.25]],
    "UW": [[["Y", "UW"], 0.3], [["ER"], 0.45]],
    "ER": [[["Y", "ER"], 0.25], [["AH", "R"], 0.2]]
  };

  /**
   * Searches the phoneme trie using exact and fuzzy acoustic transitions to find
   * ranked sound-alike word combinations (mondegreens / oronyms).
   *
   * @param {string[]} phonemes
   * @param {string[]} originalWords
   * @param {string|null} prevWord
   * @param {string|null} nextWord
   * @returns {string[]}
   */
  function findClosestMondegreens(phonemes, originalWords, prevWord, nextWord) {
    const candidates = new Map(); // phrase -> acousticPenalty
    const MAX_CANDIDATES = 60;

    function backtrack(idx, chosenWords, penaltySoFar) {
      if (candidates.size >= MAX_CANDIDATES) return;

      if (idx === phonemes.length) {
        const phrase = chosenWords.join(" ");
        const existing = candidates.get(phrase);
        if (existing === undefined || penaltySoFar < existing) {
          candidates.set(phrase, penaltySoFar);
        }
        return;
      }

      function walkTrie(node, pos, currentPenalty) {
        if (candidates.size >= MAX_CANDIDATES) return;

        if (node.words && pos > idx) {
          for (const w of node.words) {
            backtrack(pos, [...chosenWords, w], currentPenalty);
          }
        }

        if (pos >= phonemes.length) return;
        const targetP = phonemes[pos];

        // Exact phoneme match (0 penalty)
        if (node[targetP]) {
          walkTrie(node[targetP], pos + 1, currentPenalty);
        }

        // Fuzzy sound-alike match (adds small acoustic distance penalty)
        if (FUZZY_MAP[targetP]) {
          for (const [altSeq, stepPenalty] of FUZZY_MAP[targetP]) {
            let curr = node;
            let ok = true;
            for (const stepP of altSeq) {
              if (curr[stepP]) {
                curr = curr[stepP];
              } else {
                ok = false;
                break;
              }
            }
            if (ok) {
              walkTrie(curr, pos + 1, currentPenalty + stepPenalty);
            }
          }
        }
      }

      walkTrie(TRIE, idx, penaltySoFar);
    }

    backtrack(0, [], 0);

    const origJoined = originalWords.join(" ").toLowerCase();
    const scored = [];

    for (const [phrase, acousticPenalty] of candidates.entries()) {
      if (phrase.toLowerCase() === origJoined) continue;

      const candWordCount = phrase.split(" ").length;
      const origWordCount = originalWords.length;

      // Reward classic mondegreen word-boundary shifts
      const boundaryShiftBonus = candWordCount !== origWordCount ? 1.6 : 0.0;
      const ngramScore = scoreBigramFit(prevWord, phrase, nextWord);
      const totalScore = boundaryShiftBonus + ngramScore - (acousticPenalty * 1.8);

      scored.push({ phrase, totalScore });
    }

    scored.sort((a, b) => b.totalScore - a.totalScore);
    return scored.slice(0, 8).map(item => item.phrase);
  }

  window.Mondegreen.findClosestMondegreens = findClosestMondegreens;
})();