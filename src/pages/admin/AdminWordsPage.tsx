import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { WordLanguage, WordSeverity } from '@/shared/chat-types';
import {
  AdminApiError,
  AdminUnauthorizedError,
  adminFetch,
  type AdminWordEntry,
} from '@/src/lib/admin-api';

const LANG_LABELS: Record<WordLanguage, string> = {
  bn: 'Bangla',
  banglish: 'Banglish',
  en: 'English',
};

export function AdminWordsPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [entries, setEntries] = useState<AdminWordEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newWord, setNewWord] = useState('');
  const [newLang, setNewLang] = useState<WordLanguage>('banglish');
  const [newSeverity, setNewSeverity] = useState<WordSeverity>('block');
  const [adding, setAdding] = useState(false);

  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState('');
  const [sevFilter, setSevFilter] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editWord, setEditWord] = useState('');
  const [editLang, setEditLang] = useState<WordLanguage>('en');
  const [editSeverity, setEditSeverity] = useState<WordSeverity>('block');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ entries: AdminWordEntry[] }>('/words');
      setEntries(res.entries);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError('Could not load word filter.');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (langFilter && e.language !== langFilter) return false;
      if (sevFilter && e.severity !== sevFilter) return false;
      if (q && !e.word.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, search, langFilter, sevFilter]);

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    if (!newWord.trim()) return;
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ ok: boolean; entry: AdminWordEntry }>('/words', {
        method: 'POST',
        body: JSON.stringify({ word: newWord.trim(), language: newLang, severity: newSeverity }),
      });
      setEntries((prev) =>
        [...prev, res.entry].sort((a, b) => a.word.localeCompare(b.word)),
      );
      setNewWord('');
      setNotice(`Added "${res.entry.word}" — active immediately.`);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not add word.');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (entry: AdminWordEntry) => {
    setEditingId(entry.id);
    setEditWord(entry.word);
    setEditLang(entry.language);
    setEditSeverity(entry.severity);
  };

  const saveEdit = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminFetch<{ ok: boolean; entry: AdminWordEntry }>(
        `/words/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ word: editWord.trim(), language: editLang, severity: editSeverity }),
        },
      );
      setEntries((prev) =>
        prev
          .map((e) => (e.id === id ? res.entry : e))
          .sort((a, b) => a.word.localeCompare(b.word)),
      );
      setEditingId(null);
      setNotice(`Updated "${res.entry.word}" — active immediately.`);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not update word.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (entry: AdminWordEntry) => {
    setBusyId(entry.id);
    setError(null);
    setNotice(null);
    try {
      await adminFetch(`/words/${encodeURIComponent(entry.id)}`, { method: 'DELETE' });
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      setNotice(`Removed "${entry.word}".`);
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not delete word.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-4">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Word filter
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Manage Bangla, Banglish, and English words. &ldquo;Block&rdquo; prevents sending; &ldquo;Mild&rdquo; delivers while counting toward safety warnings. Changes apply immediately on the server.
        </p>
      </div>

      {/* Add form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-12"
      >
        <div className="sm:col-span-5">
          <label htmlFor="new-word" className="mb-1 block text-xs font-semibold text-muted">
            Word or phrase
          </label>
          <input
            id="new-word"
            type="text"
            maxLength={64}
            required
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Bangla, Banglish, or English"
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="new-lang" className="mb-1 block text-xs font-semibold text-muted">
            Language
          </label>
          <select
            id="new-lang"
            value={newLang}
            onChange={(e) => setNewLang(e.target.value as WordLanguage)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="bn">Bangla</option>
            <option value="banglish">Banglish</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="new-sev" className="mb-1 block text-xs font-semibold text-muted">
            Severity
          </label>
          <select
            id="new-sev"
            value={newSeverity}
            onChange={(e) => setNewSeverity(e.target.value as WordSeverity)}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink"
          >
            <option value="block">Block</option>
            <option value="mild">Mild</option>
          </select>
        </div>
        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={adding || !newWord.trim()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-marigold px-3 text-sm font-semibold text-marigold-ink hover:bg-marigold-hover cursor-pointer disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-text">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-leaf/30 bg-leaf-soft px-4 py-3 text-sm text-leaf-text">
          {notice}
        </div>
      )}

      {/* Filter bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="search"
          aria-label="Filter words"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${entries.length} entries…`}
          className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink"
        />
        <select
          aria-label="Filter by language"
          value={langFilter}
          onChange={(e) => setLangFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="">All languages</option>
          <option value="bn">Bangla</option>
          <option value="banglish">Banglish</option>
          <option value="en">English</option>
        </select>
        <select
          aria-label="Filter by severity"
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="">All severities</option>
          <option value="block">Block</option>
          <option value="mild">Mild</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading filter list…</p>
      ) : filtered.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-5 py-8 text-center text-sm text-muted">
          No words match your filter.
        </p>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {filtered.map((entry) => {
            const isEditing = editingId === entry.id;
            const busy = busyId === entry.id;
            if (isEditing) {
              return (
                <div key={entry.id} className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-12 sm:items-center">
                  <input
                    type="text"
                    maxLength={64}
                    aria-label="Edit word"
                    value={editWord}
                    onChange={(e) => setEditWord(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink sm:col-span-5"
                  />
                  <select
                    aria-label="Edit language"
                    value={editLang}
                    onChange={(e) => setEditLang(e.target.value as WordLanguage)}
                    className="min-h-[44px] rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink sm:col-span-3"
                  >
                    <option value="bn">Bangla</option>
                    <option value="banglish">Banglish</option>
                    <option value="en">English</option>
                  </select>
                  <select
                    aria-label="Edit severity"
                    value={editSeverity}
                    onChange={(e) => setEditSeverity(e.target.value as WordSeverity)}
                    className="min-h-[44px] rounded-xl border border-line-strong bg-canvas px-3 text-sm text-ink sm:col-span-2"
                  >
                    <option value="block">Block</option>
                    <option value="mild">Mild</option>
                  </select>
                  <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                    <button
                      type="button"
                      disabled={busy || !editWord.trim()}
                      onClick={() => void saveEdit(entry.id)}
                      aria-label="Save word"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-leaf text-[#FFFDF8] hover:opacity-90 cursor-pointer disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel edit"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-canvas text-muted hover:text-ink cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="break-all text-sm font-semibold text-ink">{entry.word}</span>
                  <span className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs text-muted">
                    {LANG_LABELS[entry.language]}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                      entry.severity === 'block'
                        ? 'bg-terracotta-soft text-terracotta-text'
                        : 'bg-marigold/25 text-ink'
                    }`}
                  >
                    {entry.severity === 'block' ? 'Block' : 'Mild'}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEdit(entry)}
                    aria-label={`Edit ${entry.word}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(entry)}
                    aria-label={`Delete ${entry.word}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-terracotta-soft hover:text-terracotta-text cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
