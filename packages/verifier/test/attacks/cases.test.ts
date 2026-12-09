import { describe, expect, it } from "vitest"

import { fileOf, pathOf, textOf } from "../support/attack-cases.js"
import { groups } from "../support/attack-groups.js"

describe.each(groups)("$name", (group) => {
  it("is committed as JSON exactly as its builders write it", async () => {
    // Rewrite it with `pnpm vitest run test/attacks/cases.test.ts -u` from packages/verifier.
    await expect(textOf(fileOf(group))).toMatchFileSnapshot(pathOf(group.name))
  })
})
