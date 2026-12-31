-- Run once in Supabase SQL Editor, after schema.sql
alter table public.user_sync_snapshots add constraint snapshot_size check (octet_length(payload::text) < 2000000) not valid;
alter table public.profiles add constraint profile_len check (length(display_name) <= 100 and length(bio) <= 300 and length(avatar_url) <= 200000) not valid;
revoke all on all tables in schema public from anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
update storage.buckets set file_size_limit = 2097152, allowed_mime_types = '{image/jpeg,image/png,image/webp}' where id = 'avatars';
update storage.buckets set file_size_limit = 8388608, allowed_mime_types = '{audio/*}' where id = 'tones';
