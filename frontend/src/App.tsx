import { useState, useEffect, useCallback } from 'react'
import './App.css'
import {
    initWallet,
    isSignedIn,
    getAccountId,
    showModal,
    signOut,
    selector
} from './wallet'

export type PostStatus = 'Pending' | 'Accepted' | 'Rejected'

export interface StoryUpdate {
    user_id: string
    created_at: string
    status: PostStatus
    update_description: string
    file_link: string
    upvotes: string
    downvotes: string
}

export interface Story {
    story_id: number
    updates: StoryUpdate[]
    user_id: string
    created_at: string
    status: PostStatus
    story_description: string
    file_link: string
    upvotes: string
    downvotes: string
}

import { getStory, voteStory, judgeStory } from './wallet'

export function App() {
    const [accountId, setAccountId] = useState<string | null>(null)
    const [currentStory, setCurrentStory] = useState<Story | null>(null)
    const [storyIdInput, setStoryIdInput] = useState<number>(0)
    const [loadingStory, setLoadingStory] = useState<boolean>(true)
    const [loading, setLoading] = useState<boolean>(true)
    const [isVoting, setIsVoting] = useState<boolean>(false)

    const refreshStoryData = useCallback(async () => {
        try {
            setCurrentStory(null)
            setLoadingStory(true)
            const story = await getStory(storyIdInput)
            setCurrentStory(story)
        } catch (e) {
            console.error('Failed to fetch story from blockchain', e)
            setCurrentStory(null)
        } finally {
            setLoadingStory(false)
        }
    }, [storyIdInput])

    useEffect(() => {
        initWallet().then(() => {
            if (isSignedIn()) {
                getAccountId().then(setAccountId)
            }

            selector.store.observable.subscribe(async (state) => {
                if (state.accounts.length > 0) {
                    setAccountId(state.accounts[0].accountId)
                } else {
                    setAccountId(null)
                }
            })

            setLoading(false)
        })
    }, [])

    useEffect(() => {
        // refreshStoryData()
        // const interval = setInterval(refreshStoryData, 10_000)
        // return () => clearInterval(interval)
        refreshStoryData()
    }, [refreshStoryData, storyIdInput])

    const handleVote = async (upvote: boolean) => {
        if (!accountId) return alert('Please connect your wallet first!')
        try {
            setIsVoting(true)
            await voteStory(storyIdInput, upvote)
            await refreshStoryData()
        } catch (e) {
            console.error('Vote failed', e)
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleStory = async () => {
        try {
            await judgeStory(storyIdInput)
            await refreshStoryData()
        } catch (e) {
            console.error('Settle attempt failed', e)
        }
    }

    if (loading) return <div className="empty-state">Connecting to NEAR Protocol…</div>

    return (
        <div className="app-container">
            <header className="app-header">
                <h2>📰 NEARNews Portal</h2>
                {accountId ? (
                    <div className="account-info">
                        <span className="account-id">{accountId}</span>
                        <button className="btn" onClick={() => signOut().then(() => setAccountId(null))}>Disconnect</button>
                    </div>
                ) : (
                    <button className="btn btn-primary" onClick={showModal}>Connect Wallet</button>
                )}
            </header>

            <div className="search-box">
                <label htmlFor="story-search">Search Story ID: </label>
                <input
                    id="story-search"
                    type="number"
                    value={storyIdInput}
                    onChange={(e) => setStoryIdInput(Number(e.target.value))}
                    className="search-input"
                />
            </div>

            <main>
                {currentStory ? ( <div className="story-card">
                        <h3>Story #{currentStory.story_id}</h3>
                        <p style={{ fontSize: '1.1rem', margin: '10px 0' }}>{currentStory.story_description}</p>

                        <div className="story-meta">
                            Posted by: {currentStory.user_id} | Status: <strong>{currentStory.status}</strong>
                        </div>

                        {currentStory.file_link && (
                            <p><a href={currentStory.file_link} target="_blank" rel="noreferrer">🔗 View Attached File</a></p>
                        )}

                        <hr style={{ border: '0', borderTop: '1px solid #e4e4e7', margin: '1rem 0' }} />

                        <div className="metrics-row">
                            <span>👍 Upvotes: {currentStory.upvotes}</span>
                            <span>👎 Downvotes: {currentStory.downvotes}</span>
                        </div>

                        {currentStory.status === 'Pending' && (
                            <div className="action-row">
                                <button className="btn btn-upvote" disabled={isVoting} onClick={() => handleVote(true)}>
                                    Upvote
                                </button>
                                <button className="btn btn-downvote" disabled={isVoting} onClick={() => handleVote(false)}>
                                    Downvote
                                </button>
                                <button className="btn btn-settle" onClick={handleSettleStory}>
                                    ⚖️ JJE Settle
                                </button>
                            </div>
                        )}

                        {currentStory.updates.length > 0 && (
                            <div className="updates-section">
                                <h4>Timeline Updates ({currentStory.updates.length})</h4>
                                {currentStory.updates.map((upd, idx) => (
                                    <div key={idx} className="update-item">
                                        <p style={{ margin: '4px 0' }}>{upd.update_description}</p>
                                        <small className="story-meta">Status: {upd.status} | By: {upd.user_id}</small>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : ( !loadingStory ? (
                        <p className="empty-state">No story active or found at ID {storyIdInput}.</p>
                    ): (
                        <div className="empty-state">Loading...</div>
                    )
                )}
            </main>
        </div>
    )
}