import { createContext, useCallback, useContext, useRef, useState } from 'react'

type ToastVariant = 'success' | 'error' | 'info'

interface Toast {
    id: number
    variant: ToastVariant
    message: string
}

interface ToastContextValue {
    showToast: (message: string, variant?: ToastVariant) => void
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

        return msg
    }

    return 'Something went wrong.'
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([])
    const nextId = useRef(0)

    const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
        const id = nextId.current++
        setToasts(prev => [...prev, { id, variant, message }])

        const timeout = variant === 'error' ? 7000 : 5000
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id))
        }, timeout)
    }, [])

    const dismiss = (id: number) => {
        setToasts(prev => prev.filter(t => t.id !== id))
    }

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div className="toast-stack">
                {toasts.map(toast => (
                    <div key={toast.id} className={`toast toast-${toast.variant}`} onClick={() => dismiss(toast.id)}>
                        <span className="toast-icon">
                            {toast.variant === 'success' ? '✓' : toast.variant === 'error' ? '✕' : 'i'}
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