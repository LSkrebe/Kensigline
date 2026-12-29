/** Followed stocks are edited as one line of text and stored as a list. */
export const stocksToText = (tickers = []) => tickers.join(', ')
export const textToStocks = (text) => text.split(/[\s,;]+/).filter(Boolean)
