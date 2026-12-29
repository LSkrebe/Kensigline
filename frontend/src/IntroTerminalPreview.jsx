const screenshots = {
  hero: ['explore', 'Explore: Donald Trump, Elon Musk, and Berkshire among featured performers'],
  deepInvestor: ['investor', 'Nancy Pelosi investor dossier with key metrics and daily performance'],
  watchlist: ['watchlist', 'Explore: Nancy Pelosi, Mark Zuckerberg, and Jensen Huang with recent filings'],
  history: ['history', 'Daily percentage performance and trade history in the investor dossier'],
}

/** Captures of the real screens filled with sample numbers, so pages that use them must say so. */
export function IntroTerminalPreview({shot='hero',staticResearch=false,eager=false}) {
  if (!staticResearch) return null
  const [name,alt] = screenshots[shot] || screenshots.hero
  return <figure className="mktHeroShot">
    <img className="mktHeroShotImg" src={`/intro/current-${name}.webp`} alt={alt}
      width={name==='history'?930:970} height={name==='history'?420:701} loading={eager?'eager':'lazy'}
      fetchPriority={eager?'high':'auto'} decoding="async" />
  </figure>
}
