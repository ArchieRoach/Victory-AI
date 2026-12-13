// Ladder-style matching: the coaching style someone picked suggests a Fight Coach face, so the
// team arrives already fitting them. Only a suggestion: any face can be tapped instead.
export const STYLE_TO_FIGHT_COACH = {
  tough_love: "c1",
  supportive_mentor: "c5",
  analytical_technician: "c4",
  hype_man: "c10",
  old_school_trainer: "c3",
};

export function suggestedFightCoach(style, faces) {
  const id = STYLE_TO_FIGHT_COACH[style];
  return (faces || []).find((f) => f.id === id) || null;
}
