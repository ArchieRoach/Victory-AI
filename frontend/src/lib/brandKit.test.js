import fs from "fs";
import path from "path";
import { suggestLogos, initials, fileName, SYMBOL_KEYS, FRAMES, LAYOUTS, FONTS, PALETTES, TEMPLATES } from "./brandKit";

const backend = fs.readFileSync(path.join(__dirname, "..", "..", "..", "backend", "brand.py"), "utf8");
const tuple = (name) => [...backend.match(new RegExp(`^${name} = \\(([^)]*)\\)`, "m"))[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);

test("the kit offers exactly the choices the backend accepts", () => {
  expect(SYMBOL_KEYS).toEqual(tuple("SYMBOLS"));
  expect(FRAMES).toEqual(tuple("FRAMES"));
  expect(LAYOUTS).toEqual(tuple("LAYOUTS"));
  expect(FONTS).toEqual(tuple("FONTS"));
  expect(PALETTES).toEqual(tuple("PALETTES"));
  expect(TEMPLATES).toEqual(tuple("TEMPLATES"));
});

test("the Promoter's ideas fit the fighter, stay put, and change on shuffle", () => {
  const a = suggestLogos("Kai Storm", "power", 0);
  expect(a).toHaveLength(6);
  expect(a.every((s) => s.name === "Kai Storm" && SYMBOL_KEYS.includes(s.symbol) && PALETTES.includes(s.palette))).toBe(true);
  expect(["glove", "horns", "bolt"]).toContain(a[0].symbol);
  expect(suggestLogos("Kai Storm", "power", 0)).toEqual(a);
  expect(suggestLogos("Kai Storm", "power", 1)).not.toEqual(a);
  expect(new Set(a.map((s) => s.palette)).size).toBeGreaterThan(3);
});

test("initials and file names are tidy", () => {
  expect(initials("kai the storm")).toBe("KS");
  expect(initials("Reaper")).toBe("RE");
  expect(initials("")).toBe("?");
  expect(fileName("Kai 'The Storm'!", "logo")).toBe("kai-the-storm-logo.png");
  expect(fileName("", "poster")).toBe("victory-poster.png");
});
