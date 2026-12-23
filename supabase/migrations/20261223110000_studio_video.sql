-- Studio: people's own video clips (uploads), so edits can use clean footage, not just YouTube.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('studio-video', 'studio-video', true, 52428800, ARRAY['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "studio video: upload to own folder" ON storage.objects;
CREATE POLICY "studio video: upload to own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'studio-video' AND (storage.foldername(name))[1] = auth.uid()::text);
