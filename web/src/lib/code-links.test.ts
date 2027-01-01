import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { codeOf, ordinaryShop, thousandDraws } from "./code-links";

it.each([...Object.values(codeOf), ordinaryShop, thousandDraws])("$path:$line ainda é o trecho citado", ({ path, line, snippet }) => {
  const lines = readFileSync(resolve(process.cwd(), "..", path), "utf8").split("\n");
  expect(lines[line - 1]).toContain(snippet);
});
