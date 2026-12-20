import { Navigate, Outlet, Route, Routes } from 'react-router'
import { AppsPage } from '@/pages/apps'
import { CreateImagePage } from '@/pages/create-image'
import { appsPath, createImagePath, secondarySections } from '@/shared/config/navigation'
import { Sidebar } from '@/widgets/sidebar'

function CatalogLayout() {
  return (
    <div className="flex min-h-dvh gap-[3px] bg-canvas px-1">
      <Sidebar />
      <Outlet />
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route element={<CatalogLayout />}>
        <Route path={appsPath} element={<AppsPage />} />
        {secondarySections.map(({ path, label }) => (
          <Route
            key={path}
            path={path}
            element={
              <>
                <title>{`${label} · Pika Creation`}</title>
                <main className="flex-1" aria-label={label} />
              </>
            }
          />
        ))}
      </Route>
      <Route path={createImagePath} element={<CreateImagePage />} />
      <Route path="*" element={<Navigate to={appsPath} replace />} />
    </Routes>
  )
}
