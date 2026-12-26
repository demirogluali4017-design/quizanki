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
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/&#39;|'/g, "'")
    .replace(/"/g, '"')
    .replace(/<[^>]+>/g, "")
    .trim();
}

export async function fetchLiveArticles(): Promise<LiveArticle[]> {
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
        for (const item of xml.split(/<item>/i).slice(1, 4)) {
          const title = decode((item.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? "");
          const url = decode((item.match(/<link>([\s\S]*?)<\/link>/i) ?? [])[1] ?? "");
          const excerpt = decode((item.match(/<description>([\s\S]*?)<\/description>/i) ?? [])[1] ?? "");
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

  const articles = batches.flat();
  return articles
    .filter((article, index, all) => all.findIndex((other) => other.url === article.url) === index)
    .slice(0, 30);
}

export async function findLiveArticle(url: string) {
  const articles = await fetchLiveArticles();
  return articles.find((article) => article.url === url) ?? null;
}
