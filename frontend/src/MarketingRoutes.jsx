import { useEffect } from 'react'
import { SignInPage } from './SignInPage.jsx'
import { WaitlistPage } from './WaitlistPage.jsx'
import { navigateMarketing, useMarketingPath } from './marketingRoute.js'
import { useBillingPricing } from './useBillingPricing.js'

/** Everything the app shows to someone who is signed out. The homepage and the free pages come from the server. */
export default function MarketingRoutes() {
  const path = useMarketingPath()
  const { waitlist } = useBillingPricing()

  useEffect(() => {
    if (!waitlist && path === '/waitlist') navigateMarketing('/')
  }, [waitlist, path])

  if (waitlist) return <WaitlistPage />
  // Links from emails and bookmarks into the product, opened on a device that is not signed in.
  return <SignInPage gateReason={/^\/(explore|settings|welcome)(\/|$)/.test(path) ? 'members_only' : null} />
}
