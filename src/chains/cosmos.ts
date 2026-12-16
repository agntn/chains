import { CosmosSDK } from "../core/cosmos-sdk.ts";

/** Cosmos Hub, the chain behind ATOM and the `cosmos1` prefix. */
export class Cosmos extends CosmosSDK {
  static readonly key = "cosmos" as const;
  readonly name = "Cosmos Hub";
  readonly symbol = "ATOM";
  override readonly decimals = 6;
  readonly explorer = "https://www.mintscan.io/cosmos";
  override readonly bip44 = 118;
  override readonly caip2 = "cosmos:cosmoshub-4";
  override readonly rpcDefault = "https://cosmos-rpc.publicnode.com";

  constructor() {
    super("cosmos");
  }
}
