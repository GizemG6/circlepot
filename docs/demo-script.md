# Circlepot demo video script

Target length: about 2:30. Record the screen at 1080p with your voice over it. Cut the waiting time in editing.

## Before you record

1. In the Varial wallet (formerly Freighter), switch the network to **Testnet** and create three accounts: **Alice**, **Bob** and **Carol**. Fund each one with Friendbot: use Freighter's fund button if it shows one on testnet, or open `https://friendbot.stellar.org/?addr=<G…address>` in the browser.
2. Copy Bob's and Carol's public keys (`G…`) into a text file so you can paste them quickly.
3. Start the app: `npm --prefix frontend run dev`, then open http://localhost:5173. If the app is hosted somewhere, use that URL instead; it looks better on video.
4. Set the browser zoom to 110–125% so the text is easy to read on video.
5. Do one full dry run first. Then record the real take with a new circle.

Use **1 XLM** per round and a round length of **0 days + 2 minutes**, so you can show a missed payment without waiting a month.

---

## Scene 1: The problem (0:00–0:20)

**Screen:** The app's landing page, scrolled to the top.

**Say:**
> "Savings circles are one of the oldest ways people save together. Everyone puts in the same amount each month, and each month one person takes the whole pot. Around the world they go by many names: tanda, susu, chit fund, ROSCA.
> They run on trust, and they break when someone pays late or the person holding the cash disappears."

## Scene 2: The idea (0:20–0:35)

**Screen:** Slowly scroll over the four steps: Create, Join, Pay, Finish.

**Say:**
> "Circlepot puts the circle on Stellar. A Soroban contract holds the money, keeps the payout order, and covers a missed payment from that member's collateral, so nobody has to chase anyone."

## Scene 3: Create a circle (0:35–1:00)

**Screen:** Connect the wallet as **Alice**. Fill in the "Start a new circle" form:
- Name: `Demo circle`
- Amount per round: `1`
- Round length: `0` days, `2` minutes
- Members: paste Bob's and Carol's addresses

Click **Create circle** and approve it in Varial. The circle page opens.

**Say:**
> "Alice creates a circle with Bob and Carol: one XLM per round. In real life this would be a stablecoin like USDC and a monthly round, but for the demo a round lasts two minutes. The order of the list is the payout order."

## Scene 4: Everyone joins (1:00–1:20)

**Screen:** Click **Join** as Alice. Switch Varial to Bob and click **Join**, then do the same as Carol. After the last join the status changes to **Active**.

**Say:**
> "Each member joins by locking one contribution as collateral. When the last member joins, the first round starts automatically, and Alice is first in line for the pot."

## Scene 5: A round where someone does not pay (1:20–1:55)

**Screen:** As Alice, click **Pay**. As Bob, click **Pay**. Carol does **not** pay. Point at the table: Carol shows "Not paid yet" and the countdown is running.

*Cut ahead to when the countdown reads "over".*

Click **Close round & pay out** and approve. Point at the table: Carol shows "1 missed" and her collateral is now 0.

**Say:**
> "Alice and Bob pay, but Carol forgets. In a normal circle, Alice would now be one payment short and someone would have to chase Carol.
> Here, when the round is over, anyone can close it. The contract takes Carol's missing payment from her collateral, so Alice still receives the full pot of three XLM. Carol's miss is recorded on-chain."

## Scene 6: Finish the circle (1:55–2:15)

**Screen:** Run rounds 2 and 3 with everyone paying, closing each round right away. The status changes to **Completed**, and every row shows "✓ received".

**Say:**
> "The next two rounds go to Bob and Carol. When everyone has received the pot once, the circle completes and the remaining collateral goes back to its owners automatically. Carol lost the collateral that covered her missed payment, so skipping a payment earned her nothing."

## Scene 7: Under the hood and next steps (2:15–2:35)

**Screen:** Open the contract on stellar.expert (the link in the app's footer) and show the events list (Joined, Paid, Missed, Payout, Completed). Then show the GitHub repository for a moment.

**Say:**
> "Everything runs in one Soroban contract with no admin and no fees, and it works with any Stellar asset. Every step emits an event, so a bot can remind members before a round ends.
> Next, we want to add random payout order, extra collateral for larger circles, and earning yield on the pot between rounds. Circlepot: save together, take turns, trust the contract."

---

## Tips

- If a transaction fails during recording, do not restart the whole take. Cut that part out and repeat only that step.
- Keep the Varial popup on screen when you approve a transaction. It shows that real transactions are being signed.
- Upload the video to YouTube (unlisted is fine) or Loom, then put the link in the README and in the submission form.
