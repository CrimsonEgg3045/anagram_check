# Anagram Grouping Service (`anagram (1).c`) — Showcase & Live Simulator

An interactive web showcase, C architecture walkthrough, complexity benchmark, and 1:1 exact online stream simulator for `anagram (1).c`.

## Features

- **C-Exact Online Stream Simulator (`simulator.js`):** Byte-for-byte parity with `anagram (1).c` (polynomial base-31 rolling hash mod `1000003`, 26-bin `O(|word|)` counting-sort canonical keys, singly linked group member chains, duplicate `count` tracking, safe zero-count `REMOVE`, and `O(k log G)` indexed binary max-heap `LARGEST_GROUPS(k)`).
- **Live Data-Structure Visualizer:** Interactive SVG max-heap tree, heap array strip (`Group->pos`), active/lazy-empty group cards, hash table bucket chains, and step-by-step execution trace.
- **Problem Statement Presets & 1,200-Word Stream:** Includes Example 1, Example 2 (`LARGEST_GROUPS` + `REMOVE`), duplicate/tie-breaking edge cases, and a deterministic 1,200-word interleaved deliverable stream.
- **Complexity Benchmark & Write-Up:** Live comparison between the incremental indexed max-heap (`O(k log G)`) and naive full re-sorting (`O(G log G)`).
- **Annotated C Source Explorer:** Full 276-line listing of `anagram (1).c` with section filters and live line highlighting.

## Deploy to Vercel

This repository is configured as a zero-build static site via `vercel.json`:

1. Import `CrimsonEgg3045/anagram_check` in Vercel.
2. Keep **Framework Preset** as `Other` (no build command needed, root directory `.`).
3. Deploy — all simulation, visualization, and benchmarking run directly in the browser.

## Run Locally with Native GCC Verification

If you have Python 3 and `gcc` installed locally, you can run the local server to also execute the real compiled `anagram (1).c` binary and verify 1:1 stdout parity:

```bash
python server.py
```

Then open `http://127.0.0.1:8080`.
