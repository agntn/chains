---
name: chains-codec
description: Decode an address into its kind and payload or encode an address from those parts with @agntn/chains. Use for a Bitcoin script type, a HASH160 payload or EIP-55 casing.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# What does this address pay to?

Run this as `codec.mjs` with Node. Keep the chain fixed in both directions.

```js
import { encodeAddress, getChain } from "@agntn/chains";

const chain = getChain("btc");
const parts = chain.decodeAddress("1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2");
console.log(parts.kind, parts.payload);
console.log(encodeAddress(chain.key, parts));
```

This one pays to a public key hash (`p2pkh`). Already have the hash? Pass `{ kind: "p2pkh", payload }` with 40 hex digits for Bitcoin. The same bytes with `p2sh` mean a script hash. Don't guess the kind from the length.

Keep the full decoded object, including any flags. Compare decoded parts after encoding. The spelling can change: Ethereum writes a lowercase account back with its EIP-55 checksum.

Some decoders return only `kind`. Don't invent a payload. `AddressDecodingUnsupportedError` and `AddressEncodingUnsupportedError` mean that direction isn't available on this chain. A different address won't add a writer.
