import { GOAL_LEAD, leadLine, teamLines, labelLines, planLines, goalPhrase, destinationOf, destinationLabel, destinationShort } from "./onboardingPitch";
import { verbalCue, withCue, VERBAL_CUES } from "./verbalCues";

test("label reflects their own goal and what held them back, as a question", () => {
  const l = labelLines({ primary_goal: "Get fitter", biggest_frustration: "footwork" });
  expect(l.reflect).toBe("You want to become fitter and stronger, with the engine to go every round, but footwork that gets sloppy keeps getting in the way. Right?");
  expect(l.notYourFault).toMatch(/^That’s not on you/);
});

test("old or missing goals still read naturally", () => {
  expect(goalPhrase("Win a world title")).toBe("build your fight record");
  expect(goalPhrase(undefined)).toBe("get better at boxing");
});

test("the plan sells the destination using only things the app really does", () => {
  const p = planLines({ primary_goal: "Get ready to spar", biggest_frustration: "defense_weak", experience_level: "3_plus_years" }, "Dee");
  expect(p.headline).toBe("Your path to becoming a fighter who walks into sparring ready");
  expect(p.steps[0].what).toBe("Rounds at your level with Dee, who watches your defence so you never have to guess.");
  const all = [p.headline, ...p.steps.map((s) => s.what)].join(" ");
  expect(all).not.toMatch(/guarantee|within \d+ days|double|\d+%/i);
  // Sell the destination, not the flight: the pitch never leans on "AI".
  expect(all).not.toMatch(/\bAI\b/);
});

test("every goal has a destination, and the question shows it as an answer", () => {
  expect(destinationOf("Improve my defence")).toBe("the fighter who’s hard to hit");
  expect(destinationLabel("Compete in fights")).toBe("A fighter building a winning record, amateur or pro");
  expect(destinationOf(undefined)).toBe("a sharper, smarter boxer");
});

test("verbal cues are steady for the same moment and come from the list", () => {
  expect(verbalCue("label")).toBe(verbalCue("label"));
  expect(VERBAL_CUES).toContain(verbalCue("x"));
  expect(withCue("Does that sound right?", "s")).toMatch(/^(Right\.|Okay\.|Hmm\.|Ahh, okay\.|Interesting\.|Really\?) Does/);
});

test("SPIN: the reflection carries their challenge and what it led to, and the plan sums up their own benefit", () => {
  const { labelLines: lab, planLines: plan } = require("./onboardingPitch");
  const a = { primary_goal: "Improve my defence", biggest_frustration: "bad_habits", what_it_led_to: "stuck", what_it_would_mean: "ready" };
  expect(lab(a).reflect).toBe("You want to become the fighter who’s hard to hit. But the same bad habits coming back has left you stuck at the same level. Right?");
  const p = plan(a, "Tank");
  expect(p.promise).toBe("Everything here is aimed at one thing: helping you be ready to spar or fight.");
  expect(p.steps.map((s) => s.what).join(" ")).not.toMatch(/your your/);
  expect(plan({}, "Tank").promise).toBeNull();
});

test("every goal names who on the team leads it, and the team lines answer their own goal and challenge", () => {
  const { GOALS } = require("./goals");
  for (const g of GOALS) expect(GOAL_LEAD[g]).toBeTruthy();
  expect(leadLine("Build my name")).toBe("Your Promoter leads this");
  expect(leadLine("Get fitter")).toBe("Your S&C Coach leads this");
  expect(teamLines({ biggest_frustration: "gas_out" }).sc).toMatch(/more rounds/);
  expect(teamLines({ primary_goal: "Compete in fights" }).promoter).toMatch(/record/);
  expect(teamLines({}, ["Strength & Conditioning"]).sc).toMatch(/strength and conditioning/);
  expect(teamLines({}).promoter).toBe("Helps you build your name.");
});

test("each goal has a few-word answer for the first question", () => {
  expect(destinationShort("Compete in fights")).toBe("Win fights");
  expect(destinationShort("Improve my defence")).toBe("Be hard to hit");
  for (const g of Object.keys(GOAL_LEAD)) expect(destinationShort(g).split(" ").length).toBeLessThanOrEqual(4);
});

test("a fighter who can't get noticed by promoters hears it back, and the Promoter takes it on", () => {
  const a = { primary_goal: "Compete in fights", biggest_frustration: "no_promoter", what_it_led_to: "no_pro" };
  expect(labelLines(a).reflect).toBe("You want to become a fighter building a winning record, amateur or pro. But not getting noticed by real promoters has left you unable to turn professional. Right?");
  expect(teamLines(a).promoter).toMatch(/Fighter Card/);
});

test("what it led to follows from their challenge, and every answer has its own fix in the plan", () => {
  const { ledToChoices, ledToOf, fixOf, planLines: plan } = require("./onboardingPitch");
  for (const pain of ["defense_weak", "gas_out", "no_power", "footwork", "no_feedback", "no_promoter", undefined]) {
    const ids = ledToChoices(pain);
    expect(ids.length).toBeLessThanOrEqual(5);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) { expect(ledToOf(id)).toBeTruthy(); expect(fixOf(id)).toBeTruthy(); }
  }
  expect(ledToChoices("gas_out")).toContain("fade");
  expect(ledToChoices("footwork")).toContain("trapped");
  expect(ledToChoices("no_promoter")).toContain("no_pro");
  const steps = plan({ biggest_frustration: "gas_out", what_it_led_to: "fade" }, "Tank").steps.map((s) => s.what).join(" ");
  expect(steps).toMatch(/gas tank/);
});
