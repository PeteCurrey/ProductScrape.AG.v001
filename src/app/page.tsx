import DashboardClient from "@/components/DashboardClient";
import { getProducts } from "./actions";

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { data: initialProducts } = await getProducts();
  
  return (
    <DashboardClient initialProducts={initialProducts || []} />
  );
}
