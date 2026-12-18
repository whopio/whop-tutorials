import { Suspense } from "react";
import Link from "next/link";
import { getSellerProfile, isAuthenticated } from "@/lib/auth";
import { Logo } from "./Logo";
import { HeaderSearch } from "./HeaderSearch";
import { NavToolBar } from "./NavToolBar";
import { NavCategoryBar } from "./NavCategoryBar";

import { ArrowUpRight, Menu, UserRound } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap mast">
        <Link href="/" aria-label="Stax home"><Logo /></Link>
        <Link className="mast-link" href="/templates">Templates</Link>
        <Suspense fallback={<HeaderSearchFallback />}>
          <HeaderSearch />
        </Suspense>
        <Suspense fallback={<HeaderUserNavFallback />}>
          <HeaderUserNav />
        </Suspense>
        <button type="button" className="icon-btn mobile-menu" popoverTarget="menu" aria-label="Menu">
          <Menu size={22} />
        </button>
      </div>
      <Suspense fallback={<NavBarFallback />}>
        <NavToolBar />
      </Suspense>
      <Suspense fallback={null}>
        <NavCategoryBar />
      </Suspense>
    </header>
  );
}

function HeaderSearchFallback() {
  return <div aria-hidden className="mast-search" />;
}

function NavBarFallback() {
  return <div aria-hidden />;
}

function HeaderUserNavFallback() {
  return <nav aria-hidden className="user-nav" />;
}

async function HeaderUserNav() {
  const user = await isAuthenticated();
  const seller = user ? await getSellerProfile(user.id) : null;

  return (
    <nav className="user-nav" aria-label="Account">
      <Link href={seller ? "/sell/dashboard" : "/sell"} className="mast-link">
        {seller ? "Seller dashboard" : user ? "Become a seller" : "Sell on Stax"}
        <ArrowUpRight size={16} aria-hidden />
      </Link>
      <ThemeToggle />
      {user ? (
        <>
          <Link
            className="account-name"
            href={seller ? "/sell/dashboard" : "/dashboard"}
            aria-label={seller ? "Seller dashboard" : "Your library"}
          >
            <UserRound size={18} aria-hidden />
            <span>{user.name?.split(" ")[0] ?? user.email.split("@")[0]}</span>
          </Link>
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="account-btn">Sign out</button>
          </form>
        </>
      ) : (
        <a href="/api/auth/login" className="account-btn">Sign in</a>
      )}
    </nav>
  );
}
