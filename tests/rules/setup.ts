import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";

export function createEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: "demo-geek-slides",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
    database: { rules: readFileSync("database.rules.json", "utf8") },
    storage: { rules: readFileSync("storage.rules", "utf8") },
  });
}
