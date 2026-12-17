// @ts-nocheck
import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}






export const Errors = {
  1: {message:"InvalidAmount"},
  2: {message:"InvalidPeriod"},
  3: {message:"InvalidMemberCount"},
  4: {message:"DuplicateMember"},
  5: {message:"CreatorNotMember"},
  6: {message:"GroupNotFound"},
  7: {message:"NotMember"},
  8: {message:"AlreadyJoined"},
  9: {message:"NotJoined"},
  10: {message:"NotForming"},
  11: {message:"NotActive"},
  12: {message:"AlreadyPaid"},
  13: {message:"RoundNotOver"},
  14: {message:"NotCreator"}
}


export interface Group {
  /**
 * Contribution per member per round, in the token's smallest unit.
 */
amount: i128;
  /**
 * Collateral still locked for each member.
 */
collateral: Array<i128>;
  creator: string;
  joined: Array<boolean>;
  /**
 * Members in payout order: members[0] receives round 0, and so on.
 */
members: Array<string>;
  /**
 * How many rounds each member missed (covered by collateral).
 */
missed: Array<u32>;
  name: string;
  /**
 * Whether each member paid in the current round.
 */
paid: Array<boolean>;
  /**
 * Length of one round in seconds.
 */
period: u64;
  round: u32;
  round_start: u64;
  status: Status;
  /**
 * Stellar Asset Contract of the stablecoin used (e.g. USDC).
 */
token: string;
}

export type Status = {tag: "Forming", values: void} | {tag: "Active", values: void} | {tag: "Completed", values: void} | {tag: "Cancelled", values: void};







export interface RoundInfo {
  deadline: u64;
  member_count: u32;
  paid_count: u32;
  /**
 * What the recipient would receive if the round closed now.
 */
pot_now: i128;
  recipient: string;
  round: u32;
}



export interface Client {
  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Join a forming circle by locking one contribution as collateral.
   * When the last member joins, round 0 starts.
   */
  join: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Leave a circle that has not started yet; collateral is refunded.
   */
  leave: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a cancel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The creator cancels a circle that has not started; everyone who
   * joined gets their collateral back.
   */
  cancel: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_group transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_group: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Group>>>

  /**
   * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pay this round's contribution.
   */
  contribute: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a round_info transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Current round summary for an active circle.
   */
  round_info: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<RoundInfo>>>

