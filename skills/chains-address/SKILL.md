---
name: chains-address
description: Check an address against a named blockchain with @agntn/chains. Use when the network is given as an alias like matic or the same address seems to fit several networks.
compatibility: Node.js 26 or newer with @agntn/chains installed in the project.
---

# Which network accepts this address?

Get the network from the sender or the withdrawal form. Don't pass a missing network to `getChain()`: that picks Ethereum.

Run `node --input-type=module` with the following code on stdin. The last line is just for comparison.

```js
import { getChain } from "@agntn/chains";

const chain = getChain("matic");
const address = "0x1111111111111111111111111111111111111111";
console.log(chain.key, chain.assertAddress(address));
console.log(getChain("eth").assertAddress(address));
```

`matic` resolves to `polygon`. Ethereum accepts the very same address. Two passes. Which network did the sender mean? The address can't tell us.

For a real check, drop the last line. Replace `matic` with the supplied network and preserve the address casing. Report the canonical key and whether the format passed. No network? Ask for it.

`UnsupportedChainError` means the name didn't resolve. `InvalidAddressError` means the address failed the selected chain's check. If `AddressValidationUnsupportedError` comes back, the library has no check for that chain. Don't report the address as invalid.
