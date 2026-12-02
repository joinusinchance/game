(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  /**
   * Unigram log-probabilities favoring common English words.
   */
  const UNIGRAM_LOGPROB = {
    "the": -1.2, "a": -1.5, "in": -1.7, "to": -1.7, "of": -1.8, "and": -1.8,
    "your": -2.1, "you": -2.0, "i": -2.0, "is": -2.0, "for": -2.1, "on": -2.2,
    "past": -2.8, "eyes": -2.9, "ice": -2.8, "cream": -2.9, "scream": -3.1,
    "wreck": -3.1, "wreak": -3.5, "nice": -2.6, "beach": -2.9, "peach": -3.3, "speech": -3.1,
    "youth": -3.2, "asia": -3.3, "light": -2.8, "house": -2.7, "fork": -3.3,
    "handles": -3.3, "candles": -3.3, "let": -2.6, "us": -2.5, "deep": -2.9,
    "end": -2.7, "ants": -3.5, "dent": -3.6, "insects": -3.5, "cat": -3.0,
    "log": -3.4, "dog": -3.0, "car": -2.8, "pet": -3.3, "see": -2.4, "sea": -3.0,
    "sun": -3.0, "son": -3.0, "ten": -2.9, "ace": -3.5, "get": -2.4, "her": -2.3,
    "sin": -3.4, "tax": -3.2, "well": -2.5, "come": -2.5, "some": -2.4, "kid": -3.1,
    "nap": -3.5, "pan": -3.4, "dough": -3.5, "nate": -3.6, "eight": -3.1, "ate": -3.2,
    "man": -2.6, "date": -3.1, "candy": -3.3, "clean": -3.0, "nick": -3.5, "play": -2.8,
    "says": -2.8, "no": -2.3, "new": -2.4, "right": -2.5, "wait": -2.8, "wet": -3.2,
    "pair": -3.1, "bear": -3.2, "night": -2.7, "peace": -3.0, "piece": -3.0,
    "our": -2.4, "be": -2.0, "by": -2.2, "one": -2.2, "we": -2.2, "me": -2.3,
    "my": -2.2, "so": -2.2, "go": -2.4, "not": -2.1, "what": -2.2, "why": -2.5,
    "way": -2.5, "day": -2.5, "say": -2.5, "may": -2.6, "make": -2.4, "take": -2.4,
    "cake": -3.1, "time": -2.3, "mind": -2.7, "find": -2.6, "kind": -2.7, "love": -2.6,
    "all": -2.3, "call": -2.7, "good": -2.4, "wood": -3.1, "would": -2.3, "look": -2.5,
    "book": -2.8, "back": -2.5, "red": -2.9, "blue": -3.0, "white": -2.8, "great": -2.6,
    "real": -2.8, "feel": -2.7, "sweet": -3.0, "meet": -2.9, "meat": -3.1, "eat": -2.9,
    "heat": -3.1
  };

  /**
   * Bigram transition bonuses rewarding natural word pairings and classic idioms.
   */
  const BIGRAM_BONUS = {
    "past your": 2.9, "your eyes": 3.1,
    "wreck a": 3.0, "wreak a": 2.7, "a nice": 3.1, "nice beach": 3.2, "nice peach": 2.5,
    "i scream": 3.5, "ice cream": 3.6,
    "youth in": 2.7, "in asia": 2.9, "light house": 2.6,
    "fork handles": 3.4, "four candles": 3.4,
    "let us": 3.0, "deep end": 2.9, "in dent": 2.1, "in sects": 2.2,
    "cat a": 1.9, "a log": 2.5, "dog ma": 2.1, "car pet": 2.3,
    "see sun": 2.1, "ten ace": 1.9, "to get": 2.8, "get her": 2.8,
    "sin tax": 2.9, "well come": 2.6, "awe some": 2.3, "hen some": 1.9,
    "kid nap": 2.5, "pan the": 2.1, "dough nate": 2.4, "man date": 2.5,
    "candy date": 2.6, "clean nick": 2.2, "play says": 2.3
  };

  /**
   * Optional overrides for iconic multi-word mondegreens or non-phonetic puns.
   */
  const PHRASE_OVERRIDES = {
    "recognize speech": ["wreck a nice beach", "wreak a nice beach"],
    "wreck a nice beach": ["recognize speech"],
    "ice cream": ["i scream"],
    "i scream": ["ice cream"],
    "four candles": ["fork handles"],
    "fork handles": ["four candles"]
  };

  /**
   * Scores a candidate phrase based on internal unigram/bigram coherence
   * and boundary transitions with neighboring sentence words.
   *
   * @param {string|null} prevWord
   * @param {string} candidatePhrase
   * @param {string|null} nextWord
   * @returns {number}
   */
  function scoreBigramFit(prevWord, candidatePhrase, nextWord) {
    const words = candidatePhrase.toLowerCase().split(" ");
    let score = 0;

    // 1. Internal word unigram + bigram coherence
    for (let i = 0; i < words.length; i++) {
      score += UNIGRAM_LOGPROB[words[i]] ?? -4.2;
      if (i > 0) {
        const pair = `${words[i - 1]} ${words[i]}`;
        if (BIGRAM_BONUS[pair]) score += BIGRAM_BONUS[pair];
      }
    }

    // 2. Boundary transitions with neighboring sentence words
    if (prevWord) {
      const leftPair = `${prevWord.toLowerCase()} ${words[0]}`;
      if (BIGRAM_BONUS[leftPair]) score += BIGRAM_BONUS[leftPair];
    }

    if (nextWord) {
      const rightPair = `${words[words.length - 1]} ${nextWord.toLowerCase()}`;
      if (BIGRAM_BONUS[rightPair]) score += BIGRAM_BONUS[rightPair];
    }

    // Normalize by word count so 3- and 4-word phrases aren't penalized against single words
    return score / Math.pow(words.length, 0.55);
  }

  window.Mondegreen.PHRASE_OVERRIDES = PHRASE_OVERRIDES;
  window.Mondegreen.scoreBigramFit = scoreBigramFit;
})();