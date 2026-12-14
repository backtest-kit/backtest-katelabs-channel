#!/bin/bash
node ./node_modules/@backtest-kit/cli/build/index.mjs --backtest --entry ./content/era1_listing/main.strategy.ts
node ./node_modules/@backtest-kit/cli/build/index.mjs --backtest --entry ./content/era2_news_trend/main.strategy.ts
node ./node_modules/@backtest-kit/cli/build/index.mjs --backtest --entry ./content/era3_state_machine/main.strategy.ts
