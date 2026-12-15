export type Source = {
  n: number;
  rulebook: string;
  rulebook_title: string;
  rule: string;
  text: string;
  via: number | null;
  relation: string | null;
  found_by: string | null;
  missed_by_plain_rag: boolean;
  plain_rank: number | null;
  cites_unread: string[];
  unlinked_reference: boolean;
};

export type Result = {
  answer: string;
  sources: Source[];
  plain_reads: number;
  plain_read: { label: string; rank: number; also_in_trace: boolean }[];
  corpus_size: number;
  hits_expanded: number;
  links_followed: number;
  context_tokens: number;
  seconds: number;
  search_seconds: number;
  cost_usd: number;
};
