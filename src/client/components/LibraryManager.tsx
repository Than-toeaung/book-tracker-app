import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Library,
  Plus,
  ArrowLeft,
  ChevronRight,
  BookOpen,
  Users,
  Clock,
  UserPlus,
  BookPlus,
  RotateCcw,
  Search,
  AlertCircle,
  Pencil,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { rankBooksBySearch } from '../../shared/utils/myanmarSearch';
import {
  BookCover,
  BottomSheet,
  OriginalBookMeta,
  TranslationFields,
} from './ui/GlassPrimitives';

type LibraryItem = {
  id: string;
  name: string;
  description: string | null;
  isPersonal: number;
  role: string;
};

type LibraryBook = {
  id: string;
  title: string;
  author: string;
  isTranslation: boolean;
  originalTitle: string | null;
  originalAuthor: string | null;
  isbn: string | null;
  category: string | null;
  totalPages: number;
  totalCopies: number;
  availableCopies: number;
};

type LibraryMember = {
  id: string;
  memberCode: string | null;
  fullName: string;
  phone: string | null;
  role: string;
  status: string;
  hasLogin: boolean;
  activeLoansCount: number;
};

type LoanItem = {
  id: string;
  bookTitle: string;
  bookAuthor: string;
  memberName: string;
  memberPhone: string | null;
  memberCode: string | null;
  borrowedAt: number;
  dueDate: number;
  returnedAt: number | null;
  effectiveStatus: string;
  isOverdue: boolean;
  notes: string | null;
};

const BOOKS_PAGE_SIZE = 40;

