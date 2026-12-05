/* The status bar at the bottom of Jump Lab: what is happening now, how far along it is, and how long it has taken, so a
   skater is never left wondering whether the page froze. If a step takes longer than usual, it says so and offers a way out. */

export function createStatus() {
  const root = document.getElementById("status");
  const text = document.getElementById("status-text"), meta = document.getElementById("status-meta");
  const bar = document.getElementById("status-bar"), spinner = root.querySelector(".spinner");
  const slow = document.getElementById("status-slow"), slowText = document.getElementById("status-slowtext");
  const retryBtn = document.getElementById("status-retry"), cancelBtn = document.getElementById("status-cancel");
  let timer = null, started = 0, slowAfter = 15000, known = null, handlers = {};

  const seconds = () => Math.round((performance.now() - started) / 1000);
  function render() {
    const parts = [];
    if (known) parts.push(known);
    parts.push(`${seconds()} s`);
    meta.textContent = parts.join(" · ");
    if (slow.hidden && performance.now() - started > slowAfter) {
      slowText.textContent = "This is taking longer than usual. It may still finish.";
      slow.hidden = false;
    }
  }
  retryBtn.addEventListener("click", () => handlers.retry?.());
  cancelBtn.addEventListener("click", () => handlers.cancel?.());
  function actions({ retry = null, cancel = null, retryLabel = "Try again", cancelLabel = "Choose another clip" }) {
    handlers = { retry, cancel };
    retryBtn.hidden = !retry;
    cancelBtn.hidden = !cancel;
    retryBtn.textContent = retryLabel;
    cancelBtn.textContent = cancelLabel;
  }

  return {
    /* message: what is happening, in plain words. retry/cancel: what the two buttons do if it is slow or fails. */
    start(message, { slowAfterMs = 15000, actionsNow = false, ...buttons } = {}) {
      clearInterval(timer);
      started = performance.now();
      slowAfter = slowAfterMs;
      known = null;
      text.textContent = message;
      bar.hidden = true;
      bar.removeAttribute("value");
      slow.hidden = !actionsNow;
      slowText.textContent = "";
      actions(buttons);
      spinner.hidden = false;
      root.hidden = false;
      render();
      timer = setInterval(render, 500);
    },
    say(message) {
      text.textContent = message;
    },
    /* done and total in the same unit; label says what they are, e.g. "MB" or "frames". */
    progress(done, total, label = "") {
      bar.hidden = false;
      bar.max = total;
      bar.value = Math.min(done, total);
      const fmt = (n) => (label === "MB" ? n.toFixed(1) : String(Math.round(n)));
      known = total ? `${fmt(done)} of ${fmt(total)}${label ? " " + label : ""}` : null;
      render();
    },
    finish() {
      clearInterval(timer);
      root.hidden = true;
    },
    /* buttons, if given, replace the ones from start(): a step whose only button was "Stop" needs a way on once it has
       failed (bug hunt, 2026-12-04). */
    fail(message, buttons = null) {
      clearInterval(timer);
      if (buttons) actions(buttons);
      spinner.hidden = true;
      text.textContent = message;
      meta.textContent = "";
      bar.hidden = true;
      slowText.textContent = "";
      slow.hidden = false;
      root.hidden = false;
    },
  };
}
