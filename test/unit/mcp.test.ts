import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { chains } from "../../src/index.ts";
import { createMcpServer } from "../../src/mcp.ts";

const openConnections: Array<{ close(): Promise<void> }> = [];

async function connectTestClient(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer();
  const client = new Client({ name: "chains-test", version: "1.0.0" });
  openConnections.push(client, server);
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

afterEach(async () => {
  await Promise.all(openConnections.splice(0).map((connection) => connection.close()));
});

describe("chains MCP server", () => {
  it("advertises every chain tool as read-only", async () => {
    const client = await connectTestClient();

    const response = await client.listTools();

    expect(response.tools.map((tool) => tool.name)).toEqual([
      "chains_lookup",
      "chains_address_validate",
      "chains_txid_validate",
      "chains_address_identify",
      "chains_list",
    ]);
    expect(response.tools[0]?.inputSchema).toMatchObject({
      type: "object",
      required: ["chain"],
    });
    for (const tool of response.tools) {
      expect(tool.annotations).toEqual({
        title: tool.title,
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      expect(tool.outputSchema).toBeUndefined();
    }
  });

  /** A client that sees structured output prefers it and would hide the readable answer. */
  it("answers in content alone, without structuredContent", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({ name: "chains_list", arguments: {} });

    expect(response.structuredContent).toBeUndefined();
  });

  it("resolves an alias to canonical metadata", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "matic" },
    });

    expect(response.isError).not.toBe(true);
    expect(response.content).toHaveLength(1);
    const [part] = response.content as Array<{ type: string; text: string }>;
    expect(part?.type).toBe("text");
    expect(part?.text).toContain("Polygon PoS (polygon)");
    expect(part?.text).toContain("caip2: eip155:137");
    expect(part?.text).toContain("chainId: 0x89");
    expect(part?.text).toContain("decimals: 18");
    expect(part?.text).not.toContain("magic:");
    expect(part?.text).not.toContain("pow:");
  });

  /** Code that opens a P2P socket to a node needs the bytes every message starts with. */
  it("prints the magic bytes of a chain on Bitcoin's wire protocol", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "btc" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("magic: f9beb4d9");
    expect(part?.text).toContain("pow: sha256d");
  });

  it("returns Aptos mainnet's numeric CAIP-2 reference through MCP", async () => {
    const client = await connectTestClient();
    const response = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "apt" },
    });

    expect(response.isError).not.toBe(true);
    expect(response.content).toEqual([
      {
        type: "text",
        text: [
          "Aptos (aptos)",
          "symbol: APT",
          "decimals: 8",
          "type: move",
          "caip2: aptos:1",
          "bip44: 637",
          "explorer: https://explorer.aptoslabs.com",
        ].join("\n"),
      },
    ]);
  });

  it("resolves and validates Arweave through MCP", async () => {
    const client = await connectTestClient();
    const address = "kY9RAgTJEImkBpiKgVeXrsGV02T-D4dI3ZvSpnn7HSk";
    const lookup = await client.callTool({ name: "chains_lookup", arguments: { chain: "AR" } });
    expect(lookup.isError).not.toBe(true);
    expect(JSON.stringify(lookup.content)).toContain("caip2: arweave:7wIU");
    expect(JSON.stringify(lookup.content)).toContain("decimals: 12");
    const valid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "ar", address },
    });
    expect(valid.isError).not.toBe(true);
    expect(valid.content).toEqual([
      { type: "text", text: `Valid Arweave (arweave) address: "${address}"` },
    ]);
    const invalid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "ar", address: `${address.slice(0, -1)}l` },
    });
    expect(invalid.isError).not.toBe(true);
    expect(invalid.content).toEqual([
      {
        type: "text",
        text: `Invalid Arweave (arweave) address: "${address.slice(0, -1)}l"`,
      },
    ]);
  });

  it("resolves and validates Monero through MCP", async () => {
    const client = await connectTestClient();
    const address =
      "4AdUndXHHZ6cfufTMvppY6JwXNouMBzSkbLYfpAV5Usx3skxNgYeYTRj5UzqtReoS44qo9mtmXCqY45DJ852K5Jv2684Rge";
    const lookup = await client.callTool({ name: "chains_lookup", arguments: { chain: "XMR" } });
    expect(lookup.isError).not.toBe(true);
    expect(JSON.stringify(lookup.content)).toContain("monero:418015bb9ae982a1975da7d79277c270");
    const valid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "xmr", address },
    });
    expect(valid.isError).not.toBe(true);
    expect(valid.content).toEqual([
      { type: "text", text: `Valid Monero (monero) address: "${address}"` },
    ]);
    const invalid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "xmr", address: `${address}0` },
    });
    expect(invalid.isError).not.toBe(true);
    expect(invalid.content).toEqual([
      { type: "text", text: `Invalid Monero (monero) address: "${address}0"` },
    ]);
  });

  it("resolves and validates Decred through MCP", async () => {
    const client = await connectTestClient();
    const address = "DsUZxxoHJSty8DCfwfartwTYbuhmVct7tJu";
    const lookup = await client.callTool({ name: "chains_lookup", arguments: { chain: "DCR" } });
    expect(lookup.isError).not.toBe(true);
    expect(JSON.stringify(lookup.content)).toContain("bip44: 42");
    const valid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "dcr", address },
    });
    expect(valid.isError).not.toBe(true);
    expect(valid.content).toEqual([
      {
        type: "text",
        text: `Valid Decred (decred) address: "${address}" - p2pkh (ecdsa-secp256k1), ripemd160-blake256 2789d58cfa0957d206f025c2af056fc8a77cebb0`,
      },
    ]);
    const invalid = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "dcr", address: `${address}0` },
    });
    expect(invalid.isError).not.toBe(true);
    expect(invalid.content).toEqual([
      {
        type: "text",
        text: `Invalid Decred (decred) address: "${address}0" - 1 character that is not a base58 digit, the first "0" at position 36`,
      },
    ]);
  });

  /** The lookup text is what a model reads before it converts an amount, so USDC and 18 have to be there. */
  it("looks Arc up through MCP with its USDC gas token", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "circle" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Arc (arc)");
    expect(part?.text).toContain("symbol: USDC");
    expect(part?.text).toContain("decimals: 18");
    expect(part?.text).toContain("chainId: 0x13b2");
    expect(part?.text).toContain("caip2: eip155:5042");
  });

  /** A derivation path starts from the coin type, so the lookup has to print 3 and not leave it to memory. */
  it("looks Dogecoin up through MCP by its ticker", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "doge" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Dogecoin (dogecoin)");
    expect(part?.text).toContain("decimals: 8");
    expect(part?.text).toContain("caip2: bip122:1a91e3dace36e2be3bf030a65679fe82");
    expect(part?.text).toContain("bip44: 3");
  });

  /** A fork shares its parent's genesis, so the CAIP-2 line has to carry the fork block, not Bitcoin's. */
  it("looks Bitcoin Cash up through MCP by its ticker", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "bch" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Bitcoin Cash (bitcoincash)");
    expect(part?.text).toContain("caip2: bip122:000000000000000000651ef99cb9fcbe");
    expect(part?.text).toContain("bip44: 145");
  });

  /** Bitcoin SV shares Bitcoin's genesis and has no registered fork block, so Bitcoin's id stays off it. */
  it("looks Bitcoin SV up through MCP by its ticker", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "bsv" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Bitcoin SV (bitcoinsv)");
    expect(part?.text).toContain("bip44: 236");
    expect(part?.text).toContain("caip2: none");
    expect(part?.text).not.toContain("000000000019d6689c085ae165831e93");
  });

  it("looks Bitcoin Gold up through MCP by its ticker", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "btg" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Bitcoin Gold (bitcoingold)");
    expect(part?.text).toContain("bip44: 156");
    expect(part?.text).toContain("caip2: none");
  });

  it("looks Dash up through MCP with its own genesis", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "DASH" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Dash (dash)");
    expect(part?.text).toContain("bip44: 5");
    expect(part?.text).toContain("caip2: bip122:00000ffd590b1485b3caadc19b22e637");
  });

  it("looks Zcash up through MCP by its ticker", async () => {
    const client = await connectTestClient();
    const lookup = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "zec" },
    });
    expect(lookup.isError).not.toBe(true);
    const [part] = lookup.content as Array<{ text: string }>;
    expect(part?.text).toContain("Zcash (zcash)");
    expect(part?.text).toContain("bip44: 133");
    expect(part?.text).toContain("caip2: bip122:00040fe8ec8471911baa1db1266ea15d");
  });

  it("names the registered chains when resolution fails", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "polkadot" },
    });

    expect(response.isError).toBe(true);
    const [part] = response.content as Array<{ text: string }>;
    expect(part?.text).toContain('Unsupported chain: "polkadot"');
    expect(part?.text).toContain("Known chain keys: ethereum, base");
  });

  it("rejects arguments that miss the schema", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_lookup",
      arguments: { chian: "eth" },
    });

    expect(response.isError).toBe(true);
    expect(response.content).toHaveLength(1);
    const [part] = response.content as Array<{ type: string; text: string }>;
    expect(part?.type).toBe("text");
    expect(part?.text).toContain("Invalid arguments");
  });

  it("rejects prototype property names as unknown tools", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({ name: "toString", arguments: {} });

    expect(response.isError).toBe(true);
    expect(response.content).toEqual([{ type: "text", text: 'Unknown chains tool: "toString"' }]);
  });

  /** The C1 CSI and the `R` after it read as one terminal sequence, so both go. */
  it("keeps control characters from forging lines in unknown-tool errors", async () => {
    const client = await connectTestClient();
    const escape = String.fromCodePoint(27);
    const csi = String.fromCodePoint(155);
    const hostile = `fake\nKnown chain keys: attacker${escape}[31m${csi}RED`;

    const response = await client.callTool({ name: hostile, arguments: {} });

    expect(response.isError).toBe(true);
    const [part] = response.content as Array<{ text: string }>;
    expect(part?.text).not.toMatch(/\p{Cc}/u);
    expect(part?.text).toBe(
      'Unknown chains tool: "fake\\nKnown chain keys: attacker\\u001b[31mED"',
    );
  });

  it("reports a valid address as a successful answer", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "eth", address: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984" },
    });

    expect(response.isError).not.toBe(true);
    expect(response.content).toHaveLength(1);
    const [part] = response.content as Array<{ type: string; text: string }>;
    expect(part?.type).toBe("text");
    expect(part?.text).toContain("Valid Ethereum (ethereum) address");
  });

  it("reports a rejected address as an answer, not a tool error", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "eth", address: "not-an-address" },
    });

    expect(response.isError).not.toBe(true);
    expect(response.content).toEqual([
      {
        type: "text",
        text: 'Invalid Ethereum (ethereum) address: "not-an-address" - not 0x followed by 40 hex digits',
      },
    ]);
  });

  it("narrows an unknown address down to its format family", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_identify",
      arguments: { address: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984" },
    });

    expect(response.isError).not.toBe(true);
    const [part] = response.content as Array<{ text: string }>;
    expect(part?.text).toContain(`matches 14 of ${chains().length} checked chains`);
    expect(part?.text).toContain("evm (14): ethereum, base, arbitrum");
    expect(part?.text).toContain("does not prove the address is used");
    expect(part?.text).not.toContain("Not checked");
  });

  /**
   * The System Program is 32 ones: a 32-byte Solana account that fit Bitcoin's
   * old character-length window. Decoding keeps the false utxo match out.
   */
  it("does not report a base58 look-alike as a second chain", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_identify",
      arguments: { address: "11111111111111111111111111111111" },
    });

    const [part] = response.content as Array<{ text: string }>;
    expect(part?.text).toContain(`matches 1 of ${chains().length} checked chains`);
    expect(part?.text).toContain("solana (1): solana");
    expect(part?.text).not.toContain("utxo");
  });

  it("treats an address matching nothing as an answer, not a tool error", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_identify",
      arguments: { address: "  nope\n" },
    });

    expect(response.isError).not.toBe(true);
    const [part] = response.content as Array<{ text: string }>;
    expect(part?.text).toContain(`"nope" matches none of the ${chains().length} checked chains.`);
    expect(part?.text).not.toContain("does not prove");
    expect(part?.text).not.toContain("Not checked");
  });

  /** The address is the one argument whose bytes the caller did not choose. */
  it("keeps a crafted address from writing its own line of the answer", async () => {
    const client = await connectTestClient();
    const escape = String.fromCodePoint(27);
    const csi = String.fromCodePoint(155);
    const lineSeparator = String.fromCodePoint(0x2028);
    const rightToLeft = String.fromCodePoint(0x202e);
    const invisible = [escape, csi, lineSeparator, rightToLeft];
    const hostile = `1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2\nutxo (1): bitcoin${invisible.join("")}`;

    const identified = await client.callTool({
      name: "chains_address_identify",
      arguments: { address: hostile },
    });
    const [narrowed] = identified.content as Array<{ text: string }>;
    for (const character of invisible) expect(narrowed?.text).not.toContain(character);
    expect(narrowed?.text.split("\n")).toHaveLength(1);
    expect(narrowed?.text).toContain(`matches none of the ${chains().length} checked chains.`);

    const validated = await client.callTool({
      name: "chains_address_validate",
      arguments: { chain: "btc", address: hostile },
    });
    const [checked] = validated.content as Array<{ text: string }>;
    for (const character of invisible) expect(checked?.text).not.toContain(character);
    expect(checked?.text.split("\n")).toHaveLength(1);
    expect(checked?.text.startsWith("Invalid Bitcoin (bitcoin) address:")).toBe(true);
  });

  /** JSON escaping covers the C0 range and leaves U+0080 to U+009F alone. */
  it("blanks the C1 controls quoting leaves in a failed resolution", async () => {
    const client = await connectTestClient();
    const csi = String.fromCodePoint(155);

    const response = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: `eth${csi}31m` },
    });

    expect(response.isError).toBe(true);
    const [text] = response.content as Array<{ text: string }>;
    const [reason] = (text?.text ?? "").split("\n");
    expect(reason).not.toMatch(/\p{Cc}/u);
    expect(reason).toContain("Unsupported chain:");
  });

  it("enumerates the registry so an agent never has to guess a chain name", async () => {
    const client = await connectTestClient();

    const all = await client.callTool({ name: "chains_list", arguments: {} });
    expect(all.isError).not.toBe(true);
    const listing = (all.content as Array<{ text: string }>).at(0)?.text;
    expect(listing).toContain(`${chains().length} chains registered.`);
    expect(listing).toContain("dogecoin    DOGE   utxo    Dogecoin");
    expect(listing).toContain("bitcoincash BCH    utxo    Bitcoin Cash");
    expect(listing).toContain("bitcoinsv   BSV    utxo    Bitcoin SV");
    expect(listing).toContain("bitcoingold BTG    utxo    Bitcoin Gold");
    expect(listing).toContain("dash        DASH   utxo    Dash");
    expect(listing).toContain("zcash       ZEC    utxo    Zcash");
    expect(listing).toContain("arc         USDC   evm     Arc");
    expect(listing).toContain("litecoin    LTC    utxo    Litecoin");
    expect(listing).toContain("cardano     ADA    utxo    Cardano");
    expect(listing).toContain("pepecoin    PEP    utxo    Pepecoin");
    expect(listing).toContain("ecash       XEC    utxo    eCash");
    expect(listing).toContain("bitcoin     BTC    utxo    Bitcoin");
    expect(listing).toContain("stellar     XLM    stellar Stellar");
    expect(listing).toContain(
      "Families: evm, utxo, solana, stellar, xrpl, move, ton, tron, octra, arweave, monero, near, waves, cosmos.",
    );

    const filtered = await client.callTool({
      name: "chains_list",
      arguments: { family: "move" },
    });
    const moves = (filtered.content as Array<{ text: string }>).at(0)?.text;
    expect(moves).toContain("2 registered move chains.");
    expect(moves).toContain("Aptos");
    expect(moves).toContain("Sui");
    expect(moves).not.toContain("Ethereum");

    const unknown = await client.callTool({
      name: "chains_list",
      arguments: { family: "rollup" },
    });
    expect(unknown.isError).toBe(true);
    const text = (unknown.content as Array<{ text: string }>).at(0)?.text;
    expect(text).toContain('Unknown chain family: "rollup"');
    expect(text).toContain("Known families: evm");
  });

  it("resolves a display name it printed itself", async () => {
    const client = await connectTestClient();

    const first = await client.callTool({ name: "chains_lookup", arguments: { chain: "arb" } });
    const [printed] = first.content as Array<{ text: string }>;
    expect(printed?.text).toContain("Arbitrum One (arbitrum)");

    const second = await client.callTool({
      name: "chains_lookup",
      arguments: { chain: "Arbitrum One" },
    });
    expect(second.isError).not.toBe(true);
    const [again] = second.content as Array<{ text: string }>;
    expect(again?.text).toContain("Arbitrum One (arbitrum)");
  });

  it("states that a missing coin type or CAIP-2 namespace does not exist", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({ name: "chains_lookup", arguments: { chain: "oct" } });

    const [text] = response.content as Array<{ text: string }>;
    expect(text?.text).toContain("bip44: none (no registered SLIP-0044 coin type)");
    expect(text?.text).toContain("caip2: none (no registered CAIP-2 namespace)");
  });

  /**
   * TRON stands in for the chains the validators just reached; the positive
   * arm of the old warning lives in unchecked.test.ts with a registered
   * validator-less chain.
   */
  it("no longer warns about validation in a lookup, since every chain validates", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({ name: "chains_lookup", arguments: { chain: "tron" } });
    const [text] = response.content as Array<{ text: string }>;
    expect(text?.text).not.toContain("addressValidation");
  });

  it("strips whitespace around an address the way it does around a chain", async () => {
    const client = await connectTestClient();

    const response = await client.callTool({
      name: "chains_address_validate",
      arguments: {
        chain: " eth ",
        address: "  0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984\n",
      },
    });

    expect(response.isError).not.toBe(true);
    expect(response.content).toEqual([
      {
        type: "text",
        text: 'Valid Ethereum (ethereum) address: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984"',
      },
    ]);
  });

  it("checks a transaction id the way it checks an address", async () => {
    const client = await connectTestClient();
    const txid = "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b";

    const valid = await client.callTool({
      name: "chains_txid_validate",
      arguments: { chain: "btc", txid: ` ${txid}\n` },
    });
    expect(valid.isError).not.toBe(true);
    expect(valid.content).toEqual([
      { type: "text", text: `Valid Bitcoin (bitcoin) txid: "${txid}"` },
    ]);

    const invalid = await client.callTool({
      name: "chains_txid_validate",
      arguments: { chain: "eth", txid },
    });
    expect(invalid.isError).not.toBe(true);
    expect(invalid.content).toEqual([
      {
        type: "text",
        text: `Invalid Ethereum (ethereum) txid: "${txid}" - no 0x in front of the hex digits`,
      },
    ]);

    const signature =
      "4AwYqQ8RbD6yhTbE9h38YiYufC7UHJfxzhP3BZsEoJRp4cY6TzphNFEsUWMjkrKNjE5dFMbBoxVwvr9m8vJukavE";
    const solana = await client.callTool({
      name: "chains_txid_validate",
      arguments: { chain: "sol", txid: signature },
    });
    expect(solana.isError).not.toBe(true);
    expect(solana.content).toEqual([
      { type: "text", text: `Valid Solana (solana) txid: "${signature}"` },
    ]);
  });

  it("prints no txidValidation line once every built-in chain checks one", async () => {
    const client = await connectTestClient();

    for (const chain of ["sol", "xlm", "xrp", "apt", "sui", "ton", "trx", "oct", "btc"]) {
      const lookup = await client.callTool({ name: "chains_lookup", arguments: { chain } });
      expect(JSON.stringify(lookup.content), chain).not.toContain("txidValidation");
    }
  });
});
