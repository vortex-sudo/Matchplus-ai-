import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Landing } from './pages/Landing'
import { Fixtures } from './pages/Fixtures'
import { MatchAnalysis } from './pages/MatchAnalysis'
import { LiveScores } from './pages/LiveScores'
import { EmptyState } from './components/ui'
import { PrivacyPolicy } from './pages/legal/PrivacyPolicy'
import { Terms } from './pages/legal/Terms'
import { Refunds } from './pages/legal/Refunds'
import { CookiePolicy } from './pages/legal/CookiePolicy'
import { ThirdParties } from './pages/legal/ThirdParties'
import { AccessibilityStatement, ContactPage } from './pages/legal/AccessibilityAndContact'

/** Screens that existed in earlier versions and were removed to keep the product focused. Old links land on Fixtures. */
const RETIRED = ['dashboard', 'analysis', 'prediction-lab', 'history', 'settings']

export function App() {
  return (
    <Routes>
      {/* Public landing page: its own chrome, no app shell, and it does not load football data. */}
      <Route index element={<Landing />} />
      <Route element={<Layout />}>
        <Route path="fixtures" element={<Fixtures />} />
        <Route path="matches/:matchId" element={<MatchAnalysis />} />
        <Route path="live" element={<LiveScores />} />
        {RETIRED.map((p) => (
          <Route key={p} path={p} element={<Navigate to="/fixtures" replace />} />
        ))}
        <Route path="legal/privacy" element={<PrivacyPolicy />} />
        <Route path="legal/terms" element={<Terms />} />
        <Route path="legal/refunds" element={<Refunds />} />
        <Route path="legal/cookies" element={<CookiePolicy />} />
        <Route path="legal/third-parties" element={<ThirdParties />} />
        <Route path="legal/accessibility" element={<AccessibilityStatement />} />
        <Route path="legal/contact" element={<ContactPage />} />
        <Route
          path="*"
          element={
            <EmptyState
              title="Page not found"
              body="That address doesn't match any page."
              action={
                <Link className="text-brand underline" to="/fixtures">
                  Go to fixtures
                </Link>
              }
            />
          }
        />
      </Route>
    </Routes>
  )
}
