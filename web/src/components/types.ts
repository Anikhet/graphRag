export type Source = {
  n: number;
  rulebook: string;
  rulebook_title: string;
  rule: string;
  text: string;
  via: number | null;
  relation: string | null;
  missed_by_plain_rag: boolean;
};

export type Result = {
  answer: string;
  sources: Source[];
  seconds: number;
  search_seconds: number;
  cost_usd: number;
};
