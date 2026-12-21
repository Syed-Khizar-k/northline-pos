import { create } from 'zustand'

export interface ConfirmRequest {
  title: string
  body?: string
  confirmLabel?: string
  /** Styles the confirm button as destructive. */
  danger?: boolean
}

interface ConfirmState {
  request: (ConfirmRequest & { resolve: (ok: boolean) => void }) | null
}
export const useConfirmStore = create<ConfirmState>(() => ({ request: null }))

/**
 * Ask before an action that cannot be undone (void, refund, clearing a cheque).
 * Resolves `true` only when the user explicitly confirms. Rendered by <ConfirmHost />.
 */
export function confirm(request: ConfirmRequest): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.getState().request?.resolve(false)
    useConfirmStore.setState({
      request: {
        ...request,
        resolve: (ok) => {
          useConfirmStore.setState({ request: null })
          resolve(ok)
        },
      },
    })
  })
}
