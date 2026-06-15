import { setupWalletSelector } from '@near-wallet-selector/core'
import { setupMeteorWallet } from '@near-wallet-selector/meteor-wallet'
import { setupModal } from '@near-wallet-selector/modal-ui'
import type { WalletSelector } from '@near-wallet-selector/core'
import type { WalletSelectorModal } from '@near-wallet-selector/modal-ui'
import { providers } from 'near-api-js'
import {NNT_CONTRACT_ID, NEARNEWS_CONTRACT_ID, NETWORK_ID, RPC_URL} from './config'
import '@near-wallet-selector/modal-ui/styles.css'

export let selector: WalletSelector
let modal: WalletSelectorModal


async function viewCall(methodName: any, args: any) {
    const provider = new providers.JsonRpcProvider({ url: RPC_URL })
    const result = await provider.query({
        request_type: 'call_function',
        account_id: NEARNEWS_CONTRACT_ID,
        method_name: methodName,
        args_base64: btoa(JSON.stringify(args)), // base64 encode the args
        finality: 'final',
    })

    return JSON.parse(Buffer.from(result.block_hash).toString())
}

// Use
// const story = await viewCall('get_story', { story_id: 0 })



async function changeCall(methodName: any, args: any) {
    const wallet = await selector.wallet() // get the connected wallet
    await wallet.signAndSendTransaction({
        receiverId: NEARNEWS_CONTRACT_ID,
        actions: [{
            type: 'FunctionCall' as const,
            params: {
                methodName,
                args,
                gas: '200000000000000',
                deposit: '0',
            }
        }]
    })
}

// Use
// await changeCall('vote_story', { story_id: 0, vote_true: true })



export async function initWallet() {
    selector = await setupWalletSelector({
        network: NETWORK_ID,
        modules: [setupMeteorWallet()], // which wallets to offer
    })

    modal = setupModal(selector, {
        contractId: NEARNEWS_CONTRACT_ID,
    })
}

export function showModal() { modal.show() }
export function isSignedIn() { return selector.isSignedIn() }
export async function getAccountId() { return selector.store.getState().accounts[0]?.accountId ?? null }
export async function signOut() {
    const wallet = await selector.wallet()
    await wallet.signOut()
}