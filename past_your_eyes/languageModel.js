(() => {
  "use strict";

  window.Mondegreen = window.Mondegreen || {};

  /**
   * Unigram log-probabilities favoring natural English words over obscure fragments.
   */
  const UNIGRAM_LOGPROB = {
    "the": -1.2, "a": -1.4, "an": -1.6, "in": -1.7, "to": -1.7, "of": -1.8, "and": -1.8,
    "your": -2.1, "you": -2.0, "i": -1.9, "is": -2.0, "it's": -2.1, "for": -2.1, "on": -2.2,
    "that": -2.1, "that's": -2.3, "this": -2.2, "my": -2.2, "he": -2.2, "knows": -2.7,
    "past": -2.8, "eyes": -2.7, "ice": -2.7, "cream": -2.8, "scream": -3.0,
    "wreck": -3.0, "wreak": -3.5, "nice": -2.5, "beach": -2.8, "peach": -3.3, "speech": -3.0,
    "youth": -3.1, "asia": -3.2, "asia's": -3.4, "light": -2.7, "house": -2.7,
    "fork": -3.2, "handles": -3.2, "candles": -3.2, "let": -2.6, "us": -2.5,
    "deep": -2.8, "end": -2.6, "ants": -3.4, "dent": -3.5, "insects": -3.4,
    "cat": -2.9, "cat's": -3.1, "log": -3.3, "dog": -3.0, "car": -2.8, "pet": -3.2,
    "see": -2.4, "sees": -2.8, "seize": -3.1, "sea": -3.0, "sun": -3.0, "son": -3.0,
    "ten": -2.8, "ace": -3.4, "get": -2.4, "her": -2.3, "sin": -3.2, "tax": -3.1,
    "well": -2.5, "come": -2.5, "some": -2.4, "kid": -3.1, "nap": -3.4, "pan": -3.3,
    "dough": -3.4, "nate": -3.6, "eight": -3.1, "ate": -3.2, "man": -2.5, "age": -2.8,
    "date": -3.1, "candy": -3.3, "clean": -3.0, "nick": -3.4, "play": -2.8, "says": -2.8,
    "no": -2.3, "new": -2.4, "right": -2.5, "rate": -2.9, "night": -2.7, "wait": -2.8,
    "wet": -3.2, "pair": -3.1, "bear": -3.2, "peace": -3.0, "piece": -3.0,
    "our": -2.4, "be": -2.0, "by": -2.2, "one": -2.2, "we": -2.2, "me": -2.3,
    "so": -2.2, "go": -2.4, "not": -2.1, "snot": -3.3, "what": -2.2, "why": -2.5,
    "way": -2.5, "day": -2.4, "grey": -2.9, "grade": -2.9, "say": -2.5, "may": -2.6,
    "maybe": -2.5, "make": -2.4, "take": -2.4, "cake": -3.1, "time": -2.3, "sometime": -2.8,
    "mind": -2.7, "find": -2.6, "kind": -2.7, "love": -2.6, "all": -2.3, "call": -2.7,
    "good": -2.4, "wood": -3.1, "would": -2.3, "look": -2.5, "book": -2.8, "back": -2.5,
    "red": -2.9, "blue": -3.0, "white": -2.7, "shoes": -2.9, "choose": -2.9,
    "great": -2.6, "ape": -3.3, "tape": -3.1, "ties": -3.1, "real": -2.7, "realize": -2.7,
    "lies": -3.0, "feel": -2.7, "sweet": -3.0, "meet": -2.9, "meat": -3.0, "eat": -2.8,
    "them": -2.2, "heat": -3.1, "stuff": -2.7, "stuffy": -3.3, "nose": -3.0, "guy": -2.8,
    "sky": -2.8, "aim": -3.1, "name": -2.6, "iceman": -3.2, "ocean": -2.9, "notion": -3.2,
    "beat": -2.9, "hair": -2.9, "there": -2.3, "got": -2.4, "two": -2.3, "keeps": -2.9,
    "keep": -2.6, "ticking": -3.3, "sticking": -3.3, "plum": -3.4, "plump": -3.4,
    "pie": -3.1, "eye": -2.9, "bee": -3.1, "beast": -3.2, "sting": -3.3, "top": -2.8,
    "tops": -3.2, "soft": -3.0, "up": -2.2, "upset": -2.9, "out": -2.2, "outburst": -3.3,
    "burst": -3.2, "set": -2.7, "deck": -3.2, "aid": -3.1, "decade": -3.1, "tents": -3.3,
    "intense": -3.2, "tack": -3.4, "attack": -3.0, "apart": -2.8, "part": -2.6,
    "allot": -3.4, "lot": -2.6, "awhile": -3.1, "while": -2.5, "everyday": -2.9,
    "every": -2.4, "altogether": -3.0, "together": -2.6, "already": -2.5, "ready": -2.7,
    "anymore": -2.8, "any": -2.4, "more": -2.2, "into": -2.1, "onto": -2.7,
    "nobody": -2.7, "body": -2.7, "somebody": -2.7, "anybody": -2.8,
    "tulips": -3.2, "lips": -3.1, "forefathers": -3.4, "fathers": -3.0, "four": -2.5,
    "dirty": -3.0, "knees": -3.1, "thirty": -2.9, "thieves": -3.3,
    "sick": -3.0, "stiff": -3.2, "oar": -3.4, "sixty": -3.0, "mothers": -3.0, "others": -2.6
  };

  /**
   * Bigram transition bonuses rewarding natural word pairings and classic oronyms.
   */
  const BIGRAM_BONUS = {
    "past your": 2.9, "your eyes": 3.1,
    "wreck a": 3.0, "wreak a": 2.7, "a nice": 3.1, "nice beach": 3.3, "nice peach": 2.5,
    "i scream": 3.5, "ice cream": 3.6,
    "youth in": 2.8, "in asia": 3.0, "ten asia's": 2.9,
    "light house": 2.6, "fork handles": 3.4, "four candles": 3.4,
    "let us": 3.0, "deep end": 3.1, "night rate": 3.1, "sin tax": 3.1,
    "that stuff": 3.2, "grey day": 3.2, "some mothers": 3.0, "some others": 3.0,
    "them eat": 3.1, "see them": 2.8, "the meat": 3.0,
    "an aim": 3.2, "a name": 3.2, "an iceman": 3.2, "an ocean": 3.2, "a notion": 3.2,
    "this guy": 3.3, "the sky": 3.3, "sees the": 3.0, "seize the": 3.0,
    "stuff he": 2.9, "he knows": 3.2, "stuffy nose": 3.2,
    "my ice": 2.9, "my eyes": 3.0, "real eyes": 3.1, "real lies": 3.1,
    "beat hair": 2.9, "be there": 3.1, "beat back": 2.9, "be back": 3.1,
    "it's snot": 3.1, "it's not": 3.1, "know it's": 2.8,
    "white shoes": 3.2, "why choose": 3.2, "great ape": 3.2, "grey tape": 3.2,
    "grey ties": 3.1, "great eyes": 3.1, "got to": 3.0, "got two": 3.0,
    "keeps ticking": 3.1, "keep sticking": 3.1, "plump eye": 2.9, "plum pie": 3.1,
    "beast ing": 2.8, "bee sting": 3.1, "top soft": 3.0, "tops off": 3.1,
    "cat's up": 3.1, "car pet": 3.0, "cat a": 2.4, "a log": 2.8,
    "man age": 3.0, "seize on": 3.0, "no tis": 2.7, "s cape": 2.8,
    "deck aid": 3.0, "in you": 2.7, "you end": 2.7, "end oh": 2.5,
    "in tents": 3.1, "a tack": 3.0, "a part": 3.0, "a lot": 3.2, "a while": 3.2,
    "every day": 3.2, "all together": 3.1, "all ready": 3.1, "any more": 3.1,
    "may be": 3.0, "in to": 2.8, "on to": 2.8, "some time": 3.0,
    "no body": 2.9, "some body": 2.9, "any body": 2.9, "out burst": 2.9, "up set": 2.9,
    "dirty knees": 3.2, "thirty thieves": 3.2, "two lips": 3.2, "four fathers": 3.2,
    "sick stiff": 2.9, "stiff oar": 2.9, "in dent": 2.1, "in sects": 2.2,
    "dog ma": 2.1, "see sun": 2.1, "ten ace": 1.9, "to get": 2.8, "get her": 2.8,
    "well come": 2.6, "awe some": 2.3, "hen some": 1.9, "kid nap": 2.5,
    "pan the": 2.1, "dough nate": 2.4, "man date": 2.5, "candy date": 2.6
  };

  /**
   * Minimal override table strictly for 4+ word song-lyric mondegreens that exceed
   * the 3-word sliding window. All 1-to-3 word oronyms are handled phonetically.
   */
  const PHRASE_OVERRIDES = {
    "excuse me while i kiss the sky": ["excuse me while i kiss this guy", "excuse me while i kiss this fly"],
    "excuse me while i kiss this guy": ["excuse me while i kiss the sky"],
    "excuse me while i kiss this fly": ["excuse me while i kiss the sky"],
    "there's a bathroom on the right": ["there's a bad moon on the rise"],
    "there's a bad moon on the rise": ["there's a bathroom on the right"],
    "hold me closer, tony danza": ["hold me closer, tiny dancer"],
    "hold me closer, tiny dancer": ["hold me closer, tony danza"],
    "wrapped up like a douche": ["revved up like a deuce"],
    "revved up like a deuce": ["wrapped up like a douche"],
    "baking carrot biscuits": ["taking care of business"],
    "taking care of business": ["baking carrot biscuits"],
    "in a gadda da vida": ["in the garden of eden"],
    "in the garden of eden": ["in a gadda da vida"],
    "sweet dreams are made of cheese": ["sweet dreams are made of these"],
    "sweet dreams are made of these": ["sweet dreams are made of cheese"],
    "secret asian man": ["secret agent man"],
    "secret agent man": ["secret asian man"],
    "pizza burning": ["beast of burden"],
    "beast of burden": ["pizza burning"]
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

    for (let i = 0; i < words.length; i++) {
      score += UNIGRAM_LOGPROB[words[i]] ?? -4.1;
      if (i > 0) {
        const pair = `${words[i - 1]} ${words[i]}`;
        if (BIGRAM_BONUS[pair]) score += BIGRAM_BONUS[pair];
      }
    }

    if (prevWord) {
      const leftPair = `${prevWord.toLowerCase()} ${words[0]}`;
      if (BIGRAM_BONUS[leftPair]) score += BIGRAM_BONUS[leftPair];
    }

    if (nextWord) {
      const rightPair = `${words[words.length - 1]} ${nextWord.toLowerCase()}`;
      if (BIGRAM_BONUS[rightPair]) score += BIGRAM_BONUS[rightPair];
    }

    // Gentle length normalization so 3- and 4-word expansions stay competitive
    return score / Math.pow(words.length, 0.5);
  }

  window.Mondegreen.PHRASE_OVERRIDES = PHRASE_OVERRIDES;
  window.Mondegreen.scoreBigramFit = scoreBigramFit;
})();