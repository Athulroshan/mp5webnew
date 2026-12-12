/**
 * GET  /api/products — List products with filtering, search, pagination, sort
 * POST /api/products — Create a product (admin only)
 */
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { queryCatalogProducts } from "@/lib/products-catalog";
import { NextRequest } from "next/server";

// ─── GET: list products ───────────────────────────────────
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "12", 10)));
  const category = searchParams.get("category") || undefined;
  const search = searchParams.get("search") || undefined;
  const minPrice = searchParams.get("minPrice") ? parseFloat(searchParams.get("minPrice")!) : undefined;
  const maxPrice = searchParams.get("maxPrice") ? parseFloat(searchParams.get("maxPrice")!) : undefined;
  const sort = searchParams.get("sort") || "-createdAt";

  const data = await queryCatalogProducts({
    page,
    limit,
    category,
    search,
    minPrice,
    maxPrice,
    sort,
  });

  return Response.json(
    {
      success: true,
      data,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}

// ─── POST: create product (admin) ─────────────────────────
export async function POST(request: NextRequest) {
  const { error } = await requireAdmin(request);
  if (error) return error;

  try {
    const body = await request.json();
    const { name, description, price, category, stock = 0 } = body;

    if (!name || !description || price == null || !category) {
      return Response.json(
        { success: false, message: "Name, description, price, and category are required" },
        { status: 400 }
      );
    }

    const sku = `${category.substring(0, 3).toUpperCase()}-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    const product = await prisma.product.create({
      data: {
        name,
        description,
        price,
        originalPrice: body.originalPrice,
        category,
        subcategory: body.subcategory || "",
        brand: body.brand || "",
        stock,
        sku,
        images: JSON.stringify(body.images || []),
        videos: JSON.stringify(body.videos || []),
        colors: JSON.stringify(body.colors || []),
        sizes: JSON.stringify(body.sizes || []),
        tags: JSON.stringify(body.tags || []),
        features: JSON.stringify(body.features || []),
        specifications: JSON.stringify(body.specifications || {}),
        badge: body.badge || "",
        isCustomizable: body.isCustomizable || false,
        isFeatured: body.isFeatured || false,
      },
    });

    return Response.json(
      { success: true, message: "Product created", data: { product } },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create product error:", err);
    return Response.json(
      { success: false, message: "Server error while creating product" },
      { status: 500 }
    );
  }
}
