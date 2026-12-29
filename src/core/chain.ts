import { keccak256 } from "@agntn/hashes/keccak";
import { hasOnlyPayload, writeAddress, type DecodedAddress } from "./address.ts";
import {
  AddressDecodingUnsupportedError,
  AddressValidationUnsupportedError,
  ChainsError,
  InvalidAddressError,
  InvalidTxidError,
  TxidValidationUnsupportedError,
} from "./errors.ts";
import { hexTxidFault } from "./txid.ts";
import type { ChainInfo, ChainKey, ChainType, PowAlgorithm } from "./types.ts";

export interface ChainConstructor {
  readonly key: ChainKey;
  new (): Chain;
}

export abstract class Chain implements ChainInfo {
  abstract readonly name: string;
  abstract readonly symbol: string;
  abstract readonly type: ChainType;
  abstract readonly explorer: string;
  /** Unknown for custom chains that do not declare their native currency precision. */
  readonly decimals?: number;
  readonly bip44?: number;
  readonly chainId?: string;
  readonly caip2?: string;
  /** Unset on chains whose peers don't open every message with four magic bytes. */
  readonly magic?: string;
  /** Unset on chains that don't mine, and on Arweave and Octra, whose proofs are no single hash. */
  readonly pow?: PowAlgorithm;
  readonly rpcDefault?: string;

  get key(): ChainKey {
    return (this.constructor as ChainConstructor).key;
  }

  /**
   * Whether this chain carries its own address format check.
   *
   * The base implementation only throws, so a chain that never overrode it cannot
   * answer address questions at all. Callers deserve to know that before they ask,
   * rather than by catching the failure.
   *
   * @returns {boolean} Whether this class overrides the base address validator.
   */
  get validatesAddress(): boolean {
    return this.assertAddress !== Chain.prototype.assertAddress;
  }

  assertAddress(_address: string): string {
    throw new AddressValidationUnsupportedError(this.key);
  }

  /**
   * Whether identify names this chain for an address it accepted; a catchall format says no.
   *
   * @param {string} _address - An address {@link assertAddress} accepted.
   * @returns {boolean} Whether identify should report the match.
   */
  claimsAddress(_address: string): boolean {
    return true;
  }

  /**
   * Checks the address, then says what it pays to: `account` here, a script kind on the UTXO chains.
   *
   * @param {string} address - Candidate address.
   * @returns {DecodedAddress} The kind, and the payload when the address carries one.
   */
  decodeAddress(address: string): DecodedAddress {
    this.assertAddress(address);
    return { kind: "account" };
  }

  /**
   * Whether this chain carries its own transaction id format check, read the same way.
   *
   * @returns {boolean} Whether this class overrides the base txid validator.
   */
  get validatesTxid(): boolean {
    return this.assertTxid !== Chain.prototype.assertTxid;
  }

  assertTxid(_txid: string): string {
    throw new TxidValidationUnsupportedError(this.key);
  }
}

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** `0x` and hex of any length, to tell a digit too many or too few from a wrong shape. */
const EVM_HEX = /^0x[0-9a-fA-F]*$/;

/**
 * EIP-55 hashes the digits, not the bytes they spell.
 * @param {string} lower - Lowercase hex without `0x`.
 * @returns {string} The same digits in checksum case.
 */
function checksumDigits(lower: string): string {
  const digest = keccak256(Uint8Array.from(lower, (digit) => digit.codePointAt(0) ?? 0));
  return lower.replaceAll(/[a-f]/g, (digit: string, index: number) => {
    const byte = digest[index >> 1] ?? 0;
    const nibble = index % 2 === 0 ? byte >> 4 : byte & 0x0f;
    return nibble >= 8 ? digit.toUpperCase() : digit;
  });
}

export abstract class EVM extends Chain {
  readonly type = "evm" as const;

