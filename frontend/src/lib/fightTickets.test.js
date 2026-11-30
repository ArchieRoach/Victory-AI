import { daysUntil, fightDate, ticketPage } from "./fightTickets";

test("counts the days to a fight, and nothing for no date", () => {
  const now = new Date(2026, 11, 1, 22, 30);
  expect(daysUntil("2026-12-01", now)).toBe(0);
  expect(daysUntil("2026-12-15", now)).toBe(14);
  expect(daysUntil("2026-11-30", now)).toBe(-1);
  expect(daysUntil(undefined, now)).toBeNull();
  expect((daysUntil(undefined, now) ?? -1) >= 0).toBe(false);
});

test("formats the date in the reader's language and builds the public page", () => {
  expect(fightDate("2026-03-14", "en-GB")).toMatch(/14 March/);
  expect(fightDate("", "en-GB")).toBe("");
  expect(ticketPage("user_1")).toBe("https://app.victoryai.co.uk/tickets/user_1");
});