  /**
   * Construct and simulate a close_round transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Close the current round and pay the pot to this round's recipient.
   * Anyone may call it once every member has paid, or once the round's
   * period is over. Missing payments are covered from the late members'
   * collateral. Returns the amount paid out.
   */
  close_round: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a group_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  group_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a create_group transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create a new circle. The creator must be one of the members.
   * Returns the new group id.
   */
  create_group: ({creator, name, token, amount, period, members}: {creator: string, name: string, token: string, amount: i128, period: u64, members: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABQAAAAAAAAAAAAAABExlZnQAAAABAAAABGxlZnQAAAACAAAAAAAAAAhncm91cF9pZAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAABFBhaWQAAAABAAAABHBhaWQAAAADAAAAAAAAAAhncm91cF9pZAAAAAQAAAABAAAAAAAAAAVyb3VuZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAAg==",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADgAAAAAAAAANSW52YWxpZEFtb3VudAAAAAAAAAEAAAAAAAAADUludmFsaWRQZXJpb2QAAAAAAAACAAAAAAAAABJJbnZhbGlkTWVtYmVyQ291bnQAAAAAAAMAAAAAAAAAD0R1cGxpY2F0ZU1lbWJlcgAAAAAEAAAAAAAAABBDcmVhdG9yTm90TWVtYmVyAAAABQAAAAAAAAANR3JvdXBOb3RGb3VuZAAAAAAAAAYAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAcAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAAIAAAAAAAAAAlOb3RKb2luZWQAAAAAAAAJAAAAAAAAAApOb3RGb3JtaW5nAAAAAAAKAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAALAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAMAAAAAAAAAAxSb3VuZE5vdE92ZXIAAAANAAAAAAAAAApOb3RDcmVhdG9yAAAAAAAO",
        "AAAAAQAAAAAAAAAAAAAABUdyb3VwAAAAAAAADQAAAEBDb250cmlidXRpb24gcGVyIG1lbWJlciBwZXIgcm91bmQsIGluIHRoZSB0b2tlbidzIHNtYWxsZXN0IHVuaXQuAAAABmFtb3VudAAAAAAACwAAAChDb2xsYXRlcmFsIHN0aWxsIGxvY2tlZCBmb3IgZWFjaCBtZW1iZXIuAAAACmNvbGxhdGVyYWwAAAAAA+oAAAALAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABmpvaW5lZAAAAAAD6gAAAAEAAABATWVtYmVycyBpbiBwYXlvdXQgb3JkZXI6IG1lbWJlcnNbMF0gcmVjZWl2ZXMgcm91bmQgMCwgYW5kIHNvIG9uLgAAAAdtZW1iZXJzAAAAA+oAAAATAAAAO0hvdyBtYW55IHJvdW5kcyBlYWNoIG1lbWJlciBtaXNzZWQgKGNvdmVyZWQgYnkgY29sbGF0ZXJhbCkuAAAAAAZtaXNzZWQAAAAAA+oAAAAEAAAAAAAAAARuYW1lAAAAEAAAAC5XaGV0aGVyIGVhY2ggbWVtYmVyIHBhaWQgaW4gdGhlIGN1cnJlbnQgcm91bmQuAAAAAAAEcGFpZAAAA+oAAAABAAAAH0xlbmd0aCBvZiBvbmUgcm91bmQgaW4gc2Vjb25kcy4AAAAABnBlcmlvZAAAAAAABgAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAtyb3VuZF9zdGFydAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAA6U3RlbGxhciBBc3NldCBDb250cmFjdCBvZiB0aGUgc3RhYmxlY29pbiB1c2VkIChlLmcuIFVTREMpLgAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAABAAAAAAAAAA1V2FpdGluZyBmb3IgZXZlcnkgbWVtYmVyIHRvIGpvaW4gYW5kIGxvY2sgY29sbGF0ZXJhbC4AAAAAAAAHRm9ybWluZwAAAAAAAAAAE1JvdW5kcyBhcmUgcnVubmluZy4AAAAABkFjdGl2ZQAAAAAAAAAAADhFdmVyeSBtZW1iZXIgcmVjZWl2ZWQgdGhlIHBvdCBvbmNlOyBjb2xsYXRlcmFsIHJldHVybmVkLgAAAAlDb21wbGV0ZWQAAAAAAAAAAAAAQENhbmNlbGxlZCBieSB0aGUgY3JlYXRvciBiZWZvcmUgaXQgc3RhcnRlZDsgY29sbGF0ZXJhbCByZXR1cm5lZC4AAAAJQ2FuY2VsbGVkAAAA",
        "AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAIAAAAAAAAACGdyb3VwX2lkAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAABk1pc3NlZAAAAAAAAQAAAAZtaXNzZWQAAAAAAAQAAAAAAAAACGdyb3VwX2lkAAAABAAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAA8QW1vdW50IHRha2VuIGZyb20gdGhlIG1lbWJlcidzIGNvbGxhdGVyYWwgdG8gY292ZXIgdGhlIG1pc3MuAAAAB2NvdmVyZWQAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAABlBheW91dAAAAAAAAQAAAAZwYXlvdXQAAAAAAAQAAAAAAAAACGdyb3VwX2lkAAAABAAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAEAAAAAAAAACXJlY2lwaWVudAAAAAAAABMAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAB0NyZWF0ZWQAAAAAAQAAAAdjcmVhdGVkAAAAAAIAAAAAAAAACGdyb3VwX2lkAAAABAAAAAEAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAB1N0YXJ0ZWQAAAAAAQAAAAdzdGFydGVkAAAAAAIAAAAAAAAACGdyb3VwX2lkAAAABAAAAAEAAAAAAAAABXN0YXJ0AAAAAAAABgAAAAAAAAAC",
        "AAAAAQAAAAAAAAAAAAAACVJvdW5kSW5mbwAAAAAAAAYAAAAAAAAACGRlYWRsaW5lAAAABgAAAAAAAAAMbWVtYmVyX2NvdW50AAAABAAAAAAAAAAKcGFpZF9jb3VudAAAAAAABAAAADlXaGF0IHRoZSByZWNpcGllbnQgd291bGQgcmVjZWl2ZSBpZiB0aGUgcm91bmQgY2xvc2VkIG5vdy4AAAAAAAAHcG90X25vdwAAAAALAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAAAAAAVyb3VuZAAAAAAAAAQ=",
        "AAAABQAAAAAAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAEAAAAJY2FuY2VsbGVkAAAAAAAAAQAAAAAAAAAIZ3JvdXBfaWQAAAAEAAAAAQAAAAI=",
        "AAAABQAAAAAAAAAAAAAACUNvbXBsZXRlZAAAAAAAAAEAAAAJY29tcGxldGVkAAAAAAAAAQAAAAAAAAAIZ3JvdXBfaWQAAAAEAAAAAQAAAAI=",
        "AAAAAAAAAGxKb2luIGEgZm9ybWluZyBjaXJjbGUgYnkgbG9ja2luZyBvbmUgY29udHJpYnV0aW9uIGFzIGNvbGxhdGVyYWwuCldoZW4gdGhlIGxhc3QgbWVtYmVyIGpvaW5zLCByb3VuZCAwIHN0YXJ0cy4AAAAEam9pbgAAAAIAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAEBMZWF2ZSBhIGNpcmNsZSB0aGF0IGhhcyBub3Qgc3RhcnRlZCB5ZXQ7IGNvbGxhdGVyYWwgaXMgcmVmdW5kZWQuAAAABWxlYXZlAAAAAAAAAgAAAAAAAAACaWQAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAGJUaGUgY3JlYXRvciBjYW5jZWxzIGEgY2lyY2xlIHRoYXQgaGFzIG5vdCBzdGFydGVkOyBldmVyeW9uZSB3aG8Kam9pbmVkIGdldHMgdGhlaXIgY29sbGF0ZXJhbCBiYWNrLgAAAAAABmNhbmNlbAAAAAAAAQAAAAAAAAACaWQAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAJZ2V0X2dyb3VwAAAAAAAAAQAAAAAAAAACaWQAAAAAAAQAAAABAAAD6QAAB9AAAAAFR3JvdXAAAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAB5QYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4AAAAAAApjb250cmlidXRlAAAAAAACAAAAAAAAAAJpZAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAACtDdXJyZW50IHJvdW5kIHN1bW1hcnkgZm9yIGFuIGFjdGl2ZSBjaXJjbGUuAAAAAApyb3VuZF9pbmZvAAAAAAABAAAAAAAAAAJpZAAAAAAABAAAAAEAAAPpAAAH0AAAAAlSb3VuZEluZm8AAAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAPJDbG9zZSB0aGUgY3VycmVudCByb3VuZCBhbmQgcGF5IHRoZSBwb3QgdG8gdGhpcyByb3VuZCdzIHJlY2lwaWVudC4KQW55b25lIG1heSBjYWxsIGl0IG9uY2UgZXZlcnkgbWVtYmVyIGhhcyBwYWlkLCBvciBvbmNlIHRoZSByb3VuZCdzCnBlcmlvZCBpcyBvdmVyLiBNaXNzaW5nIHBheW1lbnRzIGFyZSBjb3ZlcmVkIGZyb20gdGhlIGxhdGUgbWVtYmVycycKY29sbGF0ZXJhbC4gUmV0dXJucyB0aGUgYW1vdW50IHBhaWQgb3V0LgAAAAAAC2Nsb3NlX3JvdW5kAAAAAAEAAAAAAAAAAmlkAAAAAAAEAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAALZ3JvdXBfY291bnQAAAAAAAAAAAEAAAAE",
        "AAAAAAAAAFZDcmVhdGUgYSBuZXcgY2lyY2xlLiBUaGUgY3JlYXRvciBtdXN0IGJlIG9uZSBvZiB0aGUgbWVtYmVycy4KUmV0dXJucyB0aGUgbmV3IGdyb3VwIGlkLgAAAAAADGNyZWF0ZV9ncm91cAAAAAYAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAAAAAAEbmFtZQAAABAAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAZwZXJpb2QAAAAAAAYAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAABAAAD6QAAAAQAAAfQAAAABUVycm9yAAAA" ]),
      options
    )
  }
  public readonly fromJSON = {
    join: this.txFromJSON<Result<void>>,
        leave: this.txFromJSON<Result<void>>,
        cancel: this.txFromJSON<Result<void>>,
        get_group: this.txFromJSON<Result<Group>>,
        contribute: this.txFromJSON<Result<void>>,
        round_info: this.txFromJSON<Result<RoundInfo>>,
        close_round: this.txFromJSON<Result<i128>>,
        group_count: this.txFromJSON<u32>,
        create_group: this.txFromJSON<Result<u32>>
  }
}