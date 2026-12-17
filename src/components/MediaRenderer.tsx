import React, { useState } from 'react';
import { ExternalLink, FileText, Film, Image as ImageIcon } from 'lucide-react';
import type { LessonMediaItem } from '../types/lms';

function getYoutubeEmbedUrl(url: string): string | null {
  const m = String(url || '').match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]+)/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

export const MediaRenderer: React.FC<{ item: LessonMediaItem }> = ({ item }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (item.mediaType === 'video') {
    const yt = getYoutubeEmbedUrl(item.url);
    return (
      <div className="rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-950">
        <div className="px-4 py-2.5 bg-zinc-900 text-zinc-100 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 font-semibold truncate">
            <Film className="w-4 h-4 text-[#FFD21E] shrink-0" />
            <span className="truncate">{item.title}</span>
          </span>
          <span className="text-zinc-400 shrink-0">
            {item.sourceType === 'local' ? 'Local Upload' : 'Video Link'}
          </span>
        </div>
        {yt ? (
          <iframe
            className="w-full aspect-video"
            src={yt}
            allowFullScreen
            title={item.title}
          />
        ) : (
          <video className="w-full aspect-video bg-black" controls src={item.url} />
        )}
      </div>
    );
  }

  if (item.mediaType === 'image') {
    return (
      <div className="rounded-2xl overflow-hidden border border-zinc-200 bg-white">
        <div className="px-4 py-2.5 border-b border-zinc-100 flex items-center justify-between text-xs text-zinc-700">
          <span className="flex items-center gap-2 font-semibold truncate">
            <ImageIcon className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="truncate">{item.title}</span>
          </span>
          <span className="text-zinc-400 shrink-0">
            {item.sourceType === 'local' ? 'Local Image' : 'Image Link'}
          </span>
        </div>
        {!imgFailed ? (
          <div className="p-3 bg-zinc-50 flex justify-center">
            <img
              src={item.url}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="max-h-80 w-auto object-contain rounded-xl"
            />
          </div>
        ) : (
          <div className="p-6 bg-zinc-50 text-center text-xs text-zinc-500">
            Unable to preview image directly.{' '}
            <a href={item.url} target="_blank" rel="noreferrer" className="text-amber-700 font-semibold underline">
              Open source link
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="font-semibold text-sm text-zinc-900 truncate">{item.title}</div>
          <div className="text-xs text-zinc-500">
            {item.sourceType === 'local' ? 'Uploaded Document' : 'External Document Link'}
          </div>
        </div>
      </div>
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        download={item.sourceType === 'local' ? item.title : undefined}
        className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <span>Open</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
};
