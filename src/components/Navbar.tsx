import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Menu, X, Youtube, Instagram, MessageSquare } from 'lucide-react';
import { RouteMatch, navigate } from '../lib/router';
import { CLUB_LOGO_URL, SOCIAL_LINKS } from '../lib/clubData';
import { SeasonRecord } from '../types';

interface NavbarProps {
  route: RouteMatch;
  seasons: SeasonRecord[];
  selectedSeasonId: string;
  onSelectSeason: (seasonId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  route,
  seasons,
  selectedSeasonId,
  onSelectSeason,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clubMenuOpen, setClubMenuOpen] = useState(false);
  const clubDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (clubDropdownRef.current && !clubDropdownRef.current.contains(e.target as Node)) {
        setClubMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setClubMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isClubPage =
    route.page === 'club-about' || route.page === 'club-gear' || route.page === 'club-contact';

  const navItems: { label: string; path: string; active: boolean }[] = [
    { label: 'Home', path: '/', active: route.page === 'home' },
    {
      label: 'Matches',
      path: '/matches',
      active: route.page === 'matches' || route.page === 'match-detail',
    },
    {
      label: 'Roster',
      path: '/roster',
      active: route.page === 'roster' || route.page === 'player-detail',
    },
    { label: 'Stats', path: '/stats', active: route.page === 'stats' },
    { label: 'News & Media', path: '/news', active: route.page === 'news' },
  ];

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    setClubMenuOpen(false);
    navigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0b0b0e]/95 backdrop-blur-md border-b border-[#26262f]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Crest */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="flex items-center gap-3 shrink-0 group"
          aria-label="Toasty FC Home"
        >
          <img
            src={CLUB_LOGO_URL}
            alt="Toasty FC Crest"
            className="w-9 h-9 rounded-md border border-[#cabba2]/40 group-hover:border-[#cabba2] transition-colors"
          />
          <div className="leading-none">
            <span className="font-display font-extrabold text-2xl tracking-wide text-white block">
              TOASTY FC
            </span>
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#cabba2] hidden sm:block mt-0.5">
              Bowling Green Futsal &amp; Soccer
            </span>
          </div>
        </a>

        {/* Primary Desktop Navigation */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              aria-current={item.active ? 'page' : undefined}
              onClick={(e) => handleLinkClick(e, item.path)}
              className={`px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] transition-colors relative ${
                item.active
                  ? 'text-white font-semibold'
                  : 'text-zinc-400 hover:text-[#cabba2]'
              }`}
            >
              {item.label}
              {item.active && (
                <span className="absolute inset-x-3 -bottom-[17px] h-[2px] bg-[#cabba2]" />
              )}
            </a>
          ))}

          {/* Club Dropdown */}
          <div className="relative" ref={clubDropdownRef}>
            <button
              type="button"
              aria-expanded={clubMenuOpen}
              aria-controls="desktop-club-menu"
              onClick={() => setClubMenuOpen((prev) => !prev)}
              className={`px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] transition-colors inline-flex items-center gap-1 relative ${
                isClubPage ? 'text-white font-semibold' : 'text-zinc-400 hover:text-[#cabba2]'
              }`}
            >
              Club
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`transition-transform ${clubMenuOpen ? 'rotate-180' : ''}`}
              />
              {isClubPage && (
                <span className="absolute inset-x-3 -bottom-[17px] h-[2px] bg-[#cabba2]" />
              )}
            </button>

            {clubMenuOpen && (
              <ul
                id="desktop-club-menu"
                className="absolute right-0 mt-3 w-52 bg-[#15151a] border border-[#26262f] rounded-lg shadow-2xl py-1.5 z-50"
              >
                <li>
                  <a
                    href="/club/about"
                    aria-current={route.page === 'club-about' ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(e, '/club/about')}
                    className={`block px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                      route.page === 'club-about'
                        ? 'text-[#cabba2] bg-[#1c1c23]'
                        : 'text-zinc-300 hover:bg-[#1c1c23] hover:text-white'
                    }`}
                  >
                    About &amp; History
                  </a>
                </li>
                <li>
                  <a
                    href="/club/gear"
                    aria-current={route.page === 'club-gear' ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(e, '/club/gear')}
                    className={`block px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                      route.page === 'club-gear'
                        ? 'text-[#cabba2] bg-[#1c1c23]'
                        : 'text-zinc-300 hover:bg-[#1c1c23] hover:text-white'
                    }`}
                  >
                    Gear &amp; Setup
                  </a>
                </li>
                <li>
                  <a
                    href="/club/contact"
                    aria-current={route.page === 'club-contact' ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(e, '/club/contact')}
                    className={`block px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                      route.page === 'club-contact'
                        ? 'text-[#cabba2] bg-[#1c1c23]'
                        : 'text-zinc-300 hover:bg-[#1c1c23] hover:text-white'
                    }`}
                  >
                    Contact &amp; Sponsor
                  </a>
                </li>
              </ul>
            )}
          </div>
        </nav>

        {/* Right Controls: Season Selector + Socials + Mobile Trigger */}
        <div className="flex items-center gap-2.5">
          <label className="sr-only" htmlFor="global-season-select">
            Select Season
          </label>
          <select
            id="global-season-select"
            value={selectedSeasonId}
            onChange={(e) => onSelectSeason(e.target.value)}
            className="bg-[#15151a] border border-[#26262f] hover:border-[#cabba2]/60 text-[#cabba2] text-xs font-mono uppercase tracking-wider rounded-md px-2.5 py-1.5 max-w-[175px] sm:max-w-[220px] truncate transition-colors cursor-pointer"
          >
            <option value="ALL">All Seasons</option>
            {seasons.map((s) => (
              <option key={s.seasonId} value={s.seasonId}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="hidden xl:flex items-center gap-1 pl-2 border-l border-[#26262f]">
            <a
              href={SOCIAL_LINKS.youtube}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Toasty FC YouTube"
              className="p-2 text-zinc-400 hover:text-[#aa0000] transition-colors"
            >
              <Youtube size={16} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Toasty FC Instagram"
              className="p-2 text-zinc-400 hover:text-[#cabba2] transition-colors"
            >
              <Instagram size={16} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Toasty FC Discord"
              className="p-2 text-zinc-400 hover:text-white transition-colors"
            >
              <MessageSquare size={15} aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            className="lg:hidden p-2 text-zinc-300 hover:text-white border border-[#26262f] rounded-md bg-[#15151a]"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-panel"
          className="lg:hidden border-t border-[#26262f] bg-[#121216] px-4 py-4 space-y-1"
        >
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              aria-current={item.active ? 'page' : undefined}
              onClick={(e) => handleLinkClick(e, item.path)}
              className={`block px-3 py-2.5 rounded-md text-xs font-mono uppercase tracking-wider ${
                item.active
                  ? 'bg-[#aa0000] text-white font-semibold'
                  : 'text-zinc-300 hover:bg-[#1c1c23]'
              }`}
            >
              {item.label}
            </a>
          ))}
          <div className="pt-2 mt-2 border-t border-[#26262f] space-y-1">
            <span className="block px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-zinc-500">
              Club
            </span>
            <a
              href="/club/about"
              onClick={(e) => handleLinkClick(e, '/club/about')}
              className="block px-3 py-2 rounded-md text-xs font-mono uppercase tracking-wider text-zinc-300 hover:bg-[#1c1c23]"
            >
              About &amp; History
            </a>
            <a
              href="/club/gear"
              onClick={(e) => handleLinkClick(e, '/club/gear')}
              className="block px-3 py-2 rounded-md text-xs font-mono uppercase tracking-wider text-zinc-300 hover:bg-[#1c1c23]"
            >
              Gear &amp; Setup
            </a>
            <a
              href="/club/contact"
              onClick={(e) => handleLinkClick(e, '/club/contact')}
              className="block px-3 py-2 rounded-md text-xs font-mono uppercase tracking-wider text-zinc-300 hover:bg-[#1c1c23]"
            >
              Contact &amp; Sponsor
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
