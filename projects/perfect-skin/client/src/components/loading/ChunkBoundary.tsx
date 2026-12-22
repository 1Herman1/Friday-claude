import { Component, type ReactNode } from 'react'
import { LoadError } from './LoadingState'
import { canRetryRoute, retryRejectedChunks } from './retryable-lazy'

type BoundaryProps = {children: ReactNode; resetKey?: string}
type BoundaryState = {failure: { error: unknown } | null; resetKey?: string}
export class ChunkBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {failure: null}
  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState) {
    return props.resetKey !== state.resetKey ? {failure: null, resetKey: props.resetKey} : null
  }
  static getDerivedStateFromError(error: unknown) { return {failure: {error}} }
  retry = () => {
    if (!canRetryRoute(this.state.failure?.error)) return
    retryRejectedChunks(this.state.failure?.error)
    this.setState({failure: null})
  }
  render() {
    const canRetry = canRetryRoute(this.state.failure?.error)
    if (this.state.failure) return <div className="container-app py-12 md:py-24 min-h-[65vh]">
      <LoadError
        error={canRetry ? 'Страница не загрузилась. Проверьте соединение и повторите.' : 'Страница всё ещё недоступна. Попробуйте открыть другой раздел.'}
        retry={canRetry ? this.retry : undefined}
      />
    </div>
    return this.props.children
  }
}
