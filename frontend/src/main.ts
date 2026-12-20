import "./style.css";
import {
  isConnected,
  requestAccess,
  getAddress,
  getNetworkDetails,
  signTransaction,
  WatchWalletChanges,
} from "@stellar/varial-sdk";
import { StrKey } from "@stellar/stellar-sdk";
import {
  Client,
  Errors,
  type Group,
  type RoundInfo,
} from "../packages/circlepot/src/index";
import {
  CONTRACT_ID,
  DECIMALS,
  DEFAULT_TOKEN,
  DEFAULT_TOKEN_LABEL,
  EXPLORER,
  NETWORK_PASSPHRASE,
  RPC_URL,
} from "./config";

// ---------- state ----------

let account: string | null = null;
let current: { id: number; group: Group; round: RoundInfo | null } | null =
  null;
let ticker: number | undefined;

const $ = <T extends HTMLElement = HTMLElement>(sel: string) =>
  document.querySelector(sel) as T;

function client(): Client {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: account ?? undefined,
    signTransaction: async (xdr: string) => {
      const res = await signTransaction(xdr, {
        networkPassphrase: NETWORK_PASSPHRASE,
        address: account ?? undefined,
      });
      if (res.error) throw new Error(String(res.error.message ?? res.error));
      return { signedTxXdr: res.signedTxXdr, signerAddress: res.signerAddress };
    },
  });
}

// ---------- formatting ----------

const UNIT = 10n ** BigInt(DECIMALS);

function fmtAmount(v: bigint): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const whole = a / UNIT;
  const frac = (a % UNIT).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}${frac ? "." + frac : ""}`;
}

function parseAmount(s: string): bigint {
  const t = s.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Enter a positive amount.");
  const [w, f = ""] = t.split(".");
  if (f.length > DECIMALS) throw new Error(`At most ${DECIMALS} decimals.`);
  return BigInt(w) * UNIT + BigInt(f.padEnd(DECIMALS, "0"));
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function fmtDuration(sec: number): string {
  if (sec <= 0) return "now";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${Math.floor(sec % 60)}s`;
}

function tokenLabel(addr: string) {
  return addr === DEFAULT_TOKEN ? DEFAULT_TOKEN_LABEL : short(addr);
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = msg.match(/Error\(Contract, #(\d+)\)/);
  if (m) {
    const code = Number(m[1]) as keyof typeof Errors;
    const name = Errors[code]?.message;
    const human: Record<string, string> = {
      InvalidAmount: "The amount must be greater than zero.",
      InvalidPeriod: "The round length must be greater than zero.",
      InvalidMemberCount: "A circle needs 2 to 20 members.",
      DuplicateMember: "The same address appears twice.",
      CreatorNotMember: "You must be a member of the circle you create.",
      GroupNotFound: "No circle with that number.",
      NotMember: "This wallet is not a member of the circle.",
      AlreadyJoined: "You already joined.",
      NotJoined: "You have not joined yet.",
      NotForming: "The circle has already started or ended.",
      NotActive: "The circle is not running.",
      AlreadyPaid: "You already paid this round.",
      RoundNotOver: "Not everyone has paid and the round is not over yet.",
      NotCreator: "Only the creator can do this.",
    };
    if (name) return human[name] ?? name;
  }
  if (/insufficient|balance/i.test(msg)) return "Not enough balance in your wallet.";
  if (/User declined|rejected/i.test(msg)) return "You declined the request in your wallet.";
  return msg.length > 240 ? msg.slice(0, 240) + "…" : msg;
}

function toast(text: string, kind: "ok" | "err" = "ok") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = text;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), kind === "err" ? 8000 : 4000);
}

async function busy<T>(btn: HTMLButtonElement | null, fn: () => Promise<T>) {
  const label = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Working…";
  }
  try {
    return await fn();
  } catch (e) {
    toast(friendlyError(e), "err");
    console.error(e);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = label ?? "";
    }
  }
}

