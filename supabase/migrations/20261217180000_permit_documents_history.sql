-- Permit uploads keep history: every upload is its own row and the manage_document_currency trigger
-- marks older ones not current. This old one-row-per-source index blocked a third upload
-- (e.g. after two rejections) with "permit_documents_student_source_uniq".
DROP INDEX IF EXISTS public.permit_documents_student_source_uniq;
