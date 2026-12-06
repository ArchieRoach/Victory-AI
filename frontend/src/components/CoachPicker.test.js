import { currentPortraitId, OLD_SUGGESTED_NAMES } from "./CoachPicker";
import fs from "fs";
import path from "path";

const faces = [{ id: "c1", url: "https://app.victoryai.co.uk/team/sc-c1.jpg" }, { id: "c3", url: "https://app.victoryai.co.uk/team/sc-c3.jpg" }];

test("the sheet opens with the face you already have ticked", () => {
  expect(currentPortraitId(faces, "https://victory-ai-alpha.vercel.app/team/sc-c3.jpg")).toBe("c3");
  expect(currentPortraitId(faces, "https://app.victoryai.co.uk/team/sc-m1.jpg")).toBe(null);
  expect(currentPortraitId(faces, null)).toBe(null);
});

test("old suggested names can be swapped for a character's name", () => {
  expect(OLD_SUGGESTED_NAMES).toEqual(expect.arrayContaining(["Dre", "Don", "S&C Coach", "Promoter"]));
});

test("every coach page lets you change your coach's name and face", () => {
  const header = fs.readFileSync(path.join(__dirname, "CoachHeader.jsx"), "utf8");
  expect(header).toMatch(/coach-edit-\$\{id\}/);
  expect(header).toMatch(/export function CoachOption/);
  expect(header).toMatch(/axios\.put\(`\$\{API\}\/team`/);
  for (const page of ["FightHubPage", "SCHubPage", "PromoterHubPage"]) {
    expect(fs.readFileSync(path.join(__dirname, "..", "pages", `${page}.jsx`), "utf8")).toMatch(/<CoachHeader id=/);
  }
});
