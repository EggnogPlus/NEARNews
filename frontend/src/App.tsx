import { useState, useEffect, useCallback } from 'react'
import './App.css'
import {
    initWallet,
    isSignedIn,
    getAccountId,
    showModal,
    signOut,
    selector,
    getStory,
    getLatestStories,
    voteStory,
    judgeStory,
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

// Maximum number of timeline dots shown on a card before we truncate to "+N more"
const MAX_TIMELINE_DOTS = 6

function statusDotColor(status: PostStatus): string {
    if (status === 'Accepted') return 'dot-accepted'
    if (status === 'Rejected') return 'dot-rejected'
    return 'dot-pending'
}

function StatusPill({ status }: { status: PostStatus }) {
    const cls =
        status === 'Accepted' ? 'pill-accepted' :
            status === 'Rejected' ? 'pill-rejected' :
                'pill-pending'
    return <span className={`status-pill ${cls}`}>{status}</span>
}

// The timeline shows the story's own post as the first dot, then each update in order.
// Capped at MAX_TIMELINE_DOTS — the most recent dots win, since they're most relevant.
function StoryTimeline({ story }: { story: Story }) {
    const allDots: PostStatus[] = [story.status, ...story.updates.map(u => u.status)]
    const overflow = allDots.length - MAX_TIMELINE_DOTS
    const visibleDots = overflow > 0 ? allDots.slice(overflow) : allDots

    return (
        <div className="timeline-row">
            <div className="timeline-track">
                {overflow > 0 && <span className="timeline-overflow">+{overflow-1}</span>}
                {visibleDots.map((status, idx) => (
                    <div className="timeline-segment" key={idx}>
                        <div className={`timeline-dot ${statusDotColor(status)}`} />
                        {idx < visibleDots.length - 1 && <div className="timeline-line" />}
                    </div>
                ))}
            </div>
        </div>
    )
}

function StoryCard({ story, onOpen }: { story: Story; onOpen: (id: number) => void }) {
    return (
        <div className="story-grid-card" onClick={() => onOpen(story.story_id)}>
            <div className="story-card-top">
                <span className="story-index">#{story.story_id}</span>
                <StatusPill status={story.status} />
            </div>

            <p className="story-card-title">{story.story_description}</p>
            <p className="story-card-author">{story.user_id}</p>

            <StoryTimeline story={story} />

            <div className="story-card-footer">
                <div className="vote-counts">
                    <span className="vote-up">▲ {story.upvotes}</span>
                    <span className="vote-down">▼ {story.downvotes}</span>
                </div>
                <span className="update-count">
                    {story.updates.length === 0 ? 'no updates' : `${story.updates.length} update${story.updates.length === 1 ? '' : 's'}`}
                </span>
            </div>
        </div>
    )
}

function StoryDetail({
                         story,
                         isVoting,
                         onVote,
                         onSettle,
                         onClose,
                     }: {
    story: Story
    isVoting: boolean
    onVote: (upvote: boolean) => void
    onSettle: () => void
    onClose: () => void
}) {
    return (
        <div className="detail-overlay" onClick={onClose}>
            <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
                <button className="detail-close" onClick={onClose} aria-label="Close">✕</button>

                <div className="story-card-top">
                    <span className="story-index">#{story.story_id}</span>
                    <StatusPill status={story.status} />
                </div>

                <h3 className="detail-title">{story.story_description}</h3>
                <p className="story-card-author">{story.user_id}</p>

                {story.file_link && (
                    <p><a href={story.file_link} target="_blank" rel="noreferrer">View attached file ↗</a></p>
                )}

                <div className="story-card-footer" style={{ margin: '1rem 0' }}>
                    <div className="vote-counts">
                        <span className="vote-up">▲ Upvotes: {story.upvotes}</span>
                        <span className="vote-down">▼ Downvotes: {story.downvotes}</span>
                    </div>
                </div>

                {story.status === 'Pending' && (
                    <div className="action-row">
                        <button className="btn btn-upvote" disabled={isVoting} onClick={() => onVote(true)}>
                            Upvote
                        </button>
                        <button className="btn btn-downvote" disabled={isVoting} onClick={() => onVote(false)}>
                            Downvote
                        </button>
                        <button className="btn btn-settle" onClick={onSettle}>
                            Judge story
                        </button>
                    </div>
                )}

                {story.updates.length > 0 && (
                    <div className="updates-section">
                        <h4>Timeline updates ({story.updates.length})</h4>
                        {story.updates.map((upd, idx) => (
                            <div key={idx} className="update-item">
                                <p style={{ margin: '4px 0' }}>{upd.update_description}</p>
                                <small className="story-meta">Status: {upd.status} · By: {upd.user_id}</small>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

export function App() {
    const [accountId, setAccountId] = useState<string | null>(null)
    const [loading, setLoading] = useState<boolean>(true)

    const [stories, setStories] = useState<Story[]>([])
    const [pageIndex, setPageIndex] = useState<number>(0)
    const [loadingPage, setLoadingPage] = useState<boolean>(true)
    const [hasNextPage, setHasNextPage] = useState<boolean>(true)

    const [selectedStoryId, setSelectedStoryId] = useState<number | null>(null)
    const [selectedStory, setSelectedStory] = useState<Story | null>(null)
    const [isVoting, setIsVoting] = useState<boolean>(false)

    const refreshPage = useCallback(async () => {
        try {
            setLoadingPage(true)
            const result = await getLatestStories(pageIndex)
            const page: Story[] = Array.isArray(result) ? result : []
            setStories(page)
            // If we got a full page back, assume there may be more after it
            setHasNextPage(page.length === 10)
        } catch (e) {
            console.error('Failed to fetch latest stories', e)
            setStories([])
        } finally {
            setLoadingPage(false)
        }
    }, [pageIndex])

    const refreshSelectedStory = useCallback(async () => {
        if (selectedStoryId === null) return
        try {
            const story = await getStory(selectedStoryId)
            setSelectedStory(story)
        } catch (e) {
            console.error('Failed to fetch story detail', e)
        }
    }, [selectedStoryId])

    useEffect(() => {
        initWallet().then(() => {
            if (isSignedIn()) {
                getAccountId().then(setAccountId)
            }

            selector.store.observable.subscribe(async (state) => {
                setAccountId(state.accounts.length > 0 ? state.accounts[0].accountId : null)
            })

            setLoading(false)
        })
    }, [])

    useEffect(() => {
        refreshPage()
    }, [refreshPage])

    useEffect(() => {
        refreshSelectedStory()
    }, [refreshSelectedStory])

    const handleVote = async (upvote: boolean) => {
        if (!accountId) return alert('Please connect your wallet first!')
        if (selectedStoryId === null) return
        try {
            setIsVoting(true)
            await voteStory(selectedStoryId, upvote)
            await refreshSelectedStory()
            await refreshPage()
        } catch (e) {
            console.error('Vote failed', e)
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleStory = async () => {
        if (selectedStoryId === null) return
        try {
            await judgeStory(selectedStoryId)
            await refreshSelectedStory()
            await refreshPage()
        } catch (e) {
            console.error('Settle attempt failed', e)
        }
    }

    if (loading) return <div className="empty-state">Connecting to NEAR Protocol…</div>

    return (
        <div className="dashboard-container">
            <header className="dashboard-header">
                <div className="dashboard-title">
                    <span className="dashboard-title-text">NEARNews</span>
                </div>

                <div className="dashboard-controls">
                    <div className="pagination">
                        <button
                            className="page-btn"
                            disabled={pageIndex === 0}
                            onClick={() => setPageIndex(p => Math.max(0, p - 1))}
                            aria-label="Previous page"
                        >‹</button>
                        <span className="page-label">Stories {pageIndex * 10}–{pageIndex * 10 + 9}</span>
                        <button
                            className="page-btn"
                            disabled={!hasNextPage}
                            onClick={() => setPageIndex(p => p + 1)}
                            aria-label="Next page"
                        >›</button>
                    </div>

                    {accountId ? (
                        <div className="account-info">
                            <span className="account-id">{accountId}</span>
                            <button className="btn" onClick={() => signOut().then(() => setAccountId(null))}>Disconnect</button>
                        </div>
                    ) : (
                        <button className="btn btn-primary" onClick={showModal}>Connect wallet</button>
                    )}
                </div>
            </header>

            <main>
                {loadingPage ? (
                    <div className="empty-state">Loading stories…</div>
                ) : stories.length === 0 ? (
                    <div className="empty-state">No stories found on this page.</div>
                ) : (
                    <div className="story-grid">
                        {stories.map(story => (
                            <StoryCard key={story.story_id} story={story} onOpen={setSelectedStoryId} />
                        ))}
                    </div>
                )}
            </main>

            {selectedStory && (
                <StoryDetail
                    story={selectedStory}
                    isVoting={isVoting}
                    onVote={handleVote}
                    onSettle={handleSettleStory}
                    onClose={() => { setSelectedStoryId(null); setSelectedStory(null) }}
                />
            )}
        </div>
    )
}