import { useEffect, useState } from "react"
import { initWallet, isSignedIn, getAccountId, showModal, signOut, selector } from './wallet'

function App() {
    const [accountId, setAccountId] = useState<string | null>(null)

    useEffect(() => {
        initWallet().then(() => {
            // Check if already signed in on page load
            if (isSignedIn()) {
                getAccountId().then(setAccountId)
            }

            // Listen for wallet connection changes
            selector.store.observable.subscribe(async (state) => {
                if (state.accounts.length > 0) {
                    setAccountId(state.accounts[0].accountId)
                } else {
                    setAccountId(null)
                }
            })
        })
    }, [])

    return (
        <div>
            {accountId
                ? <button onClick={() => signOut().then(() => setAccountId(null))}>
                    Sign out ({accountId})
                </button>
                : <button onClick={showModal}>Connect Wallet</button>
            }
        </div>
    )
}

export { App }