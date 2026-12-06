import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Menu, UserRound, X } from 'lucide-react'
import { Account, ProfilePage } from './account'
import { AuthProvider, RequirePassenger, useAuth } from './auth'
import { Landing, Planner, Results } from './journey'
import { Booking, BookingHistory, Seats } from './booking'
import { TicketPage, VerifyTicketPage } from './tickets'
import { CorridorMap } from './corridor-map'
import { StationGuide } from './station-guide'
import { Boarding } from './boarding'
import { Action, Button, ErrorMessage, Loading, Page } from './ui'
import './style.css'
import { languages } from './i18n'
import { useTranslation } from 'react-i18next'
import { PwaControls, registerServiceWorker } from './pwa'

const Services = lazy(() => import('./services'))
const Assistant = lazy(() => import('./assistant'))
const TrainTracking = lazy(() => import('./train-tracking'))

const navigation = [
  { to: '/plan', text: 'Plan a journey' },
  { to: '/track', text: 'Track train' },
  { to: '/station', text: 'Station guide' },
  { to: '/dashboard', text: 'My journey' },
]

function Brand() {
  return <Link to="/" className="brand"><img className="brand-mark" src="/mahsr-rail-192.png" width={37} height={37} alt="" /><span>MAHSR<span className="brand-accent"> Connect</span></span></Link>
}

function Header() {
  const [open, setOpen] = useState(false)
  const { t, i18n } = useTranslation()
  const { session } = useAuth()
  return <header className="site-header"><div className="wrap header-inner">
    <Brand />
    <button className="icon-button menu-toggle" aria-expanded={open} aria-controls="primary-nav" aria-label={t(open ? 'Close navigation' : 'Open navigation')} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    <nav id="primary-nav" aria-label="Main navigation" className={open ? 'open' : ''}>
      {navigation.map(item => <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)}>{t(item.text)}</NavLink>)}
      <NavLink className="sign-in" to={session ? "/profile" : "/login"} onClick={() => setOpen(false)}><UserRound size={16} /> {t(session ? "Profile" : "Sign in")}</NavLink>
      <label className="language-picker"><span>{t('Language')}</span><select value={i18n.language} onChange={event => void i18n.changeLanguage(event.target.value)}>
        {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
    </nav>
  </div></header>
}

function BackButton() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const hasPreviousPage = Number(window.history.state?.idx ?? 0) > 0
  const fallback = pathname === '/ticket' ? '/bookings' : pathname.startsWith('/seats/') ? `/trains${search}` : '/'
  return <div className="wrap page-back no-print">
    <Button type="button" tone="secondary" disabled={!hasPreviousPage && pathname === '/'}
      onClick={() => hasPreviousPage ? navigate(-1) : navigate(fallback, { replace: true })}><ArrowLeft size={16} /> Back</Button>
  </div>
}

function App() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return <>
    <a className="skip" href="#main" onClick={event => { event.preventDefault(); document.getElementById("main")?.focus() }}>{t('Skip to main content')}</a>
    <Header key={pathname} />
    <main id="main" tabIndex={-1}>
      <BackButton />
      <PwaControls />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/plan" element={<Planner />} />
          <Route path="/trains" element={<Results />} />
          <Route path="/seats/:id" element={<Seats />} />
          <Route path="/booking" element={<RequirePassenger><Booking /></RequirePassenger>} />
          <Route path="/bookings" element={<RequirePassenger><BookingHistory /></RequirePassenger>} />
          <Route path="/login" element={<Account key="login" mode="login" />} />
          <Route path="/register" element={<Account key="register" mode="register" />} />
          <Route path="/recover" element={<Account key="recover" mode="recover" />} />
          <Route path="/reset-password" element={<Account key="reset" mode="reset" />} />
          <Route path="/profile" element={<RequirePassenger><ProfilePage /></RequirePassenger>} />
          <Route path="/dashboard" element={<RequirePassenger><Services page="dashboard" /></RequirePassenger>} />
          <Route path="/ticket" element={<RequirePassenger><TicketPage /></RequirePassenger>} />
          <Route path="/verify-ticket" element={<VerifyTicketPage />} />
          <Route path="/map" element={<CorridorMap />} />
          <Route path="/station" element={<StationGuide />} />
          <Route path="/boarding" element={<RequirePassenger><Boarding /></RequirePassenger>} />
          <Route path="/track" element={<TrainTracking />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="*" element={<Page title="Page unavailable" description="This address does not match a MAHSR Connect page."><ErrorMessage>Check the address or return home.</ErrorMessage><Action to="/">Return home</Action></Page>} />
        </Routes>
      </Suspense>
    </main>
    <footer className="footer"><div className="wrap footer-inner"><Brand /><span>NavUtkarsh × Leo Hackathon 2026 · Simulated passenger services</span><Link to="/assistant">{t('Travel assistant')}</Link></div></footer>
  </>
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></StrictMode>)

registerServiceWorker()
