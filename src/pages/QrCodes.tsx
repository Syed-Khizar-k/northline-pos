import { GuestOrderingSettings } from '../components/GuestOrdering'
import { Page, PageHeader } from '../components/ui'

/** Table QR codes to print, the checks that protect them, and the menu link for takeout orders. */
export default function QrCodes() {
  return (
    <Page>
      <PageHeader title="QR Codes" sub="Print the code for each table, and share the menu link for takeout orders." />
      <div className="space-y-4">
        <GuestOrderingSettings />
      </div>
    </Page>
  )
}
