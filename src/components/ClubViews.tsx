import React from 'react';
import {
  Video,
  Tv,
  HardDrive,
  Cpu,
  Layers,
  Database,
  ArrowUpRight,
  Youtube,
  Instagram,
  MessageSquare,
  Mail,
  Handshake,
  Users,
} from 'lucide-react';
import { IndexedClubData, SOCIAL_LINKS, computeRecord } from '../lib/clubData';

interface ClubProps {
  data: IndexedClubData;
}

export const AboutClubView: React.FC<ClubProps> = ({ data }) => {
  const allTime = computeRecord(data.raw.matches);

  return (
    <div className="space-y-8 animate-fade-in">
      <section className="broadcast-hero rounded-2xl border border-[#26262f] p-8 sm:p-10 space-y-4">
        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
          Established 2022 &middot; Bowling Green, KY
        </span>
        <h1 className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-tight text-white leading-none">
          Stay <span className="text-[#cabba2]">Toasty.</span>
        </h1>
        <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
          Toasty FC started in the 2022 Winter season of Bowling Green Futsal with a simple goal:
          play competitive small-sided soccer with friends, film every match like a real club, and
          build a permanent stats and highlight archive the whole squad can look back on.
        </p>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="broadcast-card rounded-xl p-5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block">
            Seasons Played
          </span>
          <div className="font-display font-extrabold text-4xl text-[#cabba2] mt-1 tabular-nums">
            {data.raw.seasons.length}
          </div>
        </div>
        <div className="broadcast-card rounded-xl p-5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block">
            Matches Logged
          </span>
          <div className="font-display font-extrabold text-4xl text-white mt-1 tabular-nums">
            {allTime.played}
          </div>
        </div>
        <div className="broadcast-card rounded-xl p-5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block">
            All-Time Goals
          </span>
          <div className="font-display font-extrabold text-4xl text-[#cabba2] mt-1 tabular-nums">
            {allTime.goalsFor}
          </div>
        </div>
        <div className="broadcast-card rounded-xl p-5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block">
            Players Rostered
          </span>
          <div className="font-display font-extrabold text-4xl text-white mt-1 tabular-nums">
            {data.raw.players.length}
          </div>
        </div>
      </section>

      <section className="broadcast-card rounded-xl p-6 sm:p-8 space-y-4">
        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#aa0000] font-semibold block">
          Club Identity
        </span>
        <h2 className="font-display font-extrabold text-3xl uppercase text-white">
          Official Colors &amp; Kit Heritage
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          {[
            { name: 'Toast Tan', hex: '#CABBA2', swatch: 'bg-[#cabba2]' },
            { name: 'Club Red', hex: '#AA0000', swatch: 'bg-[#aa0000]' },
            { name: 'Obsidian Black', hex: '#0B0B0E', swatch: 'bg-[#0b0b0e] border border-[#343440]' },
            { name: 'Crisp White', hex: '#FFFFFF', swatch: 'bg-white' },
          ].map((c) => (
            <div key={c.hex} className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-3 space-y-2">
              <div className={`h-12 rounded ${c.swatch}`} />
              <div className="text-xs font-semibold text-white">{c.name}</div>
              <div className="text-[11px] font-mono text-zinc-400">{c.hex}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export const GearSetupView: React.FC = () => {
  const equipmentList = [
    {
      name: 'Veo Cam 3 (Gen 3)',
      category: 'Primary Camera',
      role: 'Single Timeline',
      icon: Tv,
      description:
        'Our primary matchday camera mounted on the Veo Gen 1 short tripod stand (~14 to 15 ft). Captures dual-lens panoramic footage to internal storage with onboard mics, uploads to Veo cloud, and downloads to PC as one clean continuous timeline.',
      specs: [
        '4K dual-lens stitched panoramic capture',
        'Veo Gen 1 tripod stand (~14-15 ft)',
        'Internal storage + onboard mics -> Veo cloud download',
      ],
    },
    {
      name: 'Mevo Start 3-Pack',
      category: 'Secondary Camera Kit',
      role: 'Multi-Angle',
      icon: Video,
      description:
        'Our secondary multi-angle camera kit mounted on ~5 ft floor tripod stands. Triggered from a phone and recorded locally to microSD cards using onboard mics, giving up to 3 independent court angles when deployed.',
      specs: [
        '3x 1080p HD cameras on ~5 ft tripod stands',
        'Phone-triggered local microSD recording',
        'Onboard camera audio across up to 3 timelines',
      ],
    },
    {
      name: 'Synology DS720+ NAS',
      category: 'Storage & Archive',
      role: 'Media Vault',
      icon: HardDrive,
      description:
        'Dedicated home NAS archiving every season of raw Veo downloads, multi-angle Mevo files, and finished 1080p YouTube highlight reels in structured per-match folders.',
      specs: [
        'Multi-TB centralized media vault',
        'Mapped network drive edit workflow',
        'Raw footage + final YouTube archive',
      ],
    },
    {
      name: 'MAINGEAR TURBO Rig',
      category: 'Workstation',
      role: 'Edit & Render',
      icon: Cpu,
      description:
        'Compact desktop workstation handling fast NVENC hardware rendering and timeline playback directly against the Synology NAS archive.',
      specs: [
        'AMD Ryzen 5 5600X (6-Core)',
        'NVIDIA GeForce RTX 3070 (NVENC)',
        '1TB Samsung 980 PRO NVMe SSD',
      ],
    },
    {
      name: 'DaVinci Resolve',
      category: 'Post-Production',
      role: 'Manual Edit Suite',
      icon: Layers,
      description:
        'Used to manually cut raw footage down into tight 5 to 8 minute traditional soccer highlight reels with pure raw court audio, intro/halftime stingers, top-corner TOA scorebugs, and full-time stat outro cards.',
      specs: [
        '1080p YouTube highlight exports',
        'Live TOA (#CABBA2) scoreboard bug',
        'Custom intro, halftime & full-time stat cards',
      ],
    },
    {
      name: 'Sheets to GitHub Pages',
      category: 'Data & Web',
      role: 'Zero-Cost Stack',
      icon: Database,
      description:
        'Private relational Google Sheets database synced at build time via GitHub Actions into a validated static JSON dataset powering ToastyFC.com.',
      specs: [
        'Private Google Sheets CMS (16 public tabs)',
        'Automated GitHub Actions JSON snapshot',
        'Static CDN hosting on ToastyFC.com',
      ],
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      <section className="broadcast-hero rounded-2xl border border-[#26262f] p-8 sm:p-10 space-y-3">
        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
          Matchday Production &middot; Verified Rig
        </span>
        <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white leading-none">
          Gear &amp; <span className="text-[#cabba2]">Setup</span>
        </h1>
        <p className="text-sm sm:text-base text-zinc-300 max-w-3xl leading-relaxed">
          We get a lot of questions on how we film amateur futsal and soccer games. Here is the
          actual camera setup, storage archive, editing rig, and publishing stack behind Toasty FC
          highlights and match stats.
        </p>
      </section>

      {/* Workflow Overview */}
      <section className="broadcast-card rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#26262f]">
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#aa0000] font-semibold block">
              Capture Workflow
            </span>
            <h2 className="font-display font-extrabold text-3xl uppercase text-white leading-none">
              Single-Timeline Reliability First
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Most matches are filmed with our primary Veo Cam 3 on its tall midfield stand, giving
              us one clean panoramic timeline downloaded from Veo cloud. When we run our secondary
              Mevo Start 3-Pack, each camera records locally to its microSD card on a 5 ft tripod
              stand, triggered from a phone. In both setups we keep pure onboard gym and field audio.
            </p>
          </div>
          <div className="lg:col-span-5 bg-[#101015] p-6 sm:p-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
                On The Roadmap
              </span>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Next experiments on the horizon include live streaming matches directly from the Veo
                or Mevo kits, plus combining both rigs for a 4-angle multi-timeline broadcast edit.
              </p>
            </div>
            <div className="pt-4 border-t border-[#26262f] flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-500 uppercase">Current Edit Suite</span>
              <span className="text-[#cabba2] font-semibold">DaVinci Resolve (Manual)</span>
            </div>
          </div>
        </div>
      </section>

      {/* Equipment Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {equipmentList.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.name}
              className="broadcast-card rounded-xl p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  <span>{item.category}</span>
                  <span className="text-[#cabba2] font-semibold">{item.role}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#0b0b0e] border border-[#26262f] flex items-center justify-center text-[#aa0000] shrink-0">
                    <Icon size={17} aria-hidden="true" />
                  </div>
                  <h3 className="font-display font-bold text-2xl uppercase text-white leading-tight">
                    {item.name}
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{item.description}</p>
              </div>
              <div className="pt-3.5 border-t border-[#26262f] space-y-1.5">
                <span className="block text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                  Specs
                </span>
                <ul className="text-xs text-zinc-300 font-mono space-y-1">
                  {item.specs.map((spec) => (
                    <li key={spec} className="flex items-start gap-2">
                      <span className="text-[#cabba2] shrink-0">&middot;</span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </section>

      {/* YouTube CTA */}
      <section className="broadcast-card rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
            Toasty FC Film Room
          </span>
          <h3 className="font-display font-extrabold text-2xl uppercase text-white">
            See the setup in action on YouTube
          </h3>
          <p className="text-xs sm:text-sm text-zinc-400">
            Watch 1080p match highlights, full-time stat breakdowns, and court-level audio on @toastyfc.
          </p>
        </div>
        <a
          href={SOCIAL_LINKS.youtube}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#aa0000] hover:bg-[#c41212] text-white font-mono font-semibold text-xs uppercase tracking-wider px-5 py-3 rounded-lg transition-colors inline-flex items-center gap-1.5 shrink-0"
        >
          Watch Channel <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </section>
    </div>
  );
};

export const ContactSponsorView: React.FC = () => {
  return (
    <div className="space-y-8 animate-fade-in">
      <section className="broadcast-hero rounded-2xl border border-[#26262f] p-8 sm:p-10 space-y-3">
        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
          Connect With The Club
        </span>
        <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white leading-none">
          Contact &amp; <span className="text-[#cabba2]">Sponsor</span>
        </h1>
        <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
          Interested in playing with Toasty FC, scheduling a friendly, or partnering with the club
          on kits and matchday broadcasts? Reach out below.
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="broadcast-card rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#0b0b0e] border border-[#26262f] flex items-center justify-center text-[#cabba2]">
            <Users size={18} aria-hidden="true" />
          </div>
          <h2 className="font-display font-extrabold text-2xl uppercase text-white">
            Join the Squad
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Looking to sub or join an upcoming Bowling Green Futsal or outdoor season? Hop in our
            Discord or DM us on Instagram.
          </p>
          <a
            href={SOCIAL_LINKS.discord}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#cabba2] hover:text-white"
          >
            Join Discord <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>

        <div className="broadcast-card rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#0b0b0e] border border-[#26262f] flex items-center justify-center text-[#aa0000]">
            <Handshake size={18} aria-hidden="true" />
          </div>
          <h2 className="font-display font-extrabold text-2xl uppercase text-white">
            Sponsor Toasty FC
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Put your local business on our match kits, YouTube highlight broadcasts, and official
            club site.
          </p>
          <a
            href="mailto:toastyfc@gmail.com?subject=Toasty%20FC%20Sponsorship%20Inquiry"
            className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#cabba2] hover:text-white"
          >
            Email Sponsorship Team <Mail size={13} aria-hidden="true" />
          </a>
        </div>

        <div className="broadcast-card rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-[#0b0b0e] border border-[#26262f] flex items-center justify-center text-white">
            <MessageSquare size={18} aria-hidden="true" />
          </div>
          <h2 className="font-display font-extrabold text-2xl uppercase text-white">
            Follow Matchdays
          </h2>
          <div className="space-y-2.5 pt-1">
            <a
              href={SOCIAL_LINKS.youtube}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between text-xs font-mono text-zinc-300 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Youtube size={14} className="text-[#aa0000]" aria-hidden="true" /> YouTube (@toastyfc)
              </span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between text-xs font-mono text-zinc-300 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Instagram size={14} className="text-[#cabba2]" aria-hidden="true" /> Instagram (@toastyfc)
              </span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a
              href={SOCIAL_LINKS.discord}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between text-xs font-mono text-zinc-300 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare size={14} className="text-white" aria-hidden="true" /> Discord Server
              </span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
