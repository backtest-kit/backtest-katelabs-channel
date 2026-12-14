type TRawCandle = (number | undefined)[];

/** One kline as Binance returns it: open time, open, high, low, close, volume as strings, close time and six more fields */
type TRawKline = [number, string, string, string, string, string, ...unknown[]];

/** Public market-data mirror of api.binance.com: no key, no account, reachable where the main host is not */
const BASE_URL = "https://data-api.binance.vision";
const KLINES_PATH = "/api/v3/klines";
/** Binance serves at most this many klines per request */
const MAX_LIMIT = 1000;
const RETRY_BASE_MS = 2_000;
const MAX_ATTEMPTS = 6;
const USER_AGENT = "Mozilla/5.0";

const INTERVAL_MS: Record<string, number> = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "2h": 7_200_000,
  "4h": 14_400_000,
  "6h": 21_600_000,
  "8h": 28_800_000,
  "12h": 43_200_000,
  "1d": 86_400_000,
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const toStep = (interval: string): number => {
  const step = INTERVAL_MS[interval];
  if (!step) {
    throw new Error(`BinanceVision: unsupported interval ${interval}`);
  }
  return step;
};

/** One page of klines from `startTime`, retried on 429 and 418 for as long as the server asks to wait */
const REQUEST_KLINES_FN = async (symbol: string, interval: string, startTime: number, limit: number): Promise<TRawKline[]> => {
  let wait = RETRY_BASE_MS;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const query = new URLSearchParams({ symbol, interval, startTime: String(startTime), limit: String(limit) });
    const response = await fetch(`${BASE_URL}${KLINES_PATH}?${query}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
    if (response.status === 429 || response.status === 418) {
      const retryAfter = Number(response.headers.get("retry-after")) * 1000 || wait;
      console.warn(`BinanceVision ${symbol}: HTTP ${response.status}, retry in ${retryAfter / 1000}s`);
      await sleep(retryAfter);
      wait *= 2;
      continue;
    }
    if (!response.ok) {
      throw new Error(`BinanceVision ${symbol}: HTTP ${response.status}`);
    }
    const payload = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error(`BinanceVision ${symbol}: unexpected klines payload`);
    }
    return payload as TRawKline[];
  }
  throw new Error(`BinanceVision ${symbol}: no response after ${MAX_ATTEMPTS} attempts`);
};

/**
 * Downloads the klines of one interval whose open time falls in [since, until), page after page of 1000.
 * A page shorter than asked means the exchange has nothing further yet, the present has been reached.
 * Rows come back as [openTime, open, high, low, close, volume], the shape getCandlesFilled expects.
 */
const FETCH_CANDLES_FN = async (symbol: string, interval: string, since: number, until: number): Promise<TRawCandle[]> => {
  const step = toStep(interval);
  const candles: TRawCandle[] = [];
  let startTime = since;
  while (startTime < until) {
    const limit = Math.min(MAX_LIMIT, Math.ceil((until - startTime) / step));
    const rows = await REQUEST_KLINES_FN(symbol, interval, startTime, limit);
    for (const [openTime, open, high, low, close, volume] of rows) {
      if (openTime >= until) {
        break;
      }
      candles.push([openTime, Number(open), Number(high), Number(low), Number(close), Number(volume)]);
    }
    if (rows.length < limit) {
      break;
    }
    startTime = rows[rows.length - 1][0] + step;
  }
  // console.log(`BinanceVision ${symbol} ${interval}: ${candles.length} candles ${new Date(since).toISOString()} .. ${new Date(until).toISOString()}`);
  return candles;
};

/** Downloaded candles of one symbol and interval with the half-open time range they cover */
interface ISeries {
  from: number;
  to: number;
  candles: TRawCandle[];
}

/** `limit` candles with an open time at or after `since` */
const SLICE_CANDLES_FN = (all: TRawCandle[], since: number, limit: number): TRawCandle[] => {
  const out: TRawCandle[] = [];
  for (const candle of all) {
    if (candle[0]! < since) {
      continue;
    }
    out.push(candle);
    if (out.length >= limit) {
      break;
    }
  }
  return out;
};

export class BinanceVisionUtils {

  /** Per symbol and interval: everything downloaded so far, never cleared. Closed klines do not change */
  private _series = new Map<string, ISeries>();

  /**
   * Backtest entry point. The covered range grows in chunks of 1000 klines on either side of what is
   * asked, so a month of 15m candles costs three requests and a month of 1m candles forty-five. Only
   * the requested window is returned: what the cache holds beyond the engine's clock is never served.
   */
  public getCandlesBacktest = async (symbol: string, interval: string, since: number, limit: number): Promise<TRawCandle[]> => {
    const step = toStep(interval);
    const until = since + limit * step;
    const key = `${symbol}_${interval}`;
    let series = this._series.get(key);
    if (!series) {
      const to = since + Math.max(limit, MAX_LIMIT) * step;
      series = { from: since, to, candles: await FETCH_CANDLES_FN(symbol, interval, since, to) };
      this._series.set(key, series);
    }
    if (since < series.from) {
      const from = Math.min(since, series.from - MAX_LIMIT * step);
      series.candles = [...await FETCH_CANDLES_FN(symbol, interval, from, series.from), ...series.candles];
      series.from = from;
    }
    if (until > series.to) {
      const to = Math.max(until, series.to + MAX_LIMIT * step);
      series.candles = [...series.candles, ...await FETCH_CANDLES_FN(symbol, interval, series.to, to)];
      series.to = to;
    }
    return SLICE_CANDLES_FN(series.candles, since, limit);
  };

  /** Live entry point: exactly the requested window, downloaded anew on every call */
  public getCandlesLive = async (symbol: string, interval: string, since: number, limit: number): Promise<TRawCandle[]> => {
    const step = toStep(interval);
    return SLICE_CANDLES_FN(await FETCH_CANDLES_FN(symbol, interval, since, since + limit * step), since, limit);
  };
}

export const BinanceVision = new BinanceVisionUtils();
