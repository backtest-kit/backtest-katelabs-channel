import { singleshot } from "functools-kit";
import { access, readFile } from "fs/promises";
import { join } from "path";

/**
 * Entries and exits of the KateLabs Telegram channel from the dataset
 * https://huggingface.co/datasets/tripolskypetr/katelabs-signals
 *
 * `scripts/<os>/fetch_dataset.*` downloads signals.jsonl into ./assets. Every row is one event the channel
 * published: the moment it entered a coin or left it, with the publication time of the post. The channel
 * is long only, so an `enter` is always a long and an `exit` always closes one. Entries and exits strictly
 * alternate per symbol and every entry has its exit; entries the channel never closed are not in the file.
 */
const DATASET_ASSETS_PATH = "./assets/signals.jsonl";
const ROOT_PATH_SYMBOL = Symbol.for("root_path");

export type ChannelEventType = "enter" | "exit";

export interface ChannelEvent {
  type: ChannelEventType;
  position: "long";
  /** Binance spot pair the event is about, "BTCUSDT" */
  symbol: string;
  /** Publication time of the post, unix milliseconds UTC */
  when: number;
}

/** One line of signals.jsonl as published */
interface ChannelRow {
  type: ChannelEventType;
  position: "long";
  symbol: string;
  when: string;
}

const getDatasetPath = singleshot(() => {
  if (ROOT_PATH_SYMBOL in globalThis) {
    const rootPath = Reflect.get(globalThis, ROOT_PATH_SYMBOL) as string;
    return join(rootPath, DATASET_ASSETS_PATH);
  }
  return DATASET_ASSETS_PATH;
});

/** "BTC-USD" | "BTCUSDT" -> "BTCUSDT", the pair the dataset names its events with */
const toSymbol = (symbol: string) => `${symbol.replace(/-?(USDT|USDC|USD|BUSD)$/i, "").toUpperCase()}USDT`;

/** Index of the last event with `when <= timestamp`, -1 when there is none; events are sorted by `when` */
const findLastIndex = (events: ChannelEvent[], timestamp: number): number => {
  let low = 0;
  let high = events.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (events[mid].when <= timestamp) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
};

export class KatelabsChannelUtils {
  /** symbol -> its events in publication order; built once from the jsonl file */
  private _eventMap = new Map<string, ChannelEvent[]>();

  private waitForInit = singleshot(async () => {
    const DATASET_PATH = getDatasetPath();
    try {
      await access(DATASET_PATH);
    } catch {
      throw new Error(
        `KatelabsChannel: ${DATASET_PATH} not found, run scripts/linux/fetch_dataset.sh (scripts\\win\\fetch_dataset.bat on Windows) first`,
      );
    }
    const lines = (await readFile(DATASET_PATH, "utf-8")).split("\n").filter((line) => line.trim());
    let first: number | null = null;
    let last: number | null = null;
    for (const line of lines) {
      const row = JSON.parse(line) as ChannelRow;
      const event: ChannelEvent = {
        type: row.type,
        position: row.position,
        symbol: toSymbol(row.symbol),
        when: new Date(row.when).getTime(),
      };
      if (first === null || event.when < first) {
        first = event.when;
      }
      if (last === null || event.when > last) {
        last = event.when;
      }
      const events = this._eventMap.get(event.symbol);
      if (events) {
        events.push(event);
      } else {
        this._eventMap.set(event.symbol, [event]);
      }
    }
    for (const events of this._eventMap.values()) {
      events.sort((a, b) => a.when - b.when);
    }
    console.log(
      `KatelabsChannel: ${lines.length} events, ${this._eventMap.size} symbols, ${first && new Date(first).toISOString()} .. ${last && new Date(last).toISOString()}`,
    );
  });

  /** The latest event of the symbol published at or before `when`: what a reader of the channel knew at that moment */
  public getLastEvent = async (symbol: string, when: Date): Promise<ChannelEvent | null> => {
    await this.waitForInit();
    const events = this._eventMap.get(toSymbol(symbol));
    if (!events) {
      return null;
    }
    const index = findLastIndex(events, when.getTime());
    return index === -1 ? null : events[index];
  };

  /** The first exit of the symbol published after `since` and at or before `until`, null when the channel has not left the coin yet */
  public getExitAfter = async (symbol: string, since: number, until: number): Promise<ChannelEvent | null> => {
    await this.waitForInit();
    const events = this._eventMap.get(toSymbol(symbol));
    if (!events) {
      return null;
    }
    for (let index = findLastIndex(events, since) + 1; index < events.length; index++) {
      const event = events[index];
      if (event.when > until) {
        return null;
      }
      if (event.type === "exit") {
        return event;
      }
    }
    return null;
  };

  /** Every symbol the dataset has events for */
  public getSymbolList = async (): Promise<string[]> => {
    await this.waitForInit();
    return [...this._eventMap.keys()].sort();
  };
}

export const KatelabsChannel = new KatelabsChannelUtils();
