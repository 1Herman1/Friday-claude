import { installSnapshotTransport } from './lib/snapshot-transport'

if (import.meta.env.VITE_API_MODE === 'snapshot') {
  // The startup lease lives for the document, or until Vite replaces this module.
  const release = installSnapshotTransport()
  import.meta.hot?.dispose(release)
}
