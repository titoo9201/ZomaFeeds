import { Link } from 'react-router-dom'
import { Clapperboard, ShieldCheck, MapPin, SunMoon, Utensils, Store, Bike, Check, Flame, Play, Mail } from 'lucide-react'
import ThemeToggle from '../../components/ThemeToggle'
import BrandMark from '../../components/BrandMark'
import '../../styles/landing.css'

// P-01 Landing — Stitch p_01_landing_default_desktop_{light,dark}: sticky header · hero (eyebrow
// pill, H1, paragraph, three CTAs, tilted phone stack) · "Why ZomaFeeds" bento · three role cards
// · black CTA band · footer. Every CTA goes to a real auth route (router state internal:true).

const FEATURES = [
  { Icon: Clapperboard, tone: 'primary', wide: true, title: 'Reels-first discovery', text: 'See the sizzle, portion size, and plating in vertical video before adding anything to your cart.' },
  { Icon: ShieldCheck, tone: 'success', title: 'Reviews you can trust', text: 'Only customers whose order was actually accepted by the restaurant can leave a rating.' },
  { Icon: MapPin, tone: 'primary', title: 'Live order updates', text: 'Follow every stage in real time — from kitchen acceptance and prep to your rider’s live street route.' },
  { Icon: SunMoon, tone: 'neutral', wide: true, title: 'Set the mood', text: 'Switch effortlessly between crisp daylight mode and cinema-dark mode built for late-night cravings.' }
]

const ROLES = [
  {
    key: 'customer', Icon: Utensils, title: 'For Customers', cta: 'Explore food reels', to: '/user/register', primary: true,
    points: ['Scroll vertical dish reels nearby', 'Order straight from any video', 'Pin exact drop points on the map', 'Track your rider step by step']
  },
  {
    key: 'partner', Icon: Store, title: 'For Partners', cta: 'Partner login', to: '/food-partner/login',
    points: ['Publish short dish reels in minutes', 'Manage live incoming order queues', 'Toggle dish availability instantly', 'Track daily orders and revenue stats']
  },
  {
    key: 'rider', Icon: Bike, title: 'For Riders', cta: 'Rider login', to: '/rider/login',
    points: ['Go online or offline on your schedule', 'Accept nearby pickups with clear pay', 'Navigate live from pickup to drop pin', 'See daily earnings and trip history']
  }
]

const INTERNAL = { internal: true }

const GithubIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.19c0 4.49 2.87 8.3 6.84 9.64.5.1.68-.22.68-.49 0-.24-.01-1.03-.01-1.87-2.78.61-3.37-1.21-3.37-1.21-.46-1.18-1.11-1.5-1.11-1.5-.91-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.89 1.55 2.34 1.1 2.91.84.09-.66.35-1.1.63-1.36-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.73 0 0 .84-.27 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.63 1.03 2.75 0 3.93-2.35 4.79-4.58 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.02 10.02 0 0 0 22 12.19C22 6.58 17.52 2 12 2Z" /></svg>
const InstagramIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" /></svg>
const LinkedinIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM3.2 9h3.6v11.5H3.2V9Zm6.4 0h3.45v1.57h.05c.48-.9 1.66-1.86 3.42-1.86 3.66 0 4.33 2.4 4.33 5.53v6.26h-3.6v-5.55c0-1.32-.02-3.02-1.84-3.02-1.84 0-2.12 1.44-2.12 2.93v5.64H9.6V9Z" /></svg>

const SOCIALS = [
  { href: 'mailto:titoos67@gmail.com', label: 'Email Titoo Singh', Icon: () => <Mail size={16} strokeWidth={1.5} aria-hidden="true" /> },
  { href: 'https://github.com/titoo9201', label: 'GitHub', Icon: GithubIcon, external: true },
  { href: 'https://www.instagram.com/titoo_9201/', label: 'Instagram', Icon: InstagramIcon, external: true },
  { href: 'https://www.linkedin.com/in/titoo-singh-dev/', label: 'LinkedIn', Icon: LinkedinIcon, external: true }
]

// Decorative phones showing the user's own photos from /public/landing/. If a photo is missing
// the <img> removes itself and the black screen + icon placeholder underneath shows instead.
const Phone = ({ name, variant, caption, icon }) => <div className={`landing-phone landing-phone--${variant}`}>
  <span className="landing-phone__icon">{icon}</span>
  <img className="landing-phone__shot" src={`/landing/${name}.jpg`} alt="" loading="lazy" onError={event => event.currentTarget.remove()} />
  <span className="landing-phone__scrim" />
  {variant === 'center' && <span className="landing-phone__play"><Play size={14} strokeWidth={1.5} fill="currentColor" /></span>}
  {caption && <span className="landing-phone__caption">{caption}</span>}
</div>

const YEAR = new Date().getFullYear()

