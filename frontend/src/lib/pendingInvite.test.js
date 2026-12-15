import { savePendingInvite, takePendingInvite } from "./pendingInvite";

test("an invite is taken once", () => {
  savePendingInvite("abc123def0");
  expect(takePendingInvite()).toBe("abc123def0");
  expect(takePendingInvite()).toBeNull();
});

test("junk in storage is ignored", () => {
  savePendingInvite("../../evil");
  expect(takePendingInvite()).toBeNull();
});

test("a pending workout copy survives sign-up once, and only a real id", () => {
  const { savePendingCopy, takePendingCopy } = require("./pendingInvite");
  savePendingCopy("wk_abc123def456");
  expect(takePendingCopy()).toBe("wk_abc123def456");
  expect(takePendingCopy()).toBe(null);
  savePendingCopy("javascript:alert(1)");
  expect(takePendingCopy()).toBe(null);
});
