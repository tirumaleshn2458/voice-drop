import { useEffect, useMemo, useState } from 'react';

const howItWorks = [
  {
    step: '01',
    title: 'Open the map',
    description: 'See live voice activity around you and zoom into the places that feel interesting right now.',
  },
  {
    step: '02',
    title: 'Listen nearby',
    description: 'Tap nearby drops to hear real reactions, memories, and local stories tied to exact places.',
  },
  {
    step: '03',
    title: 'Record your voice',
    description: 'Capture a short audio moment in seconds. No overthinking, no polished script required.',
  },
  {
    step: '04',
    title: 'Drop it where it happened',
    description: 'Pin your voice to the map so people in that area can hear what the moment felt like.',
  },
];

const features = [
  {
    label: 'Location-based drops',
    copy: 'Every voice belongs to a real place, making discovery contextual and local.',
  },
  {
    label: 'Quick recording',
    copy: 'Record and post in a few taps with a frictionless flow designed for in-the-moment sharing.',
  },
  {
    label: 'Nearby discovery',
    copy: 'Find what people are saying around your block, campus, venue, or neighborhood.',
  },
  {
    label: 'Save favorite drops',
    copy: 'Keep memorable moments and revisit the voices that made a place stand out.',
  },
  {
    label: 'Safe reporting tools',
    copy: 'Report harmful content quickly with moderation controls designed for community trust.',
  },
  {
    label: 'Simple profile layer',
    copy: 'Build your voice identity without turning the experience into another noisy social feed.',
  },
];

const useCases = [
  'Campus moments',
  'City reactions',
  'Travel tips',
  'Event energy',
  'Local stories',
  'Hidden recommendations',
];

const voiceFeelsDifferent = [
  'Emotion lands instantly',
  'You can hear personality, not just text',
  'Humor and honesty feel more real',
  'Context sounds human, not edited',
  'Places become living memory layers',
];

