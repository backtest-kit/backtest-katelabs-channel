import {
  addExchangeSchema,
  addFrameSchema,
  getCandlesFilled,
} from "backtest-kit";

import { BinanceVision } from "../../../classes/BinanceVision";

// The strategy symbol is a Binance spot pair ("BTCUSDT"). data-api.binance.vision serves real klines of
// every interval the engine asks for, so nothing is sampled: getCandlesFilled only repairs gaps and broken
// rows in the core with a flat candle from the last known close.
addExchangeSchema({
  exchangeName: "binance",
  getCandles: async (symbol, interval, since, limit) =>
    await getCandlesFilled(BinanceVision.getCandlesBacktest, { symbol, interval, since, limit }),
});

addFrameSchema({
  frameName: "era3_state_machine_frame",
  // 15-minute candles: an enter published at :05 or :35 is seen at the next quarter hour, an open position
  // is checked against the high and low of every finished 15m bar.
  entryInterval: "15m",
  watchInterval: "15m",
  startDate: new Date("2026-02-24T00:00:00Z"),
  endDate: new Date("2026-12-13T23:59:59Z"),
  note: "ERA 3, state machine: 24 Feb .. 13 Dec 2026",
});