// ---------- wallet ----------

async function connect() {
  const c = await isConnected();
  if (!c.isConnected) {
    toast("Install the Varial wallet extension (formerly Freighter) to continue.", "err");
    return;
  }
  const res = await requestAccess();
  if (res.error) throw new Error(String(res.error.message ?? res.error));
  account = res.address;
  await checkNetwork();
  renderWallet();
  watchWallet();
  await loadMyCircles();
}

/** Follow account switches in the wallet so we never sign as the wrong member. */
let watcher: WatchWalletChanges | null = null;
function watchWallet() {
  if (watcher) return;
  watcher = new WatchWalletChanges(1000);
  watcher.watch(({ address, error }) => {
    if (error || !address || address === account) return;
    account = address;
    renderWallet();
    renderCircle();
    loadMyCircles().catch(() => {});
    toast(`Switched to ${short(address)}.`);
  });
}

/** Re-read the wallet's active account right before signing. */
async function syncAccount() {
  const res = await getAddress();
  if (res.address && res.address !== account) {
    account = res.address;
    renderWallet();
  }
}

async function checkNetwork() {
  const net = await getNetworkDetails();
  if (!net.error && net.networkPassphrase && net.networkPassphrase !== NETWORK_PASSPHRASE) {
    toast("Your wallet is on another network. Switch Varial to Testnet.", "err");
  }
}

async function restoreWallet() {
  try {
    if (!(await isConnected()).isConnected) return;
    const res = await getAddress();
    if (res.address) {
      account = res.address;
      renderWallet();
      watchWallet();
      await loadMyCircles();
    }
  } catch {
    /* not connected yet */
  }
}

function renderWallet() {
  const btn = $("#wallet") as HTMLButtonElement;
  btn.textContent = account ? short(account) : "Connect wallet";
  btn.classList.toggle("connected", !!account);
  $("#create-hint").textContent = account
    ? "You are added as the first member automatically."
    : "Connect your wallet to create a circle.";
}

// ---------- reading ----------

async function fetchCircle(id: number) {
  const c = client();
  const group = (await c.get_group({ id })).result.unwrap();
  let round: RoundInfo | null = null;
  if (group.status.tag === "Active") {
    round = (await c.round_info({ id })).result.unwrap();
  }
  return { id, group, round };
}

async function openCircle(id: number) {
  current = await fetchCircle(id);
  history.replaceState(null, "", `#circle-${id}`);
  renderCircle();
}

async function refresh() {
  if (current) await openCircle(current.id);
  await loadMyCircles();
}

async function loadMyCircles() {
  const list = $("#my-circles");
  if (!account) {
    list.innerHTML = `<p class="muted">Connect your wallet to see your circles.</p>`;
    return;
  }
  const c = client();
  const count = (await c.group_count()).result;
  const ids = Array.from({ length: Math.min(count, 30) }, (_, i) => count - 1 - i);
  const groups = await Promise.all(
    ids.map(async (id) => {
      try {
        return { id, g: (await c.get_group({ id })).result.unwrap() };
      } catch {
        return null;
      }
    }),
  );
  const mine = groups.filter(
    (x): x is { id: number; g: Group } => !!x && x.g.members.includes(account!),
  );
  if (!mine.length) {
    list.innerHTML = `<p class="muted">You are not in any circle yet. Create one, or ask a friend for their circle number.</p>`;
    return;
  }
  list.innerHTML = "";
  for (const { id, g } of mine) {
    const b = document.createElement("button");
    b.className = "circle-chip";
    b.innerHTML = `<span class="chip-name"></span><span class="pill ${g.status.tag.toLowerCase()}">${g.status.tag}</span><span class="chip-meta">#${id} · ${g.members.length} members · ${fmtAmount(g.amount)} ${tokenLabel(g.token)}</span>`;
    (b.querySelector(".chip-name") as HTMLElement).textContent = g.name;
    b.onclick = () => busy(null, () => openCircle(id));
    list.append(b);
  }
}