const LandingPage = () => <div className="landing-page">
  <header className="landing-nav">
    <div className="landing-nav__inner">
      <Link to="/" className="landing-nav__brand" aria-label="ZomaFeeds home"><BrandMark /></Link>
      <nav className="landing-nav__links" aria-label="Header navigation">
        <Link to="/food-partner/login" state={INTERNAL} className="landing-nav__link">Partner login</Link>
        <Link to="/rider/login" state={INTERNAL} className="landing-nav__link">Rider login</Link>
        <Link to="/user/login" state={INTERNAL} className="landing-nav__cta">Sign in</Link>
        <ThemeToggle />
      </nav>
    </div>
  </header>

  <main>
    <section className="landing-hero">
      <div className="landing-hero__copy">
        <span className="landing-pill"><Flame size={16} strokeWidth={1.5} aria-hidden="true" />Food, but make it watchable.</span>
        <h1>Discover food you'll actually crave.</h1>
        <p className="landing-hero__lead">Watch real kitchen reels before you order, check verified dish reviews, and follow your rider live from the tandoor to your door.</p>
        <div className="landing-hero__ctas">
          <Link to="/user/register" state={INTERNAL} className="landing-btn landing-btn--primary landing-btn--lg"><Utensils size={16} strokeWidth={1.5} aria-hidden="true" />I'm hungry</Link>
          <Link to="/rider/register" state={INTERNAL} className="landing-btn landing-btn--soft"><Bike size={16} strokeWidth={1.5} aria-hidden="true" />I want to deliver</Link>
          <Link to="/food-partner/register" state={INTERNAL} className="landing-btn landing-btn--soft"><Store size={16} strokeWidth={1.5} aria-hidden="true" />I run a restaurant</Link>
        </div>
        {/* The header hides the partner/rider links below 768px — keep them reachable here. */}
        <p className="landing-hero__signin">Have an account? Sign in as <Link to="/user/login" state={INTERNAL}>Customer</Link> · <Link to="/food-partner/login" state={INTERNAL}>Partner</Link> · <Link to="/rider/login" state={INTERNAL}>Rider</Link></p>
      </div>

      <div className="landing-hero__visual" aria-hidden="true">
        <div className="landing-phones">
          <Phone name="phone-left" variant="left" icon={<Utensils size={24} strokeWidth={1.5} />} />
          <Phone name="phone-center" variant="center" icon={<Clapperboard size={28} strokeWidth={1.5} />} caption="Food, but make it watchable." />
          <Phone name="phone-right" variant="right" icon={<Bike size={24} strokeWidth={1.5} />} />
        </div>
      </div>
    </section>

    <section className="landing-section" aria-labelledby="landing-why">
      <div className="landing-section__head">
        <h2 id="landing-why">Why ZomaFeeds</h2>
        <p>Built around how people actually decide what to eat tonight.</p>
      </div>
      <div className="landing-bento">
        {FEATURES.map(feature => <article key={feature.title} className={`landing-card landing-bento__card${feature.wide ? ' landing-bento__card--wide' : ''}`}>
          <span className={`landing-icon landing-icon--${feature.tone}`} aria-hidden="true"><feature.Icon size={20} strokeWidth={1.5} /></span>
          <div className="landing-bento__text">
            <h3>{feature.title}</h3>
            <p>{feature.text}</p>
          </div>
        </article>)}
      </div>
    </section>

    <section className="landing-section landing-section--roles" aria-label="Built for every role">
      <div className="landing-roles">
        {ROLES.map(role => <article key={role.key} className="landing-card landing-role">
          <div className="landing-role__body">
            <div className="landing-role__head">
              <span className={`landing-role__icon${role.primary ? ' landing-role__icon--primary' : ''}`} aria-hidden="true"><role.Icon size={20} strokeWidth={1.5} /></span>
              <h3>{role.title}</h3>
            </div>
            <ul>{role.points.map(point => <li key={point}><Check size={16} strokeWidth={1.5} aria-hidden="true" /><span>{point}</span></li>)}</ul>
          </div>
          <Link to={role.to} state={INTERNAL} className={`landing-btn landing-btn--block ${role.primary ? 'landing-btn--primary' : 'landing-btn--soft landing-btn--soft-alt'}`}>{role.cta}</Link>
        </article>)}
      </div>
    </section>

    <section className="landing-cta" aria-labelledby="landing-cta-title">
      <div className="landing-cta__band">
        <div className="landing-cta__copy">
          <h2 id="landing-cta-title">Ready to dive in?</h2>
          <p>It takes less than a minute to get started — just your email and a one-time code.</p>
        </div>
        <div className="landing-cta__actions">
          <Link to="/user/login" state={INTERNAL} className="landing-btn landing-btn--primary landing-btn--lg">Watch reels now</Link>
          <Link to="/user/register" state={INTERNAL} className="landing-btn landing-btn--glass landing-btn--lg">Create account</Link>
        </div>
      </div>
    </section>
  </main>

  <footer className="landing-footer">
    <div className="landing-footer__inner">
      <div className="landing-footer__info">
        <span className="landing-footer__title">ZomaFeeds · Built by Titoo Singh</span>
        <a href="mailto:zomafeeds@gmail.com" className="landing-footer__mail">zomafeeds@gmail.com</a>
        <span className="landing-footer__note">© {YEAR} ZomaFeeds · A dummy checkout for testing — no real payments are made.</span>
      </div>
      <div className="landing-footer__socials">
        {SOCIALS.map(social => <a key={social.label} href={social.href} aria-label={social.label} {...(social.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}><social.Icon /></a>)}
      </div>
    </div>
  </footer>
</div>

export default LandingPage
