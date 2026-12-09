import * as certificates from "../attacks/certificates-and-withdrawals.js"
import * as mint from "../attacks/mint-and-validity.js"
import * as value from "../attacks/value-and-recipient.js"
import type { Attack, Slip } from "./attacks.js"

/** The three groups of attack examples, each with the honest transaction its cases are one edit away from. */
export const groups: ReadonlyArray<{
  readonly name: string
  readonly title: string
  readonly honest: Slip
  /** Other transactions that must sign, beside the honest one. */
  readonly signs: ReadonlyArray<{ readonly name: string; readonly slip: Slip }>
  readonly attacks: ReadonlyArray<Attack>
}> = [
  { name: "value-and-recipient", title: "What it pays, and who it pays", ...value, signs: [] },
  {
    name: "certificates-and-withdrawals",
    title: "What it stakes, and what it drains",
    ...certificates,
    signs: [{ name: "stated-refund", slip: certificates.statedRefund }]
  },
  { name: "mint-and-validity", title: "What it creates, and how long it stays submittable", ...mint, signs: [] }
]
