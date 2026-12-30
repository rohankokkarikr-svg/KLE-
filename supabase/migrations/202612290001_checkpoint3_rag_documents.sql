-- ============================================================================
-- CampusGenie — Migration 202612290001: Checkpoint 3 RAG Pipeline & Storage
-- Tables: system_settings, information_sources, documents, document_chunks
-- Function: public.hybrid_search_chunks (SECURITY INVOKER, HNSW + GIN RRF)
-- Storage: private bucket 'college-documents' + Admin/Authenticated policies
-- ============================================================================

-- 1. System Settings (Configurable RAG parameters)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_system_settings_updated_by
  ON public.system_settings (updated_by);

INSERT INTO public.system_settings (key, value, description)
VALUES
  ('rag_chunk_size', '800'::jsonb, 'Default character length per document chunk'),
  ('rag_chunk_overlap', '150'::jsonb, 'Character overlap between consecutive chunks'),
  ('rag_top_k', '6'::jsonb, 'Maximum retrieved chunks supplied to Gemini'),
  ('rag_min_similarity', '0.35'::jsonb, 'Minimum cosine similarity threshold when FTS has no match'),
  (
    'rag_fallback_message',
    '"I couldn''t find verified information about this in the available college records. Please contact the college office for confirmation."'::jsonb,
    'Fallback answer when no reliable institutional record is found'
  )
ON CONFLICT (key) DO NOTHING;

-- 2. Information Sources Registry
CREATE TABLE IF NOT EXISTS public.information_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_name text NOT NULL,
  source_type public.source_type_enum NOT NULL,
  source_url_or_ref text,
  collected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  collection_date timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_information_sources_collected_by
  ON public.information_sources (collected_by);

