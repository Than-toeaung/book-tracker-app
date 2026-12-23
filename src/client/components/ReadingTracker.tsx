import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  LayoutList,
  LayoutGrid,
  Check,
  Star,
  Bookmark,
  Trash2,
  BookOpen,
  Sparkles,
  Languages,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  BookCover,
  BottomSheet,
  OriginalBookMeta,
  TranslationFields,
} from './ui/GlassPrimitives';

type ReadingStatus = 'want_to_read' | 'reading' | 'finished' | 'paused';
type ShelfLayout = 'list' | 'grid';

type ReadingRecord = {
  id: string;
  bookId: string;
  status: ReadingStatus;
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  rating: number | null;
  review: string | null;
  book: {
    title: string;
    author: string;
    isTranslation: boolean;
    originalTitle: string | null;
    originalAuthor: string | null;
    category: string | null;
    libraryName: string;
  };
};

type ReadingListResponse = {
  stats: {
    all: number;
    reading: number;
    finished: number;
    want_to_read: number;
    paused: number;
  };
  records: ReadingRecord[];
};

type ReadingNote = {
  id: string;
  pageNumber: number | null;
  chapter: string | null;
  note: string;
  createdAt: number;
};

const LAYOUT_KEY = 'thabyay_nyo_shelf_layout';

const STATUS_TABS: { key: ReadingStatus | 'all'; label: string }[] = [
  { key: 'reading', label: 'Reading' },
  { key: 'finished', label: 'Finished' },
  { key: 'want_to_read', label: 'To Read' },
  { key: 'all', label: 'All' },
];

const STATUS_LABELS: Record<ReadingStatus, string> = {
  reading: 'Reading',
  finished: 'Finished',
  want_to_read: 'Want to Read',
  paused: 'Paused',
};

