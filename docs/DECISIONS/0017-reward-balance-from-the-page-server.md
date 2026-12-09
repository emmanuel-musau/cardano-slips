# ADR-0017: Read the reward balance through the page's own server, once the intent asks for a withdrawal

**Status:** Accepted
**Date:** 2026-12-09
**Issue:** #190

## Context

The ledger accepts a withdrawal only for the whole balance of the reward
account, to the lovelace. `completeIntent` takes that figure as
`rewardBalance`, and the slip page never passes it, because nothing gives it
one. CIP-30 has `getRewardAddresses`, which names the account, and no method
that says what it holds. So every Slip whose intent sets `withdrawRewards`
stops with `RewardBalanceUnknown` on the general "can't balance" screen.

Three things are already settled and narrow the choice:

- **The endpoint cannot supply it.** REQUIREMENTS lists the reward balance
  among the figures "supplied by the client, so there is no field in which an
  endpoint can state one wrongly", and the written spec's Rewards section says
  the client "reads the balance". Taking it from the partial intent would
  change both.
- **Withdrawals are in v1.** REQUIREMENTS lists them in the delivery scope.
  Leaving them out is a scope change, not a page fix.
- **The page already reads chain facts through its own server.** ADR-0015
  routes protocol parameters through `GET /parameters/<network>`, which asks
  evolution-sdk's Koios provider. The same provider has
  `getDelegation(rewardAddress)`, which posts to Koios `account_info` and
  returns `rewards_available`.

A reward balance differs from a protocol parameter in two ways. It belongs to
one person, so asking for it says whose it is. And it changes at every epoch
boundary and after every withdrawal, so it cannot be kept for ten minutes.

A wrong figure fails safe. The node refuses a withdrawal that is not the exact
balance, so a stale or lying answer can stop a run but not move funds.

## Decision

The page reads the balance the way it reads protocol parameters: **passed in,
or else from its own server.**

1. **Passed in wins.** `runSlip` and `SlipPage` take an optional
   `rewardBalance`. A figure handed in is used as it is, and nothing is
   fetched.
2. **Only when the intent withdraws.** The read happens after the endpoint
   answers and before `completeIntent`, only if the intent sets
   `withdrawRewards`. A payment or delegation Slip never asks.
3. **The account is the one the build withdraws from.** `balance.ts` takes
   the stake credential from the change address, so the page reads the reward
   account of that same credential, not the first entry of
   `getRewardAddresses`.
4. **The route.** `GET /rewards/<network>/<reward address>` asks the same
   Koios provider's `getDelegation` and answers the lovelace as a decimal
   string, checked against a schema in the browser. It keeps nothing and sets
   `cache-control: no-store`.
5. **Each failure says what happened.** An account Koios does not know (an
   unregistered stake key) gets a screen saying this wallet has no rewards to
   withdraw. A provider that does not answer gets a screen that offers another
   try, before the wallet is asked to sign anything. `RewardBalanceUnknown`
   gets its own screen and never falls through to the general one.

The written spec needs no change: it already says the client reads the
balance, and does not say from where.

## Alternatives considered

**Take it from the endpoint in the partial intent.** The endpoint already sees
the change address, which carries the stake credential, so it could look the
balance up. But it would make the endpoint an answer the client depends on,
which Mode A avoids everywhere else, and it reverses a rule REQUIREMENTS states
outright.

**Leave withdrawal Slips out of v1.** The cheapest change: a spec line and a
screen. But withdrawals are in the delivery scope, the builder and the
verifier already handle them, and the only missing piece is one lookup the page
already has the means to make.

**Fetch from Koios in the browser.** Ruled out for the same reasons as in
ADR-0015, which found public Koios responses failing the browser's
cross-origin check (checked on the parameters call, not on `account_info`),
and it would show Koios the visitor's IP beside their stake address.

## Consequences

- Withdrawal Slips work on the hosted page with no change to the spec or to
  `flow`'s inputs.
- **This is the first time the page's server learns who a visitor is.** For a
  withdrawal Slip it sees the visitor's IP beside their reward address, and
  Koios sees the reward address from the server's IP. The parameters route
  learns neither. The endpoint already knew the stake credential from the
  change address, so nothing new reaches the publisher.
- A self-hoster on static hosting passes `rewardBalance` in, or does without
  withdrawal Slips.
- A run that crosses an epoch boundary between the read and the submit is
  refused by the node, and the page shows the node's reason. Nothing is lost;
  the person starts again.
- Not checked: whether Koios's `rewards_available`, which comes from its own
  indexer, always equals the ledger's figure at the tip. A difference fails
  safe in the same way. Ogmios's `rewardAccountSummaries` reads the node
  directly if it ever matters.
- Not covered: since Conway, a reward account cannot withdraw unless its stake
  credential is also delegated to a DRep (CIP-1694). Koios reports
  `delegated_drep`, but evolution-sdk's `Delegation` keeps only `poolId` and
  `rewards`. Without a check the node refuses such a withdrawal after signing.
  Catching it before signing is a separate ticket.
