---
name: chains-address
description: Validate a wallet or payout address for a specified network with @agntn/chains. Use to check a checksum, diagnose a rejected address or verify the format against an alias like matic.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# Does the address fit the chosen network?

Get the network from the sender or the withdrawal form. Don't pass a missing network to `getChain()`: that picks Ethereum.

Run this as `address.mjs` with Node. The last line is just for comparison.

```js
import { getChain } from "@agntn/chains";

const chain = getChain("matic");
const address = "0x1111111111111111111111111111111111111111";
console.log(chain.key, chain.assertAddress(address));
console.log(getChain("eth").assertAddress(address));
```

`matic` resolves to `polygon`. Ethereum accepts the very same address. Two passes. Which network did the sender mean? The address can't tell us.

For a real check, drop the last line. Replace `matic` with the supplied network and preserve the address casing. Report the canonical key and whether the format passed. No network? Ask for it.

`UnsupportedChainError` means the name didn't resolve. For `InvalidAddressError`, report `reason` when present. Don't lowercase a failed mixed-case EVM address: that discards the checksum. `AddressValidationUnsupportedError` means there's no validator, not that the address failed.
