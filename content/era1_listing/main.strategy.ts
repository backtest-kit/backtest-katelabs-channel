import {
  addLauncherSchema,
  addStrategySchema,
  commitClosePending,
  listenActivePing,
  Log,
  Position,
} from "backtest-kit";
import { str } from "functools-kit";
import { KatelabsChannel } from "../../classes/KatelabsChannel";

/**
 * Replay of the entries and exits of the KateLabs Telegram channel.
 *
 * Every 15 minutes the strategy reads the latest event of the coin the channel had published by then.
 * A fresh `enter` opens a long at the current price; the position has no take-profit and a stop the
 * channel's own exits never reach, so it stays open until the channel publishes the matching `exit`.
 * The channel is long only: there is no short branch.
 */
/** -25% on a position the channel closes within days: a catastrophe guard, the working exit is the channel's exit event */
const HARD_STOP = 25;
/** An enter older than this is not acted on: a stale post is not a signal, and a position stopped out is not re-opened on it */
const FRESH_WINDOW_MINUTES = 60;

/** Enters already turned into a position, keyed by symbol and publication time: one post opens at most one position */
const consumedEnterSet = new Set<string>();
/** Exits already committed, so a ping after the commit does not close twice */
const committedExitSet = new Set<string>();

const toEventKey = (symbol: string, when: number) => `${symbol}_${new Date(when).toISOString()}`;

addStrategySchema({
  strategyName: "katelabs_channel_strategy",
  getSignal: async (symbol, when, currentPrice) => {

    const event = await KatelabsChannel.getLastEvent(symbol, when);

    if (!event || event.type !== "enter") {
      return null;
    }

    const ageMinutes = (when.getTime() - event.when) / 60_000;

    if (ageMinutes > FRESH_WINDOW_MINUTES) {
      return null;
    }

    const key = toEventKey(symbol, event.when);

    if (consumedEnterSet.has(key)) {
      return null;
    }

    consumedEnterSet.add(key);

    Log.info("signal generated", {
      symbol,
      when,
      event,
    });

    return {
      id: key,
      ...Position.moonbag({
        position: "long",
        currentPrice,
        percentStopLoss: HARD_STOP,
      }),
      minuteEstimatedTime: Infinity,
      payload: {
        enteredAt: event.when,
      },
      note: str.newline(
        `# Channel entered ${symbol} at ${new Date(event.when).toISOString()}`,
        "",
        `Seen ${ageMinutes.toFixed(0)} minutes after publication; the position closes on the channel's next exit event.`,
      ),
    };
  },
  interval: "15m",
});

listenActivePing(async ({ symbol, data, timestamp }) => {
  const enteredAt = Number(data.payload?.enteredAt);

  if (!enteredAt) {
    return;
  }

  const exit = await KatelabsChannel.getExitAfter(symbol, enteredAt, timestamp);

  if (!exit) {
    return;
  }

  const key = toEventKey(symbol, exit.when);

  if (committedExitSet.has(key)) {
    return;
  }

  committedExitSet.add(key);

  Log.info("position closed on the channel exit", {
    symbol,
    data,
    exit,
  });

  await commitClosePending(symbol, {
    id: key,
    note: str.newline(
      `# Channel left ${symbol} at ${new Date(exit.when).toISOString()}`,
      "",
      `Closed ${((timestamp - exit.when) / 60_000).toFixed(0)} minutes after the exit was published.`,
    ),
  });
});

// The ten coins the channel covers at snapshot time. ETH, LINK and SOL have signals in every month since
// April 2025; OP, UNI and ATOM have none between August 2025 and March 2026. Any other pair of the dataset
// is a change to this list; the pair must exist on Binance spot for the candles.
addLauncherSchema({
  launcherName: "main_launcher",
  backtest: true,
  symbolList: ["AAVEUSDT", "ATOMUSDT", "AVAXUSDT", "BTCUSDT", "ETHUSDT", "LINKUSDT", "NEARUSDT", "OPUSDT", "SOLUSDT", "UNIUSDT"],
  cache: false,
});
