'use client';

import { useState } from 'react';
import { getOrCreateSupplier, runExtractionJob, updateProductStatus } from '@/app/actions';

export default function DashboardClient({ 
  initialProducts, 
  initialSuppliers 
}: { 
  initialProducts: any[],
  initialSuppliers: any[]
}) {
  const [products, setProducts] = useState(initialProducts);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  
  // Extraction Form State
  const [supplierName, setSupplierName] = useState('');
  const [supplierUrl, setSupplierUrl] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Modal / Drawer State
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);

  const filteredProducts = selectedSupplierId 
    ? products.filter(p => p.supplier_id === selectedSupplierId)
    : products;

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

      // Add to local suppliers state if new
      if (!suppliers.find(s => s.id === supplier.id)) {
        setSuppliers(prev => [supplier, ...prev]);
      }

      // Select this supplier to view results
      setSelectedSupplierId(supplier.id);

      // 2. Run extraction
      const result = await runExtractionJob(supplier.id, supplier.name, productUrl);
      if (result.error) throw new Error(result.error);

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
      if (selectedProduct?.id === id) {
        setSelectedProduct((prev: any) => ({ ...prev, status }));
      }
    } else {
      alert(`Error: ${error}`);
    }
  };

  const handleBulkApprove = async () => {
    const pendingProducts = filteredProducts.filter(p => p.status === 'pending_review');
    if (pendingProducts.length === 0) return;
    
    if (!confirm(`Are you sure you want to approve ${pendingProducts.length} products?`)) return;

    for (const p of pendingProducts) {
      await handleStatusUpdate(p.id, 'approved');
    }
  };

  const exportCSV = () => {
    const approved = filteredProducts.filter(p => p.status === 'approved');
    if (approved.length === 0) {
      alert("No approved products to export for this selection.");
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

    const rows = approved.map(p => {
      // Format specifications from array {key, value} to string if needed
      let specs = '';
      if (Array.isArray(p.specifications)) {
        specs = p.specifications.map((s: any) => `${s.key}: ${s.value}`).join(' | ');
      } else if (typeof p.specifications === 'object' && p.specifications) {
        specs = Object.entries(p.specifications).map(([k,v]) => `${k}:${v}`).join(' | ');
      }

      return [
        p.name, p.brand, p.sku, p.price, p.description, p.short_description,
        p.category, p.subcategory, 
        Array.isArray(p.compatible_vehicles) ? p.compatible_vehicles.join(', ') : '',
        p.installation_difficulty,
        Array.isArray(p.features) ? p.features.join(' | ') : '',
        specs,
        Array.isArray(p.image_urls) ? p.image_urls.join(', ') : '',
        p.suppliers?.name || suppliers.find(s => s.id === p.supplier_id)?.name || 'Unknown',
        p.supplier_url,
        Array.isArray(p.tags) ? p.tags.join(', ') : '',
        p.seo_meta_title,
        p.seo_meta_description
      ];
    });

    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map(row => row.map(escapeCsv).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const filename = selectedSupplierId 
      ? `amplios_${suppliers.find(s => s.id === selectedSupplierId)?.name.replace(/\s+/g, '_')}_products.csv`
      : 'amplios_approved_products.csv';
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-hidden">
      
      {/* Sidebar for Suppliers */}
      <aside className="w-64 border-r border-white/10 bg-black/40 flex flex-col h-screen shrink-0">
        <div className="p-6 border-b border-white/10">
          <h1 className="text-xl font-bold tracking-tight premium-gradient-text">
            Amplios Extractor
          </h1>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-4 px-2">Suppliers</h3>
          
          <button 
            onClick={() => setSelectedSupplierId(null)}
            className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors ${selectedSupplierId === null ? 'bg-primary/20 text-primary border border-primary/30' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'}`}
          >
            All Products
          </button>
          
          {suppliers.map(s => (
            <button 
              key={s.id}
              onClick={() => setSelectedSupplierId(s.id)}
              className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors flex items-center justify-between group ${selectedSupplierId === s.id ? 'bg-primary/20 text-primary border border-primary/30' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'}`}
            >
              <span className="truncate">{s.name}</span>
              <span className="bg-black/50 text-xs px-2 py-0.5 rounded-full border border-white/5 group-hover:border-white/10">
                {products.filter(p => p.supplier_id === s.id).length}
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          
          {/* Action Bar / Input Form */}
          <form onSubmit={handleExtract} className="glass-card p-6 flex flex-col md:flex-row gap-4 items-end relative max-w-5xl">
            {loading && (
              <div className="absolute inset-0 bg-black/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-xl">
                <span className="text-primary font-medium animate-pulse">Extracting with AI...</span>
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
              <label className="text-sm font-medium text-zinc-300">Product or Website URL *</label>
              <input 
                type="url" 
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://www.bajadesigns.com" 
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
          <div className="glass-card overflow-hidden max-w-7xl">
            <div className="p-6 border-b border-white/10 flex justify-between items-center bg-white/[0.02]">
              <h2 className="text-xl font-semibold">
                {selectedSupplierId ? `${suppliers.find(s => s.id === selectedSupplierId)?.name} Products` : 'All Extracted Products'}
              </h2>
              <div className="flex gap-3">
                {selectedSupplierId && (
                  <button onClick={handleBulkApprove} className="px-4 py-2 bg-success/10 text-success hover:bg-success/20 rounded-lg text-sm font-medium transition-colors border border-success/20">
                    Approve All Pending
                  </button>
                )}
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                        No products found for this supplier.
                      </td>
                    </tr>
                  ) : filteredProducts.map((p) => (
                    <tr 
                      key={p.id} 
                      onClick={() => setSelectedProduct(p)}
                      className={`hover:bg-white/[0.04] transition-colors cursor-pointer group ${p.is_duplicate ? 'opacity-50 hover:opacity-100' : ''}`}
                    >
                      <td className="px-6 py-4 flex items-center gap-4">
                        <div className="w-12 h-12 bg-zinc-800 rounded-md border border-white/10 flex-shrink-0 flex items-center justify-center overflow-hidden">
                          {p.image_urls && p.image_urls.length > 0 ? (
                            <img src={p.image_urls[0]} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-zinc-600 text-xs">IMG</span>
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-zinc-100 flex items-center gap-2 group-hover:text-primary transition-colors">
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Slide-over Drawer for Product Details */}
        {selectedProduct && (
          <div className="absolute inset-0 z-50 flex justify-end">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedProduct(null)}></div>
            <div className="relative w-full max-w-2xl bg-zinc-950 border-l border-white/10 h-full overflow-y-auto shadow-2xl flex flex-col slide-in-right">
              
              <div className="p-6 border-b border-white/10 flex justify-between items-center sticky top-0 bg-zinc-950/90 backdrop-blur z-10">
                <h2 className="text-lg font-semibold truncate pr-4">{selectedProduct.name}</h2>
                <button onClick={() => setSelectedProduct(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors text-zinc-400">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>

              <div className="p-6 space-y-8 flex-1">
                {/* Image Gallery */}
                {selectedProduct.image_urls && selectedProduct.image_urls.length > 0 && (
                  <div className="flex gap-4 overflow-x-auto pb-4 snap-x">
                    {selectedProduct.image_urls.map((img: string, i: number) => (
                      <img key={i} src={img} alt="" className="h-48 w-48 object-cover rounded-lg border border-white/10 shrink-0 snap-start bg-black" />
                    ))}
                  </div>
                )}

                {/* Core Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="glass-card p-4 space-y-1">
                    <div className="text-xs text-muted-foreground uppercase tracking-wider">Brand</div>
                    <div className="font-medium">{selectedProduct.brand || 'N/A'}</div>
                  </div>
                  <div className="glass-card p-4 space-y-1">
                    <div className="text-xs text-muted-foreground uppercase tracking-wider">Price</div>
                    <div className="font-medium text-green-400">{selectedProduct.price || 'N/A'}</div>
                  </div>
                  <div className="glass-card p-4 space-y-1">
                    <div className="text-xs text-muted-foreground uppercase tracking-wider">SKU</div>
                    <div className="font-medium">{selectedProduct.sku || 'N/A'}</div>
                  </div>
                  <div className="glass-card p-4 space-y-1">
                    <div className="text-xs text-muted-foreground uppercase tracking-wider">Category</div>
                    <div className="font-medium">{selectedProduct.category} {selectedProduct.subcategory ? `> ${selectedProduct.subcategory}` : ''}</div>
                  </div>
                </div>

                {/* AI Description */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Premium Description</h3>
                  <div className="bg-white/5 border border-white/10 p-5 rounded-xl text-zinc-300 leading-relaxed whitespace-pre-wrap text-sm">
                    {selectedProduct.description}
                  </div>
                </div>

                {/* Features & Vehicles */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Features</h3>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-zinc-300">
                      {selectedProduct.features?.map((f: string, i: number) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Compatible Vehicles</h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedProduct.compatible_vehicles?.map((v: string, i: number) => (
                        <span key={i} className="bg-white/10 px-2.5 py-1 rounded-md text-xs text-zinc-200">{v}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Specs */}
                {selectedProduct.specifications && Array.isArray(selectedProduct.specifications) && selectedProduct.specifications.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Technical Specifications</h3>
                    <div className="border border-white/10 rounded-xl overflow-hidden">
                      <table className="w-full text-sm text-left">
                        <tbody className="divide-y divide-white/10">
                          {selectedProduct.specifications.map((spec: any, i: number) => (
                            <tr key={i} className="bg-white/[0.02] hover:bg-white/[0.05]">
                              <td className="px-4 py-2.5 font-medium text-zinc-300 w-1/3 border-r border-white/10">{spec.key}</td>
                              <td className="px-4 py-2.5 text-zinc-400">{spec.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Footer Actions */}
              <div className="p-6 border-t border-white/10 bg-zinc-950/90 backdrop-blur sticky bottom-0 flex justify-between items-center">
                <div className="text-sm">
                  Current Status: <strong className={selectedProduct.status === 'approved' ? 'text-success' : selectedProduct.status === 'rejected' ? 'text-destructive' : 'text-yellow-500'}>
                    {selectedProduct.status.toUpperCase()}
                  </strong>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => handleStatusUpdate(selectedProduct.id, 'rejected')} className="px-5 py-2.5 bg-destructive/10 hover:bg-destructive/20 text-destructive rounded-lg font-medium transition-colors border border-destructive/20">
                    Reject
                  </button>
                  <button onClick={() => handleStatusUpdate(selectedProduct.id, 'approved')} className="px-5 py-2.5 bg-success text-success-foreground hover:bg-success/90 rounded-lg font-medium shadow-[0_0_15px_rgba(34,197,94,0.3)] transition-all">
                    Approve Product
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}
      </main>
    </div>
  );
}
