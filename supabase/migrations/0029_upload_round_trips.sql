-- ---------------------------------------------------------------------------
-- One database call per upload step.
--
-- The app runs in Frankfurt and the database in Ireland, so every call costs a
-- round trip. Presign used two (reserve space, write the reservation) and
-- confirm used up to five (read, insert, delete, two refunds). These functions
-- do each step in one call, and in one transaction.
--
-- The app falls back to the old calls while this migration is not applied.
-- ---------------------------------------------------------------------------

-- Reserve the space and write the reservation. False when there is no room.
create or replace function public.reserve_upload(
  p_id uuid,
  p_event uuid,
  p_owner uuid,
  p_media_key text,
  p_thumb_key text,
  p_poster_key text,
  p_size bigint,
  p_thumb_size bigint,
  p_poster_size bigint,
  p_media jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.reserve_storage(p_event, p_size + p_thumb_size + p_poster_size) then
    return false;
  end if;

  -- If this fails, the reservation of space above rolls back with it.
  insert into public.upload_reservations (
    id, event_id, owner_id, media_key, thumb_key, poster_key,
    size_bytes, thumb_size_bytes, poster_size_bytes, media
  ) values (
    p_id, p_event, p_owner, p_media_key, p_thumb_key, p_poster_key,
    p_size, p_thumb_size, p_poster_size, p_media
  );

  return true;
end;
$$;

-- Turn a reservation into a photo, or give its space back.
--
-- state is one of: confirmed, held, gone, refused, failed.
-- On failed, the keys are returned so the app can delete anything that landed.
create or replace function public.confirm_upload(
  p_id uuid,
  p_event uuid,
  p_fingerprint text,
  p_media_uploaded boolean,
  p_thumb_uploaded boolean,
  p_poster_uploaded boolean,
  p_width integer,
  p_height integer,
  p_source text,
  p_held boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.upload_reservations;
  v_thumb boolean;
  v_poster boolean;
  v_unused bigint;
begin
  select * into r
    from public.upload_reservations
   where id = p_id and event_id = p_event
     for update;

  if not found then
    -- Either a retry of a confirm that already worked, or the sweep took it.
    if exists (select 1 from public.media where id = p_id and event_id = p_event) then
      return jsonb_build_object('state', 'confirmed');
    end if;
    return jsonb_build_object('state', 'gone');
  end if;

  if (r.media->>'uploader_fingerprint') is distinct from p_fingerprint then
    return jsonb_build_object('state', 'refused');
  end if;

  delete from public.upload_reservations where id = r.id;

  if not p_media_uploaded then
    perform public.release_storage(
      p_event, r.size_bytes + r.thumb_size_bytes + r.poster_size_bytes
    );
    return jsonb_build_object(
      'state', 'failed',
      'media_key', r.media_key,
      'thumb_key', r.thumb_key,
      'poster_key', r.poster_key
    );
  end if;

  v_thumb := p_thumb_uploaded and r.thumb_key is not null;
  v_poster := p_poster_uploaded and r.poster_key is not null;

  insert into public.media (
    id, event_id, media_key, thumb_key, poster_key,
    size_bytes, thumb_size_bytes, poster_size_bytes,
    media_format, thumb_format, duration_seconds, processing,
    mime_type, kind, width, height, uploader_fingerprint, taken_at,
    source, status, review_state
  ) values (
    r.id, r.event_id, r.media_key,
    case when v_thumb then r.thumb_key end,
    case when v_poster then r.poster_key end,
    r.size_bytes,
    case when v_thumb then r.thumb_size_bytes else 0 end,
    case when v_poster then r.poster_size_bytes else 0 end,
    r.media->>'media_format',
    case when v_thumb then r.media->>'thumb_format' end,
    (r.media->>'duration_seconds')::numeric,
    coalesce(r.media->>'processing', 'done'),
    r.media->>'mime_type',
    r.media->>'kind',
    coalesce(p_width, (r.media->>'width')::integer),
    coalesce(p_height, (r.media->>'height')::integer),
    r.media->>'uploader_fingerprint',
    (r.media->>'taken_at')::timestamptz,
    p_source,
    'ready',
    case when p_held then 'held' else 'approved' end
  )
  on conflict (id) do nothing;

  if not found then
    -- An earlier attempt got further than it reported.
    return jsonb_build_object('state', 'confirmed');
  end if;

  v_unused := case when v_thumb then 0 else r.thumb_size_bytes end
            + case when v_poster then 0 else r.poster_size_bytes end;
  if v_unused > 0 then
    perform public.release_storage(p_event, v_unused);
  end if;

  return jsonb_build_object('state', case when p_held then 'held' else 'confirmed' end);
end;
$$;

-- Only the server's service role calls these.
revoke all on function public.reserve_upload(uuid, uuid, uuid, text, text, text, bigint, bigint, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.confirm_upload(uuid, uuid, text, boolean, boolean, boolean, integer, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.reserve_upload(uuid, uuid, uuid, text, text, text, bigint, bigint, bigint, jsonb) to service_role;
grant execute on function public.confirm_upload(uuid, uuid, text, boolean, boolean, boolean, integer, integer, text, boolean) to service_role;
