import type { Metadata } from "next";
import ProductsCatalog from "@/components/products/products-catalog";
import { queryCatalogProducts } from "@/lib/products-catalog";

export const metadata: Metadata = {
  title: "Apparel & Garment Catalogue",
  description:
    "Explore Tirupur-manufactured round neck T-shirts, polo shirts, caps, school uniforms, and industrial workwear.",
};

export const revalidate = 60;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; search?: string }>;
}) {
  const params = await searchParams;
  const initialCategory = params.category || "";
  const data = await queryCatalogProducts({
    category: initialCategory || undefined,
    search: params.search || undefined,
    limit: 50,
    sort: "-createdAt",
  });

  return (
    <ProductsCatalog
      initialProducts={data.products}
      initialCategory={initialCategory}
    />
  );
}
