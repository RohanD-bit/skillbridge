import { lazy, Suspense } from 'react'
import { Route, Routes, useSearchParams } from 'react-router-dom'
import { HomePage } from '../pages/HomePage'
import { AppShell } from '../components/AppShell'
import { AuthPage } from '../pages/AuthPage'
import { OnboardingPage } from '../pages/OnboardingPage'
import { AssessmentPage } from '../pages/AssessmentPage'
import { ResourcesPage } from '../pages/ResourcesPage'
import { RecommendationsPage } from '../pages/RecommendationsPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { RequireAuth } from '../auth/RequireAuth'
const Lab = lazy(() => import('../pages/LabRoute'))
export function App() {
  const [params] = useSearchParams()
  const initial = Number(params.get('scenario'))
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<AuthPage key="login" />} />
        <Route path="register" element={<AuthPage key="register" register />} />
        <Route element={<RequireAuth />}>
          <Route path="onboarding" element={<OnboardingPage />} />
          <Route path="assessment" element={<AssessmentPage />} />
          <Route path="recommendations" element={<RecommendationsPage />} />
        </Route>
        <Route path="resources" element={<ResourcesPage />} />
        <Route
          path="lab"
          element={
            <Suspense fallback={<p role="status">Loading lab…</p>}>
              <Lab
                explicit={params.has('scenario')}
                key={params.get('scenario') ?? 'latest'}
                initial={initial}
              />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
