import { describe, expect, it } from "vite-plus/test";
import {
  Celestia,
  ChainsError,
  Cosmos,
  CosmosSDK,
  InvalidAddressError,
  InvalidTxidError,
  Osmosis,
  create,
  encodeAddress,
  getChain,
  identify,
  register,
} from "../../src/index.ts";
import { validateChainAddress, validateChainTxid } from "../../src/tool-operations.ts";

/* The BIP39 test words abandon…about at m/44'/118'/0'/0/0, derived by @agntn/keys. */
const derived = "cosmos19rl4cm2hmr8afy4kldpxz3fka4jguq0auqdal4";

/* Sender of a MsgSend at height 34026315, read through rest.cosmos.directory on 2026-11-24. */
const sender = "cosmos1f7qvypfaee56km5rp8lvay4f0saq9xn4neeq4p";
const senderHex = "4f80c2053dce69ab6e8309fece92a97c3a029a75";

/* The Hub's fee_collector module account, 20 bytes cut from SHA-256 of its name. */
const feeCollector = "cosmos17xpfvakm2amg962yls6f84z3kell8c5lserqta";

/* A CosmWasm contract under code 1, 32 bytes, from the same REST endpoint. */
const contract = "cosmos1cp28gxjul0eht3axzdd5npxq7zqzy07r9y36rnsdf3r4s2g6d8hszw5k3s";
const contractHex = "c054741a5cfbf375c7a6135b4984c0f080223fc32923a1ce0d4c4758291a69ef";

/* The validator operator of MsgDelegate 74573FF8… at height 34026314. */
const validator = "cosmosvaloper15gyzcp2kas2yntv9k3p0zm4k8y6e89ecmkeqee";

const cosmos = create("cosmos");

describe("Cosmos SDK accounts", () => {
  it.each([
    {
      key: "osmosis",
      symbol: "OSMO",
      chainClass: Osmosis,
      caip2: "cosmos:osmosis-1",
      account: "osmo1f7qvypfaee56km5rp8lvay4f0saq9xn4mz2srn",
      long: "osmo1cp28gxjul0eht3axzdd5npxq7zqzy07r9y36rnsdf3r4s2g6d8hshnvwxk",
    },
    {
      key: "celestia",
      symbol: "TIA",
      chainClass: Celestia,
      caip2: "cosmos:celestia",
      account: "celestia1f7qvypfaee56km5rp8lvay4f0saq9xn4zngs0v",
      long: "celestia1cp28gxjul0eht3axzdd5npxq7zqzy07r9y36rnsdf3r4s2g6d8hs4azv5m",
    },
  ])(
    "recognizes $key by prefix and checksum",
    ({ key, symbol, chainClass, caip2, account, long }) => {
      const chain = getChain(symbol);
      expect(chain).toBeInstanceOf(chainClass);
      expect(chain).toBeInstanceOf(CosmosSDK);
      expect(chain).toMatchObject({ key, symbol, type: "cosmos", caip2, bip44: 118 });
      expect(encodeAddress(symbol, cosmos.decodeAddress(sender))).toBe(account);
      expect(encodeAddress(symbol, cosmos.decodeAddress(contract))).toBe(long);
      for (const address of [account, long, account.toUpperCase()]) {
        const payload = address === long ? contractHex : senderHex;
        expect(chain.decodeAddress(address)).toEqual({ kind: "account", payload });
        expect(identify(address).matches.map((match) => match.key)).toEqual([key]);
      }
      expect(() => chain.assertAddress(sender)).toThrow(InvalidAddressError);
      const swapped = account.slice(0, -6) + sender.slice(-6);
      expect(identify(swapped).matches).toEqual([]);
      expect(validateChainAddress(key, swapped).content[0]?.text).toContain("Bech32 checksum");
      expect(validateChainTxid(symbol, "ab".repeat(32)).details.valid).toBe(true);
      expect(() => chain.assertTxid("0x" + "ab".repeat(32))).toThrow(InvalidTxidError);
    },
  );
});

describe("Cosmos SDK encoding", () => {
  it.each([
    [sender, senderHex],
    [contract, contractHex],
    ["cosmos1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnrql8a", "00".repeat(20)],
  ])("keeps every byte of %s and writes lowercase Bech32", (address, payload) => {
    const decoded = cosmos.decodeAddress(address.toUpperCase());
    expect(decoded).toEqual({ kind: "account", payload });
    expect(encodeAddress("atom", { ...decoded, payload: payload.toUpperCase() })).toBe(address);
  });

  it.each([
    { payload: undefined },
    { payload: "00".repeat(19) },
    { payload: "00".repeat(21) },
    { payload: "00".repeat(31) },
    { payload: "00".repeat(33) },
    { payload: `0x${senderHex.slice(2)}` },
    { payload: `${senderHex.slice(1)}z` },
    { kind: "p2pkh" },
    { hash: "hash160" },
    { strKey: "G" },
    { version: 0 },
  ] as const)("refuses incompatible account data %j", (extra) => {
    expect(() => encodeAddress("atom", { kind: "account", payload: senderHex, ...extra })).toThrow(
      ChainsError,
    );
  });

  it("respects a custom validator in both directions", () => {
    class Custom extends Cosmos {
      override assertAddress(address: string): string {
        if (address !== "custom") throw new InvalidAddressError(this.key, address);
        return address;
      }
    }
    register(Custom);
    try {
      const chain = create("cosmos");
      expect(chain.decodeAddress("custom")).toEqual({ kind: "account" });
      expect(() => chain.decodeAddress(sender)).toThrow(InvalidAddressError);
      expect(() => encodeAddress("atom", cosmos.decodeAddress(sender))).toThrow(
        InvalidAddressError,
      );
    } finally {
      register(Cosmos);
    }
  });
});

