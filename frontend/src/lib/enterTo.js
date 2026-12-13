// Enter to submit, for a text box that isn't inside a <form>: pressing Enter (or "Go" on a
// phone keyboard) does what the button next to it does. Skipped while a Japanese/Chinese
// input method is still composing, and while the button itself would be disabled.
export const enterTo = (action, blocked = false) => (e) => {
  if (e.key !== "Enter" || e.nativeEvent?.isComposing || blocked) return;
  e.preventDefault();
  action();
};
