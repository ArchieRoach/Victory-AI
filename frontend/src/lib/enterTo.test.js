import { enterTo } from "./enterTo";

const key = (k, extra = {}) => ({ key: k, preventDefault: jest.fn(), nativeEvent: {}, ...extra });

test("Enter runs the action, other keys and blocked states don't", () => {
  const go = jest.fn();
  enterTo(go)(key("a"));
  enterTo(go, true)(key("Enter"));
  enterTo(go)(key("Enter", { nativeEvent: { isComposing: true } }));
  expect(go).not.toHaveBeenCalled();
  enterTo(go)(key("Enter"));
  expect(go).toHaveBeenCalledTimes(1);
});
