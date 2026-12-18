# Circlepot: submission text

Copy each block into the matching field of the submission form.

---

## Project name

Circlepot

## Tagline (one line)

Rotating savings circles on Stellar: save together, take turns, trust the contract.

## Short description (about 50 words)

Circlepot moves the savings circle onto Stellar. Friends agree on an amount and a round length. A Soroban contract holds the money, pays the whole pot to one member each round in a fixed order, and covers a missed payment from that member's collateral, so the recipient is always paid in full.

## Problem

Savings circles (tanda, susu, chit fund, ROSCA) are one of the oldest ways people save together. Everyone pays the same amount each round, and each round one member takes the whole pot. They run on trust, and that is where they break: someone pays late or not at all, someone forgets whose turn it is, or the person holding the cash disappears. The members who already paid in are left short, and someone has to chase the others for money.

## Solution

Circlepot replaces the person holding the cash with a Soroban smart contract:

- **Collateral up front.** Each member locks one contribution when joining. The circle starts only when everyone has joined.
- **Fixed payout order.** Every round, the whole pot goes to the next member on the list. Nobody can change the order or take the money early.
- **Missed payments are covered.** When a round ends, anyone can close it. If a member did not pay, the contract takes the missing amount from their collateral, so the recipient still gets the full pot.
- **Fair ending.** After every member has received the pot once, the remaining collateral is returned automatically. A member who skipped a payment loses the collateral that covered it, so skipping earns them nothing.
- **On-chain record.** Every join, payment, miss and payout is emitted as a contract event and counted per member, which gives a simple reputation signal for future circles.

There is no admin and no fee. It works with any Stellar asset: USDC or EURC for real circles, XLM for the testnet demo.

## How it is built

- **Smart contract:** Rust, soroban-sdk 30. Functions: `create_group`, `join`, `leave`, `cancel`, `contribute`, `close_round`, `get_group`, `round_info`. It uses typed `#[contractevent]` events, persistent storage with TTL extension, and calls the Stellar Asset Contract token interface for all transfers.
- **Tests:** 8 unit tests cover the full cycle, a missed payment covered by collateral, a second miss with no collateral left, closing early, refunds on leave or cancel, double payments, outsiders and invalid input.
- **Frontend:** Vite + TypeScript, a client generated from the contract spec, and the Varial wallet (formerly Freighter). Users can create a circle, join, pay, close a round, watch a live countdown, see each member's status and collateral, and share an invite link.
- **Deployed on testnet:** `CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV`. Circle #0 is a complete two-member cycle run on-chain.

## What makes it different

Most on-chain savings tools are individual vaults. Circlepot models the social savings circle itself. Its key design choice is collateral, which removes the circle's biggest weakness (a member who stops paying) without any trusted organiser. The circle also keeps working when members live in different countries, because everyone pays in the same stablecoin.

## What's next

- Random payout order drawn on-chain, or bidding for earlier turns as in a chit fund.
- Optional extra collateral for larger or longer circles.
- A reminder bot that listens to contract events and messages members before a round ends.
- Earning yield on the pot and the collateral between rounds through a Stellar lending protocol.
- Mainnet launch with USDC.

## Links

- GitHub: https://github.com/GizemG6/circlepot
- Contract on testnet: https://stellar.expert/explorer/testnet/contract/CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV
- Demo video: https://youtu.be/ss3yobSdnIs
- Live app: https://gizemg6.github.io/circlepot/

## Track or category

Payments / consumer app.