-- 3. Documents Table
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES public.information_sources(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  title text NOT NULL,
  storage_path text UNIQUE NOT NULL,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  category text NOT NULL CHECK (
    category IN (
      'syllabus',
      'code_of_conduct',
      'dress_code',
      'attendance',
      'academic_calendar',
      'exam_timetable',
      'announcement',
      'hostel',
      'transport',
      'department',
      'library',
      'other'
    )
  ),
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  chunk_size int NOT NULL DEFAULT 800 CHECK (chunk_size BETWEEN 200 AND 4000),
  chunk_overlap int NOT NULL DEFAULT 150 CHECK (chunk_overlap >= 0 AND chunk_overlap < chunk_size),
  total_chunks int NOT NULL DEFAULT 0,
  processing_status text NOT NULL DEFAULT 'pending' CHECK (
    processing_status IN ('pending', 'processing', 'indexed', 'failed')
  ),
  error_message text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  source_type public.source_type_enum NOT NULL DEFAULT 'OFFICIAL_DOCUMENT',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documents_source_id ON public.documents (source_id);
CREATE INDEX IF NOT EXISTS idx_documents_academic_year_id ON public.documents (academic_year_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by ON public.documents (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_documents_verified_by ON public.documents (verified_by);
CREATE INDEX IF NOT EXISTS idx_documents_active_status
  ON public.documents (is_active, processing_status, verification_status);

DROP TRIGGER IF EXISTS trg_documents_updated_at ON public.documents;
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Document Chunks Table with 768-dim pgvector & generated FTS tsvector
CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  chunk_index int NOT NULL,
  document_name text NOT NULL,
  category text NOT NULL,
  page_number int,
  section_title text,
  chunk_content text NOT NULL,
  token_count int,
  embedding extensions.vector(768) NOT NULL,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(document_name, '') || ' ' || coalesce(section_title, '') || ' ' || chunk_content
    )
  ) STORED,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  effective_date date,
  expiry_date date,
  upload_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id
  ON public.document_chunks (document_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_document_chunks_status
  ON public.document_chunks (verification_status, effective_date, expiry_date);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
  ON public.document_chunks USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_document_chunks_fts_gin
  ON public.document_chunks USING gin (fts);

-- 5. Enable RLS & Least-Privilege Grants
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.information_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.system_settings, public.information_sources, public.documents, public.document_chunks TO service_role;
GRANT SELECT ON public.system_settings, public.information_sources, public.documents, public.document_chunks TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.system_settings, public.information_sources, public.documents, public.document_chunks TO authenticated;
REVOKE ALL ON public.system_settings, public.information_sources, public.documents, public.document_chunks FROM anon;

-- system_settings policies (separate SELECT vs INSERT/UPDATE/DELETE to avoid multiple permissive SELECT policies)
DROP POLICY IF EXISTS "Authenticated users read system settings" ON public.system_settings;
CREATE POLICY "Authenticated users read system settings"
  ON public.system_settings FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Admins manage system settings" ON public.system_settings;
DROP POLICY IF EXISTS "Admins insert system settings" ON public.system_settings;
CREATE POLICY "Admins insert system settings"
  ON public.system_settings FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update system settings" ON public.system_settings;
CREATE POLICY "Admins update system settings"
  ON public.system_settings FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete system settings" ON public.system_settings;
CREATE POLICY "Admins delete system settings"
  ON public.system_settings FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- information_sources policies
DROP POLICY IF EXISTS "Authenticated users read information sources" ON public.information_sources;
CREATE POLICY "Authenticated users read information sources"
  ON public.information_sources FOR SELECT TO authenticated
  USING ((SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Admins manage information sources" ON public.information_sources;
DROP POLICY IF EXISTS "Admins insert information sources" ON public.information_sources;
CREATE POLICY "Admins insert information sources"
  ON public.information_sources FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update information sources" ON public.information_sources;
CREATE POLICY "Admins update information sources"
  ON public.information_sources FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete information sources" ON public.information_sources;
CREATE POLICY "Admins delete information sources"
  ON public.information_sources FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- documents policies
DROP POLICY IF EXISTS "Authenticated users read active non-archived documents" ON public.documents;
CREATE POLICY "Authenticated users read active non-archived documents"
  ON public.documents FOR SELECT TO authenticated
  USING (
    (
      is_active = true
      AND processing_status = 'indexed'
      AND verification_status NOT IN ('OUTDATED', 'ARCHIVED')
      AND (SELECT private.is_active_user())
    )
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Admins manage documents" ON public.documents;
DROP POLICY IF EXISTS "Admins insert documents" ON public.documents;
CREATE POLICY "Admins insert documents"
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update documents" ON public.documents;
CREATE POLICY "Admins update documents"
  ON public.documents FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete documents" ON public.documents;
CREATE POLICY "Admins delete documents"
  ON public.documents FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- document_chunks policies
DROP POLICY IF EXISTS "Authenticated users read active non-outdated chunks" ON public.document_chunks;
CREATE POLICY "Authenticated users read active non-outdated chunks"
  ON public.document_chunks FOR SELECT TO authenticated
  USING (
    (
      verification_status NOT IN ('OUTDATED', 'ARCHIVED')
      AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
      AND EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = document_id
          AND d.is_active = true
          AND d.processing_status = 'indexed'
      )
      AND (SELECT private.is_active_user())
    )
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Admins manage document chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "Admins insert document chunks" ON public.document_chunks;
CREATE POLICY "Admins insert document chunks"
  ON public.document_chunks FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update document chunks" ON public.document_chunks;
CREATE POLICY "Admins update document chunks"
  ON public.document_chunks FOR UPDATE TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete document chunks" ON public.document_chunks;
CREATE POLICY "Admins delete document chunks"
  ON public.document_chunks FOR DELETE TO authenticated
  USING ((SELECT private.is_admin()));

-- Clean up Checkpoint 2 advisor warnings (revoke direct API execution of trigger fn & split FOR ALL)
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Admins manage academic years" ON public.academic_years;
CREATE POLICY "Admins insert academic years" ON public.academic_years FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins update academic years" ON public.academic_years FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins delete academic years" ON public.academic_years FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
CREATE POLICY "Admins insert courses" ON public.courses FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins update courses" ON public.courses FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins delete courses" ON public.courses FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage college profile" ON public.college_profile;
CREATE POLICY "Admins insert college profile" ON public.college_profile FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins update college profile" ON public.college_profile FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins delete college profile" ON public.college_profile FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage knowledge items" ON public.knowledge_items;
CREATE POLICY "Admins insert knowledge items" ON public.knowledge_items FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins update knowledge items" ON public.knowledge_items FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
CREATE POLICY "Admins delete knowledge items" ON public.knowledge_items FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

-- 6. RLS-Aware Hybrid Search RPC (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.hybrid_search_chunks(
  query_text text,
  query_embedding extensions.vector(768),
  match_count int DEFAULT 6,
  include_unverified boolean DEFAULT true,
  include_outdated boolean DEFAULT false,
  filter_category text DEFAULT NULL,
  full_text_weight float DEFAULT 1.0,
  semantic_weight float DEFAULT 1.4,
  rrf_k int DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  document_name text,
  category text,
  page_number int,
  section_title text,
  chunk_content text,
  verification_status public.verification_status_enum,
  effective_date date,
  expiry_date date,
  source_reference text,
  similarity_score float,
  combined_score float
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH eligible AS (
    SELECT dc.*, d.source_reference
    FROM public.document_chunks dc
    JOIN public.documents d ON d.id = dc.document_id
    WHERE d.is_active = true
      AND d.processing_status = 'indexed'
      AND (include_outdated OR dc.verification_status NOT IN ('OUTDATED', 'ARCHIVED'))
      AND (include_outdated OR dc.expiry_date IS NULL OR dc.expiry_date >= CURRENT_DATE)
      AND (include_unverified OR dc.verification_status = 'VERIFIED_OFFICIAL')
      AND (filter_category IS NULL OR dc.category = filter_category)
  ),
  full_text AS (
    SELECT
      e.id,
      row_number() OVER (
        ORDER BY ts_rank_cd(e.fts, websearch_to_tsquery('english', query_text)) DESC
      ) AS rank_ix
    FROM eligible e
    WHERE trim(query_text) <> ''
      AND e.fts @@ websearch_to_tsquery('english', query_text)
    LIMIT 30
  ),
  semantic AS (
    SELECT
      e.id,
      (1 - (e.embedding <=> query_embedding))::float AS sim,
      row_number() OVER (
        ORDER BY e.embedding <=> query_embedding ASC
      ) AS rank_ix
    FROM eligible e
    ORDER BY e.embedding <=> query_embedding ASC
    LIMIT 30
  )
  SELECT
    e.id,
    e.document_id,
    e.document_name,
    e.category,
    e.page_number,
    e.section_title,
    e.chunk_content,
    e.verification_status,
    e.effective_date,
    e.expiry_date,
    e.source_reference,
    coalesce(s.sim, 0.0)::float AS similarity_score,
    (
      coalesce(1.0 / (rrf_k + ft.rank_ix), 0.0) * full_text_weight +
      coalesce(1.0 / (rrf_k + s.rank_ix), 0.0) * semantic_weight +
      CASE WHEN e.verification_status = 'VERIFIED_OFFICIAL' THEN 0.015 ELSE 0.0 END
    )::float AS combined_score
  FROM full_text ft
  FULL OUTER JOIN semantic s ON ft.id = s.id
  JOIN eligible e ON coalesce(ft.id, s.id) = e.id
  ORDER BY combined_score DESC
  LIMIT least(greatest(match_count, 1), 20);
$$;

REVOKE ALL ON FUNCTION public.hybrid_search_chunks(
  text, extensions.vector, int, boolean, boolean, text, float, float, int
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hybrid_search_chunks(
  text, extensions.vector, int, boolean, boolean, text, float, float, int
) TO authenticated, service_role;

-- 7. Supabase Storage Bucket & Policies for College Documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'college-documents',
  'college-documents',
  false,
  20971520,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Authenticated active users read college documents" ON storage.objects;
CREATE POLICY "Authenticated active users read college documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'college-documents'
    AND (SELECT private.is_active_user())
  );

DROP POLICY IF EXISTS "Admins upload college documents" ON storage.objects;
CREATE POLICY "Admins upload college documents"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'college-documents'
    AND (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Admins update college documents" ON storage.objects;
CREATE POLICY "Admins update college documents"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'college-documents'
    AND (SELECT private.is_admin())
  )
  WITH CHECK (
    bucket_id = 'college-documents'
    AND (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Admins delete college documents" ON storage.objects;
CREATE POLICY "Admins delete college documents"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'college-documents'
    AND (SELECT private.is_admin())
  );
