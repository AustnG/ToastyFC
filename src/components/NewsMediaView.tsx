import React, { useState, useRef, useEffect } from 'react';
import { BookOpen, Image as ImageIcon, X } from 'lucide-react';
import { IndexedClubData } from '../lib/clubData';
import { formatDateDisplay } from '../lib/dateUtils';
import { StoryRecord } from '../types';

interface NewsMediaViewProps {
  data: IndexedClubData;
}

export const NewsMediaView: React.FC<NewsMediaViewProps> = ({ data }) => {
  const [activeTab, setActiveTab] = useState<'stories' | 'gallery'>('stories');
  const [selectedStory, setSelectedStory] = useState<StoryRecord | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const stories = [...data.raw.stories].sort((a, b) => b.date.localeCompare(a.date));
  const photos = data.raw.media
    .filter((m) => m.mediaType === 'photo')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedStory && !dialog.open) {
      dialog.showModal();
    } else if (!selectedStory && dialog.open) {
      dialog.close();
    }
  }, [selectedStory]);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#26262f] pb-6">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
            Club Archive
          </span>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white mt-1">
            News &amp; Media
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('stories')}
            className={`px-4 py-2 rounded-md text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'stories'
                ? 'bg-[#aa0000] text-white font-semibold'
                : 'bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-white'
            }`}
          >
            <BookOpen size={13} aria-hidden="true" /> Stories ({stories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`px-4 py-2 rounded-md text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'gallery'
                ? 'bg-[#aa0000] text-white font-semibold'
                : 'bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-white'
            }`}
          >
            <ImageIcon size={13} aria-hidden="true" /> Gallery ({photos.length})
          </button>
        </div>
      </section>

      {activeTab === 'stories' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {stories.map((story) => {
            const cover = story.coverMediaId
              ? data.mediaById.get(story.coverMediaId)?.url
              : undefined;
            return (
              <article
                key={story.storyId}
                className="broadcast-card hover:border-[#cabba2]/60 rounded-xl overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="h-44 bg-[#0e0e12] relative overflow-hidden">
                    {cover ? (
                      <img
                        src={cover}
                        alt={story.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-700">
                        <BookOpen size={30} aria-hidden="true" />
                      </div>
                    )}
                    <span className="absolute top-3 left-3 bg-[#0b0b0e]/85 border border-[#26262f] text-[#cabba2] text-[10px] font-mono uppercase px-2 py-0.5 rounded">
                      {story.storyType}
                    </span>
                  </div>
                  <div className="p-5 space-y-2">
                    <span className="text-[11px] font-mono text-zinc-500 block">
                      {formatDateDisplay(story.date)}
                    </span>
                    <h2 className="font-display font-extrabold text-2xl uppercase text-white leading-tight">
                      {story.title}
                    </h2>
                    {story.summary && (
                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
                        {story.summary}
                      </p>
                    )}
                  </div>
                </div>
                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => setSelectedStory(story)}
                    className="text-xs font-mono uppercase tracking-wider text-[#cabba2] hover:text-white cursor-pointer"
                  >
                    Read Full Story &rarr;
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {photos.map((photo) => (
            <figure
              key={photo.mediaId}
              className="broadcast-card rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#0e0e12] overflow-hidden">
                <img
                  src={photo.url}
                  alt={photo.title || photo.caption || 'Toasty FC Gallery'}
                  loading="lazy"
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
              <figcaption className="p-4 space-y-1">
                {photo.date && (
                  <span className="text-[10px] font-mono text-zinc-500 block">
                    {formatDateDisplay(photo.date)}
                  </span>
                )}
                <div className="text-sm font-semibold text-white">
                  {photo.title || 'Toasty FC Moment'}
                </div>
                {photo.caption && <p className="text-xs text-zinc-400">{photo.caption}</p>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Native Accessible Story Reader Dialog (Modern Web Guidance) */}
      <dialog
        ref={dialogRef}
        aria-labelledby="story-dialog-title"
        onClose={() => setSelectedStory(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setSelectedStory(null);
        }}
        className="m-auto w-[min(92vw,42rem)] max-h-[85dvh] rounded-2xl bg-[#15151a] border border-[#343440] text-white p-0 overflow-hidden shadow-2xl"
      >
        {selectedStory && (
          <div className="flex flex-col max-h-[85dvh]">
            <div className="px-6 py-4 border-b border-[#26262f] flex items-center justify-between gap-4">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#cabba2]">
                {selectedStory.storyType} &middot; {formatDateDisplay(selectedStory.date)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedStory(null)}
                aria-label="Close story"
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-[#26262f] cursor-pointer"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <h1
                id="story-dialog-title"
                className="font-display font-extrabold text-3xl sm:text-4xl uppercase text-white leading-tight"
              >
                {selectedStory.title}
              </h1>
              {selectedStory.coverMediaId &&
                data.mediaById.get(selectedStory.coverMediaId)?.url && (
                  <img
                    src={data.mediaById.get(selectedStory.coverMediaId)!.url}
                    alt={selectedStory.title}
                    className="w-full max-h-72 object-cover rounded-xl border border-[#26262f]"
                  />
                )}
              <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                {selectedStory.content || selectedStory.summary}
              </p>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
};
