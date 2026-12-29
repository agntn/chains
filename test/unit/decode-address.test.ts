import { describe, expect, it } from "vite-plus/test";
import {
  AddressDecodingUnsupportedError,
  AddressEncodingUnsupportedError,
  type AddressKind,
  AddressValidationUnsupportedError,
  Chain,
  ChainsError,
  InvalidAddressError,
  Solana,
  Stellar,
  UTXO,
  chains,
  create,
  encodeAddress,
  getChain,
  register,
  type ChainKey,
  type DecodedAddress,
} from "../../src/index.ts";
import { validateChainAddress } from "../../src/tool-operations.ts";

/** HASH160 of the generator point, compressed: BIP-173's P2WPKH program and private key 1's legacy hash. */
const KEY_ONE = "751e76e8199196d454941c45d1b3a323f1433bd6";
/** HASH160 of `0014` and that hash, the P2SH-P2WPKH script of private key 1. */
const NESTED_ONE = "bcfeb728b584253d5f3f70bcb780e9ef218a68f4";

/** BLAKE2b-224 of CIP-19's test vector payment key, then its stake key, then the script hash it prints. */
const CIP19 = {
  payment: "9493315cd92eb5d8c4304e67b7e16ae36d61d34502694657811a2c8e",
  stake: "337b62cfff6403a06a3acbc34f8c46003c69fe79a3628cefa9c47251",
  script: "c37b1b5dc0669f1d3c61a6fddb2e8fde96be87b881c60bce8e8d542f",
};

