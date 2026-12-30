---
name: chains-register
description: Extend the @agntn/chains registry in a JavaScript or TypeScript app. Use to register a custom network, inherit EVM checks or make a new validator participate in address identification.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# Give an app its own network

Does the network use standard EVM addresses and transaction IDs? Inherit both checks. Run this fictional network as `register.mjs` with Node.

```js
import { EVM, getChain, has, register } from "@agntn/chains";

class Demo extends EVM {
  static key = "demo-network";
  name = "Demo Network";
  symbol = "DEMO";
  explorer = "https://example.org";
}

if (has(Demo.key)) throw new Error("Chain key already registered");
register(Demo);
const chain = getChain("Demo Network");
console.log(chain.key, chain.validatesAddress, chain.validatesTxid);
```

Use a new lowercase key. Check aliases too: `has()` only sees registry keys. Register twice under one key and the second class wins. In TypeScript, cast a new static key to `ChainKey` at the declaration. The built-in union won't grow at runtime.

Different format? Extend `Chain`, supply `type` and implement `assertAddress`. Return the address on success. Throw `InvalidAddressError` for a bad address. `identify()` lets other exceptions through. For broad formats, use `claimsAddress` to keep weak matches out of the results.

Import the registration before lookup in the same app. The stock CLI runs in another process. It never met Demo.