describe("Cosmos Hub address validation", () => {
  it("accepts key, module and contract accounts, in one case either way", () => {
    for (const address of [derived, sender, feeCollector, contract, sender.toUpperCase()]) {
      expect(cosmos.assertAddress(address), address).toBe(address);
    }
  });

  it.each([
    [validator, "does not start with cosmos1"],
    /* The sender's key hash under Osmosis' prefix, built with encodings. */
    ["osmo1f7qvypfaee56km5rp8lvay4f0saq9xn4mz2srn", "does not start with cosmos1"],
    /* The sender's hash a byte longer, then shorter, checksums valid, built with encodings. */
    ["cosmos1f7qvypfaee56km5rp8lvay4f0saq9xn4qqcc6clv", "decodes to 21 bytes, not 20 or 32"],
    ["cosmos1f7qvypfaee56km5rp8lvay4f0saq9xsmqv0wt", "decodes to 19 bytes, not 20 or 32"],
    /* The contract with a padding bit set in its last digit, Bech32 checksum valid. */
    [
      "cosmos1cp28gxjul0eht3axzdd5npxq7zqzy07r9y36rnsdf3r4s2g6d8h3lcqrvz",
      "digits that do not pack into whole bytes with zero padding",
    ],
    /* The sender under a Bech32m checksum, which the SDK never writes. */
    [
      "cosmos1f7qvypfaee56km5rp8lvay4f0saq9xn4x9fvsr",
      "the Bech32 checksum does not hold, so a character is wrong",
    ],
    [sender.slice(0, -1) + "q", "the Bech32 checksum does not hold, so a character is wrong"],
    ["C" + sender.slice(1), "upper and lower case mixed, which Bech32 forbids"],
    [
      "cosmos1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqp8r8ng8",
      "digits that do not pack into whole bytes with zero padding; the Bech32 checksum does not hold, so a character is wrong",
    ],
    [
      "cosmos1" + "q".repeat(59),
      "59 characters after cosmos1, more than the 58 this format writes",
    ],
  ])("says why %s fails", (address, reason) => {
    expect(() => cosmos.assertAddress(address)).toThrow(InvalidAddressError);
    expect(() => cosmos.assertAddress(address)).toThrow(
      expect.objectContaining({ chain: "cosmos", reason }),
    );
    expect(() => cosmos.decodeAddress(address)).toThrow(
      expect.objectContaining({ chain: "cosmos", reason }),
    );
  });

  it("names the rule through the validate tool", () => {
    const answer = validateChainAddress("atom", validator);
    expect(answer.details.valid).toBe(false);
    expect(answer.content[0]?.text).toContain("does not start with cosmos1");
    expect(validateChainAddress("cosmos", derived).details.valid).toBe(true);
  });

  it("keeps the payload in validation details, not the printed address", () => {
    const result = validateChainAddress("atom", contract);
    expect(result.details.decoded).toEqual({ kind: "account", payload: contractHex });
    expect(result.content[0]?.text).toContain(contract);
    expect(result.content[0]?.text).not.toContain(contractHex);
  });
});

describe("Cosmos Hub in identify", () => {
  it("names the Hub alone for every account it accepts", () => {
    for (const address of [derived, sender, feeCollector, contract]) {
      expect(
        identify(address).matches.map((chain) => chain.key),
        address,
      ).toEqual(["cosmos"]);
    }
  });

  it("leaves a validator address unclaimed", () => {
    expect(identify(validator).matches).toEqual([]);
  });
});

describe("Cosmos Hub transaction hashes", () => {
  /* That MsgSend's hash, uppercase as the node's REST and RPC print it. */
  const hash = "20D19763115DDE807A9502B61A6A2139E93B21040137BA7EC7E4FFF3659DD46E";

  it("takes the uppercase hex the node prints, and lowercase", () => {
    expect(cosmos.assertTxid(hash)).toBe(hash);
    expect(cosmos.assertTxid(hash.toLowerCase())).toBe(hash.toLowerCase());
    expect(validateChainTxid("cosmos", hash).details.valid).toBe(true);
  });

  it("refuses 0x, which no Cosmos tool writes", () => {
    expect(() => cosmos.assertTxid("0x" + hash)).toThrow(
      expect.objectContaining({ reason: "0x in front, which this chain's txids never carry" }),
    );
    expect(() => cosmos.assertTxid("0x" + hash)).toThrow(InvalidTxidError);
  });
});
