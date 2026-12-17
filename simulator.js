/**
 * Exact 1:1 JavaScript mirror of `anagram (1).c`
 * Preserves identical hashing, counting-sort canonical keys, hash buckets,
 * singly linked group member lists, indexed binary max-heap, lazy deletion,
 * and stdout formatting, while capturing step-by-step telemetry for visualization.
 */
(function (root) {
  'use strict';

  const TABLE_SIZE = 1000003;
  const MAX_LEN = 20;

  class AnagramCSimulator {
    constructor() {
      this.reset();
    }

    reset() {
      // Sparse maps representing Word *wordTable[TABLE_SIZE] and Group *groupTable[TABLE_SIZE]
      this.wordTable = new Map();
      this.groupTable = new Map();
      this.heap = [];
      this.allGroups = [];
      this.outputLines = [];
      this.queried = false;
      this.ended = false;

      // Telemetry counters
      this.totalAdds = 0;
      this.totalRemoves = 0;
      this.totalGetGroups = 0;
      this.totalLargestQueries = 0;
      this.totalHeapSwaps = 0;
      this.activeWords = 0;
      this.stepHistory = [];
    }

    /** Matches `int hash(char *s)` on 32-bit unsigned long (MinGW-W64 LLP64) */
    hash(s) {
      let h = 0 >>> 0;
      for (let i = 0; i < s.length; i++) {
        h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
      }
      return h % TABLE_SIZE;
    }

    /** Matches `void makeKey(char *word, char *key)` — O(|word| + 26) counting sort */
    makeKey(word) {
      const count = new Int32Array(26);
      for (let i = 0; i < word.length; i++) {
        count[word.charCodeAt(i) - 97]++;
      }
      let key = '';
      for (let i = 0; i < 26; i++) {
        if (count[i] > 0) {
          key += String.fromCharCode(97 + i).repeat(count[i]);
        }
      }
      return key;
    }

    /** Matches `int isBetter(Group *a, Group *b)` */
    isBetter(a, b) {
      if (a.size !== b.size) return a.size > b.size;
      return a.key < b.key;
    }

    /** Matches `void swapGroups(int i, int j)` */
    swapGroups(i, j, trace) {
      const temp = this.heap[i];
      this.heap[i] = this.heap[j];
      this.heap[j] = temp;
      this.heap[i].pos = i;
      this.heap[j].pos = j;
      if (i !== j) {
        this.totalHeapSwaps++;
        if (trace) trace.heapSwaps++;
      }
    }

    /** Matches `void moveUp(int i)` */
    moveUp(i, trace) {
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (!this.isBetter(this.heap[i], this.heap[parent])) break;
        this.swapGroups(i, parent, trace);
        i = parent;
      }
    }

    /** Matches `void moveDown(int i)` */
    moveDown(i, trace) {
      const heapSize = this.heap.length;
      while (2 * i + 1 < heapSize) {
        let child = 2 * i + 1;
        if (child + 1 < heapSize && this.isBetter(this.heap[child + 1], this.heap[child])) {
          child++;
        }
        if (!this.isBetter(this.heap[child], this.heap[i])) break;
        this.swapGroups(i, child, trace);
        i = child;
      }
    }

    /** Matches `Word *findWord(char *text)` */
    findWord(text) {
      const h = this.hash(text);
      let w = this.wordTable.get(h) || null;
      while (w !== null && w.text !== text) {
        w = w.nextInBucket;
      }
      return { word: w, bucket: h };
    }

    /** Matches `Group *findOrCreateGroup(char *key)` */
    findOrCreateGroup(key, trace) {
      const h = this.hash(key);
      let g = this.groupTable.get(h) || null;
      while (g !== null && g.key !== key) {
        g = g.nextInBucket;
      }

      if (g === null) {
        g = {
          key,
          size: 0,
          pos: this.heap.length,
          first: null,
          last: null,
          nextInBucket: this.groupTable.get(h) || null,
          createdIndex: this.allGroups.length,
        };
        this.groupTable.set(h, g);
        this.allGroups.push(g);
        this.heap.push(g);
        if (trace) {
          trace.createdGroup = true;
          trace.groupBucket = h;
        }
      } else if (trace) {
        trace.groupBucket = h;
      }
      return g;
    }

    /** Matches `void addWord(char *text)` */
    addWord(text, trace) {
      const { word: found, bucket } = this.findWord(text);
      let w = found;
      trace.wordBucket = bucket;

      if (w === null) {
        const key = this.makeKey(text);
        const group = this.findOrCreateGroup(key, trace);
        w = {
          text,
          count: 0,
          group,
          nextInGroup: null,
          nextInBucket: this.wordTable.get(bucket) || null,
        };
        this.wordTable.set(bucket, w);

        if (group.first === null) {
          group.first = w;
        } else {
          group.last.nextInGroup = w;
        }
        group.last = w;
        trace.createdWord = true;
      } else {
        trace.groupBucket = this.hash(w.group.key);
      }

      const prevPos = w.group.pos;
      const prevSize = w.group.size;
      w.count++;
      w.group.size++;
      this.activeWords++;
      this.totalAdds++;
      this.moveUp(w.group.pos, trace);

      trace.key = w.group.key;
      trace.wordCountAfter = w.count;
      trace.groupSizeBefore = prevSize;
      trace.groupSizeAfter = w.group.size;
      trace.heapPosBefore = prevPos;
      trace.heapPosAfter = w.group.pos;
      trace.cLines = [127, 153];
    }

    /** Matches `void removeWord(char *text)` */
    removeWord(text, trace) {
      this.totalRemoves++;
      const { word: w, bucket } = this.findWord(text);
      trace.wordBucket = bucket;

      if (w === null || w.count === 0) {
        trace.noop = true;
        trace.cLines = [155, 164];
        return;
      }

      const prevPos = w.group.pos;
      const prevSize = w.group.size;
      w.count--;
      w.group.size--;
      this.activeWords--;
      this.moveDown(w.group.pos, trace);

      trace.key = w.group.key;
      trace.wordCountAfter = w.count;
      trace.groupSizeBefore = prevSize;
      trace.groupSizeAfter = w.group.size;
      trace.heapPosBefore = prevPos;
      trace.heapPosAfter = w.group.pos;
      trace.becameEmpty = w.group.size === 0;
      trace.cLines = [155, 164];
    }

    /** Matches `void printMembers(Group *g)` */
    formatMembers(g) {
      const parts = [];
      for (let w = g.first; w !== null; w = w.nextInGroup) {
        for (let i = 0; i < w.count; i++) {
          parts.push(`"${w.text}"`);
        }
      }
      return `[${parts.join(', ')}]`;
    }

    /** Matches `void getGroup(char *text)` */
    getGroup(text, trace) {
      this.totalGetGroups++;
      this.queried = true;
      const { word: w, bucket } = this.findWord(text);
      trace.wordBucket = bucket;

      let line;
      if (w === null || w.count === 0) {
        line = '[]';
      } else {
        trace.key = w.group.key;
        line = this.formatMembers(w.group);
      }
      this.outputLines.push(line);
      trace.output = line;
      trace.cLines = [182, 191];
    }

    /** Matches `void largestGroups(int k)` */
    largestGroups(k, trace) {
      this.totalLargestQueries++;
      this.queried = true;
      const top = [];
      let heapSize = this.heap.length;

      // Temporarily pop up to k non-empty groups
      while (top.length < k && heapSize > 0 && this.heap[0].size > 0) {
        top.push(this.heap[0]);
        heapSize--;
        // Equivalent to swapGroups(0, heapSize) + moveDown(0) with effective size heapSize
        const popped = this.heap[0];
        this.heap[0] = this.heap[heapSize];
        this.heap[heapSize] = popped;
        this.heap[0].pos = 0;
        popped.pos = heapSize;
        if (heapSize > 0) {
          this.totalHeapSwaps++;
          trace.heapSwaps++;
        }
        this._moveDownBounded(0, heapSize, trace);
      }

      const formatted = top.map((g) => `("${g.key}", ${g.size})`).join(', ');
      const line = `LARGEST_GROUPS(${k}): [${formatted}]`;
      this.outputLines.push(line);

      // Put them back into the heap
      for (let i = 0; i < top.length; i++) {
        this.heap[heapSize] = top[i];
        top[i].pos = heapSize;
        heapSize++;
        this.moveUp(heapSize - 1, trace);
      }

      trace.output = line;
      trace.topKeys = top.map((g) => g.key);
      trace.cLines = [193, 217];
    }

    _moveDownBounded(i, heapSize, trace) {
      while (2 * i + 1 < heapSize) {
        let child = 2 * i + 1;
        if (child + 1 < heapSize && this.isBetter(this.heap[child + 1], this.heap[child])) {
          child++;
        }
        if (!this.isBetter(this.heap[child], this.heap[i])) break;
        this.swapGroups(i, child, trace);
        i = child;
      }
    }

    /** Matches `void printAllGroups(void)` */
    printAllGroups() {
      const lines = [];
      for (let i = 0; i < this.allGroups.length; i++) {
        const g = this.allGroups[i];
        if (g.size > 0) {
          const line = `${this.formatMembers(g)}  (canonical key: "${g.key}")`;
          this.outputLines.push(line);
          lines.push(line);
        }
      }
      return lines;
    }

    /** Matches `int isValid(char *word)` */
    static isValid(word) {
      if (!word || word.length === 0 || word.length > MAX_LEN) return false;
      for (let i = 0; i < word.length; i++) {
        const c = word.charCodeAt(i);
        if (c < 97 || c > 122) return false;
      }
      return true;
    }

    /** Matches `atoi(arg)` behavior in C */
    static cAtoi(arg) {
      if (!arg) return 0;
      const m = arg.match(/^\s*([+-]?\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    }

    /** Parses one input line using exact `main()` rules */
    static parseLine(rawLine) {
      // C strips '"', '(', ')' and replaces with ' '
      const cleaned = rawLine.replace(/["()]/g, ' ').trim();
      if (!cleaned) return null;
      const tokens = cleaned.split(/\s+/);
      const command = tokens[0] || '';
      const arg = tokens[1] || '';
      return { command, arg, raw: rawLine };
    }

    /** Executes a single parsed or raw line */
    stepLine(rawLine) {
      if (this.ended) return null;
      const parsed = AnagramCSimulator.parseLine(rawLine);
      if (!parsed) return null;

      const { command, arg } = parsed;
      const trace = {
        raw: rawLine.trim(),
        command,
        arg,
        key: null,
        wordBucket: null,
        groupBucket: null,
        createdWord: false,
        createdGroup: false,
        heapSwaps: 0,
        noop: false,
        output: null,
        cLines: [240, 270],
      };

      if (command === 'EXIT') {
        this.ended = true;
        trace.cLines = [254, 255];
        this.stepHistory.push(trace);
        return trace;
      }

      if (command === 'LARGEST_GROUPS') {
        this.largestGroups(AnagramCSimulator.cAtoi(arg), trace);
      } else if (AnagramCSimulator.isValid(arg)) {
        if (command === 'ADD') {
          this.addWord(arg, trace);
        } else if (command === 'REMOVE') {
          this.removeWord(arg, trace);
        } else if (command === 'GET_GROUP') {
          this.getGroup(arg, trace);
        } else {
          trace.ignored = true;
        }
      } else {
        trace.ignored = true;
      }

      this.stepHistory.push(trace);
      return trace;
    }

    /** Finalizes EOF behavior (`if (!queried) printAllGroups()`) */
    finalizeEOF() {
      if (!this.queried) {
        const lines = this.printAllGroups();
        return { printedFinalGroups: true, lines };
      }
      return { printedFinalGroups: false, lines: [] };
    }

    /** Convenience: run a full script string from scratch */
    runScript(scriptText) {
      this.reset();
      const lines = scriptText.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (this.ended) break;
        this.stepLine(lines[i]);
      }
      this.finalizeEOF();
      return this.outputLines.join('\n');
    }

    /** Returns serializable snapshot of current groups & heap for UI */
    getSnapshot() {
      const nonEmptyGroups = this.allGroups.filter((g) => g.size > 0).length;
      const heapNodes = this.heap.map((g, idx) => ({
        index: idx,
        key: g.key,
        size: g.size,
        pos: g.pos,
        empty: g.size === 0,
      }));
      const groups = this.allGroups.map((g) => {
        const words = [];
        for (let w = g.first; w !== null; w = w.nextInGroup) {
          words.push({ text: w.text, count: w.count });
        }
        return {
          key: g.key,
          size: g.size,
          pos: g.pos,
          createdIndex: g.createdIndex,
          words,
        };
      });
      return {
        activeWords: this.activeWords,
        totalGroupsSeen: this.allGroups.length,
        nonEmptyGroups,
        heapSize: this.heap.length,
        totalAdds: this.totalAdds,
        totalRemoves: this.totalRemoves,
        totalGetGroups: this.totalGetGroups,
        totalLargestQueries: this.totalLargestQueries,
        totalHeapSwaps: this.totalHeapSwaps,
        heapNodes,
        groups,
        outputLines: this.outputLines.slice(),
      };
    }
  }

  /**
   * Deterministic 1,200-word stream generator with interleaved REMOVE / GET_GROUP / LARGEST_GROUPS
   * for the problem statement deliverable (>= 1,000 words).
   */
  function generateDeliverableStream(wordAdds = 1200) {
    // Rich pool of anagram families + singletons + deterministic PRNG (LCG)
    const families = [
      ['listen', 'silent', 'enlist', 'tinsel', 'inlets'],
      ['eat', 'tea', 'ate'],
      ['tan', 'nat', 'ant'],
      ['stop', 'pots', 'tops', 'opts', 'spot', 'post'],
      ['care', 'race', 'acre'],
      ['earth', 'heart', 'hater'],
      ['evil', 'vile', 'live', 'veil'],
      ['flow', 'wolf', 'fowl'],
      ['god', 'dog'],
      ['star', 'rats', 'arts', 'tars'],
      ['loop', 'pool', 'polo'],
      ['note', 'tone'],
      ['spare', 'pears', 'parse', 'reaps', 'spear'],
      ['alert', 'alter', 'later'],
      ['stone', 'tones', 'notes', 'onset'],
      ['angle', 'angel', 'glean'],
      ['stale', 'steal', 'least', 'slate', 'tales'],
      ['drawer', 'reward', 'warder'],
      ['cinema', 'iceman', 'anemic'],
      ['bat', 'tab'],
    ];

    // Also create extra procedural anagram pairs/triplets for realistic group count
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    let seed = 421337;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    for (let f = 0; f < 45; f++) {
      const len = 4 + (f % 5);
      const baseChars = [];
      for (let c = 0; c < len; c++) {
        baseChars.push(letters[Math.floor(rand() * 26)]);
      }
      const variants = [];
      const count = 2 + (f % 3);
      for (let v = 0; v < count; v++) {
        const arr = baseChars.slice();
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          const tmp = arr[i];
          arr[i] = arr[j];
          arr[j] = tmp;
        }
        variants.push(arr.join(''));
      }
      families.push(variants);
    }

    const lines = [];
    const addedPool = [];
    for (let i = 1; i <= wordAdds; i++) {
      const fam = families[Math.floor(rand() * families.length)];
      const word = fam[Math.floor(rand() * fam.length)];
      lines.push(`ADD "${word}"`);
      addedPool.push(word);

      if (i % 75 === 0 && addedPool.length > 0) {
        const victim = addedPool[Math.floor(rand() * addedPool.length)];
        lines.push(`REMOVE "${victim}"`);
      }
      if (i % 150 === 0 && addedPool.length > 0) {
        const probe = addedPool[Math.floor(rand() * addedPool.length)];
        lines.push(`GET_GROUP("${probe}")`);
      }
      if (i % 200 === 0) {
        lines.push(`LARGEST_GROUPS(5)`);
      }
    }
    lines.push('LARGEST_GROUPS(5)');
    return lines.join('\n');
  }

  /**
   * Side-by-side Complexity Benchmark:
   * Incremental Indexed Max-Heap (anagram (1).c) vs Naive Full Re-Sort per LARGEST_GROUPS(k)
   */
  function runComplexityBenchmark({ numAdds = 5000, distinctGroups = 400, numQueries = 400, k = 5 } = {}) {
    // Build synthetic workload with distinctGroups canonical families
    const words = [];
    const alpha = 'abcdefghijklmnopqrstuvwxyz';
    for (let g = 0; g < distinctGroups; g++) {
      // Encode g deterministically into sorted 6-char canonical base + anagram permutations
      const a = alpha[g % 26];
      const b = alpha[Math.floor(g / 26) % 26];
      const c = alpha[Math.floor(g / 676) % 26];
      words.push([a + b + c + 'rst', 'rst' + a + b + c, a + 'r' + b + 's' + c + 't']);
    }

    let seed = 98765;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const ops = [];
    const queryInterval = Math.max(1, Math.floor(numAdds / Math.max(1, numQueries)));
    let issuedQueries = 0;
    for (let i = 0; i < numAdds; i++) {
      const fam = words[Math.floor(nextRand() * distinctGroups)];
      ops.push({ type: 'ADD', word: fam[i % fam.length] });
      if ((i + 1) % queryInterval === 0 && issuedQueries < numQueries) {
        ops.push({ type: 'QUERY', k });
        issuedQueries++;
      }
    }
    while (issuedQueries < numQueries) {
      ops.push({ type: 'QUERY', k });
      issuedQueries++;
    }

    // 1. Run Incremental Indexed Max-Heap (matches anagram (1).c)
    const sim = new AnagramCSimulator();
    const t0 = performance.now();
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'ADD') {
        sim.addWord(op.word, { heapSwaps: 0 });
      } else {
        sim.largestGroups(op.k, { heapSwaps: 0 });
      }
    }
    const heapMs = performance.now() - t0;

    // 2. Run Naive Full Re-Sort on every LARGEST_GROUPS(k)
    const naiveMap = new Map();
    let naiveSortComparisons = 0;
    const t1 = performance.now();
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'ADD') {
        const key = sim.makeKey(op.word);
        naiveMap.set(key, (naiveMap.get(key) || 0) + 1);
      } else {
        const arr = [];
        for (const [key, size] of naiveMap.entries()) {
          if (size > 0) arr.push({ key, size });
        }
        arr.sort((a, b) => {
          naiveSortComparisons++;
          if (a.size !== b.size) return b.size - a.size;
          return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
        });
        arr.slice(0, op.k);
      }
    }
    const naiveMs = performance.now() - t1;

    const G = sim.allGroups.length || 1;
    const log2G = Math.max(1, Math.log2(G));
    const theoreticalHeapQueryOps = Math.round(numQueries * 2 * k * log2G);
    const theoreticalNaiveQueryOps = Math.round(numQueries * G * log2G);

    return {
      numAdds,
      distinctGroups: G,
      numQueries,
      k,
      heapMs,
      naiveMs,
      speedup: heapMs > 0 ? naiveMs / heapMs : 1,
      actualHeapSwaps: sim.totalHeapSwaps,
      naiveSortComparisons,
      theoreticalHeapQueryOps,
      theoreticalNaiveQueryOps,
    };
  }

  const exported = {
    AnagramCSimulator,
    generateDeliverableStream,
    runComplexityBenchmark,
    TABLE_SIZE,
    MAX_LEN,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.AnagramShowcase = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