export default function LibraryManager({
  onNotify,
}: {
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [selectedLibId, setSelectedLibId] = useState<string | null>(null);
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [libName, setLibName] = useState('');
  const [libDesc, setLibDesc] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['libraries'],
    queryFn: () => apiFetch<{ libraries: LibraryItem[] }>('/api/libraries'),
  });

  const createLibMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/libraries', {
        method: 'POST',
        body: JSON.stringify({ name: libName, description: libDesc }),
      }),
    onSuccess: () => {
      setLibName('');
      setLibDesc('');
      setShowCreateSheet(false);
      queryClient.invalidateQueries({ queryKey: ['libraries'] });
      onNotify('New library created!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Could not create library',
        'error'
      ),
  });

  const selectedLib = data?.libraries.find((l) => l.id === selectedLibId);

  if (selectedLib) {
    return (
      <LibraryDetail
        library={selectedLib}
        onBack={() => setSelectedLibId(null)}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-3xl p-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6E1E2B]">
            Community &amp; Lending
          </p>
          <h2 className="text-lg font-bold text-[#240D12] mt-0.5 truncate">
            Your Libraries
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateSheet(true)}
          className="btn-maroon btn-press min-h-12 px-4 rounded-2xl text-sm font-bold flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-5 h-5" strokeWidth={2.6} />
          <span>New Library</span>
        </button>
      </div>

      {isLoading ? (
        <div className="glass-card rounded-3xl p-8 text-center text-[#5B3840] font-medium">
          Loading libraries...
        </div>
      ) : (
        <div className="space-y-3">
          {data?.libraries.map((lib) => (
            <button
              key={lib.id}
              type="button"
              onClick={() => setSelectedLibId(lib.id)}
              className="glass-card btn-press animate-card-enter w-full rounded-3xl p-4 text-left flex items-center gap-3.5"
            >
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-[#872939] to-[#541622] text-white flex items-center justify-center shrink-0 shadow-md">
                <Library className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-base text-[#240D12] truncate">
                  {lib.name}
                </p>
                <p className="text-sm text-[#5B3840] truncate mt-0.5">
                  {lib.description ||
                    (lib.isPersonal
                      ? 'Personal Book Collection'
                      : 'Shared Lending Library')}
                </p>
                <span className="inline-block mt-1.5 text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#6E1E2B]/12 text-[#6E1E2B]">
                  {lib.role}
                </span>
              </div>
              <ChevronRight className="w-5 h-5 text-[#6E1E2B]/60 shrink-0" />
            </button>
          ))}
        </div>
      )}

      <BottomSheet
        open={showCreateSheet}
        onClose={() => setShowCreateSheet(false)}
        title="Create New Library"
        subtitle="Share books and track lending with your members"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createLibMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Library Name *
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. Family Book Club"
              value={libName}
              onChange={(e) => setLibName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Description (Optional)
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. Home collection shared with friends"
              value={libDesc}
              onChange={(e) => setLibDesc(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={createLibMutation.isPending}
            className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold"
          >
            {createLibMutation.isPending ? 'Creating...' : 'Create Library'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

function LibraryDetail({
  library,
  onBack,
  onNotify,
}: {
  library: LibraryItem;
  onBack: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const isStaff = library.role === 'owner' || library.role === 'librarian';
  const [tab, setTab] = useState<'books' | 'members' | 'loans'>('books');
  const [lendPreselectBookId, setLendPreselectBookId] = useState<string | null>(
    null
  );

  // Lightweight server stats (members, active loans, overdue — no duplicate books scan)
  const { data: dash, isFetching: dashFetching } = useQuery({
    queryKey: ['lib-dashboard', library.id],
    queryFn: () =>
      apiFetch<{
        stats: {
          totalMembers: number;
          activeLoans: number;
          overdueLoans: number;
        };
      }>(`/api/libraries/${library.id}/dashboard`),
  });

  // Shares the EXACT same cache entry as LibraryBooksTab & LibraryLoansTab (0 extra D1 reads!)
  const { data: booksCache, isFetching: booksFetching } = useQuery({
    queryKey: ['lib-books', library.id],
    queryFn: () =>
      apiFetch<{ books: LibraryBook[] }>(`/api/libraries/${library.id}/books`),
  });

  const copyStats = useMemo(() => {
    const list = booksCache?.books ?? [];
    return {
      totalCopies: list.reduce((sum, b) => sum + b.totalCopies, 0),
      availableCopies: list.reduce((sum, b) => sum + b.availableCopies, 0),
    };
  }, [booksCache]);

  function openLendForBook(bookId: string) {
    setLendPreselectBookId(bookId);
    setTab('loans');
  }

  function handleRefresh() {
    queryClient.invalidateQueries({ queryKey: ['lib-books', library.id] });
    queryClient.invalidateQueries({ queryKey: ['lib-dashboard', library.id] });
    queryClient.invalidateQueries({ queryKey: ['lib-members', library.id] });
    queryClient.invalidateQueries({ queryKey: ['lib-loans', library.id] });
    onNotify('Library refreshed!');
  }

  const isRefreshing = dashFetching || booksFetching;

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-3xl p-3.5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="btn-glass btn-press min-h-12 px-3.5 rounded-2xl text-sm font-bold flex items-center gap-1.5 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
          <span>Back</span>
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-base text-[#240D12] truncate">
            {library.name}
          </h2>
          <p className="text-xs font-bold uppercase text-[#6E1E2B]">
            Role: {library.role}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Refresh library"
          title="Refresh library"
          className="btn-glass btn-press min-h-11 min-w-11 rounded-2xl flex items-center justify-center shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
          />
        </button>
      </div>

      {/* Dashboard Stats */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="glass-card rounded-2xl p-3">
          <p className="text-xs font-semibold text-[#5B3840]">Available</p>
          <p className="text-lg font-bold text-[#240D12] mt-0.5">
            {copyStats.availableCopies}/{copyStats.totalCopies}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-3">
          <p className="text-xs font-semibold text-[#5B3840]">Members</p>
          <p className="text-lg font-bold text-[#240D12] mt-0.5">
            {dash?.stats.totalMembers ?? '—'}
          </p>
        </div>
        <div
          className={`glass-card rounded-2xl p-3 ${
            (dash?.stats.overdueLoans ?? 0) > 0
              ? '!border-red-400 !bg-red-50/90'
              : ''
          }`}
        >
          <p className="text-xs font-semibold text-[#5B3840]">On Loan</p>
          <p className="text-lg font-bold text-[#240D12] mt-0.5">
            {dash?.stats.activeLoans ?? '—'}
            {(dash?.stats.overdueLoans ?? 0) > 0 && (
              <span className="text-red-700 text-xs block">
                ({dash?.stats.overdueLoans} Overdue)
              </span>
            )}
          </p>
        </div>
      </div>

      <div
        className={`glass-card rounded-2xl p-1.5 grid gap-1 ${
          isStaff ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={() => setTab('books')}
          className={`btn-press min-h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 ${
            tab === 'books' ? 'btn-maroon' : 'text-[#5B3840]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Books</span>
        </button>
        {isStaff && (
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`btn-press min-h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 ${
              tab === 'members' ? 'btn-maroon' : 'text-[#5B3840]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Members</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('loans')}
          className={`btn-press min-h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 ${
            tab === 'loans' ? 'btn-maroon' : 'text-[#5B3840]'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Loans</span>
        </button>
      </div>

      {tab === 'books' && (
        <LibraryBooksTab
          libId={library.id}
          isStaff={isStaff}
          onLendBook={openLendForBook}
          onNotify={onNotify}
        />
      )}
      {tab === 'members' && isStaff && (
        <LibraryMembersTab libId={library.id} onNotify={onNotify} />
      )}
      {tab === 'loans' && (
        <LibraryLoansTab
          libId={library.id}
          isStaff={isStaff}
          preselectedBookId={lendPreselectBookId}
          onClearPreselect={() => setLendPreselectBookId(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function LibraryBooksTab({
  libId,
  isStaff,
  onLendBook,
  onNotify,
}: {
  libId: string;
  isStaff: boolean;
  onLendBook: (bookId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(BOOKS_PAGE_SIZE);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);

  // Add Book Form
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isTranslation, setIsTranslation] = useState(false);
  const [originalTitle, setOriginalTitle] = useState('');
  const [originalAuthor, setOriginalAuthor] = useState('');
  const [category, setCategory] = useState('');
  const [isbn, setIsbn] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [totalCopies, setTotalCopies] = useState('1');

  // Short local debounce for buttery typing (hits 0 D1 reads!)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 120);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setVisibleLimit(BOOKS_PAGE_SIZE);
  }, [debouncedSearch, libId]);

  // Single cached catalog query — NO search string inside queryKey (saves 90%+ D1 reads)
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['lib-books', libId],
    queryFn: () =>
      apiFetch<{ books: LibraryBook[] }>(`/api/libraries/${libId}/books`),
  });

  // Instant Myanmar Unicode + Visual ေ + Multi-token ranking in browser
  const visibleBooks = useMemo(
    () => rankBooksBySearch(data?.books ?? [], debouncedSearch),
    [data, debouncedSearch]
  );

  // Slice rendered glass cards for smooth 60fps scrolling on mobile WebView
  const displayedBooks = useMemo(
    () => visibleBooks.slice(0, visibleLimit),
    [visibleBooks, visibleLimit]
  );

  const remainingCount = Math.max(0, visibleBooks.length - visibleLimit);

  const addBook = useMutation({
    mutationFn: () =>
      apiFetch(`/api/libraries/${libId}/books`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          author,
          isTranslation,
          originalTitle: isTranslation ? originalTitle : '',
          originalAuthor: isTranslation ? originalAuthor : '',
          category,
          isbn,
          totalPages: Number(totalPages) || 0,
          totalCopies: Number(totalCopies) || 1,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setAuthor('');
      setIsTranslation(false);
      setOriginalTitle('');
      setOriginalAuthor('');
      setCategory('');
      setIsbn('');
      setTotalPages('');
      setTotalCopies('1');
      setShowAddSheet(false);
      // Only invalidate lib-books (dashboard copy counts derive from lib-books cache!)
      queryClient.invalidateQueries({ queryKey: ['lib-books', libId] });
      onNotify('Book added to library!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Failed to add book',
        'error'
      ),
  });

  const trackBook = useMutation({
    mutationFn: (bookId: string) =>
      apiFetch('/api/reading/track', {
        method: 'POST',
        body: JSON.stringify({ bookId, status: 'reading' }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      onNotify('Added to your Personal Reading Shelf!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Already on your shelf',
        'error'
      ),
  });

  return (
    <div className="space-y-3">
      {/* Search + Add Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#6E1E2B]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            className="glass-input w-full min-h-12 rounded-2xl pl-10 pr-10 text-sm"
            placeholder="Search Myanmar, English, or original..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
              }}
              aria-label="Clear search"
              className="btn-press absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#6E1E2B]/10 text-[#6E1E2B] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setShowAddSheet(true)}
            className="btn-maroon btn-press min-h-12 px-4 rounded-2xl text-sm font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <BookPlus className="w-4 h-4" />
            <span>Add</span>
          </button>
        )}
      </div>

      {/* Search Result Count */}
      <div className="flex items-center justify-between px-1 text-xs font-semibold text-[#5B3840]">
        <span>
          {debouncedSearch
            ? `Found ${visibleBooks.length} result(s) for "${debouncedSearch}"`
            : `${visibleBooks.length} book(s) in catalog`}
        </span>
        {isFetching && data && <span className="text-[#6E1E2B]">Syncing...</span>}
      </div>

      {isLoading ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-[#5B3840] font-medium">
          Loading catalog...
        </div>
      ) : !visibleBooks.length ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-[#5B3840] space-y-2">
          <p className="font-bold text-[#240D12]">No matching books found</p>
          <p>
            Try searching by title, author, translator, or original English
            name.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayedBooks.map((b) => (
            <div
              key={b.id}
              className="glass-card animate-card-enter rounded-3xl p-4 space-y-3"
            >
              <div className="flex gap-3.5 items-start">
                <BookCover title={b.title} author={b.author} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-base text-[#240D12] leading-snug">
                      {b.title}
                    </h3>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => setEditingBook(b)}
                        aria-label={`Edit ${b.title}`}
                        className="btn-glass btn-press min-h-9 px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-[#5B3840] font-medium">
                    {b.author}
                    {b.category ? ` · ${b.category}` : ''}
                  </p>
                  <OriginalBookMeta
                    isTranslation={b.isTranslation}
                    originalTitle={b.originalTitle}
                    originalAuthor={b.originalAuthor}
                  />
                  <div className="mt-2">
                    <span
                      className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${
                        b.availableCopies > 0
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-red-100 text-red-900'
                      }`}
                    >
                      {b.availableCopies > 0
                        ? `${b.availableCopies} of ${b.totalCopies} Available`
                        : 'All Copies Borrowed'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => trackBook.mutate(b.id)}
                  className="btn-glass btn-press min-h-12 rounded-2xl text-sm font-bold"
                >
                  Track Reading
                </button>
                {isStaff && (
                  <button
                    type="button"
                    disabled={b.availableCopies === 0}
                    onClick={() => onLendBook(b.id)}
                    className="btn-maroon btn-press min-h-12 rounded-2xl text-sm font-bold disabled:opacity-45"
                  >
                    Lend Book
                  </button>
                )}
              </div>
            </div>
          ))}

          {remainingCount > 0 && (
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + BOOKS_PAGE_SIZE)}
              className="btn-glass btn-press w-full min-h-12 rounded-2xl text-sm font-bold"
            >
              Show More Books ({remainingCount} remaining)
            </button>
          )}
        </div>
      )}

      {/* ADD LIBRARY BOOK SHEET */}
      <BottomSheet
        open={showAddSheet}
        onClose={() => setShowAddSheet(false)}
        title="Add Library Book"
        subtitle="Add a book to this library's catalog"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addBook.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Book Title *
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              {isTranslation ? 'Translator *' : 'Author *'}
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder={isTranslation ? 'e.g. Dino Bo' : 'e.g. Ju'}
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
                Copies *
              </label>
              <input
                type="number"
                min={1}
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                value={totalCopies}
                onChange={(e) => setTotalCopies(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Total Pages
              </label>
              <input
                type="number"
                min={0}
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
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
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                ISBN
              </label>
              <input
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="Optional"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={addBook.isPending}
            className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold"
          >
            {addBook.isPending ? 'Saving...' : 'Add to Library'}
          </button>
        </form>
      </BottomSheet>

      {/* EDIT / DELETE LIBRARY BOOK SHEET */}
      {editingBook && (
        <EditBookSheet
          libId={libId}
          book={editingBook}
          onClose={() => setEditingBook(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function EditBookSheet({
  libId,
  book,
  onClose,
  onNotify,
}: {
  libId: string;
  book: LibraryBook;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [isTranslation, setIsTranslation] = useState(book.isTranslation);
  const [originalTitle, setOriginalTitle] = useState(book.originalTitle ?? '');
  const [originalAuthor, setOriginalAuthor] = useState(
    book.originalAuthor ?? ''
  );
  const [category, setCategory] = useState(book.category ?? '');
  const [isbn, setIsbn] = useState(book.isbn ?? '');
  const [totalPages, setTotalPages] = useState(String(book.totalPages || 0));
  const [totalCopies, setTotalCopies] = useState(String(book.totalCopies));
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const borrowedCount = Math.max(0, book.totalCopies - book.availableCopies);

  const updateBookMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ book: LibraryBook }>(
        `/api/libraries/${libId}/books/${book.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            author,
            isTranslation,
            originalTitle: isTranslation ? originalTitle : null,
            originalAuthor: isTranslation ? originalAuthor : null,
            category: category || null,
            isbn: isbn || null,
            totalPages: Number(totalPages) || 0,
            totalCopies: Number(totalCopies) || 1,
          }),
        }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<{ books: LibraryBook[] }>(
        ['lib-books', libId],
        (old) =>
          old
            ? {
                books: old.books.map((b) =>
                  b.id === res.book.id ? res.book : b
                ),
              }
            : old
      );
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      queryClient.invalidateQueries({ queryKey: ['lib-loans', libId] });
      onClose();
      onNotify('Book details updated!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Failed to update book',
        'error'
      ),
  });

  const deleteBookMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ deleted: boolean }>(
        `/api/libraries/${libId}/books/${book.id}`,
        {
          method: 'DELETE',
        }
      ),
    onSuccess: () => {
      queryClient.setQueryData<{ books: LibraryBook[] }>(
        ['lib-books', libId],
        (old) =>
          old
            ? { books: old.books.filter((b) => b.id !== book.id) }
            : old
      );
      queryClient.invalidateQueries({ queryKey: ['reading'] });
      onClose();
      onNotify('Book deleted from library.');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Could not delete book',
        'error'
      ),
  });

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Edit Book"
      subtitle="Update details or remove this book from your library"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateBookMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-bold text-[#240D12]">
            Book Title *
          </label>
          <input
            className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-bold text-[#240D12]">
            {isTranslation ? 'Translator *' : 'Author *'}
          </label>
          <input
            className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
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
              Total Copies *
            </label>
            <input
              type="number"
              min={Math.max(1, borrowedCount)}
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              value={totalCopies}
              onChange={(e) => setTotalCopies(e.target.value)}
              required
            />
            {borrowedCount > 0 && (
              <p className="text-xs font-semibold text-[#6E1E2B]">
                {borrowedCount} currently borrowed
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Total Pages
            </label>
            <input
              type="number"
              min={0}
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              value={totalPages}
              onChange={(e) => setTotalPages(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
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
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              ISBN
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="Optional"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={updateBookMutation.isPending}
          className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold disabled:opacity-60"
        >
          {updateBookMutation.isPending ? 'Saving Changes...' : 'Save Changes'}
        </button>
      </form>

      {/* Safe 2-Step Delete Confirmation (Senior & Android WebView Friendly) */}
      <div className="pt-2 border-t border-[#6E1E2B]/12 space-y-2.5">
        {!confirmingDelete ? (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="btn-press w-full min-h-12 rounded-2xl border-2 border-red-200 bg-red-50/80 text-red-800 font-bold text-sm flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Book</span>
          </button>
        ) : (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-3.5 space-y-3 animate-card-enter">
            <p className="text-sm font-bold text-red-900">
              Permanently delete &ldquo;{book.title}&rdquo;? This cannot be
              undone.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="btn-glass btn-press min-h-11 rounded-xl text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBookMutation.isPending}
                onClick={() => deleteBookMutation.mutate()}
                className="btn-press min-h-11 rounded-xl text-sm font-bold bg-red-700 text-white disabled:opacity-60"
              >
                {deleteBookMutation.isPending ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

function LibraryMembersTab({
  libId,
  onNotify,
}: {
  libId: string;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [showSheet, setShowSheet] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [memberCode, setMemberCode] = useState('');
  const [createLogin, setCreateLogin] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const { data } = useQuery({
    queryKey: ['lib-members', libId],
    queryFn: () =>
      apiFetch<{ members: LibraryMember[] }>(`/api/libraries/${libId}/members`),
  });

  const registerMember = useMutation({
    mutationFn: () =>
      apiFetch(`/api/libraries/${libId}/members`, {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          phone,
          memberCode,
          createLoginAccount: createLogin,
          username: createLogin ? username : undefined,
          password: createLogin ? password : undefined,
        }),
      }),
    onSuccess: () => {
      setFullName('');
      setPhone('');
      setMemberCode('');
      setUsername('');
      setPassword('');
      setCreateLogin(false);
      setShowSheet(false);
      queryClient.invalidateQueries({ queryKey: ['lib-members', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-dashboard', libId] });
      onNotify('Member registered successfully!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Registration failed',
        'error'
      ),
  });

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setShowSheet(true)}
        className="btn-maroon btn-press w-full min-h-13 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
      >
        <UserPlus className="w-5 h-5" />
        <span>Register New Member</span>
      </button>

      <div className="space-y-2.5">
        {data?.members.map((m) => (
          <div
            key={m.id}
            className="glass-card animate-card-enter rounded-3xl p-4 flex justify-between items-center gap-3"
          >
            <div className="min-w-0">
              <p className="font-bold text-base text-[#240D12]">
                {m.fullName}
                {m.memberCode && (
                  <span className="text-xs font-bold text-[#6E1E2B] ml-2">
                    #{m.memberCode}
                  </span>
                )}
              </p>
              <p className="text-sm text-[#5B3840] mt-0.5">
                {m.phone || 'No phone number'}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#6E1E2B]/12 text-[#6E1E2B]">
                  {m.role}
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/80 border border-[#6E1E2B]/15 text-[#5B3840]">
                  {m.hasLogin ? 'App Login' : 'Offline Member'}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs font-semibold text-[#5B3840]">Borrowed</p>
              <p className="text-lg font-bold text-[#240D12]">
                {m.activeLoansCount}
              </p>
            </div>
          </div>
        ))}
      </div>

      <BottomSheet
        open={showSheet}
        onClose={() => setShowSheet(false)}
        title="Register Member"
        subtitle="Add a reader who can borrow from this library"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            registerMember.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Full Name *
            </label>
            <input
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              placeholder="e.g. U Ba"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Phone Number
              </label>
              <input
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="09..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Member ID
              </label>
              <input
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="e.g. M-001"
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
              />
            </div>
          </div>

          <label className="glass-card rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#6E1E2B]"
              checked={createLogin}
              onChange={(e) => setCreateLogin(e.target.checked)}
            />
            <span className="text-sm font-bold text-[#240D12]">
              Also create an App Login account for this member
            </span>
          </label>

          {createLogin && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#240D12]">
                  Username *
                </label>
                <input
                  className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                  placeholder="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#240D12]">
                  Password (6+) *
                </label>
                <input
                  type="password"
                  minLength={6}
                  className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                  placeholder="••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={registerMember.isPending}
            className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold"
          >
            {registerMember.isPending ? 'Registering...' : 'Save Member'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

function LibraryLoansTab({
  libId,
  isStaff,
  preselectedBookId,
  onClearPreselect,
  onNotify,
}: {
  libId: string;
  isStaff: boolean;
  preselectedBookId: string | null;
  onClearPreselect: () => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'borrowed' | 'overdue' | 'returned'>(
    'borrowed'
  );
  const [showSheet, setShowSheet] = useState(Boolean(preselectedBookId));
  const [bookId, setBookId] = useState(preselectedBookId ?? '');
  const [memberId, setMemberId] = useState('');
  const [dueDays, setDueDays] = useState('14');
  const [notes, setNotes] = useState('');

  const { data: loansData } = useQuery({
    queryKey: ['lib-loans', libId, filter],
    queryFn: () =>
      apiFetch<{ loans: LoanItem[] }>(
        `/api/libraries/${libId}/loans?status=${filter}`
      ),
  });

  // Matches shared ['lib-books', libId] cache key (0 extra D1 reads!)
  const { data: booksData } = useQuery({
    queryKey: ['lib-books', libId],
    queryFn: () =>
      apiFetch<{ books: LibraryBook[] }>(`/api/libraries/${libId}/books`),
    enabled: isStaff && showSheet,
  });

  const { data: membersData } = useQuery({
    queryKey: ['lib-members', libId],
    queryFn: () =>
      apiFetch<{ members: LibraryMember[] }>(`/api/libraries/${libId}/members`),
    enabled: isStaff && showSheet,
  });

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/libraries/${libId}/loans/checkout`, {
        method: 'POST',
        body: JSON.stringify({
          bookId,
          memberId,
          dueDays: Number(dueDays) || 14,
          notes,
        }),
      }),
    onSuccess: () => {
      setBookId('');
      setMemberId('');
      setNotes('');
      setShowSheet(false);
      onClearPreselect();
      queryClient.invalidateQueries({ queryKey: ['lib-loans', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-books', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-members', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-dashboard', libId] });
      onNotify('Book lent successfully!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Checkout failed',
        'error'
      ),
  });

  const returnMutation = useMutation({
    mutationFn: (loanId: string) =>
      apiFetch(`/api/libraries/${libId}/loans/${loanId}/return`, {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lib-loans', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-books', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-members', libId] });
      queryClient.invalidateQueries({ queryKey: ['lib-dashboard', libId] });
      onNotify('Book marked as returned!');
    },
    onError: (err) =>
      onNotify(
        err instanceof Error ? err.message : 'Return failed',
        'error'
      ),
  });

  return (
    <div className="space-y-3">
      {isStaff && (
        <button
          type="button"
          onClick={() => setShowSheet(true)}
          className="btn-maroon btn-press w-full min-h-13 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Lend a Book</span>
        </button>
      )}

      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['borrowed', 'Borrowed'],
            ['overdue', 'Overdue'],
            ['returned', 'Returned'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`btn-press min-h-11 rounded-2xl text-sm font-bold ${
              filter === key ? 'btn-maroon' : 'btn-glass'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!loansData?.loans.length ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-[#5B3840]">
          No loan records in this category.
        </div>
      ) : (
        <div className="space-y-3">
          {loansData.loans.map((l) => (
            <div
              key={l.id}
              className={`glass-card animate-card-enter rounded-3xl p-4 space-y-3 ${
                l.isOverdue ? '!border-red-400 !bg-red-50/90' : ''
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-[#240D12]">
                    {l.bookTitle}
                  </h3>
                  <p className="text-sm text-[#5B3840] font-medium mt-0.5">
                    Borrower:{' '}
                    <span className="font-bold text-[#240D12]">
                      {l.memberName}
                    </span>
                    {l.memberPhone ? ` (${l.memberPhone})` : ''}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold uppercase px-2.5 py-1 rounded-full shrink-0 inline-flex items-center gap-1 ${
                    l.isOverdue
                      ? 'bg-red-700 text-white'
                      : l.effectiveStatus === 'returned'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {l.isOverdue && <AlertCircle className="w-3.5 h-3.5" />}
                  {l.effectiveStatus}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#6E1E2B]/10">
                <span className="text-sm font-semibold text-[#5B3840]">
                  Due:{' '}
                  {new Date(l.dueDate).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
                {isStaff && l.effectiveStatus !== 'returned' && (
                  <button
                    type="button"
                    onClick={() => returnMutation.mutate(l.id)}
                    disabled={returnMutation.isPending}
                    className="btn-maroon btn-press min-h-11 px-4 rounded-xl text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Mark Returned</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={showSheet}
        onClose={() => {
          setShowSheet(false);
          onClearPreselect();
        }}
        title="Lend a Book"
        subtitle="Record who borrowed a book and when it is due"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            checkoutMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Select Book *
            </label>
            <select
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
              required
            >
              <option value="">Choose an available book...</option>
              {booksData?.books
                .filter((b) => b.availableCopies > 0)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.availableCopies} left)
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-[#240D12]">
              Select Member *
            </label>
            <select
              className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
            >
              <option value="">Choose a member...</option>
              {membersData?.members
                .filter((m) => m.status === 'active')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} {m.memberCode ? `(#${m.memberCode})` : ''}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Loan Period (Days)
              </label>
              <input
                type="number"
                min={1}
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                value={dueDays}
                onChange={(e) => setDueDays(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-[#240D12]">
                Notes (Optional)
              </label>
              <input
                className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                placeholder="e.g. Good condition"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={checkoutMutation.isPending}
            className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold"
          >
            {checkoutMutation.isPending ? 'Recording Loan...' : 'Confirm Lending'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}