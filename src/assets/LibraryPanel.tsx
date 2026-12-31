/** Search the furniture library; click an item to place it, or drag it onto the plan. */
import { useState } from 'react';
import { formatLength, type Units } from '@/shared/units';
import { categories, searchAssets, type Category } from './catalogue';
import { ASSET_DRAG } from './drag';

const control =
  'min-h-9 w-full rounded-input border border-control bg-card px-2 text-sm text-ink-strong';

export function LibraryPanel({
  units,
  onPlace,
  onClose,
}: {
  units: Units;
  onPlace: (key: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const found = searchAssets(query, category);
  return (
    <section
      aria-label="Furniture library"
      className="absolute inset-y-0 left-0 z-10 flex w-64 max-w-[85%] flex-col border-r border-hairline bg-desk md:static md:shrink-0"
    >
      <div className="space-y-2 border-b border-hairline p-3">
        <div className="flex items-center justify-between">
          <h2 className="!font-sans text-sm !font-semibold !tracking-normal">Furniture</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-8 rounded-full px-3 font-medium text-ink-muted hover:bg-sand hover:text-ink-strong"
          >
            Close
          </button>
        </div>
        <input
          type="search"
          aria-label="Search furniture"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={control}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | '')}
          className={control}
        >
          <option value="">All categories</option>
          {categories.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <p className="text-xs text-ink-muted">
          Click to place in the selected room, or drag onto the plan.
        </p>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {found.map((asset) => (
          <li key={asset.key}>
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(ASSET_DRAG, asset.key);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onPlace(asset.key)}
              className="flex w-full cursor-grab items-center gap-3 rounded-menu p-1.5 text-left hover:bg-sand"
            >
              <img
                src={`${import.meta.env.BASE_URL}thumbs/${asset.key}.webp`}
                alt=""
                width="48"
                height="48"
                loading="lazy"
                draggable={false}
                className="size-12 shrink-0 rounded-input bg-card object-contain"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink-strong">{asset.name}</span>
                <span className="block truncate text-xs text-ink-muted tabular-nums">
                  {formatLength(asset.size.width, units)} × {formatLength(asset.size.depth, units)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && (
        <p className="p-3 text-ink-muted">Nothing matches. Try another word or category.</p>
      )}
    </section>
  );
}
