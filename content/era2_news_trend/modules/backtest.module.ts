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
  frameName: "era2_news_trend_frame",
  // 15-minute candles: an enter published at :05 or :35 is seen at the next quarter hour, an open position
  // is checked against the high and low of every finished 15m bar.
  entryInterval: "15m",
  watchInterval: "15m",
  startDate: new Date("2025-07-21T00:00:00Z"),
  endDate: new Date("2026-02-23T23:59:59Z"),
  note: "ERA 2, news trend: 21 Jul 2025 .. 23 Feb 2026",
});
