---
name: chains-lookup
description: Look up a blockchain by name, ticker or alias with @agntn/chains. Use for canonical keys, chain IDs, CAIP-2 identifiers, explorer URLs or a list of networks in one family.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# Which chain is `matic`?

Run this as `lookup.mjs` with Node. Replace `matic` with the supplied name. Keep the second line of output if the family matters.

```js
import { chains, create, getChain } from "@agntn/chains";

const network = getChain("matic");
console.log(network.key, network.chainId, network.caip2);
const family = chains().filter((key) => create(key).type === network.type);
console.log(family.join(", "));
```

Three names for Polygon? Almost. `polygon` is the registry key, `0x89` the chain ID and `eip155:137` the CAIP-2 identifier. Return the field the caller needs. Leave missing fields unknown.

A ticker alone can mislead. `eth` resolves to Ethereum, but other networks use ETH too. Ask which network the caller means if all they know is the fee token. Omitting the argument picks Ethereum.

`UnsupportedChainError`? Check `chains()` for available keys. For a label on a known built-in key, `metadata(key)` skips loading the registry. It doesn't resolve aliases or read custom registrations.
