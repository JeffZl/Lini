/** Lets the app open without internet after the first visit. See offline/sw.js. */
export function startOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // After everything the first page needs, so it does not get in the way.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('The app will not work offline:', error)
    })
  })
}
