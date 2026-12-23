<p align="center"><img src="docs/images/banner.svg" alt="OpenD: one NFT moves from its seller, to the marketplace, to its buyer" width="100%"></p>

# OpenD, an NFT marketplace on the Internet Computer

In most marketplaces an NFT is a row in somebody's table. Here **every NFT is its own smart contract**: it holds its picture, knows its owner, and only its owner can move it. A second contract, the marketplace, mints NFTs, takes them into custody and sells them for DANG, a token with [its own repository](https://github.com/sankalp567/navodita_internship).

**[Read the report (PDF)](docs/NFT_Marketplace_Report.pdf)** · [Try it](#try-it) · [What I tested](#what-i-tested) · [Known problems](#known-problems)

<p align="center"><img src="docs/images/demo.gif" alt="Buying an NFT, minting a new one, setting a price and listing it" width="760"></p>
<p align="center"><sub>A real run on a local simulator: buy one, mint one, put it on sale for 750 DANG.</sub></p>

## How it fits together

```mermaid
flowchart LR
    U([Visitor]) --> W["React page<br/>Discover · Minter · My NFTs"]
    W -->|mint, list, buy| M["<b>OpenD canister</b><br/>who owns what<br/>what is for sale"]
    W -->|pay| T["<b>DANG canister</b><br/>token balances"]
    M -->|creates one per mint| A["<b>NFT canister</b><br/>name · owner · picture"]
    M --> B["<b>NFT canister</b><br/>name · owner · picture"]
    W -.->|reads the picture| A
```

A *canister* is what the Internet Computer calls a smart contract: code and its data, running together.

## One NFT, three owners

```mermaid
sequenceDiagram
    actor S as Seller
    participant M as OpenD
    participant N as NFT canister
    participant T as DANG
    actor B as Buyer
    S->>M: mint(picture, name)
    M->>N: create, owner = seller
    S->>M: listItem(nft, 250)
    S->>N: transferOwnership(OpenD)
    Note over N: owner: OpenD (custody)
    B->>T: transfer(seller, 250)
    B->>M: completePurchase(nft, seller, buyer)
    M->>N: transferOwnership(buyer)
    Note over N: owner: buyer
```

The middle step is the interesting one. The marketplace can only hand over an NFT it owns, so selling means giving it to the marketplace first.

## Try it

You need Node.js on macOS or Linux (on Windows, use WSL). There is no wallet, no account and no `dfx` to install: the canisters run on [PocketIC](https://github.com/dfinity/pocketic), DFINITY's local simulator.

```bash
git clone https://github.com/sankalp567/nft_marketplace
cd nft_marketplace/local
npm run setup    # once; downloads the simulator, about 50 MB
npm start        # then open http://localhost:8080
```

Two pictures are already on sale and you have 10,000 DANG to spend. Everything is thrown away when you stop it.

## What I tested

`npm test` compiles the contracts and runs them on the simulator. All 10 tests pass.

| It works | It breaks, and the test proves it |
|---|---|
| Minting creates a canister holding the picture | Anyone can complete a purchase without paying |
| Only the owner can list or transfer | A buyer gets no refund if the handover fails |
| Listing moves the NFT into custody | A sold NFT stays in the seller's collection |
| The buyer pays the seller in DANG | An upgrade erases every listing |
| The purchase hands the NFT to the buyer | After six years an NFT runs out of cycles |

I also used the page in a real browser, from buying to relisting: 7 checks, all passed.

## Known problems

This is a learning project. **Do not put it on the main network as it is.**

| Problem | Why | What would fix it |
|---|---|---|
| Free NFTs | `completePurchase` never checks who calls it or whether they paid | Let the marketplace collect the payment itself (approve, then transfer-from) before it hands anything over |
| No refund | Payment and handover are two separate calls from the browser | The same fix: one call that does both, or undoes the first |
| Sold NFT still in the seller's list | The shortened list is built but never saved | One line: `mapOfOwners.put(ownerId, ownedNFTs)`. I tried it and it works |
| Data lost on upgrade | The maps are not stable memory | Save them in `preupgrade`, as the DANG token does |
| NFTs run dry | Each canister pays for its own storage and nothing tops it up | Top them up, or keep the pictures in one canister |
| Everyone is the same user | The page has no login | Internet Identity |

The [report](docs/NFT_Marketplace_Report.pdf) explains each one, with the evidence.

## What's in here

```
src/opend/main.mo      the marketplace
src/NFT/nft.mo         one NFT
src/opend_assets/      the React page
local/                 one-command simulator, sample pictures, tests
docs/                  the report and the images on this page
```

## Licence

[Apache License 2.0](LICENSE).
