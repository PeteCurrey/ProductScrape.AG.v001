'use server'

import { supabase } from '@/lib/supabase'

export async function getOrCreateSupplier(name: string, url: string) {
  // Check if exists
  const { data: existing, error: fetchError } = await supabase
    .from('suppliers')
    .select('*')
    .eq('name', name)
    .single()
    
  if (existing) return { data: existing }

  // Create
  const { data, error } = await supabase
    .from('suppliers')
    .insert([{ name, url }])
    .select()
    .single()
    
  if (error) {
    console.error("Error adding supplier:", error)
    return { error: error.message }
  }
  return { data }
}

export async function getSuppliers() {
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .order('created_at', { ascending: false })
    
  if (error) return { error: error.message }
  return { data }
}

export async function getProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('*, suppliers(name)')
    .order('created_at', { ascending: false })
    
  if (error) return { error: error.message }
  return { data }
}

export async function updateProductStatus(id: string, status: 'approved' | 'rejected') {
  const { data, error } = await supabase
    .from('products')
    .update({ status })
    .eq('id', id)
    .select()
    .single()
    
  if (error) return { error: error.message }
  return { data }
}

import { getClients } from '@/lib/extractor'

export async function runExtractionJob(supplierId: string, supplierName: string, rootUrl: string) {
  try {
    // Use NEXT_PUBLIC_APP_URL if defined, fallback to VERCEL_URL, fallback to localhost
    const appUrl = process.env.NEXT_PUBLIC_APP_URL 
      || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
    
    // Check if it's likely a single product URL vs a root URL (simple heuristic)
    const urlObj = new URL(rootUrl);
    const isLikelyHomepage = urlObj.pathname === '/' || urlObj.pathname.length < 3;

    if (!isLikelyHomepage) {
      // Synchronous flow for a single product
      const { scrapeAndExtractProduct } = await import('@/lib/extractor');
      const extracted = await scrapeAndExtractProduct(rootUrl, supplierName);
      if (!extracted) throw new Error("Could not extract a product from this page.");
      
      // Duplicate Logic...
      let isDuplicate = false;
      if (extracted.sku || extracted.name) {
        let query = supabase.from('products').select('id').eq('supplier_id', supplierId);
        if (extracted.sku && extracted.name) {
          query = query.or(`sku.eq."${extracted.sku}",name.eq."${extracted.name}"`);
        } else if (extracted.sku) {
          query = query.eq('sku', extracted.sku);
        } else if (extracted.name) {
          query = query.eq('name', extracted.name);
        }
        const { data: existing } = await query.limit(1);
        if (existing && existing.length > 0) isDuplicate = true;
      }
      
      const { data, error } = await supabase.from('products').insert([{
        supplier_id: supplierId,
        supplier_url: rootUrl,
        ...extracted,
        is_duplicate: isDuplicate,
        status: 'pending_review'
      }]).select().single();
        
      if (error) throw error;
      return { data, isAsync: false };
    }

    // Asynchronous full-site crawl flow
    const webhookUrl = `${appUrl}/api/webhooks/firecrawl?supplierId=${supplierId}&supplierName=${encodeURIComponent(supplierName)}`;
    
    console.log("Triggering crawl for", rootUrl, "with webhook:", webhookUrl);

    const { firecrawl } = getClients();
    
    const crawlResponse = await firecrawl.asyncCrawlUrl(rootUrl, {
      limit: 100, // safety limit
      webhook: webhookUrl,
      scrapeOptions: { formats: ['markdown'] }
    });

    if (!crawlResponse.success) {
      throw new Error(`Firecrawl failed to start crawl: ${JSON.stringify(crawlResponse)}`);
    }

    return { 
      message: `Crawl Job Started (${(crawlResponse as any).id || 'Success'}). Products will appear automatically as they are processed.`,
      isAsync: true 
    };

  } catch (err: any) {
    console.error("Extraction failed:", err);
    return { error: err.message || "An unknown error occurred" };
  }
}
