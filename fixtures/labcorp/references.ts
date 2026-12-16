/**
 * These are the rows we checked by hand for the original PDF comparison.
 * The offline inspector and scoring scripts use the same answer key. Extra
 * rows for the full page audit live separately in expected/additional-rows.json.
 */

import a1c from "./expected/001453-hemoglobin-a1c.json";
import vitamin from "./expected/081950-vitamin-d.json";
import crp from "./expected/120766-cardiac-crp.json";
import ratio from "./expected/235010-lipid-panel-with-ratio.json";
import panel from "./expected/303756-lipid-panel.json";
import cbc from "./expected/005009-cbc-with-differential.json";
import lipid from "./expected/123638-nmr-lipoprofile.json";
import metabolic from "./expected/322000-comprehensive-metabolic-panel.json";

export const references = [
  cbc,
  lipid,
  metabolic,
  a1c,
  vitamin,
  crp,
  ratio,
  panel,
];
