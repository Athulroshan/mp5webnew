import localProducts from "@/data/products.json";
import { prisma } from "@/lib/prisma";

export interface CatalogProductImage {
  url: string;
  alt?: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: string;
  badge?: string;
  images: (CatalogProductImage | string)[];
  ratingsAverage?: number;
  ratingsCount?: number;
  stock?: number;
  colors?: { name: string; hex: string; available?: boolean }[];
  sizes?: { name: string; available?: boolean }[];
  createdAt?: string | Date;
}

export interface ProductQueryOptions {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
}

export interface ProductQueryResult {
  products: CatalogProduct[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalProducts: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export function queryLocalProducts(options: ProductQueryOptions): ProductQueryResult {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 12));
  const category = options.category || undefined;
  const search = options.search?.toLowerCase().trim() || undefined;
  const sort = options.sort || "-createdAt";

  let filtered = [...localProducts].filter((p) => p.isActive !== false);

  if (category) {
    if (category === "Industry & Worker Uniforms") {
      filtered = filtered.filter((p) =>
        ["Industry & Worker Uniforms", "Uniform Sets", "Worker Uniforms"].includes(p.category)
      );
    } else {
      filtered = filtered.filter(
        (p) => p.category.toLowerCase() === category.toLowerCase()
      );
    }
  }

  if (search) {
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.description.toLowerCase().includes(search) ||
        p.category.toLowerCase().includes(search)
    );
  }

  if (options.minPrice !== undefined) {
    filtered = filtered.filter((p) => p.price >= options.minPrice!);
  }
  if (options.maxPrice !== undefined) {
    filtered = filtered.filter((p) => p.price <= options.maxPrice!);
  }

  filtered.sort((a, b) => {
    if (sort === "price") return a.price - b.price;
    if (sort === "-price") return b.price - a.price;
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "-name") return b.name.localeCompare(a.name);
    if (sort === "createdAt") {
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    }
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });

  const total = filtered.length;
  const skip = (page - 1) * limit;
  const paginated = filtered.slice(skip, skip + limit) as unknown as CatalogProduct[];

  return {
    products: paginated,
    pagination: {
      currentPage: page,
      totalPages: Math.ceil(total / limit) || 1,
      totalProducts: total,
      hasNextPage: skip + paginated.length < total,
      hasPrevPage: page > 1,
    },
  };
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function queryCatalogProducts(
  options: ProductQueryOptions
): Promise<ProductQueryResult> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 12));
  const category = options.category || undefined;
  const search = options.search?.trim() || undefined;
  const sort = options.sort || "-createdAt";

  try {
    const where: Record<string, unknown> = { isActive: true };
    if (category) {
      if (category === "Industry & Worker Uniforms") {
        where.category = { in: ["Industry & Worker Uniforms", "Uniform Sets", "Worker Uniforms"] };
      } else {
        where.category = category;
      }
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }
    if (options.minPrice !== undefined || options.maxPrice !== undefined) {
      where.price = {};
      if (options.minPrice !== undefined) (where.price as Record<string, number>).gte = options.minPrice;
      if (options.maxPrice !== undefined) (where.price as Record<string, number>).lte = options.maxPrice;
    }

    let orderBy: Record<string, string> = { createdAt: "desc" };
    if (sort === "price") orderBy = { price: "asc" };
    else if (sort === "-price") orderBy = { price: "desc" };
    else if (sort === "name") orderBy = { name: "asc" };
    else if (sort === "-name") orderBy = { name: "desc" };
    else if (sort === "createdAt") orderBy = { createdAt: "asc" };

    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where: where as never,
        orderBy: orderBy as never,
        skip,
        take: limit,
      }),
      prisma.product.count({ where: where as never }),
    ]);

    if (products.length > 0) {
      const parsed: CatalogProduct[] = products.map((p: any) => ({
        ...p,
        images: safeParseJson(p.images, []),
        videos: safeParseJson(p.videos || "[]", []),
        colors: safeParseJson(p.colors, []),
        sizes: safeParseJson(p.sizes, []),
        tags: safeParseJson(p.tags, []),
        features: safeParseJson(p.features, []),
        specifications: safeParseJson(p.specifications, {}),
        discount: safeParseJson(p.discount, null),
      }));

      return {
        products: parsed,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit) || 1,
          totalProducts: total,
          hasNextPage: skip + products.length < total,
          hasPrevPage: page > 1,
        },
      };
    }

    return queryLocalProducts(options);
  } catch (error) {
    console.warn("Database unavailable, falling back to local products JSON:", error);
    return queryLocalProducts(options);
  }
}