// ---------- circle view ----------

function renderCircle() {
  const box = $("#circle");
  clearInterval(ticker);
  if (!current) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const { id, group: g, round: r } = current;
  const n = g.members.length;
  const me = account ? g.members.indexOf(account) : -1;
  const status = g.status.tag;
  const pot = g.amount * BigInt(n);
  const tok = tokenLabel(g.token);

  const rows = g.members
    .map((m, i) => {
      const received = status === "Completed" || (status === "Active" && i < g.round);
      const isRecipient = status === "Active" && i === g.round;
      let state = "";
      if (status === "Forming") state = g.joined[i] ? `<span class="ok">Joined</span>` : `<span class="wait">Invited</span>`;
      else if (status === "Active") state = g.paid[i] ? `<span class="ok">Paid</span>` : `<span class="wait">Not paid yet</span>`;
      else state = "—";
      const missed = g.missed[i] ? `<span class="bad">${g.missed[i]} missed</span>` : "";
      return `<tr class="${i === me ? "me" : ""} ${isRecipient ? "recipient" : ""}">
        <td>${i + 1}</td>
        <td><a href="${EXPLORER}/account/${m}" target="_blank" rel="noreferrer">${short(m)}</a>${i === me ? ` <span class="you">you</span>` : ""}</td>
        <td>${received ? "✓ received" : isRecipient ? "★ this round" : `round ${i + 1}`}</td>
        <td>${state} ${missed}</td>
        <td class="num">${fmtAmount(g.collateral[i])}</td>
      </tr>`;
    })
    .join("");

  let roundBlock = "";
  if (status === "Active" && r) {
    roundBlock = `
      <div class="round">
        <div><span class="label">Round</span><strong>${r.round + 1} / ${n}</strong></div>
        <div><span class="label">Receives the pot</span><strong>${r.recipient === account ? "You 🎉" : short(r.recipient)}</strong></div>
        <div><span class="label">Paid</span><strong>${r.paid_count} / ${r.member_count}</strong></div>
        <div><span class="label">Round ends in</span><strong id="countdown">…</strong></div>
      </div>
      <div class="progress"><div style="width:${(r.paid_count / r.member_count) * 100}%"></div></div>`;
  } else if (status === "Forming") {
    const joined = g.joined.filter(Boolean).length;
    roundBlock = `<p class="note">Waiting for everyone to join and lock one contribution as collateral (${joined}/${n}). The first round starts automatically when the last member joins.</p>`;
  } else if (status === "Completed") {
    roundBlock = `<p class="note ok">Every member received the pot once. Remaining collateral was returned. 🎉</p>`;
  } else {
    roundBlock = `<p class="note">This circle was cancelled before it started. Collateral was refunded.</p>`;
  }

  const actions: string[] = [];
  if (me >= 0 && status === "Forming") {
    actions.push(
      g.joined[me]
        ? `<button data-act="leave" class="ghost">Leave and refund</button>`
        : `<button data-act="join">Join · lock ${fmtAmount(g.amount)} ${tok}</button>`,
    );
    if (g.creator === account) actions.push(`<button data-act="cancel" class="ghost danger">Cancel circle</button>`);
  }
  if (me >= 0 && status === "Active" && !g.paid[me]) {
    actions.push(`<button data-act="contribute">Pay ${fmtAmount(g.amount)} ${tok}</button>`);
  }
  if (status === "Active" && r) {
    actions.push(`<button data-act="close" class="${r.paid_count === r.member_count ? "" : "ghost"}">Close round &amp; pay out</button>`);
  }
  if (me < 0 && account) actions.push(`<span class="muted">Your wallet is not a member of this circle.</span>`);
  if (!account) actions.push(`<span class="muted">Connect your wallet to take part.</span>`);

  box.innerHTML = `
    <div class="circle-head">
      <div>
        <h2 id="circle-name"></h2>
        <p class="muted">Circle #${id} · ${fmtAmount(g.amount)} ${tok} every ${fmtDuration(Number(g.period))} · pot ${fmtAmount(pot)} ${tok}</p>
      </div>
      <span class="pill ${status.toLowerCase()}">${status}</span>
    </div>
    ${roundBlock}
    <div class="actions">${actions.join("")}</div>
    <table>
      <thead><tr><th>#</th><th>Member</th><th>Pot</th><th>Status</th><th class="num">Collateral</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="share">
      <span class="muted">Invite members with this link:</span>
      <code id="share-link"></code>
      <button data-act="copy" class="ghost small">Copy</button>
    </div>`;
  ($("#circle-name") as HTMLElement).textContent = g.name;
  const link = `${location.origin}${location.pathname}#circle-${id}`;
  ($("#share-link") as HTMLElement).textContent = link;

  box.querySelectorAll<HTMLButtonElement>("button[data-act]").forEach((b) => {
    b.onclick = () => act(b, b.dataset.act!, link);
  });

  if (status === "Active" && r) {
    const tick = () => {
      const el = document.getElementById("countdown");
      if (!el) return;
      const left = Number(r.deadline) - Math.floor(Date.now() / 1000);
      el.textContent = left > 0 ? fmtDuration(left) : "over — anyone can close it";
    };
    tick();
    ticker = window.setInterval(tick, 1000);
  }
}

