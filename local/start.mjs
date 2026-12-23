// npm start: a local Internet Computer with both canisters installed and two NFTs on sale, plus the web page.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Principal, deploy, here, startIc, user } from './ic.mjs'

const { pic, stop } = await startIc({ httpGateway: { port: 8000 } })
const app = await deploy(pic)

// A sample seller puts two pictures on sale: mint, list, hand over to the marketplace.
const GALLERY = user(7)
for (const [file, name, price] of [['dunk1.png', 'CryptoDunks #1', 250n], ['dunk2.png', 'CryptoDunks #2', 400n]]) {
  const nft = await app.market(GALLERY).mint([...readFileSync(here(file))], name)
  await app.market(GALLERY).listItem(nft, price)
  await app.nft(nft, GALLERY).transferOwnership(app.marketId)
}
// The page has no login, so every visitor is the anonymous principal. Give it 10,000 DANG to spend.
await app.token(Principal.anonymous()).payOut()

const market = { local: app.marketId.toText() }
const ids = { opend: market, nft: market, opend_assets: market, token: { local: app.tokenId.toText() } }
console.log(`\n  Marketplace  ${market.local}\n  DANG token   ${ids.token.local}`)

// Give the web page its canister ids, open the local network on port 8000, then serve the page on 8080.
mkdirSync(here('../.dfx/local'), { recursive: true })
writeFileSync(here('../.dfx/local/canister_ids.json'), JSON.stringify(ids, null, 2))
await pic.makeLive()
const root = fileURLToPath(here('..'))
const web = spawn(process.execPath, ['node_modules/webpack/bin/webpack.js', 'serve', '--mode', 'development'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
console.log('\n  Open http://localhost:8080  (Ctrl+C stops everything)\n')

let stopping = false
async function shutDown() {
  if (stopping) return
  stopping = true
  web.kill()
  await stop()
  process.exit()
}
process.on('SIGINT', shutDown)
process.on('SIGTERM', shutDown)
web.on('exit', shutDown)
