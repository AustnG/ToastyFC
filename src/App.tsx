import React, { useEffect, useState, useMemo } from 'react';
import { Youtube, Instagram, MessageSquare } from 'lucide-react';
import {
  CLUB_LOGO_URL,
  SOCIAL_LINKS,
  fetchToastySnapshot,
  indexClubData,
} from './lib/clubData';
import { navigate, trackPageView, useRouter } from './lib/router';
import { ToastySnapshot } from './types';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { MatchesView } from './components/MatchesView';
import { MatchDetailView } from './components/MatchDetailView';
import { RosterView } from './components/RosterView';
import { PlayerDetailView } from './components/PlayerDetailView';
import { StatsView } from './components/StatsView';
import { NewsMediaView } from './components/NewsMediaView';
import { AboutClubView, GearSetupView, ContactSponsorView } from './components/ClubViews';

export default function App() {
  const { pathname, route } = useRouter();
  const [snapshot, setSnapshot] = useState<ToastySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('ALL');

  useEffect(() => {
    let active = true;
    fetchToastySnapshot()
      .then((json) => {
        if (!active) return;
        setSnapshot(json);
        // Default to active season if available, otherwise ALL
        const activeSeason = json.seasons.find((s) => s.status.toLowerCase() === 'active');
        if (activeSeason) {
          setSelectedSeasonId(activeSeason.seasonId);
        }
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Unable to load Toasty FC dataset.');
      });
    return () => {
      active = false;
    };
  }, []);

  const indexed = useMemo(() => (snapshot ? indexClubData(snapshot) : null), [snapshot]);

  // Route-level GA4 tracking & dynamic document titles
  useEffect(() => {
    let title = 'Toasty FC | Matchday Broadcast HQ';
    if (route.page === 'matches') title = 'Matches | Toasty FC';
    else if (route.page === 'match-detail') {
      const m = indexed?.raw.matches.find((x) => x.matchId === route.matchId);
      title = m ? `Toasty FC vs ${m.opponentName} | Match Center` : 'Match Center | Toasty FC';
    } else if (route.page === 'roster') title = 'Squad Roster | Toasty FC';
    else if (route.page === 'player-detail') {
      const p = indexed?.playerBySlug.get(route.slug);
      title = p ? `${p.name} | Toasty FC Player Profile` : 'Player Profile | Toasty FC';
    } else if (route.page === 'stats') title = 'Statistics & Rivalries | Toasty FC';
    else if (route.page === 'news') title = 'News & Media | Toasty FC';
    else if (route.page === 'club-about') title = 'About Toasty FC';
    else if (route.page === 'club-gear') title = 'Gear & Setup | Toasty FC';
    else if (route.page === 'club-contact') title = 'Contact & Sponsor | Toasty FC';

    trackPageView(pathname, title);
  }, [pathname, route, indexed]);

  if (error) {
    return (
      <div className="min-h-dvh bg-[#0b0b0e] text-white flex items-center justify-center p-6">
        <div className="broadcast-card rounded-xl p-8 max-w-md text-center space-y-3">
          <h1 className="font-display font-extrabold text-3xl uppercase text-[#cabba2]">
            Data Unavailable
          </h1>
          <p className="text-xs font-mono text-zinc-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!indexed) {
    return (
      <div className="min-h-dvh bg-[#0b0b0e] text-white flex flex-col items-center justify-center gap-4">
        <img
          src={CLUB_LOGO_URL}
          alt="Toasty FC"
          className="w-12 h-12 rounded-lg border border-[#cabba2]/40 animate-pulse"
        />
        <span className="text-xs font-mono uppercase tracking-[0.2em] text-[#cabba2]">
          Loading Matchday Feed...
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#0b0b0e] text-[#f4f4f6] flex flex-col">
      <Navbar
        route={route}
        seasons={indexed.seasonsDesc}
        selectedSeasonId={selectedSeasonId}
        onSelectSeason={setSelectedSeasonId}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {route.page === 'home' && (
          <HomeView data={indexed} selectedSeasonId={selectedSeasonId} />
        )}
        {route.page === 'matches' && (
          <MatchesView data={indexed} selectedSeasonId={selectedSeasonId} />
        )}
        {route.page === 'match-detail' && (
          <MatchDetailView data={indexed} matchId={route.matchId} />
        )}
        {route.page === 'roster' && (
          <RosterView data={indexed} selectedSeasonId={selectedSeasonId} />
        )}
        {route.page === 'player-detail' && (
          <PlayerDetailView data={indexed} slug={route.slug} />
        )}
        {route.page === 'stats' && (
          <StatsView data={indexed} selectedSeasonId={selectedSeasonId} />
        )}
        {route.page === 'news' && <NewsMediaView data={indexed} />}
        {route.page === 'club-about' && <AboutClubView data={indexed} />}
        {route.page === 'club-gear' && <GearSetupView />}
        {route.page === 'club-contact' && <ContactSponsorView />}
      </main>

      <footer className="border-t border-[#26262f] bg-[#09090c] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={CLUB_LOGO_URL}
              alt="Toasty FC Crest"
              className="w-8 h-8 rounded border border-[#cabba2]/30"
            />
            <div>
              <div className="font-display font-extrabold text-xl uppercase tracking-wide text-white leading-none">
                Toasty FC
              </div>
              <div className="text-[11px] font-mono text-zinc-500 mt-1">
                Bowling Green, KY &middot; Synced{' '}
                {new Date(indexed.raw.generatedAt).toLocaleDateString()}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono uppercase tracking-wider text-zinc-400">
            <a
              href="/matches"
              onClick={(e) => {
                e.preventDefault();
                navigate('/matches');
              }}
              className="hover:text-[#cabba2]"
            >
              Matches
            </a>
            <a
              href="/roster"
              onClick={(e) => {
                e.preventDefault();
                navigate('/roster');
              }}
              className="hover:text-[#cabba2]"
            >
              Roster
            </a>
            <a
              href="/stats"
              onClick={(e) => {
                e.preventDefault();
                navigate('/stats');
              }}
              className="hover:text-[#cabba2]"
            >
              Stats
            </a>
            <a
              href="/club/gear"
              onClick={(e) => {
                e.preventDefault();
                navigate('/club/gear');
              }}
              className="hover:text-[#cabba2]"
            >
              Gear &amp; Setup
            </a>
            <a
              href="/club/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/club/contact');
              }}
              className="hover:text-[#cabba2]"
            >
              Contact
            </a>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={SOCIAL_LINKS.youtube}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="YouTube"
              className="p-2 rounded-md bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-[#aa0000] transition-colors"
            >
              <Youtube size={15} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="p-2 rounded-md bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-[#cabba2] transition-colors"
            >
              <Instagram size={15} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Discord"
              className="p-2 rounded-md bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-white transition-colors"
            >
              <MessageSquare size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
