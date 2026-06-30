-- 1. topics
CREATE TABLE public.topics (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  keyword     text NOT NULL,
  description text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.topics IS '관심 주제 키워드';
COMMENT ON COLUMN public.topics.keyword IS '관심 주제 키워드';
COMMENT ON COLUMN public.topics.description IS '주제 설명 (선택)';

-- 2. reports
CREATE TABLE public.reports (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic       text NOT NULL,
  title       text NOT NULL,
  summary     text NOT NULL,
  content     text NOT NULL,
  sources     text,
  source_type text NOT NULL DEFAULT 'search'
                CHECK (source_type IN ('search', 'file')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.reports IS '방산 리서치 보고서';
COMMENT ON COLUMN public.reports.topic IS '어떤 주제의 보고서인지';
COMMENT ON COLUMN public.reports.content IS '보고서 본문 (마크다운)';
COMMENT ON COLUMN public.reports.sources IS '참고 출처 목록';
COMMENT ON COLUMN public.reports.source_type IS 'search | file';
