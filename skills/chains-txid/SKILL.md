---
name: chains-txid
description: Check a transaction ID against a named network's format with @agntn/chains. Use for a rejected txid, a missing hash prefix or a Solana transaction signature of uncertain length.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# Does this transaction ID fit?

Run this as `txid.mjs` with Node. The example makes up a hash. No transaction required.

```js
import { getChain } from "@agntn/chains";

const chain = getChain("eth");
const txid = "0x" + "ab".repeat(32);
console.log(chain.key, chain.assertTxid(txid));
```

Ethereum accepts it. Confirmed? No one even asked a node.

Use the supplied network and the original ID. Keep the prefix and case. Don't add `0x` to make a failed check pass. A Solana transaction signature can vary in length, so let the validator decode it.

Report the network and the format result. For `InvalidTxidError`, include `reason` when present. `TxidValidationUnsupportedError` means the check isn't available. To check inclusion or confirmations, look up the transaction on that network instead.
