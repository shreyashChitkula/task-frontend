"use client";
import { useEffect, useState, useRef, useMemo } from "react";

export default function Products() {
  const [products, setProducts] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);

  // frontend-only search (debounced)
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // keep spinner visible briefly to avoid blink
  const [showSpinner, setShowSpinner] = useState(false);

  const loader = useRef<HTMLDivElement | null>(null);

  const loadingRef = useRef(loading);
  const hasMoreRef = useRef(hasMore);
  const searchRef = useRef(debouncedSearch);
  useEffect(() => { loadingRef.current = loading; }, [loading]);
  useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);
  useEffect(() => { searchRef.current = debouncedSearch; }, [debouncedSearch]);

  // debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // show spinner with a minimum visible time
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    if (loading) {
      setShowSpinner(true);
    } else {
      t = setTimeout(() => setShowSpinner(false), 200); // keep for 200ms
    }
    return () => { if (t) clearTimeout(t); };
  }, [loading]);

  // Prevent multiple page bumps before loading flips
  const requestLockRef = useRef(false);

  // Fetch when page changes
  useEffect(() => {
    let cancelled = false;
    if (!hasMore) return;

    const fetchPage = async () => {
      setLoading(true);
      try {
        const res = await fetch(`http://localhost:3000/api/products?page=${page}&limit=20`);
        const { data, total } = await res.json();
        if (cancelled) return;

        setProducts((prev) => {
          const seen = new Set(prev.map((p: any) => p.id));
          const next = Array.isArray(data) ? data.filter((d: any) => !seen.has(d.id)) : [];
          return [...prev, ...next];
        });

        if (typeof total === "number") {
          setHasMore(page * 20 < total);
        }
      } catch (err) {
        console.error("Failed to load products:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          requestLockRef.current = false; // release lock after fetch settles
        }
      }
    };

    fetchPage();
    return () => { cancelled = true; };
  }, [page]); // only page

  // Single IntersectionObserver instance with edge detection + lock
  const observerRef = useRef<IntersectionObserver | null>(null);
  const initializedRef = useRef(false);
  const prevIntersectingRef = useRef(false);

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const first = entries[0];

        // Pause pagination while searching (frontend-only search)
        if (searchRef.current) return;

        // Ignore the very first report on mount
        if (!initializedRef.current) {
          initializedRef.current = true;
          prevIntersectingRef.current = first.isIntersecting;
          return;
        }

        // Fire only when it becomes visible (enter edge)
        const justEntered = first.isIntersecting && !prevIntersectingRef.current;
        prevIntersectingRef.current = first.isIntersecting;

        if (
          justEntered &&
          !requestLockRef.current &&
          !loadingRef.current &&
          hasMoreRef.current
        ) {
          requestLockRef.current = true; // lock immediately to avoid rapid repeats
          setPage((prev) => prev + 1);
        }
      },
      {
        root: null,
        rootMargin: "0px", // don't prefetch too early
        threshold: 1.0,    // wait until sentinel is fully visible
      }
    );

    const current = loader.current;
    if (current) observerRef.current.observe(current);

    return () => {
      if (current) observerRef.current?.unobserve(current);
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, []);

  // Apply frontend-only filtering on already-loaded products
  const filteredProducts = useMemo(() => {
    const q = debouncedSearch;
    if (!q) return products;
    return products.filter((p) => {
      const name = (p.name ?? "").toLowerCase();
      const desc = (p.description ?? "").toLowerCase();
      return name.includes(q) || desc.includes(q);
    });
  }, [products, debouncedSearch]);

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold mb-4">Products</h1>

      {/* Search bar (frontend-only, debounced) */}
      <div className="mb-4 flex items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products..."
          className="w-full md:w-96 border rounded-md px-3 py-2 outline-none focus:ring-2 focus:ring-blue-400"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="text-sm px-3 py-2 border rounded-md hover:bg-gray-50"
          >
            Clear
          </button>
        )}
      </div>

      <div className="grid grid-cols-4 gap-4">
        {filteredProducts.map((p) => (
          <div
            key={p.id}
            tabIndex={0}
            aria-label={`${p.name}: ${p.description}`}
            className="relative group rounded-xl overflow-hidden border shadow-sm cursor-pointer focus:outline-none"
          >
            <img
              src={p.imageUrl}
              alt={p.name}
              className="w-full h-40 object-cover transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105"
            />
            {/* Hover/focus overlay */}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-end">
              <div className="p-3">
                <h2 className="text-white font-semibold text-sm md:text-base">{p.name}</h2>
                <p className="text-gray-200 text-xs md:text-sm overflow-hidden">
                  {p.description}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Empty state when searching */}
      {!loading && debouncedSearch && filteredProducts.length === 0 && (
        <div className="text-gray-500 py-8">No products match your search.</div>
      )}

      {/* Sentinel footer with inline spinner so it's visible when it triggers */}
      <div ref={loader} className="h-16 flex items-center justify-center">
        {showSpinner && !debouncedSearch && (
          <div className="flex items-center text-gray-500">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-gray-600 mr-2"></div>
            Loading more products...
          </div>
        )}
        {debouncedSearch && (
          <div className="text-gray-400 text-sm">
            Search active — scrolling paused
          </div>
        )}
      </div>

      {/* Floating "Back to top" button */}
      <button
        onClick={scrollToTop}
        aria-label="Back to top"
        className="fixed bottom-6 right-6 z-50 rounded-full bg-blue-600 text-white shadow-lg
                   hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-400
                   p-3 md:p-4 transition"
      >
        ↑
      </button>
    </main>
  );
}
