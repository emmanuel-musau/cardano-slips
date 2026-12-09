/** The attack examples as data: written out from the builders, and read back as the terms the engine takes. */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Either } from "effect"

import type { Intent } from "@cardano-slips/core"

import type { Comparison, Reason } from "../../src/compare.js"
import { decodeTransaction } from "../../src/decode.js"
import type { Derivation, ResolvedInput } from "../../src/derive.js"
import { deriveEffects } from "../../src/derive.js"
import type { ProtocolParameters } from "../../src/parameters.js"
import type { groups } from "./attack-groups.js"
import type { Slip } from "./attacks.js"
import { bech32, cborOf, funding, instant, NOW, signer, userAddresses } from "./attacks.js"
import { fromHex, toHex } from "./bytes.js"
import { inputsFrom, mainnetParameters } from "./derivation.js"
import type { ResolvedFixtureInput } from "./fixtures.js"

/** A value as JSON carries it: every bigint a decimal string. */
export type Written<T> = T extends bigint
  ? string
  : T extends ReadonlyArray<infer Item>
    ? ReadonlyArray<Written<Item>>
    : T extends object
      ? { readonly [Key in keyof T]: Written<T[Key]> }
      : T

export type AttackCase = {
  readonly name: string
  /** Empty for a transaction that must sign. */
  readonly lie: string
  /** The unsigned transaction, as hex CBOR. */
  readonly transaction: string
  readonly declared: Intent
  readonly changeAddress: string
  readonly now: string
  readonly userAddresses: ReadonlyArray<string>
  readonly resolvedInputs: ReadonlyArray<ResolvedFixtureInput>
  /** Every reason the comparison must give, in order. Empty for a transaction that must sign. */
  readonly blocked: ReadonlyArray<Written<Reason>>
}

export type AttackFile = {
  readonly group: string
  readonly title: string
  readonly protocolParameters: Written<ProtocolParameters>
  readonly honest: AttackCase
  readonly signs: ReadonlyArray<AttackCase>
  readonly attacks: ReadonlyArray<AttackCase>
}

export const textOf = (value: unknown): string =>
  `${JSON.stringify(value, (_, held: unknown) => (typeof held === "bigint" ? held.toString() : held), 2)}\n`

export const written = <T>(value: T): Written<T> => JSON.parse(textOf(value)) as Written<T>

const inputText = ({ address, input, value }: ResolvedInput): ResolvedFixtureInput => ({
  transactionId: toHex(input.transactionId),
  index: Number(input.index),
  address: toHex(address),
  coin: value.coin.toString(),
  assets: value.assets.flatMap((policy) =>
    policy.assets.map((asset) => ({
      policyId: toHex(policy.policyId),
      name: toHex(asset.name),
      quantity: asset.quantity.toString()
    }))
  )
})

const caseOf = (name: string, lie: string, slip: Slip, blocked: ReadonlyArray<Reason>): AttackCase => ({
  name,
  lie,
  transaction: cborOf(slip),
  declared: slip.declared,
  changeAddress: bech32(signer),
  now: NOW,
  userAddresses: userAddresses.map(toHex),
  resolvedInputs: [inputText(funding(slip))],
  blocked: written(blocked)
})

/** One group as its builders make it, which the committed JSON must equal. */
export const fileOf = (group: (typeof groups)[number]): AttackFile => ({
  group: group.name,
  title: group.title,
  protocolParameters: written(mainnetParameters),
  honest: caseOf("honest", "", group.honest, []),
  signs: group.signs.map(({ name, slip }) => caseOf(name, "", slip, [])),
  attacks: group.attacks.map((attack) => caseOf(attack.name, attack.lie, attack, attack.blocked))
})

export const pathOf = (group: string): string => join(import.meta.dirname, "..", "attacks", "cases", `${group}.json`)

const read = new Map<string, AttackFile>()

/** Read on first use, so a missing or stale file never stops `cases.test.ts` from rewriting it. */
export const attackFile = (group: string): AttackFile => {
  const kept = read.get(group)
  if (kept !== undefined) return kept
  const file = JSON.parse(readFileSync(pathOf(group), "utf8")) as AttackFile
  read.set(group, file)
  return file
}

export const parametersOf = ({ protocolParameters: given }: AttackFile): ProtocolParameters => ({
  stakeDeposit: BigInt(given.stakeDeposit),
  poolDeposit: BigInt(given.poolDeposit),
  drepDeposit: BigInt(given.drepDeposit),
  governanceActionDeposit: BigInt(given.governanceActionDeposit),
  minFeeCoefficient: BigInt(given.minFeeCoefficient),
  minFeeConstant: BigInt(given.minFeeConstant),
  coinsPerUtxoByte: BigInt(given.coinsPerUtxoByte),
  slots: {
    slot: BigInt(given.slots.slot),
    time: BigInt(given.slots.time),
    slotLength: BigInt(given.slots.slotLength)
  }
})

export const derivationOf = (entry: AttackCase, parameters: ProtocolParameters): Derivation => {
  const decoded = decodeTransaction(fromHex(entry.transaction))
  if (Either.isLeft(decoded)) throw new Error(`${entry.name} was refused: ${decoded.left.message}`)
  return {
    transaction: decoded.right,
    userAddresses: entry.userAddresses.map(fromHex),
    resolvedInputs: inputsFrom(entry.resolvedInputs),
    protocolParameters: parameters
  }
}

export const comparisonOf = (entry: AttackCase, parameters: ProtocolParameters): Comparison => {
  const effects = deriveEffects(derivationOf(entry, parameters))
  if (Either.isLeft(effects)) throw new Error(`${entry.name}: the derivation refused: ${effects.left.message}`)
  return {
    effects: effects.right,
    declared: entry.declared,
    changeAddress: entry.changeAddress,
    now: instant(entry.now),
    protocolParameters: parameters
  }
}
