'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type ProductRow = {
  id: string;
  upc: string | null;
  product_name: string;
  brand: string | null;
  category: string | null;
  status: string;
  updated_at: string;
};

export default function CatalogPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/products')
      .then(r => r.json())
      .then(data => setProducts(data.products || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Your Catalog ({products.length})</h1>
        <Link href="/" className="bg-blue-600 text-white px-4 py-2 rounded text-sm">
          + New SKU
        </Link>
      </div>

      {loading && <p className="text-gray-500">Loading...</p>}

      {!loading && products.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          No SKUs yet. <Link href="/" className="text-blue-600 hover:underline">Send Bari its first product</Link>.
        </div>
      )}

      {products.length > 0 && (
        <div className="border rounded overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Product</th>
                <th className="text-left px-3 py-2">Brand</th>
                <th className="text-left px-3 py-2">Category</th>
                <th className="text-left px-3 py-2">UPC</th>
                <th className="text-left px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => (
                <tr key={p.id} className="border-t hover:bg-gray-50">
                  <td className="px-3 py-2">
                    <Link href={`/catalog/${p.id}`} className="text-blue-600 hover:underline">
                      {p.product_name}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{p.brand ?? '—'}</td>
                  <td className="px-3 py-2">{p.category ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-xs">{p.upc ?? '—'}</td>
                  <td className="px-3 py-2">
                    <span className="text-xs bg-gray-200 px-2 py-0.5 rounded">{p.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}