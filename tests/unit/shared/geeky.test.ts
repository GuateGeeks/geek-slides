import { expect, it } from "vitest";
import { GEEKY_SLIDE_ACTIONS, GEEKY_SAY_MAX } from "../../../shared/src/index";

it("el catálogo tiene 38 ids únicos y solo crece", () => {
  expect(GEEKY_SLIDE_ACTIONS).toHaveLength(38);
  expect(new Set(GEEKY_SLIDE_ACTIONS).size).toBe(38);
  expect(GEEKY_SLIDE_ACTIONS.slice(0, 9)).toEqual(["greet", "waving", "thinking", "idea", "searching", "review", "look-around", "writing", "listen"]);
  expect(GEEKY_SLIDE_ACTIONS.slice(-2)).toEqual(["gg-mentor", "gg-certificate"]);
  expect(GEEKY_SLIDE_ACTIONS).toMatchInlineSnapshot(`
    [
      "greet",
      "waving",
      "thinking",
      "idea",
      "searching",
      "review",
      "look-around",
      "writing",
      "listen",
      "point",
      "get-attention",
      "nod",
      "shake",
      "shrug",
      "confused",
      "surprised",
      "failed",
      "dizzy",
      "celebrate",
      "jumping",
      "love",
      "giggle",
      "yawn",
      "running",
      "tech-network",
      "tech-connect",
      "tech-portal",
      "tech-peek",
      "tech-blueprint",
      "tech-build",
      "tech-compile",
      "tech-debug",
      "tech-deploy",
      "tech-compress",
      "tech-reboot",
      "tech-focus",
      "gg-mentor",
      "gg-certificate",
    ]
  `); // la lista completa: quitar o reordenar un id rompe decks guardados
});

it("no incluye las acciones internas ni las excluidas", () => {
  for (const id of ["idle", "adjust", "polish", "running-right", "running-left", "bicycle", "goodbye", "waiting", "sleep", "wake", "sad", "reading"]) expect(GEEKY_SLIDE_ACTIONS).not.toContain(id);
});

it("GEEKY_SAY_MAX es 90", () => expect(GEEKY_SAY_MAX).toBe(90));
