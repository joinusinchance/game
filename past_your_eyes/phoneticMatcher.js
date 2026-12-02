(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  const { LEXICON, scoreBigramFit } = window.Mondegreen;

  /**
   * Builds a prefix trie over all phoneme pronunciations in the lexicon.
   */
  function buildTrie(lexicon) {
    const root = {};
    for (const [word, entry] of Object.entries(lexicon)) {
      const variants = Array.isArray(entry[0]) ? entry : [entry];
      for (const phonemes of variants) {
        let node = root;
        for (const p of phonemes) {
          if (!node[p]) node[p] = {};
          node = node[p];
        }
        if (!node.words) node.words = [];
        if (!node.words.includes(word)) {
          node.words.push(word);
        }
      }
    }
    return root;
  }

  const TRIE = buildTrie(LEXICON);

  // [targetSeq, acousticPenalty] — lower penalty = closer phonetic match
  const FUZZY_MAP = {
    "CH": [[["T", "Y"], 0.25], [["T", "S"], 0.6]],
    "JH": [[["D", "Y"], 0.25], [["D", "ZH"], 0.4]],
    "Z": [[["S"], 0.15]],
    "S": [[["Z"], 0.15]],
    "B": [[["P"], 0.45]],
    "P": [[["B"], 0.45]],
    "D": [[["T"], 0.35]],
    "T": [[["D"], 0.35]],
    "DH": [[["D"], 0.35], [["TH"], 0.3]],
    "TH": [[["DH"], 0.3], [["F"], 0.55]],
    "AH": [[["IH"], 0.25], [["EH"], 0.3], [["ER"], 0.35]],
    "IH": [[["AH"], 0.25], [["IY"], 0.35], [["EH"], 0.35]],
    "IY": [[["IH"], 0.35]],
    "EH": [[["AE"], 0.35], [["IH"], 0.35], [["AH"], 0.3]],
    "AE": [[["EH"], 0.35]],
    "AA": [[["AO"], 0.25], [["AH"], 0.3]],
    "AO": [[["AA"], 0.25]],
    "UW": [[["Y", "UW"], 0.3], [["ER"], 0.45]],
    "ER": [[["Y", "ER"], 0.25], [["AH", "R"], 0.2]],
    "G": [[[], 0.45]],  // Optional dropping of /g/ in clusters (e.g., "recognize")
    "HH": [[[], 0.25]]  // H-dropping in connected speech (e.g., "fork handles" -> "four candles")
  };

  // Phonemes that can be optionally inserted in candidate words without consuming input (e.g., silent/dropped /h/)
  const OPTIONAL_TRIE_INSERTIONS = {
    "HH": 0.25
  };

  /**
   * Checks whether candidate word-boundary indices differ from original word boundaries.
   * Catches same-word-count oronyms like "I|scream" (split at 1) vs "ice|cream" (split at 2).
   */
  function hasWordBoundaryShift(origSplitIndices, candSplitIndices) {
    if (origSplitIndices.length !== candSplitIndices.length) return true;
    for (let i = 0; i < origSplitIndices.length; i++) {
      if (origSplitIndices[i] !== candSplitIndices[i]) return true;
    }
    return false;
  }

  /**
   * Searches the phoneme trie using acoustic-penalty pruning to find
   * high-scoring mondegreen and oronym candidates.
   *
   * @param {string[]} phonemes
   * @param {string[]} originalWords
   * @param {number[]} origSplitIndices - Phoneme indices where spaces occur in originalWords
   * @param {string|null} prevWord
   * @param {string|null} nextWord
   * @param {boolean} [returnScored=false] - Whether to return { phrase, totalScore } objects
   * @returns {Array<string|{phrase: string, totalScore: number}>}
   */
  function findClosestMondegreens(
    phonemes,
    originalWords,
    origSplitIndices = [],
    prevWord = null,
    nextWord = null,
    returnScored = false
  ) {
    const candidates = new Map(); // phrase -> { acousticPenalty, splitIndices }
    const MAX_PENALTY = 1.05;
    const MAX_CANDIDATES = 250;

    function backtrack(idx, chosenWords, splitIndices, penaltySoFar) {
      if (penaltySoFar > MAX_PENALTY || candidates.size >= MAX_CANDIDATES) return;

      if (idx === phonemes.length) {
        const phrase = chosenWords.join(" ");
        const existing = candidates.get(phrase);
        if (!existing || penaltySoFar < existing.acousticPenalty) {
          candidates.set(phrase, {
            acousticPenalty: penaltySoFar,
            splitIndices: splitIndices.slice(0, -1) // exclude final end-of-phrase index
          });
        }
        return;
      }

      function walkTrie(node, pos, currentPenalty) {
        if (currentPenalty > MAX_PENALTY || candidates.size >= MAX_CANDIDATES) return;

        if (node.words && pos > idx) {
          for (const w of node.words) {
            backtrack(pos, [...chosenWords, w], [...splitIndices, pos], currentPenalty);
          }
        }

        // Allow optional insertion of weak phonemes (like initial /h/ in "four candles" -> "fork handles")
        for (const [optP, insPenalty] of Object.entries(OPTIONAL_TRIE_INSERTIONS)) {
          if (node[optP] && currentPenalty + insPenalty <= MAX_PENALTY) {
            walkTrie(node[optP], pos, currentPenalty + insPenalty);
          }
        }

        if (pos >= phonemes.length) return;
        const targetP = phonemes[pos];

        // 1. Exact phoneme match (0 penalty)
        if (node[targetP]) {
          walkTrie(node[targetP], pos + 1, currentPenalty);
        }

        // 2. Fuzzy sound-alike substitutions and optional deletions
        if (FUZZY_MAP[targetP]) {
          for (const [altSeq, stepPenalty] of FUZZY_MAP[targetP]) {
            if (currentPenalty + stepPenalty > MAX_PENALTY) continue;

            if (altSeq.length === 0) {
              // Epsilon / skip transition (e.g., silent consonant in fast speech)
              walkTrie(node, pos + 1, currentPenalty + stepPenalty);
              continue;
            }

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

    backtrack(0, [], [], 0);

    const origJoined = originalWords.join(" ").toLowerCase();
    const scored = [];

    for (const [phrase, info] of candidates.entries()) {
      if (phrase.toLowerCase() === origJoined) continue;

      const shifted = hasWordBoundaryShift(origSplitIndices, info.splitIndices);
      const boundaryShiftBonus = shifted ? 1.8 : 0.0;
      const ngramScore = scoreBigramFit(prevWord, phrase, nextWord);
      const totalScore = boundaryShiftBonus + ngramScore - (info.acousticPenalty * 1.8);

      scored.push({ phrase, totalScore });
    }

    scored.sort((a, b) => b.totalScore - a.totalScore);
    const top = scored.slice(0, 8);

    return returnScored ? top : top.map(item => item.phrase);
  }

  window.Mondegreen.findClosestMondegreens = findClosestMondegreens;
})();
