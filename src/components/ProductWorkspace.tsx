'use client';

import { useState } from 'react';
import { CATEGORIES, TAG_VOCAB } from '@/lib/types';
import AgentBariActivity from './AgentBariActivity';
import ImageStudio from './ImageStudio';

type ProductFields = {
  upc: string;
  product_name: string;
  brand: string;
  category: string;
  pack_size: string;
  key_tags: string[];
  target_audience: string;
  special_notes: string;
  image_url: string | null;
};

type ListingFields = {
  listing_title: string;
  bullet_points: string[];
  search_tags: string[];
  consumer_tag_1: string;
  consumer_tag_2: string;
};

type Props = {
  productId?: string;                 // present when editing existing
  initialProduct: ProductFields;
  initialListing: ListingFields | null;
  sourceInfo?: { source: string | null; confidence: string | null; source_urls: string[] };
  dataSource?: string;
  onSaved: (productId: string) => void;
};

const EMPTY_LISTING: ListingFields = {
  listing_title: '', bullet_points: [], search_tags: '' as any,
  consumer_tag_1: '', consumer_tag_2: '',
};

export default function ProductWorkspace({
  productId, initialProduct, initialListing, sourceInfo, dataSource, onSaved,
}: Props) {
  const [product, setProduct] = useState<ProductFields>(initialProduct);
  const [listing, setListing] = useState<ListingFields | null>(initialListing);
  const [productDirty, setProductDirty] = useState(false); // edited since listing gen
  const [regenerating, setRegenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setP<K extends keyof ProductFields>(k: K, v: ProductFields[K]) {
    setProduct(p => ({ ...p, [k]: v }));
    if (listing) setProductDirty(true);  // listing now possibly stale
  }

  function toggleKeyTag(tag: string) {
    setProduct(p => ({
      ...p,
      key_tags: p.key_tags.includes(tag)
        ? p.key_tags.filter(t => t !== tag)
        : p.key_tags.length >= 5 ? p.key_tags : [...p.key_tags, tag],
    }));
    if (listing) setProductDirty(true);
  }

  async function regenerateListing() {
    setError(null);
    // product must be saved first so generate-listing can load it by id
    setRegenerating(true);
    try {
      const savedId = await persist(false);  // save without leaving
      if (!savedId) return;
      const res = await fetch('/api/generate-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: savedId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error);
      setListing(data.listing);
      setProductDirty(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setRegenerating(false);
    }
  }

  // Save product (+ listing if present). Returns product id or null.
  async function persist(leaveAfter: boolean): Promise<string | null> {
    setError(null);

    // Required-field validation (mirrors server, all 5 mandatory on create)
    const missing: string[] = [];
    if (!product.upc.trim()) missing.push('UPC');
    if (!product.product_name.trim()) missing.push('Product Name');
    if (!product.brand.trim()) missing.push('Brand');
    if (!product.category.trim()) missing.push('Category');
    if (!product.pack_size.trim()) missing.push('Pack Size');
    if (missing.length) {
      setError(`Required fields missing: ${missing.join(', ')}`);
      return null;
    }
    if (!/^\d{8,14}$/.test(product.upc.trim())) {
      setError('UPC must be 8-14 digits');
      return null;
    }

    const payload: any = {
      ...(productId ? { id: productId } : {}),
      ...product,
      data_source: dataSource ?? 'manual',
      source_url: sourceInfo?.source_urls?.[0] ?? null,
    };

    if (listing) {
      const bullets = listing.bullet_points.filter(b => b.trim());
      payload.listing_title = listing.listing_title.trim();
      payload.bullet_points = bullets;
      payload.search_tags = Array.isArray(listing.search_tags)
        ? listing.search_tags
        : String(listing.search_tags).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      payload.consumer_tag_1 = listing.consumer_tag_1;
      payload.consumer_tag_2 = listing.consumer_tag_2;
    }

    const res = await fetch('/api/save-product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.detail || JSON.stringify(data));
      return null;
    }
    if (leaveAfter) onSaved(data.product.id);
    return data.product.id;
  }

  async function handleSaveEverything() {
    setSaving(true);
    await persist(true);
    setSaving(false);
  }

  const searchTagsStr = Array.isArray(listing?.search_tags)
    ? listing!.search_tags.join(', ')
    : (listing?.search_tags ?? '');

  return (
    <div className="space-y-8">
      {sourceInfo && (
        <div className="bg-blue-50 border border-blue-200 rounded p-3 text-sm">
          Bari sourced this from <strong>{sourceInfo.source ?? 'manual entry'}</strong>
          {sourceInfo.confidence && <> · confidence: <strong>{sourceInfo.confidence}</strong></>}
        </div>
      )}

      <AgentBariActivity
        source={sourceInfo?.source ?? dataSource ?? 'manual'}
        confidence={sourceInfo?.confidence ?? null}
        sourceUrls={sourceInfo?.source_urls ?? []}
        hasListing={!!listing}
        keyTagsCount={product.key_tags.length}
        bulletCount={listing?.bullet_points?.length ?? 0}
      />

      {/* ---- PRODUCT DETAILS ---- */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Product Findings</h2>
        <div className="grid grid-cols-2 gap-4">
          <L label="UPC *"><input className="inp" value={product.upc}
            onChange={e => setP('upc', e.target.value)} /></L>
          <L label="Pack Size *"><input className="inp" value={product.pack_size}
            onChange={e => setP('pack_size', e.target.value)} placeholder="1L, 500g" /></L>
          <L label="Product Name *" full><input className="inp" value={product.product_name}
            onChange={e => setP('product_name', e.target.value)} /></L>
          <L label="Brand *"><input className="inp" value={product.brand}
            onChange={e => setP('brand', e.target.value)} /></L>
          <L label="Category *">
            <select className="inp bg-white" value={product.category}
              onChange={e => setP('category', e.target.value)}>
              <option value="">— select —</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </L>
          <L label="Key Tags (max 5)" full>
            <div className="flex flex-wrap gap-2">
              {TAG_VOCAB.map(t => {
                const on = product.key_tags.includes(t);
                return <button key={t} type="button" onClick={() => toggleKeyTag(t)}
                  className={'px-3 py-1 rounded-full text-sm border ' +
                    (on ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-700 border-gray-300')}>{t}</button>;
              })}
            </div>
          </L>
          <L label="Target Audience" full><textarea className="inp" rows={2}
            value={product.target_audience}
            onChange={e => setP('target_audience', e.target.value)} /></L>
          <L label="Special Notes" full><textarea className="inp" rows={2}
            value={product.special_notes}
            onChange={e => setP('special_notes', e.target.value)} /></L>
        </div>
      </section>

      {/* ---- LISTING CONTENT ---- */}
      <section className="border-t pt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Listing Draft</h2>
          {listing && (
            <button onClick={regenerateListing} disabled={regenerating}
              className="text-sm text-blue-600 hover:underline disabled:opacity-50">
              {regenerating ? 'Redrafting…' : '↻ Ask Bari to redraft'}
            </button>
          )}
        </div>

        {productDirty && listing && (
          <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-3 py-2 rounded text-sm mb-4">
            You changed the findings — the draft may need a refresh. Ask Bari to redraft when ready.
          </div>
        )}

        {!listing && (
          <button onClick={regenerateListing} disabled={regenerating}
            className="bg-blue-600 text-white px-5 py-2 rounded disabled:opacity-50">
            {regenerating ? 'Drafting…' : 'Ask Bari to draft the listing'}
          </button>
        )}

        {listing && (
          <div className="space-y-5">
            <L label={`Title (${listing.listing_title.length} chars)`} full>
              <input className="inp" value={listing.listing_title}
                onChange={e => setListing({ ...listing, listing_title: e.target.value })} />
            </L>

            <div>
              <div className="text-sm font-medium mb-2">Bullet Points</div>
              <div className="space-y-2">
                {listing.bullet_points.map((b, i) => (
                  <div key={i} className="flex gap-2">
                    <input className="inp flex-1" value={b}
                      onChange={e => setListing({ ...listing,
                        bullet_points: listing.bullet_points.map((x, ix) => ix === i ? e.target.value : x) })} />
                    <button onClick={() => setListing({ ...listing,
                      bullet_points: listing.bullet_points.filter((_, ix) => ix !== i) })}
                      className="px-3 text-red-600">✕</button>
                  </div>
                ))}
              </div>
              {listing.bullet_points.length < 6 && (
                <button onClick={() => setListing({ ...listing,
                  bullet_points: [...listing.bullet_points, ''] })}
                  className="mt-2 text-sm text-blue-600 hover:underline">+ Add bullet</button>
              )}
            </div>

            <L label="Search Tags (comma-separated)" full>
              <textarea className="inp" rows={2} value={searchTagsStr}
                onChange={e => setListing({ ...listing,
                  search_tags: e.target.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) })} />
            </L>

            <div className="grid grid-cols-2 gap-4">
              <L label="Consumer Tag 1">
                <select className="inp bg-white" value={listing.consumer_tag_1}
                  onChange={e => setListing({ ...listing, consumer_tag_1: e.target.value })}>
                  <option value="">— select —</option>
                  {TAG_VOCAB.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </L>
              <L label="Consumer Tag 2">
                <select className="inp bg-white" value={listing.consumer_tag_2}
                  onChange={e => setListing({ ...listing, consumer_tag_2: e.target.value })}>
                  <option value="">— select —</option>
                  {TAG_VOCAB.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </L>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
          {error}
        </div>
      )}
        <ImageStudio
          productId={productId ?? null}
          publicImageUrl={(initialProduct as any).image_url ?? null}
          productUpc={product.upc}
          onNeedSave={async () => await persist(false)}
        />
      <div className="border-t pt-6">
        <button onClick={handleSaveEverything} disabled={saving}
          className="bg-green-600 text-white px-6 py-3 rounded disabled:opacity-50 font-medium">
          {saving ? 'Saving…' : 'Approve & Save'}
        </button>
      </div>
    </div>
  );
}

function L({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
}