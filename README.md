<img src="https://github.com/tripolskypetr/backtest-kit/raw/refs/heads/master/assets/square_compasses.svg" height="45px" align="right">

# 📣 backtest-katelabs-channel

> A measurement rig for a Telegram signal channel, built on [backtest-kit](https://github.com/tripolskypetr/backtest-kit). The private channel **KateLabs – Crypto Signals** publishes machine-generated buy and sell calls driven by news sentiment; [`tripolskypetr/katelabs-signals`](https://huggingface.co/datasets/tripolskypetr/katelabs-signals) on Hugging Face holds its whole history reduced to entry and exit events. The strategy replays those events against Binance 15-minute candles with no look-ahead bias: it buys when the channel said "buy", sells when the channel said "sell", and invents nothing in between. The question is the plain one: **what would a subscriber who followed every call have made?**

![screenshot](https://raw.githubusercontent.com/tripolskypetr/backtest-kit/HEAD/assets/screenshots/screenshot16.png)

[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/tripolskypetr/backtest-kit)
[![npm](https://img.shields.io/npm/v/backtest-kit.svg?style=flat-square)](https://npmjs.org/package/backtest-kit)
[![Build](https://github.com/tripolskypetr/backtest-kit/actions/workflows/webpack.yml/badge.svg)](https://github.com/tripolskypetr/backtest-kit/actions/workflows/webpack.yml)

- **The backtest reads a public dataset, not Telegram.** `scripts/*/fetch_dataset.*` download `signals.jsonl`, 5,330 events from 31 March 2025 to 13 December 2026, into `assets/`; `classes/KatelabsChannel.ts` indexes them by symbol. The raw posts come along as `katelabs.jsonl` for reference.
- **One folder per era of the channel.** The channel rewrote its engine three times and each rewrite changed the grammar, the coin list and the schedule of its posts. `content/era1_listing`, `content/era2_news_trend` and `content/era3_state_machine` run the same strategy against one era each, so the results of different engines never mix.
- **The universe is what the channel trades today.** The launcher lists the ten coins the channel still covers at snapshot time: AAVE, ATOM, AVAX, BTC, ETH, LINK, NEAR, OP, SOL, UNI. Hundreds of coins the channel dropped along the way are in the dataset but not in the backtest.
- **Candles from Binance in every run, without ccxt.** `classes/BinanceVision.ts` pulls klines from `data-api.binance.vision`, the public market-data mirror that needs no key. Frames tick on 15-minute candles, so a call published at :05 is acted on at :15 and a position is marked against a real quarter hour.

📚 **[API Reference](https://backtest-kit.github.io/documents/example_02_first_backtest.html)** | 🌟 **[Quick Start](https://github.com/tripolskypetr/backtest-kit/tree/master/example)** | 🧠 **[backtest-kit skill](https://skills.sh/backtest-kit/backtest-kit-skills/backtest-kit)**

## 📁 What's in the Repo

| Path | What it does |
|---|---|
| `classes/KatelabsChannel.ts` | Reads `assets/signals.jsonl` once, keeps the events of every symbol in publication order, and answers two questions: the latest event published at or before a moment, and the first exit published after an entry |
| `classes/BinanceVision.ts` | Klines of any engine interval from `data-api.binance.vision`, paged by 1000 with backoff on 429 and 418. `getCandlesBacktest` keeps everything downloaded for the life of the process, `getCandlesLive` downloads exactly the requested window on every call |
| `content/<era>/main.strategy.ts` | The strategy: a long on a fresh `enter`, `Position.moonbag` with a 25% catastrophe stop, close on the channel's `exit`. The file is identical in all three eras |
| `content/<era>/modules/backtest.module.ts` | Registers the `binance` exchange over `BinanceVision.getCandlesBacktest` and the `<era>_frame` on 15m candles |
| `config/loader.config.ts` | Starts the launcher and sets the engine-wide limits |
| `config/setup.config.ts` | Storage wiring: sessions, memory and state in local files, everything else in memory |
| `scripts/*/fetch_dataset.*` | Download the two jsonl files of the dataset into `assets/` |
| `scripts/*/run_strategy.*` | Run the three eras back to back |
| `docker/mongo`, `docker/redis` | Compose files for Mongo and Redis, the backends behind `@backtest-kit/mongo` and the candle cache; not needed for the backtests here |

## 🧠 Claude Code: the backtest-kit Skill

The framework ships an agent skill with the API of every schema, runner, commit function and listener, so an assistant answers from the real signatures instead of guessing. It installs from the open skills registry into the user profile and shows up in Claude Code, Codex, Cursor and the other agents the registry supports:

```bash
npx skills add backtest-kit/backtest-kit-skills@backtest-kit -g -y
```

A new Claude Code session then lists `backtest-kit` among its skills and loads it when a question touches a `.strategy.ts` file or a backtest-kit API. `npx skills find backtest-kit` shows the registry entry, `npx skills update` refreshes it.

## 🚀 Quick Start

From a clean clone:

```bash
npm install

# the dataset: two jsonl files, about 2.8 MB, into ./assets (skipped if already there, FORCE=1 re-downloads)
sh scripts/linux/fetch_dataset.sh          # scripts\win\fetch_dataset.bat on Windows

# one era
npm start -- --backtest --entry ./content/era3_state_machine/main.strategy.ts

# the three eras back to back
sh scripts/linux/run_strategy.sh           # scripts\win\run_strategy.bat on Windows
```

Candles come from `data-api.binance.vision` on demand and need no key: the engine reads 1-minute klines for its prices, a month of them is about forty-five requests of 1000 rows per symbol, all held in memory for the run. An era is four to ten months of ten symbols, so a run is a few thousand requests and takes minutes. Each era writes its reports under `content/<era>/dump/`: `report/backtest.jsonl` has one row per opened, active and closed position, `log/log.jsonl` the strategy's own log lines. `assets/` and `dump/` are ignored by git.

There is no live mode here: the live counterpart of this strategy reads the channel itself over MTProto with [telegram-reader](https://www.npmjs.com/package/telegram-reader), which is a different project.

## 📡 The Signal: What the Channel Said, When It Said It

Every row of `signals.jsonl` is one event the channel published:

```json
{"type":"enter","position":"long","symbol":"SOLUSDT","when":"2026-02-28T00:05:02.000Z"}
{"type":"exit","position":"long","symbol":"SOLUSDT","when":"2026-03-02T00:00:41.000Z"}
```

| Field | Meaning |
|---|---|
| `type` | `enter`: the channel bought the coin, `exit`: the channel sold it |
| `position` | Always `long`. The channel never posted a short in its history; every PnL it ever printed follows the long formula |
| `symbol` | Binance spot pair |
| `when` | Publication time of the post, UTC. Telegram's server time, which can lag the signal's computation by seconds |

Entries and exits strictly alternate per symbol and every entry has its exit: the dataset drops the 247 entries the channel never closed, which were coins it dropped from coverage at one of its universe cuts, coins Binance delisted, and the one position open at snapshot time. There are no prices, targets or stops in the file: the channel publishes none of the latter, and the price it quotes in a post is its own observation, so every entry and exit here is marked against the exchange's candle at `when`.

**The four eras** the dataset card describes are three different engines behind one channel. The rig keeps them apart:

| Folder | Frame | What the channel was then |
|---|---|---|
| `era1_listing` | 2025-03-31 → 2025-07-20 | A daily list of hundreds of coins with a BUY or SELL opinion each. An entry is the day a coin joined the list, an exit the day it left; daily resolution, 218 to 334 coins, the ten of the universe among them |
| `era2_news_trend` | 2025-07-21 → 2026-02-23 | Eleven large caps, BUY and SELL strictly alternating per coin, each call tagged with the news-trend reading. OP, UNI and ATOM have no signals at all in this era |
| `era3_state_machine` | 2026-02-24 → 2026-12-13 | An explicit position lifecycle: a pending buy, a fill posted at :05 or :35, a sell with entry, exit and PnL after fees, or a trailing stop. Sixteen coins until 28 August 2026, ten after |

**The rule:**

1. Every 15 minutes the strategy reads the latest event of the coin published at or before the moment of the request. A reader at `when` knows nothing published after `when`.
2. An `enter` opens a long if it is at most 60 minutes old. An older enter is not a signal any more, and a position stopped out is not re-opened on the post that opened it; a post opens at most one position.
3. `Position.moonbag` with no take-profit and a 25% stop, a distance the channel's own exits never reach: the channel's worst trailing stop was −11.4% and its worst printed trade −30.5%, so the stop is a catastrophe guard only. The working exit is the channel's `exit` event: on every ping of an open position the strategy looks for the first exit published after the entry and, when it finds one, closes at the next 15m bar.
4. The strategy runs on the `15m` interval. An enter published at 00:05 is seen at 00:15 and filled at the price of that bar, which is where the lag between the channel and a subscriber lives.

The window, the stop and the universe are three constants, `FRESH_WINDOW_MINUTES`, `HARD_STOP` and `symbolList` in `content/<era>/main.strategy.ts`; the three era copies are identical, so a change is made three times or the file is copied over.

## 📈 The Candles: Binance, 15 Minutes

`BinanceVision` has the fetcher signature backtest-kit expects and serves every interval the engine knows, `1m` to `1d`. The download is one module-level function, `FETCH_CANDLES_FN`: klines whose open time falls in a half-open window, page after page of 1000, retried on HTTP 429 and 418 for as long as the `Retry-After` header asks. Rows come back as `[openTime, open, high, low, close, volume]`, the shape `getCandlesFilled` expects, and the core repairs gaps and broken rows with a flat candle from the last known close.

`getCandlesBacktest` keeps one series per symbol and interval and grows it in chunks of 1000 klines on either side of what is asked, never clearing it; only the requested window is returned, so what the cache holds beyond the engine's clock is never served. Each frame uses `entryInterval: "15m"` and `watchInterval: "15m"`: the strategy checks the channel every quarter hour and an open position is marked against the high and low of every finished bar. The public mirror allows 6,000 request weight a minute and a klines call costs 1 to 4, which no run here comes close to.

## ⚙️ Engine Configuration

`config/loader.config.ts` applies the same settings to every run:

| Setting | Value | Meaning |
|---|---|---|
| `CC_LAUNCHER_CANDLE_CACHE_DEFAULT` | `false` | Candle cache off unless `--cache` is passed |
| `CC_MAX_STOPLOSS_DISTANCE_PERCENT` | `100` | Upper bound the validator accepts for a stop distance |

Fees and slippage are left at the engine defaults; the place to set `CC_PERCENT_FEE` and `CC_PERCENT_SLIPPAGE` is the same `setConfig` call. `config/setup.config.ts` wires storage: sessions, memory and state go to local files, everything else stays in memory, and all `Persist*Adapter`s are set to their dummy implementations, so a run leaves nothing behind but `dump/`. Reports are written as Markdown, logs as JSONL.

## ⚠️ What the Numbers Mean

- **A subscriber's result, not the channel's.** The channel fills its own buys at the moment it posts them and reports PnL from its own prices. The rig fills at the next 15-minute bar of Binance, pays the engine's default fee and slippage, and marks every bar against real highs and lows.
- **Three engines, three results.** The channel's own claims span rewrites; here each era is its own report and the eras are not meant to be added up.
- **The universe is today's.** Ten coins chosen by the channel for their past results, replayed over a history in which they were not always covered: OP, UNI and ATOM contribute nothing to era 2.
- **No shorts, no targets, no stops.** Everything the rig does between an enter and an exit is a catastrophe stop the channel itself does not have.

## 📜 Summary

| Aspect | This repo |
|---|---|
| **Subject** | The KateLabs Telegram channel's own entries and exits, replayed against Binance 15-minute candles with no look-ahead bias |
| **Starting point** | backtest-katelabs-api, code kept as it is; the katelabs headline dataset replaced by the channel dataset, the daily sentiment rule by the channel's events |
| **Frame** | Three eras of the channel, 31 March 2025 to 13 December 2026, one folder each, 15m entry and watch intervals; the ten coins the channel covers today |
| **Data** | Binance klines from `data-api.binance.vision`, no key, no ccxt; 5,330 channel events read from jsonl, CC BY-NC 4.0 |
| **Execution** | Long on a fresh `enter`, close on the channel's `exit`; 25% catastrophe stop, no take-profit, no shorts |
| **Live** | None here; the channel itself is read live with telegram-reader in a separate project |