const App = () => {
  const [navOpen, setNavOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const revealNodes = document.querySelectorAll('[data-reveal]');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '0px 0px -10% 0px',
        threshold: 0.15,
      }
    );

    revealNodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, []);

  const currentYear = useMemo(() => new Date().getFullYear(), []);

  const handleEarlyAccessSubmit = (event) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setSubmitted(false);
      setError('Enter a valid email to join early access.');
      return;
    }

    setError('');
    setSubmitted(true);

    const subject = encodeURIComponent('Audio Drop Early Access');
    const body = encodeURIComponent(
      `Hi Audio Drop team,\n\nPlease add me to early access.\nEmail: ${trimmedEmail}\n\nThanks!`
    );
    window.location.href = `mailto:earlyaccess@audiodrop.app?subject=${subject}&body=${body}`;
  };

  return (
    <div className="site-shell" id="top">
      <div className="bg-aurora bg-aurora-a" aria-hidden="true" />
      <div className="bg-aurora bg-aurora-b" aria-hidden="true" />

      <header className="site-header">
        <div className="container header-inner">
          <a className="logo" href="#top" aria-label="Audio Drop home">
            {/* Placeholder logo mark. Replace with brand logo when finalized. */}
            <span className="logo-orb" aria-hidden="true" />
            <span className="logo-text">Audio Drop</span>
          </a>

          <button
            className="menu-toggle"
            type="button"
            aria-expanded={navOpen}
            aria-label="Toggle menu"
            onClick={() => setNavOpen((prev) => !prev)}
          >
            <span />
            <span />
          </button>

          <nav className={`nav-links ${navOpen ? 'open' : ''}`} aria-label="Primary navigation">
            <a href="#how-it-works" onClick={() => setNavOpen(false)}>
              How It Works
            </a>
            <a href="#features" onClick={() => setNavOpen(false)}>
              Features
            </a>
            <a href="#safety" onClick={() => setNavOpen(false)}>
              Safety
            </a>
            <a href="#early-access" onClick={() => setNavOpen(false)}>
              Early Access
            </a>
            <a className="btn btn-sm" href="#early-access" onClick={() => setNavOpen(false)}>
              Join Early Access
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero" data-reveal>
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">Location-based voice discovery</p>
              <h1>Drop your voice. Hear the world nearby.</h1>
              <p className="hero-subhead">
                Audio Drop is a location-based voice app where you can leave short voice moments on the map and discover real
                voices around you.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#early-access">
                  Join Early Access
                </a>
                <a className="btn btn-ghost" href="#how-it-works">
                  See How It Works
                </a>
              </div>
              <p className="hero-microcopy">Real places. Real voices. No endless scrolling.</p>
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="audio-wave wave-1" />
              <div className="audio-wave wave-2" />
              <div className="audio-wave wave-3" />

              {/* Replace with real app screenshot showing the Audio Drop map feed. */}
              <div className="map-surface" role="img" aria-label="Placeholder map feed showing nearby audio drops">
                <div className="map-grid" />
                <div className="map-marker marker-a" />
                <div className="map-marker marker-b" />
                <div className="map-marker marker-c" />
              </div>

              {/* Replace with phone mockup showing audio card playback. */}
              <div className="phone-mockup" role="img" aria-label="Placeholder phone mockup with audio playback">
                <div className="phone-notch" />
                <div className="phone-content">
                  <p className="phone-label">Now playing nearby</p>
                  <p className="phone-title">"Rush Street, 10:42 PM"</p>
                  <div className="wave-bars" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" data-reveal>
          <div className="container two-col">
            <div>
              <p className="eyebrow">What is Audio Drop</p>
              <h2>Every place can hold a voice.</h2>
              <p className="section-copy">
                Audio Drop turns the map into a layer of real human moments. Listen to what people felt in the exact places
                they experienced it, or leave your own short voice drop so others can hear your side of the story.
              </p>
            </div>
            <div className="glass-card stack-gap">
              <p>
                From quick reactions to hidden local tips, Audio Drop helps places feel alive through voices you can actually
                hear.
              </p>
              <p className="text-muted">Drop a moment. Discover the city through tone, energy, and presence.</p>
            </div>
          </div>
        </section>

        <section className="section" id="how-it-works" data-reveal>
          <div className="container">
            <p className="eyebrow">How It Works</p>
            <h2>A simple flow, built for real life.</h2>
            <div className="steps-grid">
              {howItWorks.map((item) => (
                <article className="step-card" key={item.step}>
                  <p className="step-index">{item.step}</p>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" data-reveal>
          <div className="container">
            <p className="eyebrow">App Preview</p>
            <h2>Designed to feel immediate, local, and alive.</h2>
            <div className="preview-grid">
              <article className="preview-card">
                <h3>Map feed</h3>
                <p>Live nearby drops organized by distance and activity.</p>
                {/* Replace with real app screenshot showing the Audio Drop map feed. */}
                <div className="placeholder-screen map-placeholder" role="img" aria-label="Placeholder map feed preview" />
              </article>
              <article className="preview-card">
                <h3>Audio playback card</h3>
                <p>Hear location-tagged voice clips with waveform playback controls.</p>
                {/* Replace with phone mockup showing audio card playback. */}
                <div className="placeholder-screen playback-placeholder" role="img" aria-label="Placeholder audio playback card" />
              </article>
              <article className="preview-card">
                <h3>Record and drop flow</h3>
                <p>Capture a short voice note and place it on the map in seconds.</p>
                {/* Replace with real app screenshot showing the record/drop flow. */}
                <div className="placeholder-screen record-placeholder" role="img" aria-label="Placeholder record and drop flow" />
              </article>
            </div>
          </div>
        </section>

        <section className="section" id="features" data-reveal>
          <div className="container">
            <p className="eyebrow">Feature Highlights</p>
            <h2>Powerful core features, intentionally simple product feel.</h2>
            <div className="feature-grid">
              {features.map((feature) => (
                <article className="feature-card" key={feature.label}>
                  <span className="feature-dot" aria-hidden="true" />
                  <h3>{feature.label}</h3>
                  <p>{feature.copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" data-reveal>
          <div className="container">
            <p className="eyebrow">Use Cases</p>
            <h2>Built for moments worth hearing.</h2>
            <div className="use-case-grid">
              {useCases.map((useCase) => (
                <article className="use-case-pill" key={useCase}>
                  <h3>{useCase}</h3>
                  <p>Hear what people nearby actually experienced, in their own voice.</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" data-reveal>
          <div className="container voice-grid">
            <div>
              <p className="eyebrow">Why Voice Feels Different</p>
              <h2>Text informs. Voice connects.</h2>
              <p className="section-copy">
                Voice carries energy, humor, honesty, and emotion that typed posts usually lose. Audio Drop lets places feel
                more human because you hear people, not just read them.
              </p>
              <ul className="voice-list">
                {voiceFeelsDifferent.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="lifestyle-wrap">
              {/* Replace with lifestyle image of people discovering local audio moments. */}
              <div
                className="lifestyle-placeholder"
                role="img"
                aria-label="Placeholder lifestyle scene of people discovering local audio moments"
              >
                <span>Local discovery moment</span>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="safety" data-reveal>
          <div className="container">
            <p className="eyebrow">Safety & Trust</p>
            <h2>Discovery should feel open and protected.</h2>
            <div className="trust-grid">
              <article className="trust-card">
                <h3>Reporting that works</h3>
                <p>Flag content quickly so moderation can respond fast and keep the map respectful.</p>
              </article>
              <article className="trust-card">
                <h3>Mute and block controls</h3>
                <p>Shape your listening experience with personal controls that put you in charge.</p>
              </article>
              <article className="trust-card">
                <h3>Respectful discovery defaults</h3>
                <p>Designed for local curiosity, community context, and user control over participation.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section cta-band" id="early-access" data-reveal>
          <div className="container cta-grid">
            <div>
              <p className="eyebrow">Early Access</p>
              <h2>Be one of the first voices on the map.</h2>
              <p className="section-copy">
                Join early access and help shape Audio Drop before the world hears it.
              </p>
            </div>

            <form className="early-form" onSubmit={handleEarlyAccessSubmit} noValidate>
              <label className="sr-only" htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@domain.com"
                autoComplete="email"
                required
              />
              <button type="submit" className="btn btn-primary btn-block">
                Join Early Access
              </button>
              <p className="form-note">
                This v1 form opens your email app to send an early access request while backend signup is being finalized.
              </p>
              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}
              {submitted && !error ? <p className="form-success">Thanks. Your early access request is ready to send.</p> : null}
            </form>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <p className="footer-brand">Audio Drop</p>
            <p className="text-muted">Drop your voice. Hear the world nearby.</p>
          </div>
          <nav aria-label="Footer links" className="footer-links">
            <a href="#how-it-works">How It Works</a>
            <a href="#features">Features</a>
            <a href="#safety">Safety</a>
            <a href="#early-access">Early Access</a>
          </nav>
          <p className="text-muted">Copyright © {currentYear} Audio Drop. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default App;
