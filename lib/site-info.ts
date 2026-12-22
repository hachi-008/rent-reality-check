export const SITE_NAME = "자취 검산표";
/** Vercel이 넣어 주는 운영 주소. 로컬에서는 localhost. */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

/** 줄자의 끝. 단위는 만 원이고, 이보다 비싼 계약은 마지막 칸에 모은다. */
export const TAPE_MAX = 120;

export const Q_JACHI = "realestate-best-general";
export const Q_LOAN = "financial-loans-transactional-general-2";
export const genrankQuestion = (slug: string) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const genrankEntity = (slug: string) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}`;
