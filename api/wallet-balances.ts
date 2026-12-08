import { walletBalances } from '../server/wallet-balances.js'

export default { fetch: (request: Request) => walletBalances(request, process.env.TRADE_CREDIT_READ_RPC) }
