import Link from "next/link";
import { Logo } from "./Logo";

// Module-level constant so Cache Components can prerender the footer.
// `new Date()` inside JSX would be treated as a per-request runtime read
// and break PPR; computing once at build time is fine — the year updates
// on each deploy, which is way more often than once a year.
const COPYRIGHT_YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <Link href="/" aria-label="Stax home"><Logo /></Link>
        <nav aria-label="Footer">
          <Link href="/templates">All templates</Link>
          <Link href="/#tools">By tool</Link>
          <Link href="/sell">Become a seller</Link>
          <Link href="/sell/dashboard">Seller dashboard</Link>
        </nav>
        <span>© {COPYRIGHT_YEAR} Stax</span>
        <a href="https://whop.com" target="_blank" rel="noreferrer">Powered by Whop ↗</a>
      </div>
    </footer>
  );
}
