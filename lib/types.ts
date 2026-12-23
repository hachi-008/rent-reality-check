/** 금액 단위는 모두 만 원, 면적은 서울시 자료의 임대면적(㎡). */

export const GU_NAMES = [
  "강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구",
  "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구",
  "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구",
] as const;
export type Gu = (typeof GU_NAMES)[number];

/** 자치구 + 법정동. 예: "관악구 신림동". 신사동처럼 여러 구에 있는 이름이 있어 구를 붙인다. */
export type DongKey = `${Gu} ${string}`;

export const HOUSES = ["단독다가구", "연립다세대", "오피스텔"] as const;
export type House = (typeof HOUSES)[number];

/** 신고된 신규 임대차 계약 한 건. rent가 0이면 전세다. */
export type Contract = {
  deposit: number;
  rent: number;
  area: number;
  house: House;
  built: number | null;
  floor: number | null;
};

/** 파일에 담는 꼴: [보증금, 월세, 면적, HOUSES 순번, 건축년도 또는 0, 층 또는 null] */
export type PackedContract = [number, number, number, number, number, number | null];

export type ContractBook = {
  /** 계약일 범위(YYYY-MM-DD, 양끝 포함) */
  from: string;
  to: string;
  fetchedAt: string;
  areaMax: number;
  dongs: Record<DongKey, PackedContract[]>;
};

/** AI가 부른 이름이 가리키는 곳 */
export type Place =
  | { scope: "dongs"; gu: Gu; dongs: DongKey[] }
  | { scope: "gu"; gu: Gu }
  | { scope: "seoul" }
  | { scope: "outside" }
  | { scope: "unknown" };

/** AI가 말한 월세. 금액 구간은 [from, to) 이고 정수 만 원이다. */
export type Said =
  /** "30만 원대" = 30~40, "45만 ~ 60만 원" = 45~61. "보증금 1,000만 원 기준"이라고 했으면 converted */
  | { kind: "band"; from: number; to: number; converted?: true }
  /** "평균 97만 원", "42만원 수준". "평균 45만 원대"처럼 폭이 있으면 [value, to). "중위 시세 53만원"은 median */
  | { kind: "average" | "median"; value: number; to?: number }
  /** "월세 부담이 가장 낮음" 처럼 금액 없이 순위만 말한 것 */
  | { kind: "extreme"; end: "lowest" | "highest" };

export type Claim = {
  week: string;
  modelId: string;
  /** GenRank 답에 실제로 있는 문장 조각. 고쳐 쓰지 않는다. */
  quote: string;
  /** 화면에 쓰는 동네 이름. 예: "수유동", "노원구", "서울" */
  placeName: string;
  place: Place;
  said: Said;
  /** 말한 금액을 짧게 옮긴 것. "30만 원대 초반", "평균 97만 원", "가장 낮음" */
  label: string;
};

/** 말한 금액에 해당하는 계약이 어떤 집이었나 */
export type Profile = {
  depositMedian: number;
  areaMedian: number;
  builtMedian: number | null;
  /** 가장 흔한 집 종류와 비율(0~1) */
  house: House;
  houseShare: number;
};

export type Verdict =
  /** converted면 보증금을 1,000만 원으로 맞춘 월세로 센 것이다. */
  | { kind: "band"; n: number; hits: number; share: number; rentMedian: number; depositMedian: number; profile: Profile | null; converted: boolean }
  /** 보증금 1,000만 원 기준으로 환산해서 견준다. atOrBelow = 그 금액 이하(폭이 있으면 to 미만)로 계약한 비율 */
  | { kind: "average"; n: number; mean: number; villaMean: number | null; atOrBelow: number }
  /** AI가 중위 시세의 보증금 기준을 밝히지 않으므로 환산하지 않고 보증금 가운데 값을 함께 낸다. */
  | { kind: "median"; n: number; rentMedian: number; depositMedian: number; atOrBelow: number }
  /** 25개 구를 환산 월세 가운데 값으로 줄 세운 순서. rank 1 = 가장 싸다 */
  | { kind: "rank"; n: number; rank: number; of: number; median: number }
  | { kind: "tooFew"; n: number }
  | { kind: "notCompared"; reason: "outside" | "unknown" | "seoul-rank" };

/** 내 조건. 브라우저 밖으로 보내지 않는다. */
export type Budget = {
  /** 내 돈으로 낼 수 있는 보증금 */
  cash: number;
  /** 월세 + 대출 이자로 한 달에 낼 수 있는 돈 */
  monthly: number;
  /** 보증금 대출. 안 받으면 null */
  loan: { limit: number; ratePercent: number; maxShare: number; maxDeposit: number } | null;
  houses: House[];
};

/** GenRank 답 하나에서 화면과 계산에 쓰는 것만 남긴 것 */
export type AiAnswer = {
  modelId: string;
  text: string;
  entities: { slug: string; name: string }[];
  /** 답이 인용한 사이트. 겹치지 않는다. */
  domains: string[];
};

export type QuestionWeek = { week: string; answers: AiAnswer[] };
export type Model = { id: string; name: string; retired: boolean };

/** data/genrank.json */
export type GenRankSnapshot = {
  fetchedAt: string;
  models: Model[];
  /** 열쇠는 질문 slug, weeks는 새 주가 먼저 */
  questions: Record<string, { slug: string; text: string; weeks: QuestionWeek[] }>;
};
