import { base58 } from "@agntn/encodings/base58";
import { hex } from "@agntn/encodings/hex";
import { type DecodedAddress, hasOnlyPayload, writeAddress } from "../core/address.ts";
import { decodeBase58 } from "../core/base58.ts";
import { Chain } from "../core/chain.ts";
import { ChainsError, InvalidAddressError, InvalidTxidError } from "../core/errors.ts";

function accountBytes(address: string): Uint8Array | undefined {
  const bytes = decodeBase58(address, 44);
  return bytes?.length === 32 ? bytes : undefined;
}

export class Solana extends Chain {
  static readonly key = "solana" as const;
  readonly type = "solana" as const;
  readonly name = "Solana";
  readonly symbol = "SOL";
  override readonly decimals = 9;
  readonly explorer = "https://solscan.io";
  override readonly bip44 = 501;
  override readonly caip2 = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
  override readonly rpcDefault = "https://api.mainnet-beta.solana.com";

  override assertAddress(address: string): string {
    if (!accountBytes(address)) throw new InvalidAddressError(this.key, address);
    return address;
  }

  override decodeAddress(address: string): DecodedAddress {
    const bytes = accountBytes(address);
    if (this.assertAddress !== Solana.prototype.assertAddress) this.assertAddress(address);
    else if (!bytes) throw new InvalidAddressError(this.key, address);
    return bytes ? { kind: "account", payload: hex.encode(bytes) } : { kind: "account" };
  }

  [writeAddress]?(address: DecodedAddress): string {
    const { kind, payload } = address;
    if (kind !== "account" || !hasOnlyPayload(address)) {
      throw new ChainsError("A Solana address takes only an account payload");
    }
    if (typeof payload !== "string" || !/^[0-9a-f]{64}$/i.test(payload)) {
      throw new ChainsError("A Solana account needs 32 bytes in hex without 0x");
    }
    const encoded = base58.encode(hex.decode(payload));
    if (this.assertAddress !== Solana.prototype.assertAddress) this.assertAddress(encoded);
    return encoded;
  }

  /**
   * A transaction is named by its first signature, 64 Ed25519 bytes in base58, read
   * the way `Signature::from_str` reads it: at most 88 characters, exactly 64 bytes.
   *
   * @param {string} txid - Candidate Solana transaction signature.
   * @returns {string} The accepted signature unchanged.
   */
  override assertTxid(txid: string): string {
    const bytes = decodeBase58(txid, 88);
    if (bytes?.length !== 64) {
      throw new InvalidTxidError(
        this.key,
        txid,
        bytes
          ? `decodes to ${bytes.length} bytes, not the 64 of a signature`
          : "not base58 of at most 88 characters",
      );
    }
    return txid;
  }
}
