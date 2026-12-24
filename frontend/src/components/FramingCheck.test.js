import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { FramingCheck } from "./FramingCheck";

test("in frame for a moment starts a 3-2-1, then the round, once, even while the page re-renders", () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const div = document.createElement("div");
  document.body.appendChild(div);
  const root = createRoot(div);
  const onStart = jest.fn();
  const draw = () => root.render(<FramingCheck videoRef={{ current: null }} framing="ok" onStart={() => onStart()} onCancel={() => {}} />);
  act(() => draw());
  for (let i = 0; i < 40; i += 1) {
    act(() => { jest.advanceTimersByTime(150); draw(); });
  }
  expect(onStart).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  jest.useRealTimers();
});

test("out of frame never starts by itself", () => {
  jest.useFakeTimers();
  const div = document.createElement("div");
  const root = createRoot(div);
  const onStart = jest.fn();
  act(() => root.render(<FramingCheck videoRef={{ current: null }} framing="back" onStart={onStart} onCancel={() => {}} />));
  act(() => { jest.advanceTimersByTime(10000); });
  expect(onStart).not.toHaveBeenCalled();
  expect(div.textContent).toContain("Step back");
  act(() => root.unmount());
  jest.useRealTimers();
});

test("the live camera is attached to this screen's video (muted, inline) and the shared ref points at it", () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const div = document.createElement("div");
  const root = createRoot(div);
  const stream = { id: "cam" };
  const ref = { current: null };
  const play = jest.fn(() => Promise.resolve());
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: play });
  act(() => root.render(<FramingCheck videoRef={ref} stream={stream} framing="searching" onStart={() => {}} onCancel={() => {}} />));
  const v = div.querySelector("[data-testid=framing-video]");
  expect(ref.current).toBe(v);
  expect(v.srcObject).toBe(stream);
  expect(v.muted).toBe(true);
  expect(v.hasAttribute("playsinline")).toBe(true);
  expect(play).toHaveBeenCalled();
  act(() => root.unmount());
  jest.useRealTimers();
});

test("the message doesn't flick between lines while the pose model wobbles", () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const div = document.createElement("div");
  const root = createRoot(div);
  const draw = (f) => root.render(<FramingCheck videoRef={{ current: null }} framing={f} onStart={() => {}} onCancel={() => {}} />);
  act(() => draw("searching"));
  for (let i = 0; i < 10; i += 1) {
    act(() => { draw(i % 2 ? "back" : "searching"); jest.advanceTimersByTime(100); });
  }
  expect(div.querySelector("[data-testid=framing-status]").textContent).toContain("Stand where");
  act(() => { draw("back"); jest.advanceTimersByTime(600); });
  expect(div.querySelector("[data-testid=framing-status]").textContent).toContain("Step back");
  act(() => root.unmount());
  jest.useRealTimers();
});

test("the camera can be swapped before the round starts, and there's no mirror button", () => {
  const div = document.createElement("div");
  const root = createRoot(div);
  const onFlip = jest.fn();
  act(() => root.render(<FramingCheck videoRef={{ current: null }} framing="searching" facing="user" mirror
    onFlip={onFlip} onStart={() => {}} onCancel={() => {}} />));
  act(() => { div.querySelector('[data-testid="framing-flip"]').click(); });
  expect(onFlip).toHaveBeenCalledTimes(1);
  expect(div.querySelector('[data-testid="framing-mirror"]')).toBeNull();
  act(() => root.unmount());
});

test("while the body-spotter loads it says so, instead of asking you to stand in the outline", () => {
  const div = document.createElement("div");
  const root = createRoot(div);
  act(() => root.render(<FramingCheck videoRef={{ current: null }} framing="searching" coachStatus="loading" onStart={() => {}} onCancel={() => {}} />));
  expect(div.textContent).toContain("Getting hands-free start ready");
  act(() => root.render(<FramingCheck videoRef={{ current: null }} framing="searching" coachStatus="error" onStart={() => {}} onCancel={() => {}} />));
  expect(div.textContent).toContain("Tap Start now");
  act(() => root.unmount());
});

test("a camera that hasn't sent a picture says it's starting, then asks for the camera again once", () => {
  jest.useFakeTimers();
  const div = document.createElement("div");
  const root = createRoot(div);
  const onReopen = jest.fn();
  const stream = { id: "s1" };
  Object.defineProperty(HTMLMediaElement.prototype, "srcObject", { configurable: true, get() { return this._src; }, set(v) { this._src = v; } });
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  act(() => root.render(<FramingCheck videoRef={{ current: null }} stream={stream} framing="searching" onStart={() => {}} onCancel={() => {}} onReopen={onReopen} />));
  expect(div.textContent).toContain("Starting your camera");
  act(() => { jest.advanceTimersByTime(12000); });
  expect(onReopen).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  jest.useRealTimers();
});
