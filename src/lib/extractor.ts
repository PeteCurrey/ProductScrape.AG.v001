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

// A loose schema to determine if a page actually contains a product before full extraction
const IsProductSchema = z.object({
  is_product_page: z.boolean().describe("True if this webpage represents a specific physical product being sold. False if it is a category list, about page, or contact page."),
});

export type ExtractedProduct = z.infer<typeof ProductSchema>;

export function getClients() {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!firecrawlKey || !openaiKey) {
    throw new Error("Missing FIRECRAWL_API_KEY or OPENAI_API_KEY in environment.");
  }

  return {
    firecrawl: new FirecrawlApp({ apiKey: firecrawlKey }),
    openai: new OpenAI({ apiKey: openaiKey })
  };
}

export async function extractProductFromMarkdown(markdown: string, supplierName: string): Promise<ExtractedProduct | null> {
  const { openai } = getClients();

  // First check if it's actually a product page to save tokens/db noise
  const checkCompletion = await openai.chat.completions.parse({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You are an AI assistant. Determine if the following webpage markdown is a single product page. Return true ONLY if it's a specific product for sale. Return false if it's a category page, search results, about page, or blog.`
      },
      {
        role: 'user',
        content: markdown.slice(0, 3000) // Only need the top portion to tell
      }
    ],
    response_format: zodResponseFormat(IsProductSchema, 'is_product_check'),
  });

  if (!checkCompletion.choices[0].message.parsed?.is_product_page) {
    return null; // Not a product page, ignore it
  }

  // It is a product, do full extraction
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
        content: markdown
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

// Keep the old method for synchronous fallback if needed
export async function scrapeAndExtractProduct(url: string, supplierName: string): Promise<ExtractedProduct | null> {
  const { firecrawl } = getClients();

  const scrapeResult = await firecrawl.scrapeUrl(url, { formats: ['markdown'] });
  if (!scrapeResult.success || !scrapeResult.markdown) {
    throw new Error(`Failed to scrape ${url}`);
  }

  return extractProductFromMarkdown(scrapeResult.markdown, supplierName);
}

