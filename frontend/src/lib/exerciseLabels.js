import { tx } from "@/i18n/tx";

// Words for the S&C exercise library (backend/exercises.py), in the reader's language.
export const categoryLabel = (c) => ({
  "Dynamic Rotation": tx("ui.exercises.catDynamic", "Dynamic rotation"),
  "Controlled Rotation": tx("ui.exercises.catControlled", "Controlled rotation"),
  "Anti-Rotation": tx("ui.exercises.catAnti", "Anti-rotation"),
  "Ground Flow & Mobility": tx("ui.exercises.catFlow", "Ground flow & mobility"),
  Strength: tx("ui.exercises.catStrength", "Strength"),
  Mobility: tx("ui.exercises.catMobility", "Mobility"),
  Conditioning: tx("ui.exercises.catConditioning", "Conditioning"),
}[c] || c);

export const equipmentLabel = (k) => ({
  bodyweight: tx("ui.exercises.eqBodyweight", "Bodyweight"),
  dumbbell: tx("ui.exercises.eqDumbbell", "Dumbbells"),
  kettlebell: tx("ui.exercises.eqKettlebell", "Kettlebell"),
  plate: tx("ui.exercises.eqPlate", "Weight plate"),
  medicine_ball: tx("ui.exercises.eqMedball", "Medicine ball"),
  band: tx("ui.exercises.eqBand", "Resistance band"),
  barbell: tx("ui.exercises.eqBarbell", "Barbell"),
  cable: tx("ui.exercises.eqCable", "Cable machine"),
  pullup_bar: tx("ui.exercises.eqPullup", "Pull-up bar"),
  parallel_bars: tx("ui.exercises.eqParallel", "Parallel bars"),
  battle_ropes: tx("ui.exercises.eqRopes", "Battle ropes"),
  sled: tx("ui.exercises.eqSled", "Weight sled"),
  stone: tx("ui.exercises.eqStone", "Stone"),
  hurdle: tx("ui.exercises.eqHurdle", "Low hurdle"),
}[k] || k);

export const levelLabel = (l) => ({
  beginner: tx("ui.exercises.lvlBeginner", "Beginner"),
  intermediate: tx("ui.exercises.lvlIntermediate", "Intermediate"),
  advanced: tx("ui.exercises.lvlAdvanced", "Advanced"),
}[l] || l);

export const slotLabel = (s) => ({
  dynamic: tx("ui.exercises.slotDynamic", "dynamic rotation"),
  controlled: tx("ui.exercises.slotControlled", "controlled rotation or ground flow"),
  anti: tx("ui.exercises.slotAnti", "anti-rotation"),
}[s] || s);

export const sourceLabel = (s) => (s?.source === "gym_cumados"
  ? tx("ui.exercises.fromGymCumados", "Adapted from @gym_cumados (CFS)")
  : tx("ui.exercises.fromApp", "Victory AI library"));

// The plain-English line for each compromise the program had to make.
export function noteLine(n) {
  if (n.kind === "stand_in") {
    return tx("ui.exercises.noteStandIn", "No {{slot}} move fits your kit and level, so {{name}} ({{category}}) takes this spot.",
      { slot: slotLabel(n.slot), name: n.exercise, category: categoryLabel(n.category) });
  }
  if (n.kind === "other_source") {
    return tx("ui.exercises.noteOtherSource", "No @gym_cumados {{slot}} move fits your kit and level, so {{name}} from the rest of the library is used.",
      { slot: slotLabel(n.slot), name: n.exercise });
  }
  return tx("ui.exercises.noteNotRotational", "No rotational move fits this spot with your kit and level. {{name}} is a {{category}} move, not a rotational one.",
    { name: n.exercise, category: categoryLabel(n.category) });
}

export const programSeconds = (rounds, moves = 4) => rounds * (moves * 40 + (moves - 1) * 20) + (rounds - 1) * 90;
