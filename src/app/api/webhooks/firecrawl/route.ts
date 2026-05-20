import { NextResponse } from 'next/server';
import { extractProductFromMarkdown } from '@/lib/extractor';
import { supabase } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const supplierId = url.searchParams.get('supplierId');
    const supplierName = url.searchParams.get('supplierName');

    if (!supplierId || !supplierName) {
      return NextResponse.json({ error: "Missing supplierId or supplierName" }, { status: 400 });
    }

    const payload = await request.json();

    // Firecrawl sends events like crawl.page or crawl.completed
    if (payload.type === 'crawl.page' || payload.type === 'scrape.completed') {
      const docs = payload.data;
      if (!Array.isArray(docs)) return NextResponse.json({ success: true });

      for (const doc of docs) {
        if (!doc.markdown || !doc.metadata?.sourceURL) continue;

        const productUrl = doc.metadata.sourceURL;
        
        console.log(`[Webhook] Processing page: ${productUrl}`);

        // Try extracting product
        const extracted = await extractProductFromMarkdown(doc.markdown, supplierName);
        
        if (!extracted) {
          console.log(`[Webhook] Not a product page: ${productUrl}`);
          continue;
        }

        console.log(`[Webhook] Found product: ${extracted.name}`);

        // Duplicate Detection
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

        // Save to DB
        await supabase.from('products').insert([{
          supplier_id: supplierId,
          supplier_url: productUrl,
          ...extracted,
          is_duplicate: isDuplicate,
          status: 'pending_review'
        }]);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Webhook Error]:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
