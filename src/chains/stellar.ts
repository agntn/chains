import { base32 } from "@agntn/encodings/base32";
import { hex } from "@agntn/encodings/hex";
import { crc16Xmodem } from "@agntn/hashes/crc";
import { type DecodedAddress, hasOnlyPayload, writeAddress } from "../core/address.ts";
import { Chain } from "../core/chain.ts";
import { ChainsError, InvalidAddressError, InvalidTxidError } from "../core/errors.ts";
import { hexTxidFault } from "../core/txid.ts";

type Prefix = NonNullable<DecodedAddress["strKey"]>;

/** SEP-23 lengths include the version byte and both checksum bytes. */
const STRKEY_TYPES = {
  G: { bytes: 35, version: 6 << 3 },
  M: { bytes: 43, version: 12 << 3 },
  C: { bytes: 35, version: 2 << 3 },
} as const satisfies Record<Prefix, { bytes: number; version: number }>;

function isPrefix(value: string | undefined): value is Prefix {
  return typeof value === "string" && Object.hasOwn(STRKEY_TYPES, value);
}

/**
 * Canonical unpadded base32 only, so a muxed address has one spelling, not two.
 *
 * @param {string} input - Base32 text to decode.
 * @param {number} expectedBytes - Exact decoded byte count.
 * @returns {Uint8Array | undefined} Decoded bytes, or undefined for invalid input.
 */
function decodeBase32(input: string, expectedBytes: number): Uint8Array | undefined {
  let decoded: Uint8Array;
  try {
    decoded = base32.decode(input);
  } catch {
    return undefined;
  }
  const canonical = base32.encode(decoded, { padding: false }) === input;
  return canonical && decoded.length === expectedBytes ? decoded : undefined;
}

function readStrKey(address: string): { strKey: Prefix; bytes: Uint8Array } | undefined {
  const strKey = address[0];
  if (!isPrefix(strKey)) return undefined;
  const type = STRKEY_TYPES[strKey];
  if (address.length !== Math.ceil((type.bytes * 8) / 5)) return undefined;

  const bytes = decodeBase32(address, type.bytes);
  if (!bytes || bytes[0] !== type.version) return undefined;
  const checksum = crc16Xmodem(bytes.subarray(0, -2));
  if (bytes.at(-2) !== checksum[1] || bytes.at(-1) !== checksum[0]) return undefined;
  return { strKey, bytes };
}

/** SEP-23 accounts, muxed accounts and contracts. */
export class Stellar extends Chain {
  static readonly key = "stellar" as const;
  readonly type = "stellar" as const;
  readonly name = "Stellar";
  readonly symbol = "XLM";
  override readonly decimals = 7;
  readonly explorer = "https://stellar.expert/explorer/public";
  override readonly bip44 = 148;
  override readonly caip2 = "stellar:pubnet";
  override readonly rpcDefault = "https://soroban-rpc.mainnet.stellar.gateway.fm";

  override assertAddress(address: string): string {
    if (!readStrKey(address)) throw new InvalidAddressError(this.key, address);
    return address;
  }

  override decodeAddress(address: string): DecodedAddress {
    const key = readStrKey(address);
    if (this.assertAddress !== Stellar.prototype.assertAddress) this.assertAddress(address);
    else if (!key) throw new InvalidAddressError(this.key, address);
    if (!key) return { kind: "account" };
    return { kind: "account", strKey: key.strKey, payload: hex.encode(key.bytes.subarray(1, -2)) };
  }

  [writeAddress]?(address: DecodedAddress): string {
    const { strKey, payload } = address;
    if (!isPrefix(strKey)) throw new ChainsError("Choose a Stellar strKey: G, M or C");
    if (address.kind !== "account" || !hasOnlyPayload(address, undefined, strKey)) {
      throw new ChainsError("Stellar takes only an account payload and its StrKey prefix");
    }
    const { bytes, version } = STRKEY_TYPES[strKey];
    const size = bytes - 3;
    if (
      typeof payload !== "string" ||
      payload.length !== size * 2 ||
      !/^[0-9a-f]+$/i.test(payload)
    ) {
      throw new ChainsError(`Stellar ${strKey} needs ${size} bytes in hex without 0x`);
    }
    const data = new Uint8Array(bytes);
    data[0] = version;
    data.set(hex.decode(payload), 1);
    data.set(crc16Xmodem(data.subarray(0, -2)).reverse(), bytes - 2);
    const encoded = base32.encode(data, { padding: false });
    if (this.assertAddress !== Stellar.prototype.assertAddress) this.assertAddress(encoded);
    return encoded;
  }

  /**
   * SHA-256 of the transaction as Horizon writes and reads it: 64 hex digits, lowercase only.
   *
   * Uppercase is refused because Horizon refuses it: `isTransactionHash` wants the
   * lowercase spelling, and a hash that passes here has to pass there.
   *
   * @param {string} txid - Candidate Stellar transaction hash.
   * @returns {string} The accepted hash unchanged.
   */
  override assertTxid(txid: string): string {
    const fault = hexTxidFault(txid, { lowercase: true });
    if (fault) throw new InvalidTxidError(this.key, txid, fault);
    return txid;
  }
}