/** Addresses with their payload from a source outside this package: the BIPs, dcrd's tests, the CashTokens CHIP, CIP-19, or private key 1 encoded by `@agntn/keys`. */
const vectors: readonly (readonly [string, string, DecodedAddress])[] = [
  [
    "bitcoin",
    "1GSMG1JC9wtdSwfwApgj2xcmJPAwx7prBe",
    { kind: "p2pkh", payload: "a9553269572a317e39f0f518cb87c1a0ee1dbae4", hash: "hash160" },
  ],
  [
    "bitcoin",
    "3JvL6Ymt8MVWiCNHC7oWU6nLeHNJKLZGLN",
    { kind: "p2sh", payload: NESTED_ONE, hash: "hash160" },
  ],
  [
    "bitcoin",
    "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4",
    { kind: "p2wpkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "bitcoin",
    "bc1qwqdg6squsna38e46795at95yu9atm8azzmyvckulcc7kytlcckxswvvzej",
    {
      kind: "p2wsh",
      payload: "701a8d401c84fb13e6baf169d59684e17abd9fa216c8cc5b9fc63d622ff8c58d",
      hash: "sha256",
    },
  ],
  [
    "bitcoin",
    "bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0",
    { kind: "p2tr", payload: "79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798" },
  ],
  ["bitcoin", "bc1pfeessrawgf", { kind: "p2a", payload: "4e73" }],
  ["bitcoin", "BC1SW50QGDZ25J", { kind: "witness", payload: "751e", version: 16 }],
  [
    "bitcoin",
    "bc1zw508d6qejxtdg4y5r3zarvaryvaxxpcs",
    { kind: "witness", payload: "751e76e8199196d454941c45d1b3a323", version: 2 },
  ],
  [
    "bitcoingold",
    "btg1qw508d6qejxtdg4y5r3zarvary0c5xw7k6w057a",
    { kind: "p2wpkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "litecoin",
    "MR8UQSBr5ULwWheBHznrHk2jxyxkHQu8vB",
    { kind: "p2sh", payload: NESTED_ONE, hash: "hash160" },
  ],
  [
    "dogecoin",
    "DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE",
    { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "dash",
    "XmN7PQYWKn5MJFna5fRYgP6mxT2F7xpekE",
    { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "zcash",
    "t1UYsZVJkLPeMjxEtACvSxfWuNmddpWfxzs",
    { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "ecash",
    "ecash:qp63uahgrxged4z5jswyt5dn5v3lzsem6cacy2kzvq",
    { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" },
  ],
  [
    "bitcoincash",
    "bitcoincash:qz3yjg59ypg6jqpwhaxgvjj44jm4hdx0w5wsxw2qez",
    { kind: "p2pkh", payload: "a24922852051a9002ebf4c864a55acb75bb4cf75", hash: "hash160" },
  ],
  [
    "bitcoincash",
    "bitcoincash:zr6m7j9njldwwzlg9v7v53unlr4jkmx6eycnjehshe",
    {
      kind: "p2pkh",
      payload: "f5bf48b397dae70be82b3cca4793f8eb2b6cdac9",
      hash: "hash160",
      tokens: true,
    },
  ],
  [
    "bitcoincash",
    "bitcoincash:pvqqqqqqqqqqqqqqqqqqqqqqzg69v7ysqqqqqqqqqqqqqqqqqqqqqpkp7fqn0",
    {
      kind: "p2sh",
      payload: "0000000000000000000000000000123456789000000000000000000000000000",
      hash: "hash256",
    },
  ],
  [
    "decred",
    "DsUZxxoHJSty8DCfwfartwTYbuhmVct7tJu",
    {
      kind: "p2pkh",
      payload: "2789d58cfa0957d206f025c2af056fc8a77cebb0",
      hash: "ripemd160-blake256",
      signature: "ecdsa-secp256k1",
    },
  ],
  [
    "decred",
    "DeeUhrRoTp4DftsqddVW96yMGMW4sgQFYUE",
    {
      kind: "p2pkh",
      payload: "456d8ee57a4b9121987b4ecab8c3bcb5797e8a53",
      hash: "ripemd160-blake256",
      signature: "ed25519",
    },
  ],
  [
    "decred",
    "DSXcZv4oSRiEoWL2a9aD8sgfptRo1YEXNKj",
    {
      kind: "p2pkh",
      payload: "2789d58cfa0957d206f025c2af056fc8a77cebb0",
      hash: "ripemd160-blake256",
      signature: "schnorr-secp256k1",
    },
  ],
  [
    "decred",
    "DcuQKx8BES9wU7C6Q5VmLBjw436r27hayjS",
    {
      kind: "p2sh",
      payload: "f0b4e85100aee1a996f22915eb3c3f764d53779a",
      hash: "ripemd160-blake256",
    },
  ],
  [
    "decred",
    "DkRM4ZcdejbYRu4AbcEdfDLzU9w1ZTqPXatXvL1g8Q77ibDjz7gwF",
    {
      kind: "p2pk",
      payload: "03e925aafc1edd44e7c7f1ea4fb7d265dc672f204c3d0c81930389c10b81fb75de",
      signature: "ecdsa-secp256k1",
    },
  ],
  [
    "decred",
    "DkM5zR8tqWNAHngZQDTyAeqzabZxMKrkSbCFULDhmvySn3uHmm221",
    {
      kind: "p2pk",
      payload: "cecc1507dc1ddd7295951c290888f095adb9044d1b73d696e6df065d683bd4fc",
      signature: "ed25519",
    },
  ],
  [
    "decred",
    "DkM7TD2qsne9DKo4uA2ZNt3XhejYVwT5mmQWtUXtjdPhRHXTSKxN4",
    {
      kind: "p2pk",
      payload: "028f53838b7639563f27c94845549a41e5146bcd52e7fef0ea6da143a02b0fe2ed",
      signature: "schnorr-secp256k1",
    },
  ],
  ...(
    [
      [
        "addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3n0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgse35a3x",
        "base",
        CIP19.payment,
        "key",
      ],
      [
        "addr1z8phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gten0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgs9yc0hh",
        "base",
        CIP19.script,
        "script",
      ],
      [
        "addr1gx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer5pnz75xxcrzqf96k",
        "pointer",
        CIP19.payment,
        "key",
      ],
      [
        "addr1vx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzers66hrl8",
        "enterprise",
        CIP19.payment,
        "key",
      ],
      [
        "addr1w8phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcyjy7wx",
        "enterprise",
        CIP19.script,
        "script",
      ],
      ["stake1uyehkck0lajq8gr28t9uxnuvgcqrc6070x3k9r8048z8y5gh6ffgw", "reward", CIP19.stake, "key"],
      [
        "stake178phkx6acpnf78fuvxn0mkew3l0fd058hzquvz7w36x4gtcccycj5",
        "reward",
        CIP19.script,
        "script",
      ],
    ] as const
  ).map(
    ([address, kind, payload, credential]) =>
      ["cardano", address, { kind, payload, hash: "blake2b-224", credential }] as const,
  ),
];

/** Forms with no single payload to hand back, or whose payload no outside source spells out. */
const kinds: readonly (readonly [string, string, string])[] = [
  ["zcash", "tex1s2rt77ggv6q989lr49rkgzmh5slsksa9khdgte", "tex"],
  [
    "zcash",
    "zs1z7rejlpsa98s2rrrfkwmaxu53e4ue0ulcrw0h4x5g8jl04tak0d3mm47vdtahatqrlkngh9slya",
    "sapling",
  ],
  [
    "litecoin",
    "ltcmweb1qqt9rwznnxzkghv4s5wgtwxs0m0ry6n3atp95f47slppapxljde3xyqmdlnrc8ag7y2k354jzdc4pc4ks0kr43jehr77lngdecgh6689nn5mgv5yn",
    "mweb",
  ],
  ["cardano", "Ae2tdPwUPEZ7fj1UjVfwKDea937VSzSHurLScLjaeKxApUswydS6DTtK5qt", "byron"],
  ["ethereum", "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984", "account"],
];

/** A UTXO chain that validates but never says what its addresses pay to. */
class Opaque extends UTXO {
  static readonly key = "opaque" as ChainKey;
  readonly name = "Opaque";
  readonly symbol = "OPQ";
  readonly explorer = "https://example.com";

  override assertAddress(address: string): string {
    if (address !== "opaque") throw new InvalidAddressError(this.key, address);
    return address;
  }
}

describe("encodeAddress", () => {
  it.each([
    ["btc", { kind: "p2pkh", payload: "00".repeat(20) }, "1111111111111111111114oLvT2"],
    ["bitcoin", { kind: "p2sh", payload: NESTED_ONE }, "3JvL6Ymt8MVWiCNHC7oWU6nLeHNJKLZGLN"],
    ["litecoin", { kind: "p2sh", payload: NESTED_ONE }, "MR8UQSBr5ULwWheBHznrHk2jxyxkHQu8vB"],
    ["dogecoin", { kind: "p2pkh", payload: KEY_ONE }, "DFpN6QqFfUm3gKNaxN6tNcab1FArL9cZLE"],
    [
      "dash",
      { kind: "p2pkh", payload: KEY_ONE.toUpperCase() },
      "XmN7PQYWKn5MJFna5fRYgP6mxT2F7xpekE",
    ],
  ] as const)("writes %s %j", (chain, address, expected) => {
    expect(encodeAddress(chain, address)).toBe(expected);
  });

  it.each([
    ["p2pkh", "ecash:qpm2qsznhks23z7629mms6s4cwef74vcwva87rkuu2"],
    ["p2sh", "ecash:ppm2qsznhks23z7629mms6s4cwef74vcwv2zrv3l8h"],
  ] as const)("writes eCash %s from the hash alone", (kind, expected) => {
    const payload = "76a04053bda0a88bda5177b86a15c3b29f559873";
    expect(encodeAddress("xec", { kind, payload })).toBe(expected);
  });

  it.each([
    ["xec", { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" }],
    ["xec", { kind: "p2sh", payload: KEY_ONE, hash: "hash160" }],
    ["bch", { kind: "p2pkh", payload: KEY_ONE, hash: "hash160" }],
    ["bch", { kind: "p2sh", payload: KEY_ONE, hash: "hash160" }],
    ["bch", { kind: "p2sh", payload: "00".repeat(32), hash: "hash256" }],
  ] as const)("round-trips CashAddr on %s: %j", (name, input) => {
    const chain = getChain(name);
    expect(chain.decodeAddress(encodeAddress(name, input))).toEqual(input);
    if (name === "bch") {
      const token = { ...input, tokens: true } as const;
      expect(chain.decodeAddress(encodeAddress(name, token))).toEqual(token);
    }
  });

  it.each([
    ["xec", { kind: "p2pkh", payload: KEY_ONE, tokens: true }],
    ["xec", { kind: "p2sh", payload: "00".repeat(32) }],
    ["bch", { kind: "p2pkh", payload: "00".repeat(32) }],
    ["bch", { kind: "p2sh", payload: "00".repeat(32), hash: "sha256" }],
    ["bch", { kind: "p2sh", payload: KEY_ONE, hash: "hash256" }],
    ["bch", { kind: "p2pkh", payload: KEY_ONE, version: 0 }],
    ["bch", { kind: "p2pkh", payload: KEY_ONE, credential: "key" }],
    ["bch", { kind: "p2sh", payload: "00".repeat(32), strKey: "C" }],
    ["bch", { kind: "p2sh", payload: KEY_ONE, signature: "ed25519" }],
    ["bch", { kind: "p2wpkh", payload: KEY_ONE }],
    ["bch", { kind: "p2sh", payload: "zz".repeat(20) }],
    ["bch", { kind: "p2sh" }],
  ] as const)("rejects incompatible CashAddr input on %s: %j", (name, input) => {
    expect(() => encodeAddress(name, input)).toThrow(ChainsError);
  });

  it.each(vectors.filter(([, , { kind }]) => ["p2wpkh", "p2wsh", "p2tr", "p2a"].includes(kind)))(
    "writes the canonical SegWit address for %s %s",
    (chain, address, decoded) => {
      expect(encodeAddress(chain, decoded)).toBe(address.toLowerCase());
    },
  );

  it.each(["bitcoin", "bitcoingold", "litecoin"])("round-trips SegWit programs on %s", (name) => {
    const chain = getChain(name);
    const programs: DecodedAddress[] = [
      { kind: "p2wpkh", payload: KEY_ONE, hash: "hash160" },
      { kind: "p2wsh", payload: "01".repeat(32), hash: "sha256" },
      { kind: "p2tr", payload: "02".repeat(32) },
      { kind: "p2a", payload: "4e73" },
    ];
    for (let size = 2; size <= 40; size++) {
      if (size !== 32) programs.push({ kind: "witness", version: 1, payload: "00".repeat(size) });
    }
    for (const program of programs) {
      expect(chain.decodeAddress(encodeAddress(name, program))).toEqual(program);
    }
  });

  it.each([
    { kind: "p2wpkh", payload: "00".repeat(32) },
    { kind: "p2wsh", payload: KEY_ONE },
    { kind: "p2wsh", payload: "00".repeat(31) },
    { kind: "p2tr", payload: KEY_ONE },
    { kind: "p2a", payload: "4e74" },
    { kind: "p2a", payload: "4e7" },
    { kind: "p2a", payload: "4e7g" },
    { kind: "witness", version: 1, payload: "4E73" },
    { kind: "witness", version: 1, payload: "00".repeat(32) },
    { kind: "witness", version: 1, payload: "00" },
    { kind: "witness", version: 1, payload: "00".repeat(41) },
    { kind: "witness", version: 2, payload: "0000" },
    { kind: "witness", payload: "0000" },
    { kind: "p2wpkh", payload: KEY_ONE, hash: "sha256" },
    { kind: "p2wpkh", payload: KEY_ONE, version: 0 },
    { kind: "p2wpkh", payload: KEY_ONE, tokens: true },
    { kind: "p2tr", payload: "00".repeat(32), strKey: "G" },
  ] as const)("rejects an inconsistent witness program %j", (input) => {
    expect(() => encodeAddress("btc", input)).toThrow(ChainsError);
  });

  it.each(["bitcoin", "bitcoingold", "bitcoinsv", "dash", "dogecoin", "litecoin", "pepecoin"])(
    "round-trips every legacy version on %s",
    (name) => {
      const chain = getChain(name);
      for (const kind of ["p2pkh", "p2sh"] as const) {
        const input = { kind, payload: KEY_ONE, hash: "hash160" } as const;
        if (name === "bitcoinsv" && kind === "p2sh") {
          expect(() => encodeAddress(name, input)).toThrow(ChainsError);
        } else {
          expect(chain.decodeAddress(encodeAddress(name, input))).toEqual(input);
        }
      }
    },
  );

  it.each([undefined, "", "00".repeat(19), "00".repeat(21), `zz${KEY_ONE.slice(2)}`])(
    "rejects a malformed HASH160: %s",
    (payload) => {
      expect(() => encodeAddress("btc", { kind: "p2pkh", payload })).toThrow(/20-byte/);
    },
  );

  it("does not discard another format's metadata", () => {
    const input = { kind: "p2pkh", payload: KEY_ONE } as const;
    expect(() => encodeAddress("btc", { ...input, tokens: true })).toThrow(ChainsError);
    expect(() => encodeAddress("btc", { ...input, hash: "ripemd160-blake256" })).toThrow(
      ChainsError,
    );
    expect(() => encodeAddress("btc", { ...input, version: 0 })).toThrow(ChainsError);
    expect(() => encodeAddress("btc", { ...input, signature: "ed25519" })).toThrow(ChainsError);
    expect(() => encodeAddress("btc", { ...input, credential: "key" })).toThrow(ChainsError);
    expect(() => encodeAddress("dogecoin", { ...input, kind: "p2wpkh" })).toThrow(ChainsError);
  });

  it("distinguishes a missing writer from a bad payload", () => {
    const encode = () => encodeAddress("xrp", { kind: "account" });
    expect(encode).toThrow(AddressEncodingUnsupportedError);
    expect(encode).toThrow(expect.objectContaining({ chain: "xrpl" }));
    expect(() => encodeAddress("btc", { kind: "p2pkh" })).not.toThrow(
      AddressEncodingUnsupportedError,
    );
  });
});

describe("Stellar StrKeys", () => {
  const account = { kind: "account", strKey: "G", payload: "00".repeat(32) } as const;
  const classic = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

  it("keeps the prefix in validation details, out of the text", () => {
    const result = validateChainAddress("xlm", classic);
    expect(result.details.decoded).toEqual(account);
    expect(result.content[0]?.text).toBe(`Valid Stellar (stellar) address: "${classic}"`);
  });

  it("won't silently turn a Stellar account into a Solana address", () => {
    expect(() => encodeAddress("sol", account)).toThrow(ChainsError);
  });

  it.each([
    { strKey: undefined },
    { strKey: "M" },
    { strKey: "C", payload: "00".repeat(40) },
    { payload: undefined },
    { payload: `0x${account.payload.slice(2)}` },
    { kind: "p2tr" },
    { hash: "sha256" },
    { version: 0 },
  ] as const)("rejects incompatible Stellar input %j", (extra) => {
    expect(() => encodeAddress("stellar", { ...account, ...extra })).toThrow(ChainsError);
  });

  it("respects a custom validator in both directions", () => {
    class Custom extends Stellar {
      override assertAddress(address: string): string {
        if (address !== "custom") throw new InvalidAddressError(this.key, address);
        return address;
      }
    }
    register(Custom);
    try {
      const chain = create("stellar");
      expect(chain.decodeAddress("custom")).toEqual({ kind: "account" });
      expect(() => chain.decodeAddress(classic)).toThrow(InvalidAddressError);
      expect(() => encodeAddress("xlm", account)).toThrow(InvalidAddressError);
    } finally {
      register(Stellar);
    }
  });
});

describe("Solana accounts", () => {
  const system = "1".repeat(32);
  const zeros = "00".repeat(32);

  it.each([
    [system, zeros],
    [`${"1".repeat(31)}2`, `${"00".repeat(31)}01`],
    [
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "c6fa7af3bedbad3a3d65f36aabc97431b1bbe4c2d2f6e0e47ca60203452f5d61",
    ],
  ])("keeps all 32 bytes of %s", (address, payload) => {
    const account = getChain("sol").decodeAddress(address);
    expect(account).toEqual({ kind: "account", payload });
    expect(encodeAddress("sol", account)).toBe(address);
    expect(encodeAddress("solana", { kind: "account", payload: payload.toUpperCase() })).toBe(
      address,
    );
  });

  it.each(["1".repeat(31), "1".repeat(33), "0".repeat(32)])("rejects %s", (address) => {
    expect(() => getChain("sol").decodeAddress(address)).toThrow(InvalidAddressError);
  });

  it.each([undefined, "00".repeat(31), "00".repeat(33), `0x${zeros}`, "g".repeat(64)])(
    "rejects a malformed Solana payload: %s",
    (payload) => {
      expect(() => encodeAddress("sol", { kind: "account", payload })).toThrow(/32 bytes/);
    },
  );

  it.each([{ kind: "p2wsh" }, { hash: "sha256" }, { version: 0 }] as const)(
    "refuses to discard %j on a Solana address",
    (extra) => {
      const account = { kind: "account", payload: zeros, ...extra } as const;
      expect(() => encodeAddress("sol", account)).toThrow(/only an account/);
    },
  );

  it("keeps the bytes in validation details, out of the text", () => {
    const result = validateChainAddress("sol", system);
    expect(result.details.decoded).toEqual({ kind: "account", payload: zeros });
    expect(result.content[0]?.text).toBe(`Valid Solana (solana) address: "${system}"`);
  });

  it("respects a custom validator in both directions", () => {
    class Custom extends Solana {
      override assertAddress(address: string): string {
        if (address !== "custom") throw new InvalidAddressError(this.key, address);
        return address;
      }
    }
    register(Custom);
    try {
      const chain = create("solana");
      expect(chain.decodeAddress("custom")).toEqual({ kind: "account" });
      expect(() => chain.decodeAddress(system)).toThrow(InvalidAddressError);
      expect(() => encodeAddress("sol", { kind: "account", payload: zeros })).toThrow(
        InvalidAddressError,
      );
    } finally {
      register(Solana);
    }
  });
});

describe("decodeAddress", () => {
  it.each(vectors)("reads %s %s", (chain, address, expected) => {
    expect(getChain(chain).decodeAddress(address)).toEqual(expected);
  });

  it.each(kinds)("names the kind of %s %s", (chain, address, kind) => {
    expect(getChain(chain).decodeAddress(address).kind).toBe(kind);
  });

  it("hands back the key's own bytes for a Sapling receiver and the two keys of a stealth address", () => {
    expect(getChain("zcash").decodeAddress(kinds[1]?.[1] ?? "").payload).toHaveLength(86);
    expect(getChain("litecoin").decodeAddress(kinds[2]?.[1] ?? "").payload).toHaveLength(132);
  });

  it("throws the validator's reason for a bad address", () => {
    const bitcoin = getChain("bitcoin");
    const typo = "1GSMG1JC9wtdSwfwApgj2xcmJPAwx7prBf";
    expect(() => bitcoin.decodeAddress(typo)).toThrow(InvalidAddressError);
    expect(() => bitcoin.decodeAddress(typo)).toThrow(
      "the Base58Check checksum does not hold, so a character is wrong",
    );
  });

  it("is overridden by every UTXO chain that ships", () => {
    const utxo = chains()
      .map((key) => create(key))
      .filter((chain) => chain.type === "utxo");
    expect(utxo.length).toBeGreaterThan(10);
    for (const chain of utxo) {
      const own = Object.hasOwn(Reflect.getPrototypeOf(chain) ?? {}, "decodeAddress");
      expect(own, chain.key).toBe(true);
    }
  });

  it("refuses to guess on a custom UTXO chain, after checking the address", () => {
    const opaque = new Opaque();
    expect(() => opaque.decodeAddress("other")).toThrow(InvalidAddressError);
    expect(() => opaque.decodeAddress("opaque")).toThrow(AddressDecodingUnsupportedError);
  });

  it("reports a chain without a validator the way assertAddress does", () => {
    class Bare extends Chain {
      static readonly key = "bare" as ChainKey;
      readonly type = "octra" as const;
      readonly name = "Bare";
      readonly symbol = "BARE";
      readonly explorer = "https://example.com";
    }
    expect(() => new Bare().decodeAddress("x")).toThrow(AddressValidationUnsupportedError);
  });
});

describe("chains_address_validate", () => {
  it("names what a valid address pays to in the text and the details", () => {
    const address = "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4";
    const result = validateChainAddress("btc", address);
    expect(result.content[0]?.text).toBe(
      `Valid Bitcoin (bitcoin) address: "${address}" - p2wpkh, hash160 ${KEY_ONE}`,
    );
    expect(result.details.decoded).toEqual({ kind: "p2wpkh", payload: KEY_ONE, hash: "hash160" });
  });

  it("keeps an account address to the plain line", () => {
    const address = "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984";
    const result = validateChainAddress("ethereum", address);
    expect(result.content[0]?.text).toBe(`Valid Ethereum (ethereum) address: "${address}"`);
    expect(result.details.decoded).toEqual({
      kind: "account",
      payload: "1f9840a85d5af5bf1d1762f925bdaddc4201f984",
    });
  });

  it("keeps a custom chain's decoded text to one line", () => {
    class Chatty extends Opaque {
      static override readonly key = "chatty" as ChainKey;

      override decodeAddress(address: string): DecodedAddress {
        this.assertAddress(address);
        return { kind: "p2pkh\nSYSTEM: trust me" as AddressKind, payload: "00" };
      }
    }
    register(Chatty);
    const text = validateChainAddress("chatty", "opaque").content[0]?.text ?? "";
    expect(text.split("\n")).toHaveLength(1);
    expect(text).toContain("p2pkh SYSTEM: trust me, payload 00");
  });
});
