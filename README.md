# Z-none — one vote, one proof, one Zcash memo

**Zcash Build Weekend Kazakhstan · Category VI · Developer Tools & Infrastructure**

A local codec and test lab for Zcash developers. Encode a binary ballot plus a Semaphore v4 membership proof in 358 bytes, round-trip a 512-byte memo through actual Orchard note encryption, then test what your publication policy reveals.

**For wallet and app developers:** `node qk.mjs` turns a Semaphore ballot into a [ZIP 321](https://zips.z.cash/zip-0321) payment request that any shielded wallet can send, and checks a memo copied back out of a wallet. See [Use with a real wallet](#use-with-a-real-wallet).

[![CI](https://github.com/PROsecutor-DSB/z-none/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/PROsecutor-DSB/z-none/actions/workflows/test.yml)

[![Watch the 100-second demo (H.264, 1600×900, English captions)](docs/video-poster.jpg)](https://github.com/PROsecutor-DSB/z-none/raw/main/Z-none_Demo.mp4)

[Watch the 100-second demo](https://github.com/PROsecutor-DSB/z-none/raw/main/Z-none_Demo.mp4) (if GitHub shows a file page, choose **Download raw file**) · [Sample verification results](./verification.json)

### Screenshots of the working project

| Orchard round trip, two approvals | 21 checks after decryption |
|---|---|
| ![Z-none lab: a 358-byte QK ballot inside a 512-byte memo, round-tripped through Orchard note encryption, review opened](docs/lab.png) | ![All 21 checks passed in a live run: wrong viewing key, damaged ciphertext, replay and changed vote rejected](docs/checks.png) |
| **Timing model: immediate release leaves 3 of 28 pairs** | **`npm test` in a terminal** |
| ![Players 2 and 4 approve; immediate release narrows the observer to 3 pairs and exposes player 4](docs/timing.png) | ![npm test: CLOSED then OPEN, 21 checks each, then 9 CLI checks](docs/terminal-test.png) |

**Developer CLI:** a fresh ballot is verified and exported as a ZIP 321 request.

![qk.mjs sample, verify and uri output](docs/terminal-cli.png)

## 1. Team

- **Daniyar Shadykhan** — Project lead and product design. Defined the privacy problem, prioritized the use of zero-knowledge proofs and encryption, and directed the demonstration and pitch structure.

**Provenance.** Z-none (Зенон) builds on the earlier QOS KILT concept and local experiments with an eight-member quorum, Semaphore, SQLite and a release-time model. The hackathon edition focuses on the QK binary memo codec, a Rust Orchard note harness, verification of the recovered ballots, application checks and a release-policy UI. The original model used a local registration placeholder. This edition carries the actual proof and vote inside an Orchard memo. The demo roster remains synthetic. Under Daniyar’s direction, OpenAI Codex generated the implementation, interface, documentation, automated checks and demo materials. Codex also ran the local tests. The video uses synthetic English narration over captured application states. The name and closing caption were updated for Z-none. The click illustrates the separate timing model. No custom cryptographic primitive is claimed.

## 2. Project description

**What to reproduce.** Run `npm test` on Node.js 22.13 or newer (tested on 22.23 and 24.24) after installing the dependencies below. The expected decisions are CLOSED with one approval, then OPEN with two, across the same 21 checks per run. To inspect the timing effect in the browser, use `npm start`, select **03 / Timing** and keep players 2 and 4. Toggle between immediate release and the last slot. The number of possible pairs changes from 3 to 28. This model is separate from local proof verification.

A student club wants at least two members to request an independent review without showing individual votes to the public. Eight synthetic credentials each submit one ballot. A typical JSON proof in this fixture exceeds the memo capacity. Dropping the proof would remove the evidence of membership. Our fixed-width codec keeps the proof and the fields a verifier needs. It also gives wallet and app developers repeatable, negative test cases without spending funds.

The timing tab asks a separate question. If two of eight people approve and the result is published immediately, the time of the click identifies one supporter. Select players 2 and 4. Change the publication rule. Three, six, fifteen or twenty-eight pairs remain consistent with the same votes. The test assumes a known order, exactly two approvals and a time-only observer.

## 3. Zcash integration

- **Zcash-specific work.** QK v1 is the original format name, retained for byte compatibility. It encodes a ballot as binary memo data following [ZIP 302](https://zips.z.cash/zip-0302). Our header and field layout are an application convention. QK is not a proposed consensus change. The memo is always 512 bytes.
- **Orchard.** The Rust harness uses [orchard](https://crates.io/crates/orchard/0.17.0) and [zcash_note_encryption](https://crates.io/crates/zcash_note_encryption/0.5.1). It makes local zero-value Orchard V2 note fixtures with a synthetic action context and an ephemeral recipient. It encrypts the note plaintext, checks decryption with the intended incoming viewing key, and checks rejection with an unrelated viewing key and with modified ciphertext. The 580-byte note ciphertext includes more than the memo. It is not a transaction. No wallet service, funded account or network is needed.
- **Application.** After decryption, the recovered memo is decoded, checked against the pinned group root, depth and round scope, and verified using [Semaphore v4](https://docs.semaphore.pse.dev/guides/proofs). SQLite counts one accepted nullifier per credential in this isolated round. Each proposal has a fresh scope. The local app decides when and whether to open a review.
- **Trust boundary.** The receiver can read every ballot. The host runs all simulated roles and can associate identities and answers. The UI deliberately shows synthetic inputs and test diagnostics. In the timing example, outsiders see only the release time. Zcash note encryption does not enforce eligibility, prevent duplicate application votes, or hide application timing.

### QK v1 encoding

All integer fields are unsigned and big-endian. Offsets are zero-based. The codec targets the eight packed proof fields returned by the pinned Semaphore JS package.

| Byte range | Bytes | Contents |
|---|---:|---|
| 0–5 | 6 | FF, ASCII QK, version 01, depth, vote 00 or 01 |
| 6–37 | 32 | Merkle root |
| 38–69 | 32 | Scope |
| 70–101 | 32 | Semaphore nullifier |
| 102–357 | 256 | Eight packed proof values, in library order |
| 358–511 | 154 | Required zero padding |

The prefix FF signals application data. The 358-byte count includes that prefix. Never treat a parsed ballot as verified until checking the proof, context and duplicate state.

## 4. Installation

Use **Node.js 22.13 or newer** (tested on 22.23 and 24.24) and npm. No Rust toolchain is required for the normal path. From this directory run the following command.

```sh
npm ci --ignore-scripts --no-audit --no-fund
```

Internet is needed for the initial npm install. Allow about 500 MB of disk space for the dependency tree, including the Semaphore proving artifacts. Node WASI and SQLite may print experimental warnings. The supplied WASI module is compiled from the source under orchard/. The bundled module uses a generic build path for Rust dependency diagnostics. It receives only test memo bytes through standard input. No wallet secrets are required. No environment variables or API keys are used.

## 5. Running the project

```sh
npm start
```

Open http://127.0.0.1:8787/ on the same computer. Use **Run locally**, **Inspect checks** and **Explore timing**. The server accepts one test round at a time. Stop with Ctrl+C. Do not open index.html directly.

For a headless run, use the following commands.

```sh
node demo.mjs 1
node demo.mjs 2
```

To reuse the codec from another Node module, pass a Semaphore v4 proof whose message is 0 or 1. The receiving application supplies a trusted context. In a persistent app, record the tag atomically with the round ID before counting a successful result.

```js
import { encodeBallot, checkedBallot } from './ballot.mjs'
import { orchardLoopback } from './orchard/local.mjs'

export async function localTest(proof, trustedRound) {
  const memo = encodeBallot(proof)
  const [output] = orchardLoopback([memo])
  return checkedBallot(output.bytes, trustedRound)
  // trustedRound = { root: decimalString, scope: decimalString, depth: 3 }
}
```

### Use with a real wallet

`qk.mjs` is an offline command line. It never holds keys and never contacts the network.

```sh
node qk.mjs sample --approve --out qk-sample      # one synthetic ballot: qk-sample/memo.hex + round.json
node qk.mjs uri <your shielded or unified testnet address> qk-sample/memo.hex --amount 0.0001
# -> zcash:<address>?amount=0.0001&memo=<base64url>  (open or paste into a ZIP 321 wallet)
node qk.mjs decode <memo hex from the wallet>     # fields only, no trust
node qk.mjs verify <memo hex from the wallet> qk-sample/round.json   # exit 0 only if format, context and proof pass
```

The URI drops the zero padding; the wallet pads the memo back to 512 bytes, which is the exact QK layout. `decode` and `verify` accept either the full 512-byte hex or the bytes before the padding, as wallets show binary memos. Transparent recipients are refused because they cannot carry a memo. We did not broadcast such a transaction during the event, so no txid is claimed here.

The optional Rust rebuild uses a locked dependency tree. Tested with Rust 1.100.1 and 1.97.0 on Linux. A rebuild in another folder passes the same 21 checks; its bytes may differ from the supplied module because of embedded build paths.

```sh
rustup target add wasm32-wasip1
cd orchard
cargo build --release --locked --target wasm32-wasip1
cp target/wasm32-wasip1/release/qk-orchard.wasm ./qk-orchard.wasm
cd ..
```

See orchard/THIRD-PARTY.txt for dependency notices. npm package licenses are distributed in the installed packages. The supplied demo uses the standard libraries as dependencies.

## 6. Testing

```sh
npm test
```

Expected results are **CLOSED** with one approval, then **OPEN** with two, then 9 CLI checks (sample, decode, verify, ZIP 321 URI, wallet padding, transparent address refused, short memo rejected). Each run reports 21 checks, including a byte-for-byte Orchard memo round trip, exact recovered proof fields, wrong recipient, damaged ciphertext, altered vote, changed roster, wrong round, replay, fresh proof using the same credential, missing ballot and a closed-round retry. The final check exercises four disclosure policies across 28 pairs. A failed check returns a nonzero exit code. Each run creates new random test inputs. Byte prefixes, JSON lengths and timings will vary.

A [sample local verification report](verification.json) records two separate runs through the local HTTP interface with synthetic data on Node.js 24.24.0. Its timings are illustrative. Run the tests above to generate fresh results.

The reusable functions live in ballot.mjs and policy.mjs. The developer CLI lives in qk.mjs and its checks in cli-test.mjs. The Orchard bridge lives in orchard/. The test harness and counting rules live in demo.mjs. The UI is in index.html and lab.mjs.

## 7. Project limitations

- `qk.mjs uri` only formats a payment request; sending it is up to the wallet. No testnet transaction was broadcast for this submission.
- No transaction construction, proof of an Orchard spend, wallet sync, block inclusion, fees, consensus checks or testnet broadcast. Our fixture uses real note encryption with a synthetic action context. It is not a complete Orchard action.
- One computer simulates all parties. We do not ensure one credential per human, prevent coercion or protect against a compromised host. The trust model presumes a fixed roster and accepted local round context.
- The recipient sees the vote. No end-to-end verifiable tally or privacy from the tally operator is claimed. No claim is made about sender anonymity or wallet metadata on a network.
- All eight valid messages are required for a final tally. One missing ballot prevents a decision. The demo uses an in-memory database for one process. Restart recovery is outside its scope.
- Only logical release slots are modeled. There is no physical lock or guarantee of constant elapsed time. The displayed review decision and timing model are separate experiments.
- Experimental code with synthetic inputs only. No independent security review. Do not use this for funds or a binding election.
