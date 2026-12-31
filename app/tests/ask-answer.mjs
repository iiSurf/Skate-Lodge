/* For the made-up browsers, which have no real sheets: pages here get their answers from globalThis.__answer(words), or yes when a
   test sets none. words is the question and what's under it. The sheet itself is tried in tests/ask-first.test.js. */
import { registerHooks } from "node:module";

registerHooks({
  load(url, context, next) {
    if (!/\/js\/frame\/ask\.js(\?|$)/.test(url)) return next(url, context);
    return { format: "module", shortCircuit: true, source: `export const askFirst = async (opener, title, text) => (globalThis.__answer ? Boolean(globalThis.__answer([title, text].filter(Boolean).join(" "))) : true);` };
  },
});
