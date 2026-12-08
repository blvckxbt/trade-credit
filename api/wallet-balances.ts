import { walletBalances } from '../server/wallet-balances.js'

export default { fetch: (request: Request) => walletBalances(request) }
