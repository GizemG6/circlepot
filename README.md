# Circlepot: savings circles on Stellar

A rotating savings circle is one of the oldest ways people save together. Everyone puts in the same amount each month, and each month one person takes home the whole pot. Circles like this run all over the world under many names: *tanda*, *susu*, *chit fund*, *hagbad*, *ROSCA*.

They work because people trust each other. They break down when someone pays late, someone forgets whose turn it is, or the person holding the cash disappears.

**Circlepot** moves the circle onto Stellar. A Soroban smart contract holds the money, enforces the payout order, and uses the late member's collateral to cover a missed payment, so nobody has to chase anyone. Payments use a stablecoin, so family members in different countries can be in the same circle.

> Built for **Stellar Hacks: Full Orbit** (December 2026).

**Try it live:** https://gizemg6.github.io/circlepot/ (Varial wallet on Testnet)

**Demo video (3.5 min):** https://youtu.be/ss3yobSdnIs

**Live on testnet:** contract [`CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV`](https://stellar.expert/explorer/testnet/contract/CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV). Circle `#0` is a full two-member cycle run on-chain (create, join, pay, two payouts, collateral refund).

## How it works

1. **Create.** One member creates a circle: name, stablecoin, amount per round, round length, and the members in payout order.
2. **Join.** Each member joins by locking **one contribution as collateral**. When the last member joins, round 1 starts.
3. **Pay.** Each round, every member pays the amount. The whole pot goes to the next member in line.
4. **Close.** Anyone can close a round once everyone has paid, or once its time is up. If someone did not pay, their collateral covers the missing amount, so the recipient still gets the full pot.
5. **Finish.** After every member has received the pot once, all remaining collateral is returned.

Members can leave, with a full refund, before the circle starts. The creator can also cancel it before it starts.

### Why collateral?

The biggest risk in a savings circle is a member who stops paying after they have already received the pot. Locking one contribution up front means:

- the first missed payment of any member is fully covered, so the recipient that round is not short;
- a member who misses loses that collateral at the end, so skipping a payment gains them nothing;
- every miss is recorded on-chain (`missed` per member), which gives a simple reputation signal for future circles.

## Architecture

```
contracts/circlepot/    Soroban smart contract (Rust, soroban-sdk 30)
  src/lib.rs             contract: create_group, join, leave, cancel,
                         contribute, close_round, get_group, round_info
  src/test.rs            8 unit tests: full cycle, missed payment,
                         early close, refunds, validation
frontend/                Web app (Vite + TypeScript, Varial wallet)
  packages/circlepot/   TypeScript client generated from the contract
  src/main.ts            UI: create, join, pay, close, share link
```

- **Any Stellar asset.** The contract works with any Stellar Asset Contract (USDC, EURC, XLM…). The demo defaults to native XLM on testnet, so anyone can try it with Friendbot funds.
- **No admin, no fees.** No one can move the money except through the rules above.
- **Events** (`Created`, `Joined`, `Started`, `Paid`, `Missed`, `Payout`, `Completed`, …) are emitted so that indexers and notification bots can follow a circle.

## Run it locally

Requirements: Rust, the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) and Node.js 20+.

```bash
# 1. Test and build the contract
cd contracts/circlepot
cargo test
stellar contract build

# 2. Deploy to testnet
stellar keys generate deployer --network testnet --fund
stellar contract deploy \
  --wasm target/wasm32v1-none/release/circlepot.wasm \
  --source deployer --network testnet
# prints the contract id: C…

# 3. Run the web app
cd ../../frontend
cp .env.example .env        # already points to the testnet contract above
npm install
npm run dev
```

Install the Varial wallet (formerly Freighter), switch it to **Testnet**, and fund your account with Friendbot. For a quick demo, set the round length to `0` days and `2` minutes.

If you change the contract, regenerate the TypeScript client with `npm run bindings`.

## Limitations and next steps

- A member who has used up their collateral can still miss again; the pot for that round is then smaller. Next step: optional extra collateral, and blocking defaulters from future circles.
- The payout order is the order the creator lists. Next step: random order drawn with on-chain randomness, or bidding for earlier turns (as in a chit fund).
- Reminders: a small bot that listens to `Started` and `Paid` events and messages members who have not paid yet.
- Yield: park the pot and the collateral in a lending protocol such as Blend between rounds.

## License

MIT
