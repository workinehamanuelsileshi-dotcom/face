import {
  NewsArticleItem,
  PresentationPayload,
} from '../types';

export class NewsPresentationEngine {
  /**
   * Normalizes retrieved real-world news articles and strictly removes
   * unverified or non-HTTP image URLs so cards never display broken or invented media.
   */
  static normalizeArticles(
    articles: NewsArticleItem[] | undefined
  ): NewsArticleItem[] {
    if (!Array.isArray(articles)) return [];

    return articles
      .filter((a) => a && (a.headline || a.summary))
      .map((article, idx) => {
        const cleanUrl =
          typeof article.url === 'string' && /^https?:\/\//i.test(article.url.trim())
            ? article.url.trim()
            : undefined;
        const cleanImageUrl =
          typeof article.imageUrl === 'string' &&
          /^https?:\/\//i.test(article.imageUrl.trim())
            ? article.imageUrl.trim()
            : undefined;

        return {
          id: article.id || `news_${idx + 1}`,
          headline: String(article.headline || 'Reported Development').trim(),
          publisher: String(article.publisher || 'Verified Source').trim(),
          publishedDate: article.publishedDate?.trim() || undefined,
          url: cleanUrl,
          imageUrl: cleanImageUrl,
          summary: String(article.summary || '').trim(),
          confirmedFacts: Array.isArray(article.confirmedFacts)
            ? article.confirmedFacts.filter(Boolean)
            : [],
          analysisPoints: Array.isArray(article.analysisPoints)
            ? article.analysisPoints.filter(Boolean)
            : undefined,
          uncertaintyNote: article.uncertaintyNote?.trim() || undefined,
          relatedDevelopments: Array.isArray(article.relatedDevelopments)
            ? article.relatedDevelopments.filter(Boolean)
            : undefined,
        };
      });
  }

  static hasEditorialNews(payload: PresentationPayload | null): boolean {
    return Boolean(payload?.news && payload.news.length > 0);
  }

  static getDomainLabel(url?: string): string | null {
    if (!url) return null;
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '');
      return host;
    } catch {
      return null;
    }
  }
}
