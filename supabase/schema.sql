-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create Suppliers Table
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  scan_schedule TEXT DEFAULT 'none' CHECK (scan_schedule IN ('none', 'daily', 'weekly', 'monthly')),
  last_scanned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create Products Table
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT,
  sku TEXT,
  price TEXT,
  category TEXT,
  subcategory TEXT,
  description TEXT,
  short_description TEXT,
  compatible_vehicles TEXT[],
  installation_difficulty TEXT CHECK (installation_difficulty IN ('Easy', 'Medium', 'Advanced')),
  features JSONB,
  specifications JSONB,
  image_urls TEXT[],
  tags TEXT[],
  seo_meta_title TEXT,
  seo_meta_description TEXT,
  suggested_related_products TEXT[],
  status TEXT DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'rejected')),
  is_duplicate BOOLEAN DEFAULT FALSE,
  supplier_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

-- Attach triggers
CREATE TRIGGER update_suppliers_updated_at
BEFORE UPDATE ON suppliers
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();
