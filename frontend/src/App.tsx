import { useState, useEffect, useCallback } from 'react'
import './App.css'
import { useToast, extractErrorMessage, ToastProvider } from './Toast'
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
    createStory,
    createUpdate,
    getAdminId,
    setExpirationTime,
    setStakeAmount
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
    | { type: 'post'; storyId: number | null }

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

function StoryDetail({story, isVoting, onVote, onSettle, onOpenUpdate, onOpenPost, onBack, onClose,}: {
    story: Story
    isVoting: boolean
    onVote: (upvote: boolean) => void
    onSettle: () => void
    onOpenUpdate: (updateIndex: number) => void
    onOpenPost: (storyID: number) => void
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

                <div className="action-row" style={{ marginTop: '10px' }}>
                    <button className="btn btn-primary" onClick={() => onOpenPost(story.story_id)}>
                        + Add Update
                    </button>
                </div>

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

interface PostModalProps {
    onClose: () => void
    onBack?: (() => void) | null
    story?: Story
    onSubmit: (data: { type: 'story' | 'update'; storyId?: number; description: string; fileLink: string }) => Promise<void>
}

function PostModal({ onClose, onBack, story, onSubmit }: PostModalProps) {
    const { showToast } = useToast()
    // If a story is provided, it's strictly an update for that story.
    const [isStory, setIsStory] = useState<boolean>(!story)
    const [storyIdInput, setStoryIdInput] = useState<string>(story ? story.story_id.toString() : '')
    const [description, setDescription] = useState<string>('')
    const [fileLink, setFileLink] = useState<string>('')
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!description.trim()) return showToast('Description is required!', 'info')

        const targetStoryId = !isStory ? parseInt(storyIdInput, 10) : undefined
        if (!isStory && isNaN(targetStoryId!)) {
            return showToast('Please enter a valid Story ID!', 'info')
        }

        try {
            setIsSubmitting(true)
            await onSubmit({
                type: isStory ? 'story' : 'update',
                storyId: targetStoryId,
                description,
                fileLink,
            })
            onClose()
        } catch (err) {
            console.error('Submission failed', err)
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className="detail-overlay" onClick={onClose}>
            <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
                <DetailHeader onBack={onBack || null} onClose={onClose} />

                <div className="story-card-top">
                    <span className="dashboard-title-text">
                        {story ? `Add Update to #${story.story_id}` : isStory ? 'Submit New Story' : 'Submit Timeline Update'}
                    </span>
                </div>

                {/* Only display the toggle if no specific contextual story was passed down */}
                {!story && (
                    <div className="toggle-container" style={{ margin: '1rem 0', display: 'flex', gap: '10px' }}>
                        <button
                            type="button"
                            className={`btn ${isStory ? 'btn-primary' : ''}`}
                            onClick={() => setIsStory(true)}
                        >
                            Standalone Story
                        </button>
                        <button
                            type="button"
                            className={`btn ${!isStory ? 'btn-primary' : ''}`}
                            onClick={() => setIsStory(false)}
                        >
                            Update Existing Story
                        </button>
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '1rem' }}>

                    {/* Ask for Story ID if user toggled to Update on an open/unbounded modal */}
                    {!isStory && !story && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            <label className="form-label">Target Story ID</label>
                            <input
                                type="number"
                                className="input-field"
                                placeholder="e.g. 0"
                                value={storyIdInput}
                                onChange={(e) => setStoryIdInput(e.target.value)}
                                required
                            />
                        </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <label className="form-label">Description</label>
                        <textarea
                            className="input-field"
                            style={{ minHeight: '100px', resize: 'vertical' }}
                            placeholder={isStory ? "What's the breaking news story?..." : "What is the update on this timeline?..."}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                        />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <label className="form-label">Attached File Link (Optional)</label>
                        <input
                            type="url"
                            className="input-field"
                            placeholder="https://example.com/evidence.pdf"
                            value={fileLink}
                            onChange={(e) => setFileLink(e.target.value)}
                        />
                    </div>

                    <div className="action-row" style={{ marginTop: '1rem' }}>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={isSubmitting}
                            style={{ width: '100%' }}
                        >
                            {isSubmitting ? 'Submitting to Chain...' : 'Submit Content'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}

function AppInner() {
    const { showToast, updateToast } = useToast()
    const [accountId, setAccountId] = useState<string | null>(null)
    const [loading, setLoading] = useState<boolean>(true)

    const [stories, setStories] = useState<Story[]>([])
    const [pageIndex, setPageIndex] = useState<number>(0)
    const [loadingPage, setLoadingPage] = useState<boolean>(true)
    const [hasNextPage, setHasNextPage] = useState<boolean>(true)

    const [selectedStoryId, setSelectedStoryId] = useState<number | null>(null)
    const [selectedStory, setSelectedStory] = useState<Story | null>(null)
    const [isVoting, setIsVoting] = useState<boolean>(false)

    const [isAdmin, setIsAdmin] = useState(false)
    const [expInput, setExpInput] = useState<string>('')
    const [stakeInput, setStakeInput] = useState<string>('')
    const [isSubmittingAdmin, setIsSubmittingAdmin] = useState<boolean>(false)

    // Navigation stack — last entry is what's currently shown.
    // Empty stack = dashboard. [story] = story detail. [story, update] = update detail.
    const [viewStack, setViewStack] = useState<DetailView[]>([])
    const currentView = viewStack.length > 0 ? viewStack[viewStack.length - 1] : null


    const checkAdminStatus = useCallback(async (connectedAccountId: string) => {
        try {
            const adminId = await getAdminId()
            // If the connected wallet matches the contract's admin, they are an admin!
            setIsAdmin(adminId === connectedAccountId)
        } catch (e) {
            console.error('Failed to fetch admin status', e)
            setIsAdmin(false)
        }
    }, [])

    useEffect(() => {
        initWallet().then(() => {
            if (isSignedIn()) {
                getAccountId().then((id) => {
                    setAccountId(id)
                    if (id) checkAdminStatus(id) // Check admin as soon as we know who is logged in
                })
            }

            selector.store.observable.subscribe(async (state) => {
                const id = state.accounts.length > 0 ? state.accounts[0].accountId : null
                setAccountId(id)
                if (id) {
                    checkAdminStatus(id)
                } else {
                    setIsAdmin(false) // Reset if they disconnect
                }
            })

            setLoading(false)
        })
    }, [checkAdminStatus])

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

    const openPost = (storyId?: number) => {
        setViewStack(prev => [...prev, { type: 'post', storyId: storyId }])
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
        if (!accountId) return showToast('Please connect your wallet first!', 'info')
        if (!currentView) return
        const toastId = showToast(upvote ? 'Submitting upvote…' : 'Submitting downvote…', 'pending')
        try {
            setIsVoting(true)
            await voteStory(currentView.storyId, upvote)
            await refreshSelectedStory()
            await refreshPage()
            updateToast(toastId, 'Vote recorded!', 'success')
        } catch (e) {
            console.error('Vote failed', e)
            updateToast(toastId, extractErrorMessage(e), 'error')
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleStory = async () => {
        if (!currentView) return
        const toastId = showToast('Judging story…', 'pending')
        try {
            await judgeStory(currentView.storyId)
            await refreshSelectedStory()
            await refreshPage()
            updateToast(toastId, 'Story judged!', 'success')
        } catch (e) {
            console.error('Settle attempt failed', e)
            updateToast(toastId, extractErrorMessage(e), 'error')
        }
    }

    const handleVoteUpdate = async (upvote: boolean) => {
        if (!accountId) return showToast('Please connect your wallet first!', 'info')
        if (!currentView || currentView.type !== 'update') return
        const toastId = showToast(upvote ? 'Submitting upvote…' : 'Submitting downvote…', 'pending')
        try {
            setIsVoting(true)
            await voteUpdate(currentView.storyId, currentView.updateIndex, upvote)
            await refreshSelectedStory()
            updateToast(toastId, 'Vote recorded!', 'success')
        } catch (e) {
            console.error('Vote failed', e)
            updateToast(toastId, extractErrorMessage(e), 'error')
        } finally {
            setIsVoting(false)
        }
    }

    const handleSettleUpdate = async () => {
        if (!currentView || currentView.type !== 'update') return
        const toastId = showToast('Judging update…', 'pending')
        try {
            await judgeUpdate(currentView.storyId, currentView.updateIndex)
            await refreshSelectedStory()
            updateToast(toastId, 'Update judged!', 'success')
        } catch (e) {
            console.error('Settle attempt failed', e)
            updateToast(toastId, extractErrorMessage(e), 'error')
        }
    }

    const handleSubmitPost = async (data: { type: 'story' | 'update'; storyId?: number; description: string; fileLink: string }) => {
        if (!accountId) {
            showToast('Please connect your wallet first!', 'info')
            return
        }

        const toastId = showToast(
            data.type === 'story' ? 'Submitting story…' : 'Submitting update…',
            'pending'
        )

        try {
            if (data.type === 'story') {
                await createStory(data.description, data.fileLink)
            } else if (data.type === 'update' && data.storyId !== undefined) {
                await createUpdate(data.storyId, data.description, data.fileLink)
            }

            updateToast(toastId, data.type === 'story' ? 'Story submitted!' : 'Update submitted!', 'success')

            // Refresh the UI to show the new content
            await refreshPage()
            if (selectedStoryId !== null) {
                await refreshSelectedStory()
            }
        } catch (e) {
            console.error('Submission failed', e)
            updateToast(toastId, extractErrorMessage(e), 'error')
            throw e
        }
    }

    const handleAdminExpiration = async () => {
        if (!expInput || isSubmittingAdmin) return
        const toastId = showToast('Updating expiration…', 'pending')
        try {
            setIsSubmittingAdmin(true)
            await setExpirationTime(Number(expInput))
            updateToast(toastId, 'Expiration updated successfully!', 'success')
            setExpInput('')
        } catch (err) {
            console.error('Failed to set expiration:', err)
            updateToast(toastId, extractErrorMessage(err), 'error')
        } finally {
            setIsSubmittingAdmin(false)
        }
    }

    const handleAdminStake = async () => {
        if (!stakeInput || isSubmittingAdmin) return
        const toastId = showToast('Updating stake requirement…', 'pending')
        try {
            setIsSubmittingAdmin(true)
            await setStakeAmount(Number(stakeInput))
            updateToast(toastId, 'Stake requirement updated successfully!', 'success')
            setStakeInput('')
        } catch (err) {
            console.error('Failed to set stake:', err)
            updateToast(toastId, extractErrorMessage(err), 'error')
        } finally {
            setIsSubmittingAdmin(false)
        }
    }

    if (loading) return <div className="empty-state">Connecting to NEAR Protocol…</div>

    return (
        <div className="dashboard-container">
            <header className="dashboard-header">
                <div className="dashboard-title">
                    <span className="dashboard-title-text">NEARNews</span>
                    <button className="page-btn" onClick={() => openPost()}>+</button>
                </div>

                {isAdmin && (
                    <div className="admin-topbar-panel">
                        <span className="admin-panel-label">Admin</span>

                        <div className="admin-input-group">
                            <input
                                type="number"
                                min="1"
                                className="admin-input-sleek"
                                placeholder="Exp (ms)..."
                                value={expInput}
                                onChange={(e) => setExpInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAdminExpiration()}
                                disabled={isSubmittingAdmin}
                            />
                            <button
                                className="admin-submit-btn"
                                onClick={handleAdminExpiration}
                                disabled={isSubmittingAdmin}
                            >
                                ✓
                            </button>
                        </div>

                        <div className="admin-input-group">
                            <input
                                type="number"
                                min="1"
                                className="admin-input-sleek"
                                placeholder="Stake (NNT)..."
                                value={stakeInput}
                                onChange={(e) => setStakeInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAdminStake()}
                                disabled={isSubmittingAdmin}
                            />
                            <button
                                className="admin-submit-btn"
                                onClick={handleAdminStake}
                                disabled={isSubmittingAdmin}
                            >
                                ✓
                            </button>
                        </div>
                    </div>
                )}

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
                    onOpenPost={openPost} /* <--- Add this line! */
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

            {currentView?.type === 'post' && (
                <PostModal
                    onClose={closeAll}
                    onBack={viewStack.length > 1 ? goBack : null}
                    onSubmit={handleSubmitPost}
                    story={currentView.storyId !== null && currentView.storyId !== undefined ? selectedStory || undefined : undefined}
                />
            )}
        </div>
    )
}

// Wrap in ToastProvider here so main.tsx doesn't need to change —
// `App` is still the single exported entry point, just with toasts available inside.
export function App() {
    return (
        <ToastProvider>
            <AppInner />
        </ToastProvider>
    )
}