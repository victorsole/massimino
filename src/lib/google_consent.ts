// Google's certified consent message for ads in the EEA, UK and Switzerland. It arrives with
// the AdSense script and is configured in AdSense > Privacy and messaging, not in this repo.
// Personalised ads in those countries need it: our own cookie banner is not certified.

type TcData = { gdprApplies?: boolean; listenerId?: number }
type TcfApi = (command: string, version: number, callback: (data: TcData, success: boolean) => void, parameter?: number) => void

declare global {
  interface Window {
    __tcfapi?: TcfApi
    googlefc?: { showRevocationMessage?: () => void }
  }
}

/** Calls back with true when Google's message is loaded and applies to this visitor. */
export function checkGoogleConsentApplies(callback: (applies: boolean) => void) {
  const tcfapi = window.__tcfapi
  if (!tcfapi || !window.googlefc?.showRevocationMessage) {
    callback(false)
    return
  }
  tcfapi('addEventListener', 2, (data, success) => {
    callback(success && data.gdprApplies === true)
    if (data?.listenerId !== undefined) tcfapi('removeEventListener', 2, () => {}, data.listenerId)
  })
}

/** Clears the visitor's Google ad choice and asks again. */
export function reopenGoogleConsent() {
  window.googlefc?.showRevocationMessage?.()
}
