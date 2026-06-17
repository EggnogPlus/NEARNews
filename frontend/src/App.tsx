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
    voteUpdate,
    judgeUpdate,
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

// A view is either the story detail, or a specific update within that story.
// Kept as a stack so "back" always returns to wherever you came from.
type DetailView =
    | { type: 'story'; storyId: number }
    | { type: 'update'; storyId: number; updateIndex: number }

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

// Shared header used by both the story detail and the update detail —
// back arrow on the left (same glyph as pagination), close button on the right.
function DetailHeader({ onBack, onClose }: { onBack: (() => void) | null; onClose: () => void }) {
    return (
        <div className="detail-nav-row">
            {onBack ? (
                <button className="page-btn" onClick={onBack} aria-label="Back">‹</button>
            ) : (
                <span />
            )}
            <button className="detail-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
    )
}

function StoryDetail({
                         story,
                         isVoting,
                         onVote,
                         onSettle,
                         onOpenUpdate,
                         onBack,
                         onClose,
                     }: {
    story: Story
    isVoting: boolean
    onVote: (upvote: boolean) => void
    onSettle: () => void
    onOpenUpdate: (updateIndex: number) => void
    onBack: (() => void) | null
    onClose: () => void
}) {
    return (
        <div className="detail-overlay" onClick={onClose}>
            <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
                <DetailHeader onBack={onBack} onClose={onClose} />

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
                            <div
                                key={idx}
                                className="update-item update-item-clickable"
                                onClick={() => onOpenUpdate(idx)}
                            >
                                <div className="update-item-top">
                                    <p className="update-item-desc">{upd.update_description}</p>
                                    <StatusPill status={upd.status} />
                                </div>
                                <div className="update-item-bottom">
                                    <small className="story-meta">By: {upd.user_id}</small>
                                    <div className="vote-counts">
                                        <span className="vote-up">▲ {upd.upvotes}</span>
                                        <span className="vote-down">▼ {upd.downvotes}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

function UpdateDetail({story, updateIndex, isVoting, onVote, onSettle, onBack, onClose,}: {
    story: Story
    updateIndex: number
    isVoting: boolean
    onVote: (upvote: boolean) => void
    onSettle: () => void
    onBack: (() => void) | null
    onClose: () => void
}) {
    const update = story.updates[updateIndex]
    if (!update) return null

    return (
        <div className="detail-overlay" onClick={onClose}>
            <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
                <DetailHeader onBack={onBack} onClose={onClose} />

                <div className="story-card-top">
                    <span className="story-index">Update on #{story.story_id}</span>
                    <StatusPill status={update.status} />
                </div>

                <h3 className="detail-title">{update.update_description}</h3>
                <p className="story-card-author">{update.user_id}</p>

                {update.file_link && (
                    <p><a href={update.file_link} target="_blank" rel="noreferrer">View attached file ↗</a></p>
                )}

                <div className="story-card-footer" style={{ margin: '1rem 0' }}>
                    <div className="vote-counts">
                        <span className="vote-up">▲ Upvotes: {update.upvotes}</span>
                        <span className="vote-down">▼ Downvotes: {update.downvotes}</span>
                    </div>
                </div>

                {update.status === 'Pending' && (
                    <div className="action-row">
                        <button className="btn btn-upvote" disabled={isVoting} onClick={() => onVote(true)}>
                            Upvote
                        </button>
                        <button className="btn btn-downvote" disabled={isVoting} onClick={() => onVote(false)}>
                            Downvote
                        </button>
                        <button className="btn btn-settle" onClick={onSettle}>
                            Judge update
                        </button>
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

    // Navigation stack — last entry is what's currently shown.
    // Empty stack = dashboard. [story] = story detail. [story, update] = update detail.
    const [viewStack, setViewStack] = useState<DetailView[]>([])
    const currentView = viewStack.length > 0 ? viewStack[viewStack.length - 1] : null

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
        if (!currentView) return
        try {
            const story = await getStory(currentView.storyId)
            setSelectedStory(story)
            setSelectedStoryId(currentView.storyId)
        } catch (e) {
            console.error('Failed to fetch story detail', e)
        }
    }, [currentView])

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

    const openStory = (storyId: number) => {
        setViewStack(prev => [...prev, { type: 'story', storyId }])
    }

    const openUpdate = (updateIndex: number) => {
        if (!currentView) return
        setViewStack(prev => [...prev, { type: 'update', storyId: currentView.storyId, updateIndex }])
    }

    const goBack = () => {
        setViewStack(prev => prev.slice(0, -1))
    }

    const closeAll = () => {
        setViewStack([])
        setSelectedStoryId(null)
        setSelectedStory(null)
    }

    const handleVote = async (upvote: boolean) => {
        if (!accountId) return alert('Please connect your wallet first!')
        if (!currentView) return
        try {
            setIsVoting(true)
            await voteStory(currentView.storyId, upvote)
            await refreshSelectedStory()
            await refreshPage()
        } catch (e) {
            console.error('Vote failed', e)
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleStory = async () => {
        if (!currentView) return
        try {
            await judgeStory(currentView.storyId)
            await refreshSelectedStory()
            await refreshPage()
        } catch (e) {
            console.error('Settle attempt failed', e)
        }
    }

    const handleVoteUpdate = async (upvote: boolean) => {
        if (!accountId) return alert('Please connect your wallet first!')
        if (!currentView || currentView.type !== 'update') return
        try {
            setIsVoting(true)
            await voteUpdate(currentView.storyId, currentView.updateIndex, upvote)
            await refreshSelectedStory()
        } catch (e) {
            console.error('Vote failed', e)
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleUpdate = async () => {
        if (!currentView || currentView.type !== 'update') return
        try {
            await judgeUpdate(currentView.storyId, currentView.updateIndex)
            await refreshSelectedStory()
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
                            <StoryCard key={story.story_id} story={story} onOpen={openStory} />
                        ))}
                    </div>
                )}
            </main>

            {currentView?.type === 'story' && selectedStory && (
                <StoryDetail
                    story={selectedStory}
                    isVoting={isVoting}
                    onVote={handleVote}
                    onSettle={handleSettleStory}
                    onOpenUpdate={openUpdate}
                    onBack={viewStack.length > 1 ? goBack : null}
                    onClose={closeAll}
                />
            )}

            {currentView?.type === 'update' && selectedStory && (
                <UpdateDetail
                    story={selectedStory}
                    updateIndex={currentView.updateIndex}
                    isVoting={isVoting}
                    onVote={handleVoteUpdate}
                    onSettle={handleSettleUpdate}
                    onBack={goBack}
                    onClose={closeAll}
                />
            )}
        </div>
    )
}