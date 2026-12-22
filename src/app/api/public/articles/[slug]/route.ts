import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { SLUG_PATTERN } from "@/lib/articles";
import {
  isMissingTable,
  publicArticleDetailSelect,
  publicArticleJson,
  publicArticleListSelect,
  publicArticleOptions,
  publishDueArticles,
  toPublicArticle,
} from "@/lib/article-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/public/articles/[slug] — detail artikel PUBLISHED + maks. 3 artikel tayang terbaru lainnya. */
export async function GET(req: NextRequest, context: Ctx) {
  const { slug } = await context.params;
  const notFound = () => publicArticleJson(req, { error: "Artikel tidak ditemukan." }, 404);
  if (!SLUG_PATTERN.test(slug) || slug.length > 100) return notFound();

  try {
    await publishDueArticles();
    const article = await prisma.article.findFirst({
      where: { slug, status: "PUBLISHED" },
      select: publicArticleDetailSelect,
    });
    if (!article) return notFound();

    const relatedArticles = await prisma.article.findMany({
      where: { status: "PUBLISHED", id: { not: article.id } },
      orderBy: { publishedAt: "desc" },
      take: 3,
      select: publicArticleListSelect,
    });
    return publicArticleJson(req, {
      article: toPublicArticle(article),
      relatedArticles: relatedArticles.map(toPublicArticle),
    });
  } catch (err) {
    if (isMissingTable(err)) return publicArticleJson(req, { error: "Modul artikel belum disiapkan." }, 503);
    throw err;
  }
}

export function OPTIONS(req: NextRequest) {
  return publicArticleOptions(req);
}
