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
  frameName: "era1_listing_frame",
  // 15-minute candles: an enter published at :05 or :35 is seen at the next quarter hour, an open position
  // is checked against the high and low of every finished 15m bar.
  entryInterval: "15m",
  watchInterval: "15m",
  startDate: new Date("2025-03-31T00:00:00Z"),
  endDate: new Date("2025-07-20T23:59:59Z"),
  note: "ERA 1, daily listing: 31 Mar .. 20 Jul 2025",
});
