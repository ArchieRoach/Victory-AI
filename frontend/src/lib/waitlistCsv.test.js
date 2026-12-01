import { waitlistCsv } from "./waitlistCsv";

test("the CSV has a header, quotes every cell and escapes quotes", () => {
  const csv = waitlistCsv([{ name: 'Kai "Storm"', email: "k@x.com", phone: "", joined: "2026-11-30T10:00:00+00:00", founder: true, unsubscribed: false }]);
  const [head, row] = csv.split("\r\n");
  expect(head).toBe('"Name","Email","Phone","Joined","Founder spot","Unsubscribed"');
  expect(row).toBe('"Kai ""Storm""","k@x.com","","2026-11-30","yes","no"');
});
