import { act } from "react";
import { createRoot } from "react-dom/client";
import { BusyButton } from "./BusyButton";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("a double tap only runs the action once while it's in flight", async () => {
  let finish;
  const onClick = jest.fn(() => new Promise((r) => { finish = r; }));
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(<BusyButton onClick={onClick}>Save</BusyButton>); });
  const btn = host.querySelector("button");
  await act(async () => { btn.click(); btn.click(); });
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(btn.disabled).toBe(true);
  expect(btn.getAttribute("aria-busy")).toBe("true");
  await act(async () => { finish(); });
  expect(btn.disabled).toBe(false);
  await act(async () => { root.unmount(); });
});
