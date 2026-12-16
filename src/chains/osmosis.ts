import { CosmosSDK } from "../core/cosmos-sdk.ts";

export class Osmosis extends CosmosSDK {
  static readonly key = "osmosis" as const;
  readonly name = "Osmosis";
  readonly symbol = "OSMO";
  override readonly decimals = 6;
  readonly explorer = "https://www.mintscan.io/osmosis";
  override readonly bip44 = 118;
  override readonly caip2 = "cosmos:osmosis-1";
  override readonly rpcDefault = "https://osmosis-rpc.publicnode.com";

  constructor() {
    super("osmo");
  }
}