async function act(btn: HTMLButtonElement, what: string, link: string) {
  if (what === "copy") {
    await navigator.clipboard.writeText(link);
    toast("Link copied.");
    return;
  }
  if (!current || !account) return;
  await busy(btn, async () => {
    await syncAccount();
    const id = current!.id;
    const member = account!;
    if (!current!.group.members.includes(member) && what !== "close") {
      throw new Error("The account selected in your wallet is not a member of this circle.");
    }
    const c = client();
    let tx;
    if (what === "join") tx = await c.join({ id, member });
    else if (what === "leave") tx = await c.leave({ id, member });
    else if (what === "cancel") tx = await c.cancel({ id });
    else if (what === "contribute") tx = await c.contribute({ id, member });
    else if (what === "close") tx = await c.close_round({ id });
    else return;
    // Surface contract errors from simulation before asking for a signature.
    tx.result?.unwrap?.();
    await tx.signAndSend();
    toast(
      {
        join: "Joined. Your collateral is locked.",
        leave: "You left. Collateral refunded.",
        cancel: "Circle cancelled. Everyone was refunded.",
        contribute: "Payment received for this round.",
        close: "Round closed and the pot was paid out.",
      }[what]!,
    );
    await refresh();
  });
}

// ---------- create ----------

async function createCircle(e: SubmitEvent) {
  e.preventDefault();
  if (!account) {
    toast("Connect your wallet first.", "err");
    return;
  }
  const form = e.target as HTMLFormElement;
  const btn = form.querySelector("button[type=submit]") as HTMLButtonElement;
  const data = new FormData(form);
  await busy(btn, async () => {
    await syncAccount();
    const name = String(data.get("name")).trim() || "My circle";
    const token = String(data.get("token")).trim();
    if (!StrKey.isValidContract(token)) throw new Error("The token must be a contract address (C…).");
    const amount = parseAmount(String(data.get("amount")));
    const days = Number(data.get("days"));
    const minutes = Number(data.get("minutes") || 0);
    const period = BigInt(Math.round(days * 86400 + minutes * 60));
    const others = String(data.get("members"))
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const a of others) {
      if (!StrKey.isValidEd25519PublicKey(a)) throw new Error(`Not a valid Stellar address: ${a}`);
    }
    const members = [account!, ...others.filter((a) => a !== account)];

    const tx = await client().create_group({
      creator: account!,
      name,
      token,
      amount,
      period,
      members,
    });
    const id = tx.result.unwrap();
    await tx.signAndSend();
    toast(`Circle #${id} created. Share the link so members can join.`);
    form.reset();
    ($("#token") as HTMLInputElement).value = DEFAULT_TOKEN;
    await openCircle(id);
    await loadMyCircles();
    $("#circle").scrollIntoView({ behavior: "smooth" });
  });
}

