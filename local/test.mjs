import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { deploy, startIc, user, wasm } from './ic.mjs'

const [SELLER, BUYER, THIEF] = [user(1), user(2), user(3)]
const PICTURE = [137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]
let ic, app, dunk

const text = principals => principals.map(p => p.toText())
const ownerOf = async id => (await app.nft(id, SELLER).getOwner()).toText()
/** Mint, list, then hand the NFT to the marketplace: what the Sell button does. */
async function mintAndList(name, price) {
  const id = await app.market(SELLER).mint(PICTURE, name)
  await app.market(SELLER).listItem(id, price)
  await app.nft(id, SELLER).transferOwnership(app.marketId)
  return id
}

before(async () => { ic = await startIc(); app = await deploy(ic.pic) })
after(() => ic.stop())

describe('OpenD marketplace', () => {
  test('minting creates a canister that holds the picture and belongs to the caller', async () => {
    dunk = await app.market(SELLER).mint(PICTURE, 'Dunk #1')
    assert.equal(await ownerOf(dunk), SELLER.toText())
    assert.equal(await app.nft(dunk, SELLER).getName(), 'Dunk #1')
    assert.deepEqual([...await app.nft(dunk, SELLER).getAsset()], PICTURE)
    assert.deepEqual(text(await app.market(SELLER).getOwnedNFTs(SELLER)), [dunk.toText()])
  })
  test('only the owner can list or transfer it', async () => {
    assert.match(await app.market(THIEF).listItem(dunk, 1n), /don't own/)
    assert.match(await app.nft(dunk, THIEF).transferOwnership(THIEF), /^Error/)
  })
  test('listing puts it on Discover and moves it into custody', async () => {
    assert.equal(await app.market(SELLER).listItem(dunk, 250n), 'Success')
    assert.equal(await app.nft(dunk, SELLER).transferOwnership(app.marketId), 'Success')
    assert.equal(await ownerOf(dunk), app.marketId.toText())
    assert.deepEqual(text(await app.market(BUYER).getListedNFTs()), [dunk.toText()])
    assert.equal(await app.market(BUYER).getListedNFTPrice(dunk), 250n)
    assert.equal((await app.market(BUYER).getOriginalOwner(dunk)).toText(), SELLER.toText())
  })
  test('the buyer pays the seller in DANG', async () => {
    await app.token(BUYER).payOut()
    assert.equal(await app.token(BUYER).transfer(SELLER, 250n), 'success')
    assert.equal(await app.token(BUYER).balanceOf(SELLER), 250n)
    assert.equal(await app.token(BUYER).balanceOf(BUYER), 9_750n)
  })
  test('the purchase hands the NFT to the buyer and removes the listing', async () => {
    assert.equal(await app.market(BUYER).completePurchase(dunk, SELLER, BUYER), 'Success')
    assert.equal(await ownerOf(dunk), BUYER.toText())
    assert.equal(await app.market(BUYER).isListed(dunk), false)
    assert.deepEqual(text(await app.market(BUYER).getOwnedNFTs(BUYER)), [dunk.toText()])
  })
})

// These record what the contract does today. They are explained in the README and the report.
describe('known issues', () => {
  test('a sold NFT stays in the seller’s collection', async () => {
    assert.deepEqual(text(await app.market(SELLER).getOwnedNFTs(SELLER)), [dunk.toText()])
  })
  test('anyone can complete a purchase without paying', async () => {
    const id = await mintAndList('Dunk #2', 9_999n)
    assert.equal(await app.token(THIEF).balanceOf(THIEF), 0n)
    assert.equal(await app.market(THIEF).completePurchase(id, SELLER, THIEF), 'Success')
    assert.equal(await ownerOf(id), THIEF.toText())
  })
  test('if the handover fails after the payment, the buyer gets no refund', async () => {
    const id = await app.market(SELLER).mint(PICTURE, 'Dunk #3')
    await app.market(SELLER).listItem(id, 5n) // listed, but never handed over to the marketplace
    const before = await app.token(BUYER).balanceOf(BUYER)
    await app.token(BUYER).transfer(SELLER, 5n)
    assert.match(await app.market(BUYER).completePurchase(id, SELLER, BUYER), /^Error/)
    assert.equal(await app.token(BUYER).balanceOf(BUYER), before - 5n)
    assert.equal(await ownerOf(id), SELLER.toText())
  })
  test('an upgrade erases every listing and collection', async () => {
    assert.ok((await app.market(SELLER).getListedNFTs()).length > 0)
    await ic.pic.upgradeCanister({ canisterId: app.marketId, wasm: wasm.opend })
    assert.equal((await app.market(SELLER).getListedNFTs()).length, 0)
    assert.equal((await app.market(SELLER).getOwnedNFTs(SELLER)).length, 0)
  })
  test('nothing tops up an NFT, so after six years it has no cycles left', async () => {
    const id = await app.market(SELLER).mint(PICTURE, 'Dunk #4')
    assert.ok(await ic.pic.getCyclesBalance(id) > 400_000_000_000)
    await ic.pic.advanceTime(6 * 365 * 24 * 3600 * 1000)
    await ic.pic.tick(100) // storage is billed every few dozen rounds
    assert.equal(await ic.pic.getCyclesBalance(id), 0)
    await assert.rejects(app.nft(id, SELLER).transferOwnership(BUYER), /out of cycles/)
  })
})
