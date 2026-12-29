import { bech32, fromWordsUnsafe } from "@agntn/encodings/bech32";
import { hex } from "@agntn/encodings/hex";
import { type DecodedAddress, hasOnlyPayload, writeAddress } from "./address.ts";
import { checkedWords, readBech32Digits } from "./bech32.ts";
import { Chain } from "./chain.ts";
import { ChainsError, InvalidAddressError, InvalidTxidError } from "./errors.ts";
import { hexTxidFault } from "./txid.ts";

/** A 32-byte payload is 52 digits, and the checksum takes six more. */
const MAX_DIGITS = 58;

/** Key hashes and module accounts take 20 bytes, contracts and ADR-028 accounts 32. */
const WIDTHS: readonly number[] = [20, 32];

/**
 * A bad checksum shouldn't hide a bad length.
 * @param {string} address - Candidate address.
 * @param {string} prefix - Account prefix, without the separator.
 * @returns {Uint8Array | string} The account bytes or every fault, checksum last.
 */
function readAccount(address: string, prefix: string): Uint8Array | string {
  const { digits, faults } = readBech32Digits(address, prefix, MAX_DIGITS);
  if (digits !== undefined) {
    const bytes = fromWordsUnsafe(digits.slice(0, -6));
    if (bytes === undefined) {
      faults.push("digits that do not pack into whole bytes with zero padding");
    } else if (!WIDTHS.includes(bytes.length)) {
      faults.push(`decodes to ${bytes.length} bytes, not 20 or 32`);
    }
    if (checkedWords(address) === undefined) {
      faults.push("the Bech32 checksum does not hold, so a character is wrong");
    }
    if (bytes !== undefined && faults.length === 0) return bytes;
  }
  return faults.join("; ");
}

/** The prefix is part of the checksum. Swapping it alone never converts an address. */
export abstract class CosmosSDK extends Chain {
  readonly type = "cosmos" as const;
  readonly #prefix: string;

  protected constructor(prefix: string) {
    super();
    this.#prefix = prefix;
  }

  /**
   * Accept 20 or 32 bytes under the chain's account prefix, never a validator prefix.
   * @param {string} address - Candidate Bech32 address.
   * @returns {string} The address in its original case.
   */
  override assertAddress(address: string): string {
    const result = readAccount(address, this.#prefix);
    if (typeof result === "string") throw new InvalidAddressError(this.key, address, result);
    return address;
  }

  override decodeAddress(address: string): DecodedAddress {
    const result = readAccount(address, this.#prefix);
    if (this.assertAddress !== CosmosSDK.prototype.assertAddress) this.assertAddress(address);
    else if (typeof result === "string") throw new InvalidAddressError(this.key, address, result);
    return typeof result === "string"
      ? { kind: "account" }
      : { kind: "account", payload: hex.encode(result) };
  }

  [writeAddress]?(address: DecodedAddress): string {
    const { kind, payload } = address;
    if (kind !== "account" || !hasOnlyPayload(address)) {
      throw new ChainsError("A Cosmos SDK address takes only an account payload");
    }
    if (
      typeof payload !== "string" ||
      !WIDTHS.includes(payload.length / 2) ||
      !/^[0-9a-f]+$/i.test(payload)
    ) {
      throw new ChainsError("A Cosmos SDK account needs 20 or 32 bytes in hex without 0x");
    }
    if (!/^[a-z0-9]{1,83}$/.test(this.#prefix)) {
      throw new ChainsError("Use 1 to 83 lowercase letters or digits for the Cosmos SDK prefix");
    }
    const encoded = bech32.encode(
      this.#prefix,
      hex.decode(payload),
      this.#prefix.length + 1 + MAX_DIGITS,
    );
    if (this.assertAddress !== CosmosSDK.prototype.assertAddress) this.assertAddress(encoded);
    return encoded;
  }

  /**
   * Nodes print SHA-256 in uppercase but accept either case.
   * @param {string} txid - Candidate transaction hash.
   * @returns {string} The hash unchanged.
   */
  override assertTxid(txid: string): string {
    const fault = hexTxidFault(txid);
    if (fault) throw new InvalidTxidError(this.key, txid, fault);
    return txid;
  }
}
