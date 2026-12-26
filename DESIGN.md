# DESIGN.md — SPK Calculator

<!-- impeccable:design-schema 1 -->

## Theme

"Kalkulator Mekanik + Struk" — graphite machine body, amber instrument accents, cream paper receipt for the calculation log. Dark mode only.

## Tokens

- `--bg-base: #0b0d12` — machine body ground
- `--bg-surface: #141820` — panels/cards
- `--bg-card / hover`: white overlays 3.5% / 6%
- `--bg-input: rgba(255,255,255,0.05)` / focus 0.08
- `--border: #2a303c`; `--border-focus: rgba(251,191,36,0.6)`
- Text: `--text-primary #eceef2`, `--text-secondary #b3bac6`, `--text-muted #818a99`
- Accent (actions, active states, data): `--amber #f59e0b`, `--amber-light #fbbf24`, dark ink on amber `#17130b`
- Status: `--green #10b981`, `--red #ef4444`, `--amber` warning
- Receipt log: `--paper #f5f0e1`, `--paper-ink #25231e`, entry divider `#d6cfbd`, ink tones `#332c1e / #38352e / #493a18 / #805500 / #155b3c`
- Legacy aliases: `--purple*` and `--cyan*` resolve into the amber ramp (JS/HTML keep referencing them; no markup rename)
- Radius: 6 / 12 / 18 / 24. Shadows: `--shadow-card` (neutral elevation), `--shadow-glow` (amber, subtle)
- Type: Inter (UI) + JetBrains Mono (all numbers, inputs, tables, logs), tabular numerals

## Component language

- Buttons: amber gradient fills with dark ink text (`.btn-primary`, `.pwa-install-btn`); ghost + dark-green gradient for `.btn-success`; equal-size pill header actions (Donate / Tanya AI)
- Step gauge: amber active circle with dark ink numeral, green completed, hairline connectors
- Tables: hairline `#2a303c` borders, dark header row, mono tabular cells, horizontal scroll wrappers
- Log: `.calc-log` is a paper sheet — cream background, dark mono formulas, dotted feel via warm dividers
- Method cards keep their per-method accent strips (original identity, unchanged)
- Background orbs recolored to amber/graphite; pulse animation removed from `.badge-dot`

## Layout contract

Layout, spacing, breakpoints, and mobile behavior are pinned to the pre-theme build (git `5e57faa`). CSS edits are color-value only; no display, sizing, spacing, or media-query changes. Verified: zero horizontal overflow at 1440 and 390 (CDP), parse-clean.