  /**
   * `0x` and 40 hex digits, with the EIP-55 checksum verified when the case carries one.
   * A checksummed address with one wrong digit fails, since the hash of the digits no
   * longer matches the case; a lowercase address has no checksum to fail. The error
   * says which rule failed, a digit count or the checksum.
   *
   * @param {string} address - Candidate EVM address.
   * @returns {string} The accepted address unchanged.
   */
  override assertAddress(address: string): string {
    if (!EVM_ADDRESS.test(address)) {
      throw new InvalidAddressError(
        this.key,
        address,
        EVM_HEX.test(address)
          ? `${address.length - 2} hex digits after 0x, not 40`
          : "not 0x followed by 40 hex digits",
      );
    }
    const digits = address.slice(2);
    const lower = digits.toLowerCase();
    if (digits !== lower && digits !== digits.toUpperCase() && digits !== checksumDigits(lower)) {
      throw new InvalidAddressError(
        this.key,
        address,
        "the mixed case does not match the EIP-55 checksum, so a digit or a letter's case is mistyped",
      );
    }
    return address;
  }

  override decodeAddress(address: string): DecodedAddress {
    this.assertAddress(address);
    if (this.assertAddress !== EVM.prototype.assertAddress && !EVM_ADDRESS.test(address)) {
      return { kind: "account" };
    }
    return { kind: "account", payload: address.slice(2).toLowerCase() };
  }

  [writeAddress]?(address: DecodedAddress): string {
    const { kind, payload } = address;
    if (kind !== "account" || !hasOnlyPayload(address)) {
      throw new ChainsError("An EVM address takes only an account payload");
    }
    if (typeof payload !== "string" || !/^[0-9a-f]{40}$/i.test(payload)) {
      throw new ChainsError("An EVM account needs 20 bytes in hex without 0x");
    }
    const encoded = `0x${checksumDigits(payload.toLowerCase())}`;
    if (this.assertAddress !== EVM.prototype.assertAddress) this.assertAddress(encoded);
    return encoded;
  }

  /**
   * Keccak-256 of the signed transaction: `0x` and 32 bytes of hex, either case.
   *
   * @param {string} txid - Candidate EVM transaction hash.
   * @returns {string} The accepted hash unchanged.
   */
  override assertTxid(txid: string): string {
    const fault = hexTxidFault(txid, { prefixed: true });
    if (fault) throw new InvalidTxidError(this.key, txid, fault);
    return txid;
  }
}

/** Bitcoin's lineage and Cardano share the shape of a txid, addresses stay with each chain. */
export abstract class UTXO extends Chain {
  readonly type = "utxo" as const;

  /**
   * A UTXO address pays to a script, and a chain that never said which one can't guess.
   *
   * @param {string} address - Candidate address.
   * @returns {DecodedAddress} Never; every built-in UTXO chain overrides it.
   * @throws {AddressDecodingUnsupportedError} When the address holds.
   */
  override decodeAddress(address: string): DecodedAddress {
    this.assertAddress(address);
    throw new AddressDecodingUnsupportedError(this.key);
  }

  /**
   * A 32-byte transaction hash as 64 hex digits, either case and no `0x`.
   *
   * @param {string} txid - Candidate transaction id.
   * @returns {string} The accepted txid unchanged.
   */
  override assertTxid(txid: string): string {
    const fault = hexTxidFault(txid);
    if (fault) throw new InvalidTxidError(this.key, txid, fault);
    return txid;
  }
}

/**
 * All 32 bytes written out, or the one-digit short form AIP-40 defines for the
 * special addresses 0x0 through 0xf - that is how the framework address 0x1 is
 * actually written, on Sui as much as on Aptos. Anything in between stays
 * rejected: accepting dropped leading zeros would make every EVM address a
 * valid move address too, and identify would report a family nobody asked about.
 */
const MOVE_ADDRESS = /^0x([0-9a-fA-F]{64}|[0-9a-fA-F])$/;

export abstract class Move extends Chain {
  readonly type = "move" as const;
  override assertAddress(address: string): string {
    if (!MOVE_ADDRESS.test(address)) throw new InvalidAddressError(this.key, address);
    return address;
  }
}
