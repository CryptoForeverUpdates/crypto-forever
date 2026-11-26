import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Link2, Trash2, X } from 'lucide-react';
import type {
  EditorialPost,
  PostCategory,
  PostFormValues,
  PostStatus,
} from '../types/eventsNews';
import { sanitizeExternalUrl, sanitizeImageUrl } from '../utils/urlSafety';
import { SafePostImage } from './SafePostImage';

interface PostEditorModalProps {
  initialPost: EditorialPost | null;
  onSave: (values: PostFormValues) => void;
  onClose: () => void;
}

const CATEGORIES: PostCategory[] = ['Event', 'News', 'Research'];
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function PostEditorModal({
  initialPost,
  onSave,
  onClose,
}: PostEditorModalProps) {
  const [title, setTitle] = useState(initialPost?.title ?? '');
  const [category, setCategory] = useState<PostCategory>(
    initialPost?.category ?? 'News',
  );
  const [eventDate, setEventDate] = useState(
    () => initialPost?.eventDate ?? getTodayLocalDate(),
  );
  const [summary, setSummary] = useState(initialPost?.summary ?? '');
  const [content, setContent] = useState(initialPost?.content ?? '');
  const [imageUrl, setImageUrl] = useState(initialPost?.imageUrl ?? '');
  const [externalUrl, setExternalUrl] = useState(initialPost?.externalUrl ?? '');
  const [externalLinkLabel, setExternalLinkLabel] = useState(
    initialPost?.externalLinkLabel ?? '',
  );
  const [status, setStatus] = useState<PostStatus>(
    initialPost?.status ?? 'published',
  );
  const [error, setError] = useState<string | null>(null);
  const [previewFailedFor, setPreviewFailedFor] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const safePreviewImage = sanitizeImageUrl(imageUrl);
  const showPreviewError =
    Boolean(safePreviewImage) && previewFailedFor === safePreviewImage;

  const handleImageFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setError('Please select a PNG, JPEG, WebP, or GIF image file.');
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      setError('Uploaded image must be smaller than 1.5 MB for browser storage.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setPreviewFailedFor(null);
        setError(null);
      }
    };
    reader.onerror = () => {
      setError('Failed to read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setError('Post headline is required.');
      return;
    }
    if (!summary.trim()) {
      setError('Post preview summary is required.');
      return;
    }
    if (!content.trim()) {
      setError('Post body content is required.');
      return;
    }
    if (imageUrl.trim() && !sanitizeImageUrl(imageUrl)) {
      setError(
        'Post image URL must start with https://, http://, or be an uploaded raster image.',
      );
      return;
    }
    if (externalUrl.trim() && !sanitizeExternalUrl(externalUrl)) {
      setError('External link must be a valid https:// or http:// URL.');
      return;
    }

    onSave({
      title,
      category,
      eventDate,
      summary,
      content,
      imageUrl: imageUrl.trim() ? sanitizeImageUrl(imageUrl) : '',
      externalUrl: externalUrl.trim() ? sanitizeExternalUrl(externalUrl) : '',
      externalLinkLabel,
      status,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-editor-title"
      onClick={onClose}
    >
      <div
        className="my-8 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0b152d] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Admin Editorial Studio
            </span>
            <h2
              id="post-editor-title"
              className="mt-0.5 text-xl font-bold text-white"
            >
              {initialPost ? 'Edit Events & News Post' : 'Create Events & News Post'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="post-title"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Headline *
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Institutional Custody & Layer-2 Settlement Briefing"
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="post-category"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Category
              </label>
              <select
                id="post-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as PostCategory)}
                className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="post-date"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Event / Release Date
              </label>
              <input
                id="post-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="post-status"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Visibility Status
              </label>
              <select
                id="post-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PostStatus)}
                className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              >
                <option value="published">Published (Premium Visible)</option>
                <option value="draft">Draft (Admin Only)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="post-summary"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Summary *
            </label>
            <textarea
              id="post-summary"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise summary shown to Premium Demo members..."
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="post-content"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Full Briefing Content *
            </label>
            <textarea
              id="post-content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write the full Events & News briefing..."
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Post Image */}
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="post-image-url"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
                Post Image (URL or Upload)
              </label>

              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20">
                  Upload Image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleImageFileUpload}
                    className="sr-only"
                  />
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setPreviewFailedFor(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
            </div>

            <input
              id="post-image-url"
              type="text"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setPreviewFailedFor(null);
              }}
              placeholder="https://example.com/cover.jpg or upload PNG/JPG/WebP/GIF above"
              className="w-full rounded-xl border border-slate-700 bg-[#0b152d] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />

            {safePreviewImage && (
              <div className="mt-3 space-y-2">
                <SafePostImage
                  src={safePreviewImage}
                  alt="Post cover preview"
                  containerClassName="h-36 w-full overflow-hidden rounded-xl border border-slate-800"
                  fallbackClassName="flex h-24 w-full items-center justify-center rounded-xl border border-rose-500/30 bg-[#0b152d]"
                  onImageError={() => setPreviewFailedFor(safePreviewImage)}
                />
                {showPreviewError && (
                  <p className="text-[11px] text-amber-300">
                    The image URL could not be loaded in preview; cards will display a clean placeholder if unreachable.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* External Link */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-[#071024] p-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="post-external-url"
                className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                <Link2 className="h-3.5 w-3.5 text-emerald-400" />
                External Link URL
              </label>
              <input
                id="post-external-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-700 bg-[#0b152d] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="post-external-label"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                External Link Label
              </label>
              <input
                id="post-external-label"
                type="text"
                value={externalLinkLabel}
                onChange={(e) => setExternalLinkLabel(e.target.value)}
                placeholder="e.g. Read Official Announcement"
                className="w-full rounded-xl border border-slate-700 bg-[#0b152d] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
            >
              {initialPost ? 'Save Changes' : 'Create Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
