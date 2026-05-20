import DashboardClient from "@/components/DashboardClient";
import { getProducts, getSuppliers } from "./actions";

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [{ data: initialProducts }, { data: initialSuppliers }] = await Promise.all([
    getProducts(),
    getSuppliers()
  ]);
  
  return (
    <DashboardClient 
      initialProducts={initialProducts || []} 
      initialSuppliers={initialSuppliers || []} 
    />
  );
}
