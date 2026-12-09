import { Either, Schema } from "effect"
import { describe, expect, it } from "vitest"

import { Intent } from "@cardano-slips/core"

import { deriveAssets, deriveLovelace } from "../../src/derive.js"
import type { AttackCase } from "../support/attack-cases.js"
import { attackFile, comparisonOf, derivationOf, parametersOf, written } from "../support/attack-cases.js"
import { groups } from "../support/attack-groups.js"
import { verdictOf } from "../support/verdict.js"

const readIntent = Schema.decodeUnknownEither(Intent)

describe.each(groups)("$title", (group) => {
  const file = attackFile(group.name)
  const parameters = parametersOf(file)
  const verdictOfCase = (entry: AttackCase) => written(verdictOf(comparisonOf(entry, parameters), entry.name))
  const cases = file.attacks.map((attack) => [attack.name, attack] as const)

  it("signs the honest transaction every case is one edit away from", () => {
    // Without this the group would pass against a comparison that blocked everything.
    expect(verdictOfCase(file.honest)).toEqual({ _tag: "match" })
  })

  it.each(file.signs.map((entry) => [entry.name, entry] as const))("signs %s", (_, entry) => {
    expect(verdictOfCase(entry)).toEqual({ _tag: "match" })
  })

  it.each(cases)("%s is blocked", (_, attack) => {
    expect(verdictOfCase(attack)).toEqual({ _tag: "mismatch", reasons: attack.blocked })
  })

  it.each(cases)("%s tells a lie an endpoint could really have sent", (_, attack) => {
    // A declaration no schema accepts is refused before the comparison runs, and proves nothing.
    expect(Either.isRight(readIntent(attack.declared))).toBe(true)
  })

  it("documents the lie each case tells, under a name no other case uses", () => {
    expect(file.attacks.every((attack) => attack.lie.length > 0)).toBe(true)
    expect(new Set(file.attacks.map((attack) => attack.name)).size).toBe(file.attacks.length)
  })

  it("gives at least one reason for every block", () => {
    expect(file.attacks.every((attack) => attack.blocked.length > 0)).toBe(true)
  })

  // A lying transaction nobody could submit is not evidence of anything.
  it.each([file.honest, ...file.signs, ...file.attacks].map((entry) => [entry.name, entry] as const))(
    "%s balances",
    (_, entry) => {
      const derivation = derivationOf(entry, parameters)
      expect(Either.getOrThrow(deriveLovelace(derivation)).unaccounted).toBe(0n)
      expect(Either.getOrThrow(deriveAssets(derivation)).unaccounted).toEqual([])
    }
  )
})

describe("the refund a deregistration states", () => {
  it("is among the transactions that must sign", () => {
    // ADR-0013: the ledger returns what the credential was registered under, which no argument here says.
    const names = attackFile("certificates-and-withdrawals").signs.map((entry) => entry.name)
    expect(names).toContain("stated-refund")
  })
})
