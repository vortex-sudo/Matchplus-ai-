import { useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import { useApp } from '@/state/AppState'
import { exportLocalData, listLocalKeys, setDeletionNotice, takeDeletionNotice } from '@/lib/localData'
import { Button } from './ui'

/** Access/portability (download) and erasure (delete) of the data held in this browser. */
export function DataControls() {
  const { resetAllLocalData } = useApp()
  const [confirming, setConfirming] = useState(false)
  const [msg, setMsg] = useState<string | null>(() => takeDeletionNotice())

  const download = () => {
    const blob = new Blob([JSON.stringify(exportLocalData(), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'matchpulse-ai-my-data.json'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    setMsg(`Downloaded a file with ${listLocalKeys().length} stored item(s).`)
  }

  const erase = () => {
    const removed = listLocalKeys().length
    const notice = `Deleted ${removed} stored item(s) from this browser, including your privacy choice. Nothing was held on our servers.`
    setDeletionNotice(notice) // survives the remount that follows
    resetAllLocalData()
    setConfirming(false)
    setMsg(notice)
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Button onClick={download}>
          <Download className="h-4 w-4" aria-hidden /> Download my data
        </Button>
        {confirming ? (
          <>
            <Button variant="danger" onClick={erase}>
              <Trash2 className="h-4 w-4" aria-hidden /> Yes, delete everything now
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="danger" onClick={() => setConfirming(true)}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete my data…
          </Button>
        )}
      </div>
      {confirming && <p className="mt-2 text-sm text-muted">This permanently removes your saved filters, selected fixtures, target number, saved model estimates and privacy choice from this browser. It cannot be undone.</p>}
      {msg && (
        <p role="status" className="mt-3 text-sm text-brand">
          {msg}
        </p>
      )}
    </div>
  )
}
