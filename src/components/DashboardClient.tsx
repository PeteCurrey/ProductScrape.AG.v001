'use client';

import { useState } from 'react';
import { getOrCreateSupplier, runExtractionJob, updateProductStatus } from '@/app/actions';

export default function DashboardClient({ initialProducts }: { initialProducts: any[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [supplierName, setSupplierName] = useState('');
  const [supplierUrl, setSupplierUrl] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (!supplierName || !productUrl) {
        throw new Error('Supplier Name and Product URL are required.');
      }

      // 1. Get or create supplier
      const { data: supplier, error: suppErr } = await getOrCreateSupplier(supplierName, supplierUrl || productUrl);
      if (suppErr || !supplier) throw new Error(suppErr || 'Failed to get supplier');

      // 2. Run extraction
      const result = await runExtractionJob(supplier.id, supplier.name, productUrl);
      if (result.error) throw new Error(result.error);

      // 3. Update table / UI
      if (result.isAsync) {
        alert(result.message);
      } else if (result.data) {
        setProducts(prev => [result.data, ...prev]);
      }
      setProductUrl('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (id: string, status: 'approved' | 'rejected') => {
    const { error } = await updateProductStatus(id, status);
    if (!error) {
      setProducts(prev => prev.map(p => p.id === id ? { ...p, status } : p));
    } else {
      alert(`Error: ${error}`);
    }
  };

  const exportCSV = () => {
    const approved = products.filter(p => p.status === 'approved');
    if (approved.length === 0) {
      alert("No approved products to export.");
      return;
    }

    const headers = [
      "Product Name", "Brand", "SKU", "Price", "Description", "Short Description", 
      "Category", "Subcategory", "Compatible Vehicles", "Installation Difficulty", 
      "Features", "Specifications", "Image URLs", "Supplier", "Supplier URL", "Tags", 
      "SEO Title", "SEO Description"
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const strVal = typeof str === 'string' ? str : JSON.stringify(str);
      return `"${strVal.replace(/"/g, '""')}"`;
    };

    const rows = approved.map(p => [
      p.name, p.brand, p.sku, p.price, p.description, p.short_description,
      p.category, p.subcategory, 
      Array.isArray(p.compatible_vehicles) ? p.compatible_vehicles.join(', ') : '',
      p.installation_difficulty,
      Array.isArray(p.features) ? p.features.join(' | ') : '',
      typeof p.specifications === 'object' && p.specifications ? Object.entries(p.specifications).map(([k,v]) => `${k}:${v}`).join(' | ') : '',
      Array.isArray(p.image_urls) ? p.image_urls.join(', ') : '',
      p.suppliers?.name || 'Unknown',
      p.supplier_url,
      Array.isArray(p.tags) ? p.tags.join(', ') : '',
      p.seo_meta_title,
      p.seo_meta_description
    ]);

    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map(row => row.map(escapeCsv).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "amplios_approved_products.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-8 flex justify-center">
      <div className="max-w-7xl w-full space-y-8">
        
        <header className="mb-12">
          <h1 className="text-4xl font-bold tracking-tight premium-gradient-text inline-block">
            Amplios Product Extractor
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">
            AI-powered product discovery and data enrichment.
          </p>
        </header>

        {/* Action Bar / Input Form */}
        <form onSubmit={handleExtract} className="glass-card p-6 flex flex-col md:flex-row gap-4 items-end relative">
          {loading && (
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-xl">
              <span className="text-primary font-medium animate-pulse">Extracting and Rewriting with AI...</span>
            </div>
          )}
          <div className="flex-[1] w-full space-y-2">
            <label className="text-sm font-medium text-zinc-300">Supplier Name *</label>
            <input 
              type="text" 
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="e.g. Baja Designs" 
              className="w-full bg-black/50 border border-white/10 rounded-lg px-4 py-2.5 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
              required
            />
          </div>
          <div className="flex-[2] w-full space-y-2">
            <label className="text-sm font-medium text-zinc-300">Product/Page URL *</label>
            <input 
              type="url" 
              value={productUrl}
              onChange={(e) => setProductUrl(e.target.value)}
              placeholder="https://www.bajadesigns.com/products/lp6-pro" 
              className="w-full bg-black/50 border border-white/10 rounded-lg px-4 py-2.5 text-white placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
              required
            />
          </div>
          <button type="submit" disabled={loading} className="interactive-button bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-medium shadow-[0_0_20px_rgba(59,130,246,0.3)] whitespace-nowrap disabled:opacity-50">
            Start Extraction
          </button>
        </form>
        {error && <div className="text-destructive text-sm font-medium">{error}</div>}

        {/* Dashboard Table */}
        <div className="glass-card overflow-hidden">
          <div className="p-6 border-b border-white/10 flex justify-between items-center bg-white/[0.02]">
            <h2 className="text-xl font-semibold">Extracted Products</h2>
            <div className="flex gap-3">
              <button onClick={exportCSV} className="interactive-button px-4 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-sm font-medium transition-colors border border-white/10">
                Export Approved (CSV)
              </button>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-black/40 border-b border-white/10">
                <tr>
                  <th className="px-6 py-4 font-medium">Product</th>
                  <th className="px-6 py-4 font-medium">Brand</th>
                  <th className="px-6 py-4 font-medium">Price</th>
                  <th className="px-6 py-4 font-medium">Category</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                      No products extracted yet.
                    </td>
                  </tr>
                ) : products.map((p) => (
                  <tr key={p.id} className={`hover:bg-white/[0.02] transition-colors group ${p.is_duplicate ? 'opacity-50' : ''}`}>
                    <td className="px-6 py-4 flex items-center gap-4">
                      <div className="w-12 h-12 bg-zinc-800 rounded-md border border-white/10 flex-shrink-0 flex items-center justify-center overflow-hidden">
                        {p.image_urls && p.image_urls.length > 0 ? (
                          <img src={p.image_urls[0]} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-zinc-600 text-xs">IMG</span>
                        )}
                      </div>
                      <div>
                        <div className="font-medium text-zinc-100 flex items-center gap-2">
                          {p.name}
                          {p.is_duplicate && <span className="text-[10px] bg-red-500/20 text-red-500 px-1.5 py-0.5 rounded uppercase tracking-wider">Duplicate</span>}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">SKU: {p.sku || 'N/A'}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-zinc-300">{p.brand || 'N/A'}</td>
                    <td className="px-6 py-4 text-zinc-300">{p.price || 'N/A'}</td>
                    <td className="px-6 py-4">
                      <span className="bg-white/10 text-zinc-200 py-1 px-2.5 rounded text-xs">{p.category}</span>
                    </td>
                    <td className="px-6 py-4">
                      {p.status === 'pending_review' && (
                        <span className="inline-flex items-center gap-1.5 bg-yellow-500/10 text-yellow-500 py-1 px-2.5 rounded-full text-xs font-medium border border-yellow-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-yellow-500"></span> Pending
                        </span>
                      )}
                      {p.status === 'approved' && (
                        <span className="inline-flex items-center gap-1.5 bg-success/10 text-success py-1 px-2.5 rounded-full text-xs font-medium border border-success/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-success"></span> Approved
                        </span>
                      )}
                      {p.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1.5 bg-destructive/10 text-destructive py-1 px-2.5 rounded-full text-xs font-medium border border-destructive/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-destructive"></span> Rejected
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleStatusUpdate(p.id, 'approved')} className="p-1.5 text-zinc-400 hover:text-success hover:bg-success/10 rounded transition-colors" title="Approve">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        </button>
                        <button onClick={() => handleStatusUpdate(p.id, 'rejected')} className="p-1.5 text-zinc-400 hover:text-destructive hover:bg-destructive/10 rounded transition-colors" title="Reject">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
