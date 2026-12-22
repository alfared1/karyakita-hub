import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicArticleQuerySchema } from "@/lib/article-validators";
import {
  categoriesForPublicFilter,
  isMissingTable,
  publicArticleJson,
  publicArticleListSelect,
  publicArticleOptions,
  publishDueArticles,
  toPublicArticle,
} from "@/lib/article-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/articles — publik & baca-saja: hanya artikel berstatus PUBLISHED.
 * Query opsional: ?category=PRESS_RELEASE&limit=20&search=umkm
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const parsed = publicArticleQuerySchema.safeParse({
    category: sp.get("category") || undefined,
    limit: sp.get("limit") || undefined,
    search: sp.get("search") || undefined,
  });
  if (!parsed.success) {
    return publicArticleJson(req, { error: parsed.error.issues[0]?.message ?? "Parameter tidak valid." }, 400);
  }
  const { category, limit, search } = parsed.data;

  try {
    await publishDueArticles();
    const articles = await prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        ...(category ? { category: { in: categoriesForPublicFilter(category) } } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { excerpt: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
      take: limit,
      select: publicArticleListSelect,
    });
    return publicArticleJson(req, { articles: articles.map(toPublicArticle) });
  } catch (err) {
    if (isMissingTable(err)) return publicArticleJson(req, { error: "Modul artikel belum disiapkan." }, 503);
    throw err;
  }
}

export function OPTIONS(req: NextRequest) {
  return publicArticleOptions(req);
}
