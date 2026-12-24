/* The age question at sign-up (the owner, 2026-12-23: nobody's birth month or year is asked or kept). One question, three
   answers, none chosen to start with, and nothing before it saying who Skate Lodge is for. "13-17" or "18+" is sent and
   kept; the database's sign-up check (0063) takes nothing else, and it is the one that counts. "under-13" is never sent. */

/* Remembered on this device, so the answer can't simply be changed (the FTC's COPPA FAQ). A yes or nothing, never who. */
const YOUNG = "skatelodge.young.v1";
let young = false; // for a browser that refuses to store anything: at least until the page closes
export function isYoung() {
  try {
    return young || localStorage.getItem(YOUNG) === "1";
  } catch {
    return young;
  }
}

const answer = (form) => form.querySelector('input[name="age"]:checked')?.value || null;

/* The question is alone until it's answered: `more`, the rest of the form, is a fieldset kept hidden and switched off, so
   nobody under 13 types an email first. The answer counts on Next, not on the tap: a slip, or the arrow keys moving through
   the three, must not shut a device out for good.
   Gives a function for the form's submit: the age group once the whole form was sent, or null when that tap only answered
   the question. */
export function ageFirst({ form, more, button, words, opened = () => {}, refuse }) {
  const open = (yes) => {
    more.disabled = more.hidden = !yes;
    button.textContent = yes ? words : "Next";
  };
  open(false);
  form.addEventListener("change", () => answer(form) === "under-13" && open(false));
  return () => {
    const age = answer(form);
    if (age === "under-13") {
      young = true;
      try {
        localStorage.setItem(YOUNG, "1");
      } catch {}
    }
    /* Also when the answer was given on another page or in another tab since this one opened. */
    if (isYoung()) {
      refuse();
      return null;
    }
    if (!age) return null;
    if (!more.disabled) return age;
    open(true);
    opened();
    return null;
  };
}
