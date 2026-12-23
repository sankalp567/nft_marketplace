// Compiles the Motoko sources and starts PocketIC, DFINITY's local Internet Computer simulator.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { PocketIc, PocketIcServer } from '@dfinity/pic'
import { IDL } from '@icp-sdk/core/candid'
import { Principal } from '@icp-sdk/core/principal'

const require = createRequire(import.meta.url)
const mo = require('motoko')
const here = path => new URL(path, import.meta.url)
mo.loadPackage(JSON.parse(readFileSync(require.resolve('motoko/packages/latest/base.json'))))

/** compile('main.mo', { 'main.mo': '../src/main.mo' }) -> wasm bytes */
export function compile(entry, files) {
  for (const [name, path] of Object.entries(files)) mo.write(name, readFileSync(here(path), 'utf8'))
  return new Uint8Array(mo.wasm(entry, 'ic').wasm)
}

export async function startIc(options) {
  const server = await PocketIcServer.start()
  const pic = await PocketIc.create(server.getUrl(), options)
  // The simulator's clock starts in 2021. Set it first, or going live bills every canister for the years in between.
  await pic.setTime(new Date())
  await pic.tick()
  return { pic, stop: async () => { await pic.tearDown(); await server.stop() } }
}

export const user = n => Principal.fromUint8Array(new Uint8Array([n, 1, 2, 3, 4, 5, 6, 7, 8, 1]))
export { IDL, Principal, here }

const [P, N, T, bytes, query] = [IDL.Principal, IDL.Nat, IDL.Text, IDL.Vec(IDL.Nat8), ['query']]

// The principal that owns the whole supply, hard-coded in the token's main.mo.
export const OWNER = Principal.fromText('vjz3a-6ikub-avb46-s6qbb-caksw-ycru4-dyupk-2zkgv-7w5ev-5pwb4-kae')
export const tokenIdl = () => IDL.Service({
  balanceOf: IDL.Func([P], [N], query),
  getSymbol: IDL.Func([], [T], query),
  payOut: IDL.Func([], [T], []),
  transfer: IDL.Func([P, N], [T], []),
})
export const nftIdl = () => IDL.Service({
  getAsset: IDL.Func([], [bytes], query),
  getName: IDL.Func([], [T], query),
  getOwner: IDL.Func([], [P], query),
  transferOwnership: IDL.Func([P], [T], []),
})
export const opendIdl = () => IDL.Service({
  mint: IDL.Func([bytes, T], [P], []),
  listItem: IDL.Func([P, N], [T], []),
  completePurchase: IDL.Func([P, P, P], [T], []),
  getOwnedNFTs: IDL.Func([P], [IDL.Vec(P)], query),
  getListedNFTs: IDL.Func([], [IDL.Vec(P)], query),
  getOriginalOwner: IDL.Func([P], [P], query),
  getListedNFTPrice: IDL.Func([P], [N], query),
  isListed: IDL.Func([P], [IDL.Bool], query),
})

export const wasm = {
  token: compile('token.mo', { 'token.mo': './token.mo' }),
  opend: compile('opend/main.mo', { 'opend/main.mo': '../src/opend/main.mo', 'NFT/nft.mo': '../src/NFT/nft.mo' }),
}

/** Installs both canisters and funds the faucet. */
export async function deploy(pic) {
  const token = await pic.setupCanister({ idlFactory: tokenIdl, wasm: wasm.token })
  const opend = await pic.setupCanister({ idlFactory: opendIdl, wasm: wasm.opend })
  await pic.addCycles(opend.canisterId, 100_000_000_000_000n) // each mint creates a canister and pays for it
  const as = (actor, who) => (actor.setPrincipal(who), actor)
  await as(token.actor, OWNER).transfer(token.canisterId, 500_000_000n)
  return {
    tokenId: token.canisterId, marketId: opend.canisterId,
    token: who => as(token.actor, who),
    market: who => as(opend.actor, who),
    nft: (id, who) => as(pic.createActor({ idlFactory: nftIdl, canisterId: id }), who),
  }
}
