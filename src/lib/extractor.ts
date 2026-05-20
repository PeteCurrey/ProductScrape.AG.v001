import 'server-only';
import FirecrawlApp from '@mendable/firecrawl-js';
import OpenAI from 'openai';
import { z } from 'zod';
import { zodResponseFormat } from 'openai/helpers/zod';

const ProductSchema = z.object({
  name: z.string().describe("The name of the product."),
  brand: z.string().nullable().describe("The brand or manufacturer."),
  sku: z.string().nullable().describe("The SKU or product code."),
  price: z.string().nullable().describe("The price of the product."),
  category: z.string().describe("The main category of the product, e.g., Lighting, Suspension, Recovery, etc."),
  subcategory: z.string().nullable().describe("The subcategory of the product."),
  description: z.string().describe("The full product description rewritten in a premium overland engineering resource tone. Not generic ecommerce wording."),
  short_description: z.string().describe("A short summary description of the product."),
  compatible_vehicles: z.array(z.string()).describe("List of compatible vehicles, e.g., 'Mercedes Sprinter', 'Ford Transit', etc."),
  installation_difficulty: z.enum(['Easy', 'Medium', 'Advanced']).describe("Estimated installation difficulty."),
  features: z.array(z.string()).describe("List of key features."),
  specifications: z.array(z.object({ key: z.string(), value: z.string() })).describe("Technical specifications as key-value pairs."),
  image_urls: z.array(z.string()).describe("List of absolute image URLs for the product."),
  tags: z.array(z.string()).describe("Product tags like Lighting, Suspension, Electrical, etc."),
  seo_meta_title: z.string(),
  seo_meta_description: z.string(),
  suggested_related_products: z.array(z.string()).describe("Names of products commonly installed with this item."),
});

export type ExtractedProduct = z.infer<typeof ProductSchema>;

export async function scrapeAndExtractProduct(url: string, supplierName: string): Promise<ExtractedProduct> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!firecrawlKey || !openaiKey) {
    throw new Error("Missing FIRECRAWL_API_KEY or OPENAI_API_KEY in environment.");
  }

  // Instantiate clients fresh on every call so env vars are read at request time
  const firecrawl = new FirecrawlApp({ apiKey: firecrawlKey });
  const openai = new OpenAI({ apiKey: openaiKey });

  // 1. Scrape with Firecrawl
  const scrapeResult = await firecrawl.scrapeUrl(url, {
    formats: ['markdown']
  });

  if (!scrapeResult.success || !scrapeResult.markdown) {
    throw new Error(`Failed to scrape ${url}`);
  }

  // 2. Extract with OpenAI Structured Outputs
  const completion = await openai.chat.completions.parse({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: `You are an expert AI data extractor for Amplios, a premium overland engineering resource.
Your task is to extract product details from the provided markdown scraped from a supplier's website.
CRITICAL: You must rewrite the description and short_description to match a premium, technical tone suitable for overland engineers. Avoid generic ecommerce buzzwords.
Supplier Name: ${supplierName}`
      },
      {
        role: 'user',
        content: scrapeResult.markdown
      }
    ],
    response_format: zodResponseFormat(ProductSchema, 'product_extraction'),
  });

  const product = completion.choices[0].message.parsed;
  if (!product) {
    throw new Error("Failed to parse product data from OpenAI");
  }

  return product;
}
