import { waitlistCsv } from "./waitlistCsv";

test("the CSV has a header, quotes every cell, escapes quotes and includes where they came from", () => {
  const csv = waitlistCsv([
    { name: 'Kai "Storm"', email: "k@x.com", phone: "", joined: "2026-11-30T10:00:00+00:00", founder: true, unsubscribed: false,
      source: { channel: "ref:kai", ref: "kai", utm_campaign: "launch" } },
    { name: "Old", email: "o@x.com", phone: "", joined: "2026-11-01T10:00:00+00:00", founder: false, unsubscribed: false },
  ]);
  const [head, row, old] = csv.split("\r\n");
  expect(head.startsWith('"Name","Email","Phone","Joined","Founder spot","Unsubscribed","Channel","Ref"')).toBe(true);
  expect(row).toBe('"Kai ""Storm""","k@x.com","","2026-11-30","yes","no","ref:kai","kai","","","launch","",""');
  expect(old.endsWith('"","","","","","",""')).toBe(true);
});
