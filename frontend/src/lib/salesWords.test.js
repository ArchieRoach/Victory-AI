// Guards the sales language (Archie's sales notes): the onboarding and paywall are a sales
// conversation, so their words follow the rules. "Investment" not price or cost, "own" not buy,
// "challenge" not problem, "better value" not cheaper; no deals, contracts or pitches.
import fs from "fs";
import path from "path";

const FILES = ["pages/OnboardingFlow.jsx", "lib/onboardingPitch.js", "pages/PaywallPage.jsx", "components/PaywallScreenCards.jsx"];
const BANNED = /\b(price|prices|pricing|cost|costs|costing|cheap|cheaper|buy|buying|bought|contract|deal|deals|problem|problems|sell|selling|sold|pitch|down payment|monthly payment)\b/i;

const englishLines = (src) => {
  const out = [];
  const re = /\btx\(\s*"[^"]+"\s*,\s*"((?:\\.|[^"\\])*)"/g;
  let m;
  while ((m = re.exec(src))) out.push(m[1].replace(/\{\{[^}]+\}\}/g, ""));
  const tables = src.match(/^\s+[\w"]+: "([^"]+)",$/gm) || [];
  return out.concat(tables.map((l) => l.replace(/^\s+[\w"]+: "/, "").replace(/",$/, "")));
};

test.each(FILES)("%s speaks the language of the sale", (file) => {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const offenders = englishLines(src).filter((line) => BANNED.test(line));
  expect(offenders).toEqual([]);
});
