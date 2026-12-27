export type LiveArticle = {
  title: string;
  url: string;
  excerpt: string;
  source: string;
  topic: "Tarih" | "Bilim" | "Toplum" | "Ekonomi" | "Doğa" | "Astroloji";
};

export const LIVE_ARTICLE_FEEDS: {
  source: string;
  url: string;
  topic: LiveArticle["topic"];
}[] = [
  { source: "National Geographic France", url: "https://www.nationalgeographic.fr/feed", topic: "Doğa" },
  { source: "Science & Vie", url: "https://www.science-et-vie.com/feed", topic: "Bilim" },
  { source: "Futura", url: "https://www.futura-sciences.com/rss/actualites.xml", topic: "Bilim" },
  { source: "Pour la Science", url: "https://www.pourlascience.fr/rss.xml", topic: "Bilim" },
  { source: "Courrier International", url: "https://www.courrierinternational.com/feed", topic: "Toplum" },
  { source: "The Conversation France", url: "https://theconversation.com/fr/articles.atom", topic: "Toplum" },
  { source: "France 24 Bilim", url: "https://www.france24.com/fr/sciences/rss", topic: "Bilim" },
  { source: "Le Monde Bilim", url: "https://www.lemonde.fr/sciences/rss_full.xml", topic: "Bilim" },
  { source: "France 24 Ekonomi", url: "https://www.france24.com/fr/economie/rss", topic: "Ekonomi" },
  { source: "Le Monde Ekonomi", url: "https://www.lemonde.fr/economie/rss_full.xml", topic: "Ekonomi" },
  { source: "France 24 Toplum", url: "https://www.france24.com/fr/societe/rss", topic: "Toplum" },
  { source: "Le Monde Eğitim", url: "https://www.lemonde.fr/education/rss_full.xml", topic: "Toplum" },
  { source: "France 24 Doğa", url: "https://www.france24.com/fr/planete/rss", topic: "Doğa" },
  { source: "Le Monde Planète", url: "https://www.lemonde.fr/planete/rss_full.xml", topic: "Doğa" },
  { source: "France 24 Kültür", url: "https://www.france24.com/fr/culture/rss", topic: "Astroloji" },
  { source: "France 24 Genel", url: "https://www.france24.com/fr/rss", topic: "Tarih" },
  { source: "RFI Fransızca", url: "https://www.rfi.fr/fr/rss", topic: "Tarih" },
];

function decode(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

async function fetchArticleExcerpt(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "Quizanki/1.0" },
      signal: controller.signal,
    });
    if (!response.ok) return "";
    const html = await response.text();
    const article =
      html.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
      html.match(/<main[\s\S]*?<\/main>/i)?.[0] ??
      html;
    const text = decode(
      article
        .replace(/<(script|style|nav|header|footer|aside)[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|li|section|article)>/gi, "\n")
    )
      .replace(/\s*\n\s*/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return text.slice(0, 12000);
  } catch {
    return "";
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLiveArticles(): Promise<LiveArticle[]> {
  const globalCache = globalThis as typeof globalThis & {
    __quizankiLiveArticles?: { at: number; articles: LiveArticle[] };
  };
  const cached = globalCache.__quizankiLiveArticles;
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
    return cached.articles;
  }

  const batches = await Promise.all(
    LIVE_ARTICLE_FEEDS.map(async (feed) => {
      const articles: LiveArticle[] = [];
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const response = await fetch(feed.url, {
          cache: "no-store",
          headers: { "User-Agent": "Quizanki/1.0" },
          signal: controller.signal,
        });
        if (!response.ok) return articles;
        const xml = await response.text();
        const entries = xml.includes("<item")
          ? xml.split(/<item>/i).slice(1)
          : xml.split(/<entry[\s>]/i).slice(1);
        for (const item of entries.slice(0, 4)) {
          const title = decode((item.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i) ?? [])[1] ?? "");
          const rssLink = (item.match(/<link>([\s\S]*?)<\/link>/i) ?? [])[1] ?? "";
          const atomLink = (item.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i) ?? [])[1] ?? "";
          const url = decode(rssLink || atomLink);
          const excerpt = decode(
            (item.match(/<(?:description|summary|content)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content)>/i) ?? [])[1] ?? ""
          );
          if (!title || !url) continue;
          articles.push({ title, url, excerpt, source: feed.source, topic: feed.topic });
        }
      } catch {
        return articles;
      } finally {
        clearTimeout(timeout);
      }
      return articles;
    })
  );

  const articles = batches
    .flat()
    .filter((article, index, all) => all.findIndex((other) => other.url === article.url) === index);

  const onePerSource = LIVE_ARTICLE_FEEDS
    .map((feed) => articles.find((article) => article.source === feed.source))
    .filter((article): article is LiveArticle => Boolean(article));
  const remaining = articles.filter((article) => !onePerSource.includes(article));
  const result = [...onePerSource, ...remaining].slice(0, 50);
  globalCache.__quizankiLiveArticles = { at: Date.now(), articles: result };
  return result;
}

export async function findLiveArticle(url: string) {
  const articles = await fetchLiveArticles();
  const normalizedUrl = decode(url).trim();
  const article = articles.find((article) =>
    article.url === normalizedUrl ||
    decode(article.url).trim() === normalizedUrl
  );
  if (!article) {
    const fullExcerpt = await fetchArticleExcerpt(normalizedUrl);
    if (!fullExcerpt) return null;
    let title = "";
    try {
      const response = await fetch(normalizedUrl, {
        cache: "no-store",
        headers: { "User-Agent": "Quizanki/1.0" },
      });
      if (response.ok) {
        const html = await response.text();
        title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) ?? [])[1] ?? "").replace(/\s+/g, " ").trim();
      }
    } catch {}
    return {
      title: title || "Güncel makale",
      url: normalizedUrl,
      excerpt: fullExcerpt,
      source: "Gerçek makale",
      topic: "Tarih" as const,
    };
  }
  const fullExcerpt = await fetchArticleExcerpt(article.url);
  return fullExcerpt ? { ...article, excerpt: fullExcerpt } : article;
}
