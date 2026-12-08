"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Calculator, CalendarDays, ChartNoAxesColumn, Library, History } from "lucide-react";
import { Brand } from "./brand";
import { ThemeSwitch } from "./theme-switch";
import { navigation } from "@/constants/navigation";

export function Header() {
  const path = usePathname();
  return <header className="site-header"><div className="shell header-inner">
    <Brand />
    <nav aria-label="Main navigation">{navigation.filter(item => item.ready).map(item => {
      const Icon = item.href === "/" ? Calculator : item.href === "/planner" ? CalendarDays : item.href === "/compare" ? ChartNoAxesColumn : item.href === "/collections" ? Library : History;
      return <Link key={item.href} href={item.href} className="nav-link" aria-current={path === item.href ? "page" : undefined}>
        <Icon size={15} aria-hidden="true"/>{item.label}
      </Link>;
    })}</nav>
    <ThemeSwitch />
  </div></header>;
}

export function Footer() {
  return <footer className="site-footer"><div className="shell footer-inner"><Brand />
    <nav aria-label="Information"><Link href="/about">About</Link><Link href="/faq">FAQ</Link><Link href="/privacy">Privacy and terms</Link></nav>
  </div></footer>;
}
