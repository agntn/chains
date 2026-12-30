---
name: chains-identify
description: Narrow down possible networks for an unlabeled address with @agntn/chains. Use when the network is unknown or several chains appear to accept the same address.
compatibility: Node.js matching the package's engines.node range, with @agntn/chains installed in the project.
---

# An address with no network label

Run this as `identify.mjs` with Node. Copy the address as written, case and all.

```js
import { identify } from "@agntn/chains";

const address = "bc1qjvm9jkrjw9uvsn8905dwa6eau0guyc9laau03a";
const { matches, unchecked } = identify(address);
console.log("Candidates:", matches.map((chain) => chain.key).join(", "));
console.log("No validator:", unchecked.map((chain) => chain.key).join(", "));
```

Bitcoin shows up. Why not NEAR? That string also passes as a NEAR account name. So does `hello`. NEAR leaves plain names out of `identify()`.

Report all candidates. Keep unchecked networks separate. No matches? Say no registered validator claimed the address, not that it's invalid everywhere.

Even one match says nothing about activity or ownership. Ask for the intended network before choosing one. Once named, check it directly with `getChain(name).assertAddress(address)`, even if it wasn't listed.
