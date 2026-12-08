export function Brand({ href = '#home' }: { href?: string }) {
  return <a className="brand" href={href} aria-label="Trade Credit home">
    <span className="brand-mark"><span /><span /><span /></span>
    <span>Trade<span className="brand-credit">Credit</span></span>
  </a>
}
