(function () {
  'use strict';

  const { AnagramCSimulator, generateDeliverableStream, runComplexityBenchmark } = window.AnagramShowcase;

  // Exact copy of `anagram (1).c` for offline/static operation (also refreshed via /api/source when server.py runs)
  const EMBEDDED_C_SOURCE = `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define TABLE_SIZE 1000003      /* prime number for hashing */
#define MAX_GROUPS 1000001
#define MAX_LEN    20

typedef struct Word {
    char text[MAX_LEN + 1];
    int count;                  /* copies of this word present now */
    struct Group *group;
    struct Word *nextInGroup;
    struct Word *nextInBucket;
} Word;

typedef struct Group {
    char key[MAX_LEN + 1];      /* letters in sorted order */
    int size;                   /* total words in the group */
    int pos;                    /* position in the heap */
    Word *first, *last;
    struct Group *nextInBucket;
} Group;

Word *wordTable[TABLE_SIZE];
Group *groupTable[TABLE_SIZE];
Group *heap[MAX_GROUPS];        /* max-heap; also holds empty groups */
Group *allGroups[MAX_GROUPS];   /* groups in the order they were created */
Group *top[MAX_GROUPS];         /* temporary array for LARGEST_GROUPS */
int heapSize = 0;
int groupCount = 0;

int hash(char *s)
{
    unsigned long h = 0;
    while (*s != '\\0') {
        h = h * 31 + *s;
        s++;
    }
    return h % TABLE_SIZE;
}

/* counting sort of the letters: "tea" becomes "aet" */
void makeKey(char *word, char *key)
{
    int count[26] = {0};
    int i, j, k = 0;

    for (i = 0; word[i] != '\\0'; i++)
        count[word[i] - 'a']++;
    for (i = 0; i < 26; i++)
        for (j = 0; j < count[i]; j++)
            key[k++] = 'a' + i;
    key[k] = '\\0';
}

/* bigger size first; if equal, smaller key first */
int isBetter(Group *a, Group *b)
{
    if (a->size != b->size)
        return a->size > b->size;
    return strcmp(a->key, b->key) < 0;
}

void swapGroups(int i, int j)
{
    Group *temp = heap[i];
    heap[i] = heap[j];
    heap[j] = temp;
    heap[i]->pos = i;
    heap[j]->pos = j;
}

void moveUp(int i)
{
    while (i > 0 && isBetter(heap[i], heap[(i - 1) / 2])) {
        swapGroups(i, (i - 1) / 2);
        i = (i - 1) / 2;
    }
}

void moveDown(int i)
{
    while (2 * i + 1 < heapSize) {
        int child = 2 * i + 1;

        if (child + 1 < heapSize && isBetter(heap[child + 1], heap[child]))
            child++;
        if (!isBetter(heap[child], heap[i]))
            break;
        swapGroups(i, child);
        i = child;
    }
}

Word *findWord(char *text)
{
    Word *w = wordTable[hash(text)];
    while (w != NULL && strcmp(w->text, text) != 0)
        w = w->nextInBucket;
    return w;
}

Group *findOrCreateGroup(char *key)
{
    int h = hash(key);
    Group *g = groupTable[h];

    while (g != NULL && strcmp(g->key, key) != 0)
        g = g->nextInBucket;

    if (g == NULL) {
        g = malloc(sizeof(Group));
        strcpy(g->key, key);
        g->size = 0;
        g->first = g->last = NULL;
        g->nextInBucket = groupTable[h];
        groupTable[h] = g;

        allGroups[groupCount++] = g;
        g->pos = heapSize;
        heap[heapSize++] = g;
    }
    return g;
}

void addWord(char *text)
{
    Word *w = findWord(text);

    if (w == NULL) {
        char key[MAX_LEN + 1];
        int h = hash(text);

        makeKey(text, key);
        w = malloc(sizeof(Word));
        strcpy(w->text, text);
        w->count = 0;
        w->group = findOrCreateGroup(key);
        w->nextInGroup = NULL;
        w->nextInBucket = wordTable[h];
        wordTable[h] = w;

        if (w->group->first == NULL)
            w->group->first = w;
        else
            w->group->last->nextInGroup = w;
        w->group->last = w;
    }
    w->count++;
    w->group->size++;
    moveUp(w->group->pos);
}

void removeWord(char *text)
{
    Word *w = findWord(text);

    if (w == NULL || w->count == 0)     /* nothing to remove */
        return;
    w->count--;
    w->group->size--;
    moveDown(w->group->pos);
}

/* prints ["eat", "tea", "ate"] */
void printMembers(Group *g)
{
    Word *w;
    int i, printed = 0;

    printf("[");
    for (w = g->first; w != NULL; w = w->nextInGroup) {
        for (i = 0; i < w->count; i++) {
            printf("%s\\"%s\\"", printed ? ", " : "", w->text);
            printed = 1;
        }
    }
    printf("]");
}

void getGroup(char *text)
{
    Word *w = findWord(text);

    if (w == NULL || w->count == 0)
        printf("[]");
    else
        printMembers(w->group);
    printf("\\n");
}

void largestGroups(int k)
{
    int i, n = 0;

    /* take out the k largest groups; empty groups are ignored */
    while (n < k && heapSize > 0 && heap[0]->size > 0) {
        top[n++] = heap[0];
        heapSize--;
        swapGroups(0, heapSize);
        moveDown(0);
    }

    printf("LARGEST_GROUPS(%d): [", k);
    for (i = 0; i < n; i++)
        printf("%s(\\"%s\\", %d)", i ? ", " : "", top[i]->key, top[i]->size);
    printf("]\\n");

    /* put them back into the heap */
    for (i = 0; i < n; i++) {
        heap[heapSize] = top[i];
        top[i]->pos = heapSize;
        heapSize++;
        moveUp(heapSize - 1);
    }
}

void printAllGroups(void)
{
    int i;
    for (i = 0; i < groupCount; i++) {
        if (allGroups[i]->size > 0) {
            printMembers(allGroups[i]);
            printf("  (canonical key: \\"%s\\")\\n", allGroups[i]->key);
        }
    }
}

/* 1 to 20 lowercase letters */
int isValid(char *word)
{
    int i;
    for (i = 0; word[i] != '\\0'; i++)
        if (i >= MAX_LEN || word[i] < 'a' || word[i] > 'z')
            return 0;
    return i > 0;
}

int main()
{
    char line[200], command[32], arg[64];
    int i, queried = 0;

    while (fgets(line, sizeof(line), stdin) != NULL) {
        /* so that ADD "eat" and ADD eat both work */
        for (i = 0; line[i] != '\\0'; i++)
            if (line[i] == '"' || line[i] == '(' || line[i] == ')')
                line[i] = ' ';

        arg[0] = '\\0';
        if (sscanf(line, "%31s %63s", command, arg) < 1)
            continue;
        if (strcmp(command, "EXIT") == 0)
            break;

        if (strcmp(command, "LARGEST_GROUPS") == 0) {
            largestGroups(atoi(arg));
            queried = 1;
        } else if (isValid(arg)) {
            if (strcmp(command, "ADD") == 0) {
                addWord(arg);
            } else if (strcmp(command, "REMOVE") == 0) {
                removeWord(arg);
            } else if (strcmp(command, "GET_GROUP") == 0) {
                getGroup(arg);
                queried = 1;
            }
        }
    }

    /* if no query was asked, show the final grouping */
    if (!queried)
        printAllGroups();
    return 0;
}`;

  const PRESETS = {
    example1: [
      'ADD "eat"',
      'ADD "tea"',
      'ADD "tan"',
      'ADD "ate"',
      'ADD "nat"',
      'ADD "bat"',
    ].join('\n'),
    example2: [
      'ADD "eat"',
      'ADD "tea"',
      'ADD "tan"',
      'ADD "ate"',
      'ADD "nat"',
      'ADD "bat"',
      'LARGEST_GROUPS(2)',
      'REMOVE "eat"',
      'REMOVE "tea"',
      'REMOVE "ate"',
      'LARGEST_GROUPS(2)',
    ].join('\n'),
    edgeCases: [
      'ADD "eat"',
      'ADD "eat"',
      'ADD "tea"',
      'GET_GROUP("eat")',
      'REMOVE "eat"',
      'GET_GROUP("eat")',
      'REMOVE "eat"',
      'REMOVE "eat"',
      'GET_GROUP("eat")',
      'GET_GROUP("tea")',
      'REMOVE "tea"',
      'REMOVE "nonexistent"',
      'LARGEST_GROUPS(5)',
      'ADD "cab"',
      'ADD "bca"',
      'ADD "yxz"',
      'ADD "zxy"',
      'LARGEST_GROUPS(2)',
    ].join('\n'),
    deliverable1200: generateDeliverableStream(1200),
  };

  // DOM References
  const streamInput = document.getElementById('streamInput');
  const lineCounterBadge = document.getElementById('lineCounterBadge');
  const runAllBtn = document.getElementById('runAllBtn');
  const stepBtn = document.getElementById('stepBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const resetBtn = document.getElementById('resetBtn');
  const speedRange = document.getElementById('speedRange');
  const runNativeBtn = document.getElementById('runNativeBtn');
  const nativeVerifyBadge = document.getElementById('nativeVerifyBadge');
  const backendStatus = document.getElementById('backendStatus');
  const backendStatusText = document.getElementById('backendStatusText');
  const parityResult = document.getElementById('parityResult');

  const quickCmdForm = document.getElementById('quickCmdForm');
  const quickCmdOp = document.getElementById('quickCmdOp');
  const quickCmdArg = document.getElementById('quickCmdArg');

  const traceDetail = document.getElementById('traceDetail');
  const stepProgressText = document.getElementById('stepProgressText');

  const kpiActiveWords = document.getElementById('kpiActiveWords');
  const kpiActiveGroups = document.getElementById('kpiActiveGroups');
  const kpiHeapSize = document.getElementById('kpiHeapSize');
  const kpiHeapSwaps = document.getElementById('kpiHeapSwaps');

  const heapTreeSvgWrap = document.getElementById('heapTreeSvgWrap');
  const heapArrayStrip = document.getElementById('heapArrayStrip');
  const groupsListWrap = document.getElementById('groupsListWrap');
  const groupsSummaryTag = document.getElementById('groupsSummaryTag');
  const stdoutPreview = document.getElementById('stdoutPreview');
  const stdoutFull = document.getElementById('stdoutFull');
  const stdoutLineCount = document.getElementById('stdoutLineCount');
  const wordBucketsWrap = document.getElementById('wordBucketsWrap');
  const groupBucketsWrap = document.getElementById('groupBucketsWrap');

  const cSourceContainer = document.getElementById('cSourceContainer');
  const copyCodeBtn = document.getElementById('copyCodeBtn');

  // Simulator State
  const sim = new AnagramCSimulator();
  let scriptLines = [];
  let cursor = 0;
  let playTimer = null;
  let lastTrace = null;
  let eofFinalized = false;
  let nativeAvailable = false;
  let currentCSource = EMBEDDED_C_SOURCE;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getParsedNonEmptyLines() {
    return streamInput.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }

  function updateCommandCount() {
    const lines = getParsedNonEmptyLines();
    lineCounterBadge.textContent = `${lines.length} command${lines.length === 1 ? '' : 's'}`;
  }

  function stopPlaying() {
    if (playTimer !== null) {
      clearTimeout(playTimer);
      playTimer = null;
    }
    playPauseBtn.textContent = 'Play';
  }

  function resetSimulator() {
    stopPlaying();
    sim.reset();
    scriptLines = getParsedNonEmptyLines();
    cursor = 0;
    lastTrace = null;
    eofFinalized = false;
    parityResult.innerHTML = '';
    stepProgressText.textContent = `Ready (0 / ${scriptLines.length})`;
    traceDetail.innerHTML =
      'Ready. Click <strong>Step &rarr;</strong>, <strong>Play</strong>, or <strong>Run All</strong> to trace execution.';
    renderAll();
  }

  function executeNextStep() {
    if (cursor === 0 && scriptLines.length === 0) {
      scriptLines = getParsedNonEmptyLines();
    }
    if (cursor >= scriptLines.length || sim.ended) {
      if (!eofFinalized) {
        const res = sim.finalizeEOF();
        eofFinalized = true;
        if (res.printedFinalGroups) {
          lastTrace = {
            command: 'EOF',
            arg: '',
            output: `${res.lines.length} group(s) printed by printAllGroups()`,
            cLines: [272, 275],
          };
        }
        renderAll();
      }
      return false;
    }

    const line = scriptLines[cursor++];
    lastTrace = sim.stepLine(line);
    if (cursor >= scriptLines.length || sim.ended) {
      sim.finalizeEOF();
      eofFinalized = true;
    }
    renderAll();
    return cursor < scriptLines.length && !sim.ended;
  }

  function runAllSteps() {
    stopPlaying();
    sim.reset();
    scriptLines = getParsedNonEmptyLines();
    for (let i = 0; i < scriptLines.length; i++) {
      if (sim.ended) break;
      lastTrace = sim.stepLine(scriptLines[i]);
    }
    cursor = scriptLines.length;
    sim.finalizeEOF();
    eofFinalized = true;
    parityResult.innerHTML = '';
    renderAll();
  }

  function togglePlay() {
    if (playTimer !== null) {
      stopPlaying();
      return;
    }
    if (cursor >= scriptLines.length || eofFinalized) {
      resetSimulator();
    }
    playPauseBtn.textContent = 'Pause';
    const tick = () => {
      const hasMore = executeNextStep();
      if (hasMore && playTimer !== null) {
        const delay = Math.max(20, 940 - parseInt(speedRange.value, 10));
        playTimer = setTimeout(tick, delay);
      } else {
        stopPlaying();
      }
    };
    const delay = Math.max(20, 940 - parseInt(speedRange.value, 10));
    playTimer = setTimeout(tick, delay);
  }

  function renderTrace() {
    stepProgressText.textContent = `Step ${Math.min(cursor, scriptLines.length)} / ${scriptLines.length}`;
    if (!lastTrace) return;

    const t = lastTrace;
    let html = `<div style="margin-bottom:4px"><code>${escapeHtml(t.raw || t.command)}</code></div>`;

    if (t.command === 'ADD' && !t.ignored) {
      html +=
        `Canonical key: <code>"${escapeHtml(t.key)}"</code> &bull; ` +
        `<code>wordTable[${t.wordBucket}]</code> &bull; ` +
        `<code>w-&gt;count = ${t.wordCountAfter}</code>, ` +
        `<code>g-&gt;size: ${t.groupSizeBefore} &rarr; ${t.groupSizeAfter}</code> &bull; ` +
        `heap pos: <code>${t.heapPosBefore} &rarr; ${t.heapPosAfter}</code> (${t.heapSwaps} swap${t.heapSwaps === 1 ? '' : 's'})`;
    } else if (t.command === 'REMOVE' && !t.ignored) {
      if (t.noop) {
        html += `<span class="amber">No-op:</span> word missing or <code>w-&gt;count == 0</code> (safe guard).`;
      } else {
        html +=
          `Group <code>"${escapeHtml(t.key)}"</code> &bull; ` +
          `<code>w-&gt;count = ${t.wordCountAfter}</code>, ` +
          `<code>g-&gt;size: ${t.groupSizeBefore} &rarr; ${t.groupSizeAfter}</code> &bull; ` +
          `<code>moveDown()</code> pos <code>${t.heapPosBefore} &rarr; ${t.heapPosAfter}</code>` +
          (t.becameEmpty ? ' <span class="rose">(lazy-empty: stays at heap bottom)</span>' : '');
      }
    } else if (t.command === 'GET_GROUP' && !t.ignored) {
      html += `Lookup in <code>wordTable[${t.wordBucket}]</code> &rarr; printed <code>${escapeHtml(t.output)}</code>`;
    } else if (t.command === 'LARGEST_GROUPS') {
      html += `Popped &amp; restored top ${t.topKeys ? t.topKeys.length : 0} root(s) in <code>O(k log G)</code> (${t.heapSwaps} swaps).`;
    } else if (t.command === 'EOF') {
      html += `No queries executed: <code>if (!queried) printAllGroups()</code> emitted final groups.`;
    } else if (t.ignored) {
      html += `<span class="amber">Skipped:</span> failed <code>isValid()</code> or unrecognized command.`;
    } else if (t.command === 'EXIT') {
      html += `Stopped stream at <code>EXIT</code>.`;
    }

    traceDetail.innerHTML = html;

    if (t.cLines && t.cLines.length === 2) {
      highlightCLines(t.cLines[0], t.cLines[1], false);
    }
  }

  function renderHeapTree(heapNodes) {
    if (heapNodes.length === 0) {
      heapTreeSvgWrap.innerHTML =
        '<div class="empty-state">Heap is empty. Step through or run a stream to observe <code>moveUp()</code> and <code>moveDown()</code>.</div>';
      heapArrayStrip.innerHTML = '';
      return;
    }

    const highlightKey = lastTrace && lastTrace.key ? lastTrace.key : null;
    const topKeys = new Set((lastTrace && lastTrace.topKeys) || []);

    // Render up to 31 nodes cleanly in SVG binary tree
    const visibleCount = Math.min(heapNodes.length, 31);
    const levels = Math.floor(Math.log2(visibleCount)) + 1;
    const width = Math.max(520, Math.pow(2, levels - 1) * 86);
    const levelHeight = 64;
    const height = levels * levelHeight + 28;

    const coords = [];
    for (let i = 0; i < visibleCount; i++) {
      const level = Math.floor(Math.log2(i + 1));
      const levelStart = (1 << level) - 1;
      const indexInLevel = i - levelStart;
      const nodesInLevel = 1 << level;
      const x = ((indexInLevel + 0.5) / nodesInLevel) * width;
      const y = 30 + level * levelHeight;
      coords.push({ x, y });
    }

    let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${Math.min(height, 265)}" role="img" aria-label="Max-Heap Tree">`;

    // Edges
    for (let i = 1; i < visibleCount; i++) {
      const p = (i - 1) >> 1;
      svg += `<line x1="${coords[p].x}" y1="${coords[p].y}" x2="${coords[i].x}" y2="${coords[i].y}" stroke="rgba(148,163,184,0.28)" stroke-width="1.5" />`;
    }

    // Nodes
    for (let i = 0; i < visibleCount; i++) {
      const node = heapNodes[i];
      const { x, y } = coords[i];
      const isHighlight = node.key === highlightKey || topKeys.has(node.key);
      const fill = node.empty ? '#111827' : isHighlight ? '#1e293b' : '#0f172a';
      const stroke = isHighlight ? '#fbbf24' : node.empty ? '#475569' : '#34d399';
      const labelKey = node.key.length > 7 ? node.key.slice(0, 6) + '…' : node.key;

      svg += `<g>
        <rect x="${x - 35}" y="${y - 20}" width="70" height="40" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${isHighlight ? 2.2 : 1.4}" ${node.empty ? 'stroke-dasharray="3 3"' : ''} />
        <text x="${x}" y="${y - 3}" text-anchor="middle" fill="${node.empty ? '#64748b' : '#e2e8f0'}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">"${escapeHtml(labelKey)}"</text>
        <text x="${x}" y="${y + 13}" text-anchor="middle" fill="${node.empty ? '#64748b' : '#38bdf8'}" font-family="JetBrains Mono, monospace" font-size="10">sz:${node.size} p:${node.pos}</text>
      </g>`;
    }
    svg += '</svg>';
    if (heapNodes.length > visibleCount) {
      svg += `<div class="mono-dim" style="text-align:center;margin-top:4px">Showing top 31 of ${heapNodes.length} heap nodes in tree</div>`;
    }
    heapTreeSvgWrap.innerHTML = svg;

    // Compact array strip (cap at 48 cells for DOM speed on 1200-word streams)
    const stripLimit = Math.min(heapNodes.length, 48);
    let stripHtml = '';
    for (let i = 0; i < stripLimit; i++) {
      const n = heapNodes[i];
      const cls = ['heap-cell'];
      if (n.empty) cls.push('empty');
      if (n.key === highlightKey || topKeys.has(n.key)) cls.push('highlight');
      stripHtml += `<span class="${cls.join(' ')}" title="pos=${n.pos}, key=${escapeHtml(n.key)}, size=${n.size}">[${n.pos}] ${escapeHtml(n.key)}:${n.size}</span>`;
    }
    if (heapNodes.length > stripLimit) {
      stripHtml += `<span class="heap-cell">+${heapNodes.length - stripLimit} more</span>`;
    }
    heapArrayStrip.innerHTML = stripHtml;
  }

  function renderGroups(snap) {
    groupsSummaryTag.textContent = `${snap.nonEmptyGroups} active / ${snap.totalGroupsSeen} allocated`;
    if (snap.groups.length === 0) {
      groupsListWrap.innerHTML = '<div class="empty-state">No groups allocated yet.</div>';
      return;
    }

    const highlightKey = lastTrace && lastTrace.key ? lastTrace.key : null;
    // Sort active first by size desc then key asc for readable inspection, keeping creation index visible
    const sorted = snap.groups.slice().sort((a, b) => {
      if ((a.size > 0) !== (b.size > 0)) return b.size - a.size;
      if (a.size !== b.size) return b.size - a.size;
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });

    const limit = Math.min(sorted.length, 80);
    let html = '';
    for (let i = 0; i < limit; i++) {
      const g = sorted[i];
      const cls = ['group-card'];
      if (g.size === 0) cls.push('empty-group');
      if (g.key === highlightKey) cls.push('highlight');

      const chips = g.words
        .map(
          (w) =>
            `<span class="word-chip ${w.count === 0 ? 'zero' : ''}">${escapeHtml(w.text)} &times;${w.count}</span>`
        )
        .join('');

      html += `
        <div class="${cls.join(' ')}">
          <div class="group-card-head">
            <span>key: <strong class="cyan">"${escapeHtml(g.key)}"</strong></span>
            <span>size: <strong class="${g.size > 0 ? 'emerald' : 'muted'}">${g.size}</strong> &bull; heap[${g.pos}]</span>
          </div>
          <div class="word-chips">${chips}</div>
        </div>
      `;
    }
    if (sorted.length > limit) {
      html += `<div class="mono-dim" style="padding:8px;text-align:center">Showing top ${limit} of ${sorted.length} groups</div>`;
    }
    groupsListWrap.innerHTML = html;
  }

  function renderHashTables() {
    // Word buckets
    const wBuckets = Array.from(sim.wordTable.entries()).slice(0, 60);
    if (wBuckets.length === 0) {
      wordBucketsWrap.innerHTML = '<div class="empty-state">No words hashed yet.</div>';
    } else {
      wordBucketsWrap.innerHTML = wBuckets
        .map(([bucket, head]) => {
          const chain = [];
          for (let w = head; w !== null; w = w.nextInBucket) {
            chain.push(`${escapeHtml(w.text)}(cnt=${w.count})`);
          }
          return `<div class="bucket-row"><span class="cyan">[${bucket}]</span> &rarr; ${chain.join(' &rarr; ')}</div>`;
        })
        .join('');
    }

    // Group buckets
    const gBuckets = Array.from(sim.groupTable.entries()).slice(0, 60);
    if (gBuckets.length === 0) {
      groupBucketsWrap.innerHTML = '<div class="empty-state">No canonical keys hashed yet.</div>';
    } else {
      groupBucketsWrap.innerHTML = gBuckets
        .map(([bucket, head]) => {
          const chain = [];
          for (let g = head; g !== null; g = g.nextInBucket) {
            chain.push(`"${escapeHtml(g.key)}"(sz=${g.size}, pos=${g.pos})`);
          }
          return `<div class="bucket-row"><span class="emerald">[${bucket}]</span> &rarr; ${chain.join(' &rarr; ')}</div>`;
        })
        .join('');
    }
  }

  function renderAll() {
    const snap = sim.getSnapshot();
    kpiActiveWords.textContent = snap.activeWords.toLocaleString();
    kpiActiveGroups.textContent = snap.nonEmptyGroups.toLocaleString();
    kpiHeapSize.textContent = snap.heapSize.toLocaleString();
    kpiHeapSwaps.textContent = snap.totalHeapSwaps.toLocaleString();

    const outText = snap.outputLines.length > 0 ? snap.outputLines.join('\n') : '(no output yet)';
    stdoutPreview.textContent = outText;
    stdoutFull.textContent = outText;
    stdoutLineCount.textContent = `${snap.outputLines.length} line${snap.outputLines.length === 1 ? '' : 's'}`;

    renderTrace();
    renderHeapTree(snap.heapNodes);
    renderGroups(snap);
    renderHashTables();
  }

  // Preset switching
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const key = btn.dataset.preset;
      streamInput.value = PRESETS[key] || '';
      updateCommandCount();
      runAllSteps();
    });
  });

  document.getElementById('heroRun1200Btn').addEventListener('click', () => {
    const btn = document.querySelector('.preset-btn[data-preset="deliverable1200"]');
    if (btn) btn.click();
    document.getElementById('simulator').scrollIntoView({ behavior: 'smooth' });
  });

  streamInput.addEventListener('input', () => {
    updateCommandCount();
    resetSimulator();
  });

  runAllBtn.addEventListener('click', runAllSteps);
  stepBtn.addEventListener('click', () => {
    stopPlaying();
    executeNextStep();
  });
  playPauseBtn.addEventListener('click', togglePlay);
  resetBtn.addEventListener('click', resetSimulator);

  // Quick command push
  quickCmdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    stopPlaying();
    const op = quickCmdOp.value;
    const rawArg = quickCmdArg.value.trim();
    if (!rawArg) return;

    const line =
      op === 'LARGEST_GROUPS'
        ? `LARGEST_GROUPS(${rawArg.replace(/[^0-9-]/g, '') || '1'})`
        : op === 'GET_GROUP'
        ? `GET_GROUP("${rawArg.replace(/["()]/g, '')}")`
        : `${op} "${rawArg.replace(/["()]/g, '')}"`;

    streamInput.value = streamInput.value.trim() ? `${streamInput.value.trim()}\n${line}` : line;
    updateCommandCount();
    quickCmdArg.value = '';

    // Execute up to the newly appended line smoothly
    scriptLines = getParsedNonEmptyLines();
    if (eofFinalized) {
      // Re-run cleanly up to new line so EOF printAllGroups isn't duplicated
      runAllSteps();
    } else {
      executeNextStep();
    }
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  // Native GCC backend check & run (only probes local server on localhost/127.0.0.1)
  async function checkBackend() {
    if (window.location.protocol === 'file:') return;

    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

    if (!isLocal) {
      backendStatusText.textContent = 'C-Exact Web Engine (Static)';
      runNativeBtn.style.display = 'none';
      nativeVerifyBadge.textContent =
        'Running 1:1 C-exact simulation in-browser. Clone & run `python server.py` locally to also invoke GCC.';
      try {
        const rawRes = await fetch('./anagram%20(1).c');
        if (rawRes.ok) {
          const text = await rawRes.text();
          if (text && text.includes('#include')) {
            currentCSource = text;
            renderCSource(currentCSource);
          }
        }
      } catch (_) {}
      return;
    }

    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && data.compiled) {
        nativeAvailable = true;
        backendStatus.classList.remove('status-browser');
        backendStatus.classList.add('status-gcc');
        backendStatusText.textContent = `Native ${data.compiler || 'GCC'} Binary Connected`;
        runNativeBtn.disabled = false;
        nativeVerifyBadge.textContent = 'Ready to execute real compiled `anagram (1).c` and verify parity.';
      } else if (data.ok) {
        nativeVerifyBadge.textContent = `Server active, compiler unavailable: ${data.error || 'gcc not found'}`;
      }

      const srcRes = await fetch('/api/source');
      if (srcRes.ok) {
        const srcData = await srcRes.json();
        if (srcData.ok && srcData.source) {
          currentCSource = srcData.source;
          renderCSource(currentCSource);
        }
      }
    } catch (_) {
      // Static mode fallback is seamless
    }
  }

  runNativeBtn.addEventListener('click', async () => {
    if (!nativeAvailable) return;
    runNativeBtn.disabled = true;
    nativeVerifyBadge.textContent = 'Executing compiled C binary...';

    // Ensure simulator output is up-to-date for parity check
    runAllSteps();
    const jsOutput = sim.outputLines.join('\n').trim();

    try {
      const res = await fetch('/api/run-c', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stdin: streamInput.value }),
      });
      const data = await res.json();
      if (!data.ok) {
        nativeVerifyBadge.innerHTML = `<span class="rose">C execution error: ${escapeHtml(data.error || data.stderr)}</span>`;
      } else {
        const cOutput = (data.stdout || '').trim();
        const exactMatch = jsOutput === cOutput;
        nativeVerifyBadge.innerHTML = exactMatch
          ? `<span class="emerald">Exact 1:1 parity verified</span> against GCC binary in <strong>${data.elapsedMs} ms</strong>`
          : `<span class="amber">Ran in ${data.elapsedMs} ms</span> (output differs from simulator — check console tab)`;
        parityResult.innerHTML = exactMatch
          ? `<span class="emerald">&#10003; Exact match with GCC binary (${data.elapsedMs} ms)</span>`
          : `<span class="amber">GCC output (${data.elapsedMs} ms)</span>`;
        if (!exactMatch) {
          stdoutFull.textContent = `--- Simulator ---\n${jsOutput}\n\n--- Native GCC Binary ---\n${cOutput}`;
        }
      }
    } catch (err) {
      nativeVerifyBadge.innerHTML = `<span class="rose">Request failed: ${escapeHtml(err.message)}</span>`;
    } finally {
      runNativeBtn.disabled = false;
    }
  });

  // Complexity Benchmark
  function executeAndRenderBenchmark() {
    const numAdds = Math.min(50000, Math.max(100, parseInt(document.getElementById('benchN').value, 10) || 8000));
    const distinctGroups = Math.min(5000, Math.max(10, parseInt(document.getElementById('benchG').value, 10) || 800));
    const numQueries = Math.min(5000, Math.max(10, parseInt(document.getElementById('benchQ').value, 10) || 600));
    const k = Math.min(50, Math.max(1, parseInt(document.getElementById('benchK').value, 10) || 5));

    const res = runComplexityBenchmark({ numAdds, distinctGroups, numQueries, k });

    document.getElementById('benchHeapTime').textContent = `${res.heapMs.toFixed(2)} ms`;
    document.getElementById('benchNaiveTime').textContent = `${res.naiveMs.toFixed(2)} ms`;
    document.getElementById('benchSpeedup').textContent = `${res.speedup.toFixed(1)}x faster`;

    const maxMs = Math.max(res.heapMs, res.naiveMs, 0.1);
    const maxOps = Math.max(res.actualHeapSwaps, res.naiveSortComparisons, 1);

    const heapBarW = Math.max(4, (res.heapMs / maxMs) * 100);
    const naiveBarW = Math.max(4, (res.naiveMs / maxMs) * 100);
    const heapOpsW = Math.max(4, (res.actualHeapSwaps / maxOps) * 100);
    const naiveOpsW = Math.max(4, (res.naiveSortComparisons / maxOps) * 100);

    document.getElementById('benchChartWrap').innerHTML = `
      <svg viewBox="0 0 540 156" width="100%" height="156" role="img" aria-label="Benchmark chart">
        <text x="0" y="16" fill="#94a3b8" font-size="11" font-family="Inter, sans-serif">Wall-Clock Time (ms)</text>
        <rect x="0" y="24" width="${(heapBarW / 100) * 390}" height="18" rx="4" fill="#34d399" />
        <text x="${(heapBarW / 100) * 390 + 8}" y="37" fill="#e2e8f0" font-size="11" font-family="JetBrains Mono, monospace">Heap: ${res.heapMs.toFixed(2)} ms</text>
        <rect x="0" y="48" width="${(naiveBarW / 100) * 390}" height="18" rx="4" fill="#fb7185" />
        <text x="${(naiveBarW / 100) * 390 + 8}" y="61" fill="#e2e8f0" font-size="11" font-family="JetBrains Mono, monospace">Re-sort: ${res.naiveMs.toFixed(2)} ms</text>

        <text x="0" y="94" fill="#94a3b8" font-size="11" font-family="Inter, sans-serif">Structural Comparisons / Swaps</text>
        <rect x="0" y="102" width="${(heapOpsW / 100) * 390}" height="18" rx="4" fill="#38bdf8" />
        <text x="${(heapOpsW / 100) * 390 + 8}" y="115" fill="#e2e8f0" font-size="11" font-family="JetBrains Mono, monospace">Heap swaps: ${res.actualHeapSwaps.toLocaleString()}</text>
        <rect x="0" y="126" width="${(naiveOpsW / 100) * 390}" height="18" rx="4" fill="#fbbf24" />
        <text x="${(naiveOpsW / 100) * 390 + 8}" y="139" fill="#e2e8f0" font-size="11" font-family="JetBrains Mono, monospace">Sort cmps: ${res.naiveSortComparisons.toLocaleString()}</text>
      </svg>
    `;
  }

  document.getElementById('runBenchBtn').addEventListener('click', executeAndRenderBenchmark);

  // C Syntax Highlighter & Line Renderer
  function highlightCLine(line) {
    // Simple tokenizer preserving exact text
    let out = '';
    let i = 0;
    const kw = new Set(['typedef', 'struct', 'while', 'for', 'if', 'else', 'return', 'break', 'continue']);
    const types = new Set(['int', 'char', 'void', 'unsigned', 'long', 'Word', 'Group']);

    if (line.trimStart().startsWith('#')) {
      return `<span class="tok-pp">${escapeHtml(line)}</span>`;
    }

    while (i < line.length) {
      if (line[i] === '/' && line[i + 1] === '*') {
        const end = line.indexOf('*/', i + 2);
        const slice = end === -1 ? line.slice(i) : line.slice(i, end + 2);
        out += `<span class="tok-com">${escapeHtml(slice)}</span>`;
        i += slice.length;
      } else if (line[i] === '"' || line[i] === "'") {
        const q = line[i];
        let j = i + 1;
        while (j < line.length) {
          if (line[j] === '\\') {
            j += 2;
          } else if (line[j] === q) {
            j++;
            break;
          } else {
            j++;
          }
        }
        out += `<span class="tok-str">${escapeHtml(line.slice(i, j))}</span>`;
        i = j;
      } else if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
        let j = i;
        while (j < line.length && /[0-9]/.test(line[j])) j++;
        out += `<span class="tok-num">${escapeHtml(line.slice(i, j))}</span>`;
        i = j;
      } else if (/[A-Za-z_]/.test(line[i])) {
        let j = i;
        while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
        const word = line.slice(i, j);
        if (kw.has(word)) {
          out += `<span class="tok-kw">${word}</span>`;
        } else if (types.has(word)) {
          out += `<span class="tok-type">${word}</span>`;
        } else {
          out += escapeHtml(word);
        }
        i = j;
      } else {
        out += escapeHtml(line[i]);
        i++;
      }
    }
    return out;
  }

  function renderCSource(source) {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    cSourceContainer.innerHTML = lines
      .map(
        (line, idx) =>
          `<div class="code-line" data-line="${idx + 1}"><span class="ln">${idx + 1}</span><span class="code-text">${highlightCLine(line)}</span></div>`
      )
      .join('');
  }

  function highlightCLines(start, end, scrollIntoView) {
    const rows = cSourceContainer.querySelectorAll('.code-line');
    rows.forEach((row) => {
      const ln = parseInt(row.dataset.line, 10);
      row.classList.toggle('active-line', ln >= start && ln <= end);
    });
    if (scrollIntoView) {
      const target = cSourceContainer.querySelector(`.code-line[data-line="${start}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const range = btn.dataset.range;
      const rows = cSourceContainer.querySelectorAll('.code-line');
      if (range === 'all') {
        rows.forEach((r) => r.classList.remove('hidden-line'));
        return;
      }
      const [s, e] = range.split('-').map(Number);
      rows.forEach((r) => {
        const ln = parseInt(r.dataset.line, 10);
        r.classList.toggle('hidden-line', ln < s || ln > e);
      });
    });
  });

  document.querySelectorAll('.jump-code-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ln = parseInt(btn.dataset.line, 10);
      document.querySelector('.filter-btn[data-range="all"]').click();
      document.getElementById('source-explorer').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => highlightCLines(ln, ln + 14, true), 250);
    });
  });

  copyCodeBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentCSource);
      copyCodeBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyCodeBtn.textContent = 'Copy C Source';
      }, 1500);
    } catch (_) {
      copyCodeBtn.textContent = 'Copy failed';
    }
  });

  // Boot
  renderCSource(currentCSource);
  streamInput.value = PRESETS.example1;
  updateCommandCount();
  runAllSteps();
  executeAndRenderBenchmark();
  checkBackend();
})();
