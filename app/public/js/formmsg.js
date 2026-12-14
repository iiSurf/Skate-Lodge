/* A form's message ("Choose the rink.") goes away as soon as the skater changes something in the form, so an old
   message never sits beside a fixed answer (Punch cards, simulator run 2026-12-13). It listens while events are on their
   way down, so it clears first and a button's own handler can still write a new message on the same tap. */
export function clearOnChange(box, msg) {
  if (!box || !msg) return;
  const clear = () => {
    if (msg.textContent) msg.textContent = "";
  };
  box.addEventListener("input", clear, true);
  box.addEventListener("change", clear, true);
  box.addEventListener("click", (e) => e.target?.closest?.("button, [role='radio'], [role='checkbox']") && clear(), true);
}
