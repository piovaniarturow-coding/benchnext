# Commercial licensing

## Operator

- **Personal** grants indefinite personal use under the software terms. Choose **Business** whenever using BenchNext for work, including as a sole trader.
- **Business** starts one 30-day evaluation. The exact expiry is visible in **Settings → License**. After expiry, paid-only operations are disabled on the server. Access to existing batch data, batch JSON export and activation remains available.
- Use **Copy activation request** and send that request to the issuer. It contains the workspace ID and the organization name. Paste the returned grant into **Commercial activation code** and activate.
- Each installation has its own workspace identity. Preserve the existing data directory and issuer verification key during migration. Contact the issuer for a reissued code if the workspace identity changes.

## Issuer setup

Generate Ed25519 keys on a trusted machine.

```sh
node tools/bench-license.mjs keygen --dir /secure/offline/bench-issuer
```

Distribute only `issuer-public.pem`. Configure BenchNext with `BENCH_LICENSE_PUBLIC_KEY_FILE` pointing to that file on the server and restart. Keep the private key offline under the issuer's control with an encrypted backup. Authenticating a token requires the public key, exact workspace identity and a valid term.

For a sale agreed outside BenchNext, save the customer's request as `activation.json`. Issue a dated or perpetual grant.

```sh
node tools/bench-license.mjs issue --key /secure/offline/bench-issuer/issuer-private.pem \
  --request activation.json --expires 2027-12-31
```

The example grant expires at the end of that date in UTC. Use `--perpetual` instead of `--expires` when the sale allows indefinite commercial use. Return the printed code privately to the customer. Before changing issuer keys, arrange replacement grants for workspaces with active licenses.

## Product boundaries

This release uses offline verification. It does not provide payment processing, central organization identity, remote revocation, activation telemetry or control over a customer who can modify a self-hosted installation. The trial and personal/commercial selection are enforced by the standard server and governed by the license terms. The terms grant one trial per commercial user even if a clean reinstall or modification can reset local state.

Before offering BenchNext commercially, identify the licensor and purchase channel, confirm the distribution rights, and have the supplied license terms reviewed for your sales jurisdictions. The source package is distributed under those terms.