export default function ReadingTracker({
  onNotify,
}: {
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ReadingStatus | 'all'>('reading');
  const [layout, setLayout] = useState<ShelfLayout>(() => {
    const saved = localStorage.getItem(LAYOUT_KEY);
    return saved === 'grid' ? 'grid' : 'list';
  });
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [poppingId, setPoppingId] = useState<string | null>(null);

  // Add Book Form
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<ReadingStatus>('reading');
  const [isTranslation, setIsTranslation] = useState(false);
  const [originalTitle, setOriginalTitle] = useState('');
  const [originalAuthor, setOriginalAuthor] = useState('');

  function changeLayout(next: ShelfLayout) {
    setLayout(next);
    localStorage.setItem(LAYOUT_KEY, next);
  }

  // Single fetch for all reading records — tab switching uses 0 extra D1 reads
  const { data, isLoading } = useQuery({
    queryKey: ['reading'],
    queryFn: () => apiFetch<ReadingListResponse>('/api/reading'),
  });

  const visibleRecords = useMemo(() => {
    const records = data?.records ?? [];
    return activeTab === 'all'
      ? records
      : records.filter((r) => r.status === activeTab);
  }, [data, activeTab]);

  const addMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/reading/quick-add', {
        method: 'POST',
        body: JSON.stringify({
          title,
          author,
          isTranslation,
          originalTitle: isTranslation ? originalTitle : '',
          originalAuthor: isTranslation ? originalAuthor : '',
          totalPages: Number(totalPages) || 0,
          category,
          status,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setAuthor('');
      setTotalPages('');
      setCategory('');
      setIsTranslation(false);
      setOriginalTitle('');
      setOriginalAuthor('');
      setShowAddSheet(false);
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      // Marks inactive library book cache stale without triggering an immediate D1 read
      queryClient.invalidateQueries({ queryKey: ['lib-books'] });
      onNotify('Book added to your shelf!');
    },
    onError: (err) => {
      onNotify(
        err instanceof Error ? err.message : 'Could not add book',
        'error'
      );
    },
  });

  const quickUpdateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Record<string, unknown>;
    }) =>
      apiFetch(`/api/reading/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, vars) => {
      setPoppingId(vars.id);
      setTimeout(() => setPoppingId(null), 350);
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      if (vars.payload.status === 'finished') {
        onNotify('Congratulations! Marked as Finished.');
      } else {
        onNotify('Reading progress updated!');
      }
    },
    onError: (err) => {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    },
  });

  // Search full records so changing status inside BookDetailSheet keeps the sheet open
  const selectedRecord =
    data?.records.find((r) => r.id === selectedRecordId) ?? null;

  return (
    <div className="space-y-4">
      {/* Summary Glass Strip */}
      <div className="glass-card rounded-3xl p-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6E1E2B]">
            Personal Shelf
          </p>
          <p className="text-lg font-bold text-[#240D12] mt-0.5 truncate">
            {data?.stats.reading ?? 0} Reading · {data?.stats.finished ?? 0}{' '}
            Finished
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddSheet(true)}
          className="btn-maroon btn-press min-h-12 px-4 rounded-2xl font-semibold text-sm flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-5 h-5" strokeWidth={2.6} />
          <span>Add Book</span>
        </button>
      </div>

      {/* Filter Tabs + Compact Round Layout Toggle */}
      <div className="space-y-2.5">
        <div className="glass-card rounded-2xl p-1.5 grid grid-cols-4 gap-1">
          {STATUS_TABS.map((tab) => {
            const count = data?.stats[tab.key] ?? 0;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`btn-press min-h-11 rounded-xl text-xs font-bold px-1 flex flex-col items-center justify-center leading-tight ${
                  active ? 'btn-maroon' : 'text-[#5B3840] hover:bg-white/60'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] ${
                    active ? 'text-white/85' : 'text-[#6E1E2B]/70'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Rounded Pill Layout Switcher */}
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5B3840]">
            Books ({visibleRecords.length})
          </span>
          <div className="glass-card rounded-full p-0.5 inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => changeLayout('list')}
              aria-label="List layout"
              className={`btn-press h-8 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                layout === 'list'
                  ? 'bg-[#6E1E2B] text-white shadow-sm'
                  : 'text-[#5B3840]'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" strokeWidth={2.4} />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => changeLayout('grid')}
              aria-label="Shelf layout"
              className={`btn-press h-8 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                layout === 'grid'
                  ? 'bg-[#6E1E2B] text-white shadow-sm'
                  : 'text-[#5B3840]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2.4} />
              <span>Shelf</span>
            </button>
          </div>
        </div>
      </div>

      {/* Book Collection */}
      {isLoading ? (
        <div className="glass-card rounded-3xl p-8 text-center text-[#5B3840] font-medium">
          Loading your books...
        </div>
      ) : !visibleRecords.length ? (
        <div className="glass-card rounded-3xl p-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#6E1E2B]/10 text-[#6E1E2B] flex items-center justify-center">
            <BookOpen className="w-7 h-7" />
          </div>
          <p className="text-base font-bold text-[#240D12]">
            No books in this section yet
          </p>
          <p className="text-sm text-[#5B3840]">
            Tap the button below to add a book and start tracking your pages.
          </p>
          <button
            type="button"
            onClick={() => setShowAddSheet(true)}
            className="btn-maroon btn-press min-h-12 px-6 rounded-2xl font-semibold text-sm inline-flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            <span>Add Your First Book</span>
          </button>
        </div>
      ) : layout === 'list' ? (
        /* LAYOUT 1: SPACIOUS DETAILED LIST VIEW */
        <div className="space-y-3.5">
          {visibleRecords.map((rec) => (
            <div
              key={rec.id}
              className={`glass-card animate-card-enter rounded-3xl p-4 space-y-3.5 ${
                poppingId === rec.id ? 'animate-pop' : ''
              }`}
            >
              <div
                onClick={() => setSelectedRecordId(rec.id)}
                className="flex gap-3.5 items-start cursor-pointer"
              >
                <BookCover
                  title={rec.book.title}
                  author={rec.book.author}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-[#240D12] leading-snug line-clamp-2">
                      {rec.book.title}
                    </h3>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#6E1E2B]/12 text-[#6E1E2B] shrink-0">
                      {STATUS_LABELS[rec.status]}
                    </span>
                  </div>
                  <p className="text-sm text-[#5B3840] font-medium mt-0.5 truncate">
                    {rec.book.author}
                    {rec.book.category ? ` · ${rec.book.category}` : ''}
                  </p>
                  <OriginalBookMeta
                    isTranslation={rec.book.isTranslation}
                    originalTitle={rec.book.originalTitle}
                    originalAuthor={rec.book.originalAuthor}
                  />

                  {/* Progress Indicator */}
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-[#5B3840]">
                      <span>
                        Page {rec.currentPage}
                        {rec.totalPages > 0 ? ` of ${rec.totalPages}` : ''}
                      </span>
                      <span className="text-[#6E1E2B] font-bold">
                        {rec.progressPercent}%
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-[#6E1E2B]/12 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8E2A3B] to-[#6E1E2B] transition-all duration-500 ease-out"
                        style={{ width: `${rec.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Large Senior-Friendly Action Row */}
              {rec.status !== 'finished' ? (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      quickUpdateMutation.mutate({
                        id: rec.id,
                        payload: { currentPage: rec.currentPage + 10 },
                      })
                    }
                    className="btn-glass btn-press min-h-12 px-2 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center whitespace-nowrap"
                  >
                    +10 Pages
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className="btn-glass btn-press min-h-12 px-2 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Bookmark className="w-4 h-4 shrink-0" />
                    <span>Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      quickUpdateMutation.mutate({
                        id: rec.id,
                        payload: { status: 'finished' },
                      })
                    }
                    className="btn-maroon btn-press min-h-12 px-2 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.8} />
                    <span>Finish</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#6E1E2B]/10">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-5 h-5 ${
                          (rec.rating ?? 0) >= s
                            ? 'fill-[#C5862A] text-[#C5862A]'
                            : 'text-[#6E1E2B]/20'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className="btn-glass btn-press min-h-11 px-4 rounded-xl text-sm font-bold"
                  >
                    Review &amp; Notes
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* LAYOUT 2: 2-COLUMN VISUAL BOOKSHELF GRID VIEW */
        <div className="grid grid-cols-2 gap-3.5">
          {visibleRecords.map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => setSelectedRecordId(rec.id)}
              className="glass-card btn-press animate-card-enter rounded-3xl p-3 text-left flex flex-col gap-2.5"
            >
              <BookCover
                title={rec.book.title}
                author={rec.book.author}
                size="shelf"
              />
              <div className="space-y-1.5 px-0.5">
                {rec.status === 'finished' ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      Finished
                    </span>
                    <span className="text-xs font-bold text-[#C5862A] flex items-center gap-0.5">
                      <Star className="w-3.5 h-3.5 fill-[#C5862A]" />
                      {rec.rating ?? '—'}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-xs font-bold text-[#6E1E2B]">
                      <span>p.{rec.currentPage}</span>
                      <span>{rec.progressPercent}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#6E1E2B]/12 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8E2A3B] to-[#6E1E2B] transition-all duration-500"
                        style={{ width: `${rec.progressPercent}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* ADD BOOK BOTTOM SHEET */}
      <BottomSheet
        open={showAddSheet}
        onClose={() => setShowAddSheet(false)}
        title="Add a Book"
        subtitle="Save a new book to your personal shelf"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Book Title *
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. Atomic Habits"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              {isTranslation ? 'Translator Name *' : 'Author Name *'}
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder={isTranslation ? 'e.g. Dino Bo' : 'e.g. James Clear'}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              required
            />
          </div>

          <TranslationFields
            isTranslation={isTranslation}
            onToggle={setIsTranslation}
            originalTitle={originalTitle}
            onOriginalTitleChange={setOriginalTitle}
            originalAuthor={originalAuthor}
            onOriginalAuthorChange={setOriginalAuthor}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Total Pages
              </label>
              <input
                type="number"
                min={0}
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="e.g. 320"
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Category
              </label>
              <input
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="e.g. Fiction"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Reading Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['reading', 'Currently Reading'],
                  ['finished', 'Finished'],
                  ['want_to_read', 'Want to Read'],
                  ['paused', 'Paused'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatus(key)}
                  className={`btn-press min-h-12 rounded-2xl text-sm font-bold px-3 ${
                    status === key ? 'btn-maroon' : 'btn-glass'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={addMutation.isPending}
            className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold disabled:opacity-60"
          >
            {addMutation.isPending ? 'Saving Book...' : 'Save to My Shelf'}
          </button>
        </form>
      </BottomSheet>

      {/* BOOK DETAIL / PROGRESS / RATING / NOTES SHEET */}
      {selectedRecord && (
        <BookDetailSheet
          record={selectedRecord}
          onClose={() => setSelectedRecordId(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function BookDetailSheet({
  record,
  onClose,
  onNotify,
}: {
  record: ReadingRecord;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [pageInput, setPageInput] = useState(String(record.currentPage));
  const [reviewInput, setReviewInput] = useState(record.review ?? '');
  const [notePage, setNotePage] = useState(String(record.currentPage));
  const [noteText, setNoteText] = useState('');
  const [popStar, setPopStar] = useState<number | null>(null);

  useEffect(() => {
    setPageInput(String(record.currentPage));
    setNotePage(String(record.currentPage));
  }, [record.currentPage]);

  useEffect(() => {
    setReviewInput(record.review ?? '');
  }, [record.id, record.review]);

  const { data: notesData } = useQuery({
    queryKey: ['reading-notes', record.id],
    queryFn: () =>
      apiFetch<{ notes: ReadingNote[] }>(`/api/reading/${record.id}/notes`),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch(`/api/reading/${record.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      onNotify('Saved successfully!');
    },
    onError: (err) => {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/reading/${record.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      onClose();
      onNotify('Removed from reading list.');
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/reading/${record.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          pageNumber: notePage ? Number(notePage) : undefined,
          note: noteText,
        }),
      }),
    onSuccess: () => {
      setNoteText('');
      queryClient.invalidateQueries({ queryKey: ['reading-notes', record.id] });
      onNotify('Bookmark note saved!');
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) =>
      apiFetch(`/api/reading/${record.id}/notes/${noteId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reading-notes', record.id] });
    },
  });

  function applyPage(nextPage: number) {
    const safe = Math.max(0, nextPage);
    setPageInput(String(safe));
    setNotePage(String(safe));
    updateMutation.mutate({ currentPage: safe });
  }

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={record.book.title}
      subtitle={`by ${record.book.author}`}
    >
      {/* Translated Edition Info Card */}
      {record.book.isTranslation && (
        <div className="glass-card rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E1E2B]">
            <Languages className="w-3.5 h-3.5" />
            <span>Translated Edition</span>
          </div>
          <p className="text-sm font-bold text-[#240D12]">
            Original: {record.book.originalTitle || 'Not specified'}
          </p>
          <p className="text-sm text-[#5B3840]">
            Original Author: {record.book.originalAuthor || 'Not specified'}
          </p>
        </div>
      )}

      {/* Progress Section */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex justify-between items-center gap-2">
          <span className="text-sm font-bold text-[#240D12]">
            Page {record.currentPage}
            {record.totalPages > 0 ? ` of ${record.totalPages}` : ''}
          </span>
          <span className="text-base font-bold text-[#6E1E2B] shrink-0">
            {record.progressPercent}%
          </span>
        </div>
        <div className="w-full h-3.5 rounded-full bg-[#6E1E2B]/12 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#8E2A3B] to-[#6E1E2B] transition-all duration-500"
            style={{ width: `${record.progressPercent}%` }}
          />
        </div>

        {/* Big Quick Page Steppers */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={() => applyPage(record.currentPage - 10)}
            className="btn-glass btn-press min-h-11 px-2 rounded-xl font-bold text-sm whitespace-nowrap"
          >
            -10 p
          </button>
          <button
            type="button"
            onClick={() => applyPage(record.currentPage + 10)}
            className="btn-glass btn-press min-h-11 px-2 rounded-xl font-bold text-sm whitespace-nowrap"
          >
            +10 p
          </button>
          <button
            type="button"
            onClick={() => applyPage(record.currentPage + 25)}
            className="btn-glass btn-press min-h-11 px-2 rounded-xl font-bold text-sm whitespace-nowrap"
          >
            +25 p
          </button>
        </div>

        {/* Direct Page Input (Mobile overflow fixed with min-w-0 w-full) */}
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            className="glass-input flex-1 min-w-0 w-full min-h-12 rounded-xl px-3.5 text-base font-semibold"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            aria-label="Current page number"
          />
          <button
            type="button"
            onClick={() => applyPage(Number(pageInput) || 0)}
            className="btn-maroon btn-press min-h-12 px-4 rounded-xl text-sm font-bold whitespace-nowrap shrink-0"
          >
            Save Page
          </button>
        </div>
      </div>

      {/* Status Switcher */}
      <div className="space-y-2">
        <label className="block text-sm font-bold text-[#240D12]">
          Book Status
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['reading', 'Reading'],
              ['finished', 'Finished'],
              ['want_to_read', 'Want to Read'],
              ['paused', 'Paused'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => updateMutation.mutate({ status: key })}
              className={`btn-press min-h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 ${
                record.status === key ? 'btn-maroon' : 'btn-glass'
              }`}
            >
              {key === 'finished' && <Sparkles className="w-4 h-4" />}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Star Rating & Review */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <label className="block text-sm font-bold text-[#240D12]">
          Your Rating &amp; Review
        </label>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => {
                setPopStar(star);
                setTimeout(() => setPopStar(null), 350);
                updateMutation.mutate({ rating: star });
              }}
              aria-label={`Rate ${star} stars`}
              className={`btn-press min-h-11 flex-1 rounded-xl flex items-center justify-center bg-white/80 border border-[#6E1E2B]/15 ${
                popStar === star ? 'animate-pop' : ''
              }`}
            >
              <Star
                className={`w-6 h-6 ${
                  (record.rating ?? 0) >= star
                    ? 'fill-[#C5862A] text-[#C5862A]'
                    : 'text-[#6E1E2B]/25'
                }`}
              />
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          className="glass-input w-full rounded-xl p-3 text-base"
          placeholder="Write your thoughts about this book..."
          value={reviewInput}
          onChange={(e) => setReviewInput(e.target.value)}
        />
        <button
          type="button"
          onClick={() => updateMutation.mutate({ review: reviewInput })}
          className="btn-glass btn-press w-full min-h-12 rounded-xl text-sm font-bold"
        >
          Save Review
        </button>
      </div>

      {/* Bookmarks & Notes */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#240D12]">
          <Bookmark className="w-4 h-4 text-[#6E1E2B]" />
          <span>Bookmarks &amp; Notes</span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            className="glass-input w-20 shrink-0 min-h-12 rounded-xl px-3 text-base"
            placeholder="Page"
            value={notePage}
            onChange={(e) => setNotePage(e.target.value)}
          />
          <input
            className="glass-input flex-1 min-w-0 w-full min-h-12 rounded-xl px-3 text-base"
            placeholder="Add a note or quote..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => noteText.trim() && addNoteMutation.mutate()}
          disabled={!noteText.trim() || addNoteMutation.isPending}
          className="btn-maroon btn-press w-full min-h-12 rounded-xl text-sm font-bold disabled:opacity-50"
        >
          Add Bookmark Note
        </button>

        {notesData?.notes.length ? (
          <ul className="space-y-2 pt-1">
            {notesData.notes.map((n) => (
              <li
                key={n.id}
                className="bg-white/90 border border-[#6E1E2B]/12 rounded-xl p-3 flex justify-between items-start gap-2"
              >
                <div className="text-sm leading-relaxed min-w-0 break-words">
                  {n.pageNumber !== null && (
                    <span className="inline-block font-bold text-[#6E1E2B] bg-[#6E1E2B]/10 px-2 py-0.5 rounded-md mr-2 text-xs">
                      Page {n.pageNumber}
                    </span>
                  )}
                  <span className="text-[#240D12]">{n.note}</span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteNoteMutation.mutate(n.id)}
                  aria-label="Delete note"
                  className="btn-press min-h-9 min-w-9 rounded-lg text-red-700/80 hover:bg-red-50 flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#5B3840] text-center py-2">
            No bookmarks saved yet.
          </p>
        )}
      </div>

      {/* Delete Record */}
      <button
        type="button"
        onClick={() => {
          if (confirm('Remove this book from your reading tracker?')) {
            deleteMutation.mutate();
          }
        }}
        className="btn-press w-full min-h-12 rounded-2xl border-2 border-red-200 bg-red-50/80 text-red-800 font-bold text-sm flex items-center justify-center gap-2"
      >
        <Trash2 className="w-4 h-4" />
        <span>Remove from Reading List</span>
      </button>
    </BottomSheet>
  );
}