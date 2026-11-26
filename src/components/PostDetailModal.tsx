import { useEffect } from 'react';
import { Calendar, ExternalLink, X } from 'lucide-react';
import type { EditorialPost } from '../types/eventsNews';
import { formatDateTime, formatEventDate } from '../utils/formatters';
import { sanitizeExternalUrl } from '../utils/urlSafety';
import { SafePostImage } from './SafePostImage';

interface PostDetailModalProps {
  post: EditorialPost | null;
  onClose: () => void;
}

export function PostDetailModal({ post, onClose }: PostDetailModalProps) {
  useEffect(() => {
    if (!post) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [post, onClose]);

  if (!post) return null;

  const safeExternalUrl = sanitizeExternalUrl(post.externalUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-detail-title"
      onClick={onClose}
    >
      <article
        className="my-8 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0b152d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {post.imageUrl && (
          <SafePostImage
            src={post.imageUrl}
            alt={post.title}
            containerClassName="relative h-56 w-full overflow-hidden border-b border-slate-800 bg-[#071024] sm:h-64"
            fallbackClassName="flex h-32 items-center justify-center border-b border-slate-800 bg-gradient-to-r from-[#081229] to-[#0f2247]"
          />
        )}

        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                {post.category}
              </span>
              {post.status === 'draft' && (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
                  Draft
                </span>
              )}
              {post.eventDate && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                  {formatEventDate(post.eventDate)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close post"
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2
            id="post-detail-title"
            className="mt-4 text-2xl font-extrabold leading-tight text-white"
          >
            {post.title}
          </h2>

          <p className="mt-2 text-xs text-slate-400">
            {post.publishedAt
              ? `Published ${formatDateTime(post.publishedAt)}`
              : `Last updated ${formatDateTime(post.updatedAt)}`}
          </p>

          <p className="mt-4 rounded-xl border border-slate-800 bg-[#071024] p-4 text-sm font-medium leading-relaxed text-slate-200">
            {post.summary}
          </p>

          <div className="mt-5 space-y-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">
            {post.content}
          </div>

          {safeExternalUrl && (
            <div className="mt-6 border-t border-slate-800 pt-5">
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <ExternalLink className="h-4 w-4" />
                {post.externalLinkLabel || 'Open External Resource'}
              </a>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
