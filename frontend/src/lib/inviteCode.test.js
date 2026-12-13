import { cleanInviteCode } from "./inviteCode";

test("codes are accepted however they're typed or pasted", () => {
  expect(cleanInviteCode("ab12 cd34")).toBe("AB12CD34");
  expect(cleanInviteCode("AB12-CD34")).toBe("AB12CD34");
  expect(cleanInviteCode(" https://app.victoryai.co.uk/join/ab12cd34 ")).toBe("AB12CD34");
  expect(cleanInviteCode("https://app.victoryai.co.uk/gyms?code=XY98ZZ11")).toBe("XY98ZZ11");
});
