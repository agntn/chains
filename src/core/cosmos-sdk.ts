import { fromWordsUnsafe } from "@agntn/encodings/bech32";
import { checkedWords, readBech32Digits } from "./bech32.ts";
import { Chain } from "./chain.ts";
import { InvalidAddressError, InvalidTxidError } from "./errors.ts";
import { hexTxidFault } from "./txid.ts";

/** A 32-byte payload is 52 digits, and the checksum takes six more. */
const MAX_DIGITS = 58;

/** Key hashes and module accounts take 20 bytes, contracts and ADR-028 accounts 32. */
const WIDTHS: readonly number[] = [20, 32];

/**
 * Every rule an SDK account address breaks, the checksum last.
 * @param {string} address - Candidate address.
 * @param {string} prefix - Account prefix, without the separator.
 * @returns {string | undefined} The faults joined, or undefined when it holds.
 */
function addressFault(address: string, prefix: string): string | undefined {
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
  }
  return faults.length === 0 ? undefined : faults.join("; ");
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
    const fault = addressFault(address, this.#prefix);
    if (fault !== undefined) throw new InvalidAddressError(this.key, address, fault);
    return address;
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
