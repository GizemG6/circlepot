## Circlepot: rotating savings circles on Stellar

**Save together, take turns, trust the contract.**

- **Try it live:** https://gizemg6.github.io/circlepot/ (Varial wallet on Testnet)
- **Demo video:** https://youtu.be/ss3yobSdnIs
- **Code:** https://github.com/GizemG6/circlepot
- **Contract (testnet):** `CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV`

### The problem

Savings circles (tanda, susu, chit fund, ROSCA) are one of the oldest ways people save together. Everyone pays the same amount each round, and each round one member takes the whole pot.

They run on trust, and that is where they break: someone pays late or not at all, someone forgets whose turn it is, or the person holding the cash disappears. The members who already paid in are left short, and someone has to chase the others for money.

### How it works

Circlepot replaces the person holding the cash with a single Soroban smart contract.

1. **Create.** A member creates a circle: name, stablecoin, amount per round, round length, and the members in payout order.
2. **Join.** Each member joins by locking **one contribution as collateral**. When the last member joins, round 1 starts.
3. **Pay.** Each round, every member pays. The whole pot goes to the next member in line.
4. **Close.** Anyone can close a round once everyone has paid, or once its time is up. If someone did not pay, **their collateral covers the missing amount**, so the recipient still gets the full pot.
5. **Finish.** After every member has received the pot once, the remaining collateral is returned automatically.

A member who skips a payment loses the collateral that covered it, so skipping earns them nothing. Every miss is recorded on-chain per member.

### Key features

- Collateral-backed circles: a missed payment never leaves the recipient short.
- Fixed, on-chain payout order: nobody can change it or take money early.
- No admin and no fees: funds move only through the rules above.
- Works with any Stellar asset: USDC or EURC for real circles, XLM for the testnet demo.
- Typed contract events for every step (`Created`, `Joined`, `Started`, `Paid`, `Missed`, `Payout`, `Completed`), ready for indexers and reminder bots.
- Web app with live countdown, per-member status and collateral, invite links, and wallet account switching.

### Tech stack

- **Smart contract:** Rust, soroban-sdk 30, Stellar Asset Contract token interface, persistent storage with TTL extension, `#[contractevent]` events.
- **Tests:** 8 unit tests: full cycle, missed payment covered by collateral, a second miss with no collateral left, early close, refunds on leave or cancel, double payments, outsiders and invalid input.
- **Frontend:** Vite + TypeScript, a client generated from the contract spec, `@stellar/varial-sdk` for the Varial wallet. Hosted on GitHub Pages.
- **Network:** Stellar testnet via Soroban RPC.

### Verified on testnet

Real circles run end to end on testnet:

- Circle #0: a two-member cycle run from the Stellar CLI.
- Circle #1: a two-member cycle signed from the web app with Varial, including a missed payment covered by collateral.
- Circles #2 and #3: three-member cycles with account switching, the second of which is the one shown in the demo video.

### What's next

- Random payout order drawn on-chain, or bidding for earlier turns as in a chit fund.
- Optional extra collateral for larger or longer circles.
- A reminder bot that listens to contract events and messages members before a round ends.
- Earning yield on the pot and the collateral between rounds through a Stellar lending protocol.
- Mainnet launch with USDC.
