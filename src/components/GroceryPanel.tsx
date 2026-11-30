import React, { useState } from 'react';
import { Check, Copy, Pencil, Plus, Share2, ShoppingBasket, Trash2, X } from 'lucide-react';
import type { GroceryItem } from '../types';

interface GroceryPanelProps {
  items: GroceryItem[];
  onAddItem: (item: Omit<GroceryItem, 'id' | 'done'>) => void;
  onToggleItem: (id: number) => void;
  onUpdateItem: (id: number, updates: Pick<GroceryItem, 'name' | 'qty' | 'price'>) => void;
  onDeleteItem: (id: number) => void;
  onClearChecked: () => void;
  onNotify: (message: string) => void;
}

export const GroceryPanel: React.FC<GroceryPanelProps> = ({
  items,
  onAddItem,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onClearChecked,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('0');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('1');
  const [editPrice, setEditPrice] = useState('0');

  const checkedCount = items.filter((item) => item.done).length;
  const totalAmount = items.reduce((acc, item) => acc + item.qty * item.price, 0);

  const shareSummary = [
    'SeniorConnect Grocery List',
    ...items.map(
      (item) =>
        `${item.done ? '[x]' : '[ ]'} ${item.name} — qty ${item.qty} — ₱${(
          item.qty * item.price
        ).toFixed(2)}`
    ),
    `Estimated total: ₱${totalAmount.toFixed(2)}`,
  ].join('\n');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const q = Number(qty);
    const p = Number(price || 0);
    if (!trimmed || Number.isNaN(q) || q <= 0 || Number.isNaN(p) || p < 0) {
      onNotify('Enter a valid item name, quantity, and price.');
      return;
    }
    onAddItem({ name: trimmed, qty: q, price: p });
    setName('');
    setQty('1');
    setPrice('0');
  };

  const startEdit = (item: GroceryItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditQty(String(item.qty));
    setEditPrice(String(item.price));
  };

  const saveEdit = (id: number) => {
    const trimmed = editName.trim();
    const q = Number(editQty);
    const p = Number(editPrice);
    if (!trimmed || Number.isNaN(q) || q <= 0 || Number.isNaN(p) || p < 0) {
      onNotify('Enter valid item details.');
      return;
    }
    onUpdateItem(id, { name: trimmed, qty: q, price: p });
    setEditingId(null);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareSummary);
      onNotify('Grocery list copied to clipboard.');
    } catch {
      onNotify('Could not copy automatically. Select the text box to copy.');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SeniorConnect Grocery List',
          text: shareSummary,
        });
      } catch {
        // User cancelled share sheet
      }
    } else {
      await handleCopy();
    }
  };

  return (
    <section
      id="groceries"
      className="rounded-2xl border border-[#D7E4DD] dark:border-[#2A3F38] bg-white dark:bg-[#15211D] p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6EFEA] dark:border-[#243731] pb-4">
        <div>
          <p className="text-sm font-semibold text-[#125B4F] dark:text-emerald-400">
            Smart grocery assistant · Local device storage
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#142621] dark:text-slate-100">
            Shopping Checklist
          </h2>
        </div>
        <button
          type="button"
          onClick={onClearChecked}
          disabled={checkedCount === 0}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] disabled:opacity-45 dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2 text-sm font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Remove checked ({checkedCount})</span>
        </button>
      </div>

      <form onSubmit={handleAdd} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
        <div className="sm:col-span-5">
          <label htmlFor="grocery-name" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Item name
          </label>
          <input
            id="grocery-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Jasmine Rice"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 text-base text-[#142621] dark:text-slate-100"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="grocery-qty" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Quantity
          </label>
          <input
            id="grocery-qty"
            type="number"
            min="0.1"
            step="0.1"
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 font-mono text-base text-[#142621] dark:text-slate-100"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="grocery-price" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
            Unit price (₱)
          </label>
          <input
            id="grocery-price"
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3.5 py-2 font-mono text-base text-[#142621] dark:text-slate-100"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </form>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h3 className="text-base font-semibold text-[#142621] dark:text-slate-100 mb-3">
            My shopping items
          </h3>
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#C7D9D0] dark:border-[#2F473F] p-6 text-center">
              <ShoppingBasket className="mx-auto h-8 w-8 text-[#556B64] dark:text-slate-400" />
              <p className="mt-2 text-base font-medium text-[#142621] dark:text-slate-200">
                Your grocery list is empty
              </p>
              <p className="mt-1 text-sm text-[#556B64] dark:text-slate-400">
                Add items above or speak them using the Voice Assistant.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    item.done
                      ? 'border-[#E6EFEA] bg-[#F6FAF7] dark:border-[#22352E] dark:bg-[#101A17]'
                      : 'border-[#D7E4DD] bg-[#FAFDFB] dark:border-[#2A3F38] dark:bg-[#192722]'
                  }`}
                >
                  {editingId === item.id ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Edit item name"
                        className="sm:col-span-5 min-h-[40px] rounded-lg border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-3 py-1.5 text-sm"
                      />
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                        aria-label="Edit quantity"
                        className="sm:col-span-2 min-h-[40px] rounded-lg border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-2.5 py-1.5 font-mono text-sm"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        aria-label="Edit unit price"
                        className="sm:col-span-3 min-h-[40px] rounded-lg border border-[#C7D9D0] dark:border-[#2F473F] bg-white dark:bg-[#0D1513] px-2.5 py-1.5 font-mono text-sm"
                      />
                      <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => saveEdit(item.id)}
                          aria-label="Save changes"
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-[#125B4F] text-white"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel editing"
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#C7D9D0] dark:border-[#2F473F]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => onToggleItem(item.id)}
                        aria-label={`Mark ${item.name} as ${item.done ? 'not bought' : 'bought'}`}
                        className="h-6 w-6 rounded accent-[#125B4F] dark:accent-emerald-400 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-base font-semibold truncate ${
                            item.done
                              ? 'line-through text-[#7B8E88] dark:text-slate-500'
                              : 'text-[#142621] dark:text-slate-100'
                          }`}
                        >
                          {item.name}
                        </p>
                        <p className="font-mono text-sm text-[#556B64] dark:text-slate-400 tabular-nums">
                          Qty {item.qty} · ₱{(item.qty * item.price).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#125B4F] hover:bg-[#EDF4F0] dark:text-emerald-300 dark:hover:bg-[#22352E]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#142621] dark:text-slate-100 mb-3">
              Shopping summary
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#EDF4F0] dark:bg-[#1E2E29] p-3.5">
                <p className="text-xs font-medium text-[#556B64] dark:text-slate-400">Items</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#125B4F] dark:text-emerald-300 tabular-nums">
                  {items.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#EDF4F0] dark:bg-[#1E2E29] p-3.5">
                <p className="text-xs font-medium text-[#556B64] dark:text-slate-400">Checked</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#125B4F] dark:text-emerald-300 tabular-nums">
                  {checkedCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#EDF4F0] dark:bg-[#1E2E29] p-3.5">
                <p className="text-xs font-medium text-[#556B64] dark:text-slate-400">Est. total</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#125B4F] dark:text-emerald-300 tabular-nums">
                  ₱{totalAmount.toFixed(0)}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="share-grocery-text" className="block text-sm font-medium text-[#2F443E] dark:text-slate-300">
                Shareable text summary
              </label>
              <textarea
                id="share-grocery-text"
                readOnly
                rows={5}
                value={shareSummary}
                className="mt-1 w-full rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#F7FAF8] dark:bg-[#0D1513] p-3 font-mono text-xs leading-relaxed text-[#2F443E] dark:text-slate-300"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#C7D9D0] dark:border-[#2F473F] bg-[#EDF4F0] hover:bg-[#E1EDE6] dark:bg-[#1E2E29] dark:hover:bg-[#263B34] px-4 py-2 text-sm font-semibold text-[#125B4F] dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy list</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#125B4F] hover:bg-[#0E483E] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Share list</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
