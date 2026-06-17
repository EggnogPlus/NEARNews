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


async function viewCall(methodName: string, args: object, contractId: string = NEARNEWS_CONTRACT_ID) {
    const provider = new providers.JsonRpcProvider({ url: RPC_URL })
    const result = await provider.query<any>({
        request_type: 'call_function',
        account_id: contractId,
        method_name: methodName,
        args_base64: btoa(JSON.stringify(args)),
        finality: 'final',
    })
    // result.result is a Uint8Array of bytes, decode it properly
    return JSON.parse(new TextDecoder().decode(new Uint8Array(result.result)))
}

async function changeCall(methodName: string, args: object, deposit: string = '0', contractId: string = NEARNEWS_CONTRACT_ID) {
    const wallet = await selector.wallet()
    return await wallet.signAndSendTransaction({
        receiverId: contractId,
        actions: [{
            type: 'FunctionCall',
            params: {
                methodName,
                args,
                gas: '100000000000000',
                deposit,
            }
        }]
    })
}

// Use
// const story = await viewCall('get_story', { story_id: 0 })
// await changeCall('vote_story', { story_id: 0, vote_true: true })

export async function getStory(storyId: number) {
    return await viewCall('get_story', { story_id: storyId })
}

export async function getAdminId(): Promise<string> {
    // something like "obarclay.testnet"
    return await viewCall('get_admin', {})
}

async function isStorageRegistered(accountId: string): Promise<boolean> {
    const result = await viewCall('storage_balance_of', { account_id: accountId }, NNT_CONTRACT_ID)
    return result !== null
}

export async function ensureStorageRegistered(accountId: string) {
    const registered = await isStorageRegistered(accountId)
    if (registered) return

    await changeCall(
        'storage_deposit',
        { account_id: accountId },
        '1250000000000000000000', // 0.00125 NEAR in yoctoNEAR — standard NEP-141 storage cost
        NNT_CONTRACT_ID
    )
}

export async function voteStory(storyId: number, voteTrue: boolean) {
    return await changeCall('vote_story', { story_id: storyId, vote_true: voteTrue })
}

export async function judgeStory(storyId: number) {
    return await changeCall('jje_story', { story_id: storyId })
}

export async function voteUpdate(storyId: number, updateIndex: number, voteTrue: boolean) {
    return await changeCall('vote_update', { story_id: storyId, update_index: updateIndex, vote_true: voteTrue })
}

export async function judgeUpdate(storyId: number, updateIndex: number) {
    return await changeCall('jje_update', { story_id: storyId, update_index: updateIndex })
}

export async function createStory(description: string, fileLink: string) {
    const accountId = await getAccountId()
    if (accountId) await ensureStorageRegistered(accountId)

    const stake_amount = await viewCall("get_stake_amount", {})
    return await changeCall(
        'ft_transfer_call',
        {
            receiver_id: NEARNEWS_CONTRACT_ID,
            amount: stake_amount.toString(),   // always stake min amount
            msg: `create_story:${description}|${fileLink}`
        },
        '1',
        NNT_CONTRACT_ID
    )
}

export async function createUpdate(storyId: number, description: string, fileLink: string) {
    const accountId = await getAccountId()
    if (accountId) await ensureStorageRegistered(accountId)

    const stake_amount = await viewCall("get_stake_amount", {})
    return await changeCall(
        'ft_transfer_call',
        {
            receiver_id: NEARNEWS_CONTRACT_ID,
            amount: stake_amount.toString(), // always stake min amount
            msg: `create_update:${storyId}|${description}|${fileLink}`
        },
        '1',
        NNT_CONTRACT_ID
    )
}

export async function getLatestStories(page_index: number) {
    return await viewCall('get_latest_stories', { page_index })
}

export async function setExpirationTime(expirationMs: number) {
    return await changeCall('set_expiration_time', { new_time: expirationMs.toString() })
}

export async function setStakeAmount(newStake: number) {
    return await changeCall('set_stake_amount', { new_stake: newStake.toString() })
}


export async function initWallet() {
    selector = await setupWalletSelector({
        network: NETWORK_ID,
        relayerUrl: RPC_URL,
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