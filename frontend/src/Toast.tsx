import { createContext, useCallback, useContext, useRef, useState } from 'react'

type ToastVariant = 'success' | 'error' | 'info' | 'pending'

interface Toast {
    id: number
    variant: ToastVariant
    message: string
}

interface ToastContextValue {
    showToast: (message: string, variant?: ToastVariant) => number
    updateToast: (id: number, message: string, variant: ToastVariant) => void
    dismissToast: (id: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function extractErrorMessage(err: unknown): string {
    if (!err) return 'Something went wrong.'

    if (typeof err === 'string') return err

    if (err instanceof Error) {
        const msg = err.message

        if (msg.includes('rate limit') || msg.includes('Rate limit')) {
            return 'Rate limit exceeded. Please wait a moment and try again.'
        }
        if (msg.includes('doesn\'t have enough balance') || msg.includes('not enough balance')) {
            return 'Not enough tokens to complete this action.'
        }
        if (msg.includes('User closed the window') || msg.includes('rejected')) {
            return 'Transaction was cancelled.'
        }
        if (msg.includes('Exceeded the prepaid gas')) {
            return 'Transaction ran out of gas. Try again with a higher gas limit.'
        }
        if (msg.includes('CORS')) {
            return 'Too many Transactions. Try again later.'
        }

        return msg
    }

    return 'Something went wrong.'
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([])
    const nextId = useRef(0)
    const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map())

    const clearTimer = (id: number) => {
        const existing = timers.current.get(id)
        if (existing) {
            clearTimeout(existing)
            timers.current.delete(id)
        }
    }

    const scheduleDismiss = (id: number, variant: ToastVariant) => {
        clearTimer(id)
        if (variant === 'pending') return

        const timeout = variant === 'error' ? 7000 : 5000
        const handle = setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id))
            timers.current.delete(id)
        }, timeout)
        timers.current.set(id, handle)
    }

    const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
        const id = nextId.current++
        setToasts(prev => [...prev, { id, variant, message }])
        scheduleDismiss(id, variant)
        return id
    }, [])

    const updateToast = useCallback((id: number, message: string, variant: ToastVariant) => {
        setToasts(prev => prev.map(t => (t.id === id ? { ...t, message, variant } : t)))
        scheduleDismiss(id, variant)
    }, [])

    const dismissToast = useCallback((id: number) => {
        clearTimer(id)
        setToasts(prev => prev.filter(t => t.id !== id))
    }, [])

    return (
        <ToastContext.Provider value={{ showToast, updateToast, dismissToast }}>
            {children}
            <div className="toast-stack">
                {toasts.map(toast => (
                    <div
                        key={toast.id}
                        className={`toast toast-${toast.variant}`}
                        onClick={() => toast.variant !== 'pending' && dismissToast(toast.id)}
                    >
                        <span className="toast-icon">
                            {toast.variant === 'pending' ? (
                                <span className="toast-spinner" />
                            ) : toast.variant === 'success' ? '✓' : toast.variant === 'error' ? '✕' : 'i'}
                        </span>
                        <span className="toast-message">{toast.message}</span>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    )
}

export function useToast(): ToastContextValue {
    const ctx = useContext(ToastContext)
    if (!ctx) {
        throw new Error('useToast must be used within a ToastProvider')
    }
    return ctx
}