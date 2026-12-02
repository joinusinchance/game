(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  const { LEXICON, scoreBigramFit } = window.Mondegreen;

  /**
   * Builds a prefix trie over all phoneme pronunciations in the lexicon.
   */
  function buildTrie(lexicon) {
    const root = {};
    if (!lexicon) return root;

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

  /**
   * [targetSeq, acousticPenalty] — lower penalty = closer phonetic match.
   * Includes connected-speech assimilation, alveolar flapping, devoicing, and cluster simplification.
   */
  const FUZZY_MAP = {
    "CH": [[["T", "Y"], 0.25], [["T", "SH"], 0.2], [["T", "S"], 0.55]],
    "JH": [[["D", "Y"], 0.25], [["D", "ZH"], 0.35], [["ZH"], 0.45]],
    "ZH": [[["JH"], 0.45], [["SH"], 0.35]],
    "Z": [[["S"], 0.15], [["Z", "S"], 0.25]],
    "S": [[["Z"], 0.15], [["S", "T"], 0.35], [["S", "S"], 0.2]],
    "B": [[["P"], 0.45]],
    "P": [[["B"], 0.45]],
    "D": [[["T"], 0.3], [["DH"], 0.35]],
    "T": [[["D"], 0.3], [["DH"], 0.35], [[], 0.45]],
    "DH": [[["D"], 0.3], [["TH"], 0.3], [["T"], 0.35]],
    "TH": [[["DH"], 0.3], [["F"], 0.5], [["D"], 0.45]],
    "V": [[["TH"], 0.5], [["F"], 0.4]],
    "F": [[["V"], 0.4], [["TH"], 0.5]],
    "AH": [[["IH"], 0.2], [["EH"], 0.25], [["ER"], 0.3], [["IY"], 0.35], [["AE"], 0.35]],
    "IH": [[["AH"], 0.2], [["IY"], 0.3], [["EH"], 0.3]],
    "IY": [[["IH"], 0.3], [["AH"], 0.35]],
    "EH": [[["AE"], 0.3], [["IH"], 0.3], [["AH"], 0.25], [["EY"], 0.4]],
    "AE": [[["EH"], 0.3], [["AH"], 0.35]],
    "EY": [[["EH"], 0.4]],
    "AA": [[["AO"], 0.25], [["AH"], 0.3]],
    "AO": [[["AA"], 0.25]],
    "UW": [[["Y", "UW"], 0.25], [["ER"], 0.45]],
    "ER": [[["Y", "ER"], 0.25], [["AH", "R"], 0.2], [["AA", "R"], 0.3]],
    "G": [[[], 0.4]],
    "HH": [[[], 0.25]]
  };

  /**
   * Multi-phoneme input contractions (2 consecutive input phonemes -> 1 trie phoneme).
   * Handles reverse sandhi such as "white shoes" (T + SH -> CH) and "it's snot" (S + S -> S).
   */
  const MULTI_INPUT_FUZZY = [
    [["T", "SH"], "CH", 0.2],
    [["T", "S"], "Z", 0.25],
    [["S", "T"], "S", 0.35],
    [["S", "S"], "S", 0.15],
    [["Z", "S"], "Z", 0.2]
  ];

  // Phonemes that can be optionally inserted in candidate words without consuming input
  const OPTIONAL_TRIE_INSERTIONS = {
    "HH": 0.25
  };

  /**
   * Checks whether candidate word-boundary indices differ from original word boundaries.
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
   */
  function findClosestMondegreens(
    phonemes,
    originalWords,
    origSplitIndices = [],
    prevWord = null,
    nextWord = null,
    returnScored = false
  ) {
    const candidates = new Map();
    const MAX_PENALTY = 1.15;
    const MAX_CANDIDATES = 320;

    function backtrack(idx, chosenWords, splitIndices, penaltySoFar) {
      if (penaltySoFar > MAX_PENALTY || candidates.size >= MAX_CANDIDATES) return;

      if (idx === phonemes.length) {
        const phrase = chosenWords.join(" ");
        const existing = candidates.get(phrase);
        if (!existing || penaltySoFar < existing.acousticPenalty) {
          candidates.set(phrase, {
            acousticPenalty: penaltySoFar,
            splitIndices: splitIndices.slice(0, -1)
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

        // Optional insertion of weak phonemes (e.g., initial /h/ in "four candles" -> "fork handles")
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

        // 2. Two-input-phoneme contraction (e.g., T + SH -> CH)
        if (pos + 1 < phonemes.length) {
          const nextP = phonemes[pos + 1];
          for (const [pair, targetTrieP, stepPenalty] of MULTI_INPUT_FUZZY) {
            if (
              targetP === pair[0] &&
              nextP === pair[1] &&
              node[targetTrieP] &&
              currentPenalty + stepPenalty <= MAX_PENALTY
            ) {
              walkTrie(node[targetTrieP], pos + 2, currentPenalty + stepPenalty);
            }
          }
        }

        // 3. Single-input-phoneme fuzzy substitutions and optional deletions
        if (FUZZY_MAP[targetP]) {
          for (const [altSeq, stepPenalty] of FUZZY_MAP[targetP]) {
            if (currentPenalty + stepPenalty > MAX_PENALTY) continue;

            if (altSeq.length === 0) {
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
      const boundaryShiftBonus = shifted ? 1.85 : 0.0;
      const ngramScore = scoreBigramFit(prevWord, phrase, nextWord);
      const totalScore = boundaryShiftBonus + ngramScore - (info.acousticPenalty * 1.75);

      scored.push({ phrase, totalScore });
    }

    scored.sort((a, b) => b.totalScore - a.totalScore);
    const top = scored.slice(0, 8);

    return returnScored ? top : top.map(item => item.phrase);
  }

  window.Mondegreen.findClosestMondegreens = findClosestMondegreens;
})();