// ---------- boot ----------

$("#app").innerHTML = `
  <header>
    <div class="brand">
      <img class="logo" src="${import.meta.env.BASE_URL}favicon.svg" alt="" width="44" height="44" />
      <div>
        <h1>Circlepot</h1>
        <p>Rotating savings circles on Stellar</p>
      </div>
    </div>
    <button id="wallet" class="wallet">Connect wallet</button>
  </header>

  ${CONTRACT_ID ? "" : `<div class="banner">Set <code>VITE_CONTRACT_ID</code> in <code>frontend/.env</code> to the deployed contract id.</div>`}

  <section class="hero">
    <h2>Save together, take turns, trust the contract.</h2>
    <p>A savings circle is one of the oldest ways people save together: everyone puts in the same amount each month, and each month one person takes home the whole pot. Here the contract holds the money, keeps the order, and covers a missed payment from that member's collateral, so nobody has to chase anyone.</p>
    <ol class="steps">
      <li><strong>Create</strong> a circle and list your friends' addresses.</li>
      <li><strong>Join</strong>: each member locks one contribution as collateral.</li>
      <li><strong>Pay</strong> each round; the pot goes to the next person in line.</li>
      <li><strong>Finish</strong>: everyone got the pot once, collateral comes back.</li>
    </ol>
  </section>

  <div class="grid">
    <section class="card">
      <h3>Your circles</h3>
      <div id="my-circles"></div>
      <form id="open-form" class="inline">
        <input name="id" type="number" min="0" placeholder="Circle number" required />
        <button class="ghost">Open</button>
      </form>
    </section>

    <section class="card">
      <h3>Start a new circle</h3>
      <form id="create-form">
        <label>Name<input name="name" maxlength="40" placeholder="Family savings circle" /></label>
        <div class="row">
          <label>Amount per round<input name="amount" inputmode="decimal" placeholder="100" required /></label>
          <label>Round length (days)<input name="days" type="number" min="0" step="any" value="30" required /></label>
          <label>+ minutes<input name="minutes" type="number" min="0" value="0" title="Handy for demos" /></label>
        </div>
        <label>Token contract<input id="token" name="token" value="${DEFAULT_TOKEN}" required /></label>
        <label>Other members' addresses (one per line, in payout order after you)
          <textarea name="members" rows="4" placeholder="G…" required></textarea>
        </label>
        <p id="create-hint" class="muted"></p>
        <button type="submit">Create circle</button>
      </form>
    </section>
  </div>

  <section id="circle" class="card" hidden></section>

  <footer>
    Testnet demo · contract <a href="${EXPLORER}/contract/${CONTRACT_ID}" target="_blank" rel="noreferrer">${CONTRACT_ID ? short(CONTRACT_ID) : "not set"}</a>
  </footer>
  <div id="toasts"></div>
`;

$("#wallet").onclick = () => busy($("#wallet") as HTMLButtonElement, connect);
($("#create-form") as HTMLFormElement).onsubmit = createCircle;
($("#open-form") as HTMLFormElement).onsubmit = (e) => {
  e.preventDefault();
  const id = Number(new FormData(e.target as HTMLFormElement).get("id"));
  busy(null, () => openCircle(id));
};

renderWallet();
loadMyCircles().catch(() => {});
restoreWallet();
const m = location.hash.match(/^#circle-(\d+)$/);
if (m && CONTRACT_ID) busy(null, () => openCircle(Number(m[1])));
