# MINE: site + pool API

Mine SOL in your browser. Keep it in a quantum-safe vault.
Static pages + Vercel Node functions. No build step, no dependencies.

## Pages
- `/` the gate ("the drop"): a WebGL2 raymarched mine rendered as live ASCII (`assets/js/drop.js`). A cart ride down the tunnel into a cavern with a gold geode; hold anywhere to mine it with real SHA-256 in workers; the buttons dive into the geode and open the next page. Falls back to the 2D shaft without WebGL2.
- `/descent` the main home: shaft hero, live SHA-256 stream, device test, fee carts, Ed25519 vs Winternitz, Q-Day countdown, live pool
- `/mine` the miner: CPU Web Workers + WebGPU shader (`assets/js/gpu.js`, self-tested against the CPU), challenge/proof loop, proof log
- `/vault` Winternitz vault: Keccak WOTS keys in the browser, vault address (program address under EvB3…akZDn), key file, balance, one-time close signature, self-test
- `/rig` device test: 1…N CPU threads and the GPU, measured; saves the best setting for the miner
- `/pool` rate, miners, proofs, last 60 windows, leaders, latest proofs, your rank
- `/proofs` latest accepted proofs + an independent checker (WebCrypto SHA-256); miner log rows link to it
- `/docs` everything, with the exact math; `404.html`

## API (`api/`)
- `POST /api/challenge {wallet, bits?}` signed, stateless challenge (HMAC), 10 min, target fixed at issue (24–40 bits)
- `POST /api/proof {token, nonce}` re-hashes, checks the target, dedupes, credits 2^target to the wallet's 60 s window
- `GET /api/pool` windows, rate, miners, leaders (last 60 windows)
- `GET /api/vault?address=` balance + owner from mainnet; `GET /api/holdings?owner=` SOL + tokens

## Run locally
    node dev/server.cjs 8877      # http://localhost:8877  (memory store, random secret)

## Deploy (Vercel)
1. New project from this folder (Framework: Other, no build command).
2. Environment variables, never committed:
   - `MINE_SECRET` (optional): 64 hex chars that sign challenges. Without it, the pool makes its own secret on first use and keeps it in Redis (`mine:secret`), so every instance signs with the same one.
   - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`: required in production (serverless memory does not persist). Free Upstash Redis works.
   - `RPC_URL`: a keyed Solana RPC (Helius etc.) for the vault and holdings reads. Public RPCs rate-limit.
   - `MINE_MIN_BITS` (optional, default 24).
3. In every page head, make `og:image` absolute: `https://<your-domain>/og.jpg`.

## At launch
- `assets/js/core.js` → `CONFIG.ca` (mint) and `CONFIG.x` (handle). The CA pill and the 100,000 $MINE holding check appear.
- Env `MINE_CA` = the mint. The pool flips from pre-launch to live.
- Bump `?v=1` on changed css/js.

## Not built yet (on purpose, stated on the site)
- The payout sender: the work ledger per wallet per window is live; paying 80% of each window's fees in SOL needs the reward wallet (key in env, never in the repo) and a per-minute job.
- Sending vault open/close transactions from the page: the page produces the signed close data; building the transaction needs one mainnet simulation against the program's account order first.
